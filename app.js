'use strict';
const $=selector=>document.querySelector(selector);
const app=$('#app'), viewer=$('#viewer'), editor=$('#editor'), help=$('#help');
const form=$('#editForm'), fields=form.elements;
const library=openLibrary(()=>window.localStorage);
const narrow=matchMedia('(max-width:760px)');
let query='', filter='Frequent', current, editing, initialDraft, timer;
// Selection mode: picked holds template IDs and survives searches and view changes.
let picking=false, anchor, assignToNew=false;
const picked=new Set();
const itemsById=derive(()=>library.items,items=>new Map(items.map(item=>[item.id,item])));
const findItem=id=>itemsById().get(Number(id));
const counts=derive(()=>library.items,items=>{
  const totals=new Map();
  let all=0;
  for(const t of items) if(!t.divider) {
    all++;
    totals.set(t.collection,(totals.get(t.collection)||0)+1);
  }
  return {all,totals};
});

function notify(message,announceOnly=false) {
  const notice=$('#notice');
  const container=$('dialog[open]') || document.body;
  if(notice.parentElement!==container) container.append(notice);
  notice.textContent=message;
  notice.classList.toggle('visible',!announceOnly);
  clearTimeout(timer);
  timer=setTimeout(()=>notice.classList.remove('visible'),2100);
}
function change(action,copied=false) {
  try { action(); return true; }
  catch(error) {
    const message=error instanceof DOMException
      ? 'Browser storage is full or unavailable. Your saved library is unchanged. Export a backup before making more changes.'
      : error.message;
    alert((copied?'Copied, but the recent list could not be saved. ':'')+message);
    return false;
  }
}
const searchText=new WeakMap();
function haystack(t) {
  let text=searchText.get(t);
  if(text===undefined) searchText.set(t,text=[t.title,t.text,t.collection].join(' ').toLowerCase());
  return text;
}
let lastFilter={};
function filtered() {
  const items=library.items, group=activeGroup();
  // Several steps of one click or key press need this list. Build it once.
  if(lastFilter.items===items && lastFilter.group===group && lastFilter.query===query && lastFilter.filter===filter) return lastFilter.list;
  const list=findMatches(items,group);
  lastFilter={items,group,query,filter,list};
  return list;
}
function findMatches(items,group) {
  const term=query.trim().toLowerCase();
  const list=items.filter(t=>{
    if(t.divider || (filter==='Starred' && !t.star) || (filter==='Recent' && !t.last)) return false;
    if(group && t.collection!==group.name) return false;
    return !term || haystack(t).includes(term);
  });
  if(filter==='Recent') list.sort((a,b)=>b.last-a.last);
  if(filter==='Frequent') {
    list.sort((a,b)=>(b.uses||0)-(a.uses||0));
    if(!term) return list.slice(0,4);
  }
  return list;
}
// Rows on screen, or hidden by a search and likely to return, by template ID.
// Each kind of list draws its rows differently, so each keeps its own. A row is
// drawn again only when something it shows has changed.
const rowCaches={plain:new Map(),ordered:new Map(),picking:new Map()};
let rowCache=rowCaches.plain;
let cachedItems, chosenRow, headerMarkup='', shownIds=new Set();
function rowFor(t,fresh) {
  const group=groupFor(t.collection), on=picking && picked.has(t.id);
  let entry=rowCache.get(t.id);
  if(!fresh && entry && entry.t===t && entry.group===group && entry.on===on) return entry;
  entry={t,group,on,el:null,lined:false,far:false};
  rowCache.set(t.id,entry);
  return entry;
}
// Bring the children of a list into line with the rows, moving as few as possible.
let placed=[];
function placeRows(quick,rows) {
  const before=placed;
  placed=rows;
  const keep=new Set(rows);
  // The usual case, such as a star or a tick: some rows were redrawn in place.
  if(before.length===rows.length && rows.every((el,i)=>el===before[i] || (!el.isConnected && !keep.has(before[i])))) {
    rows.forEach((el,i)=>{if(el!==before[i]) before[i].replaceWith(el);});
    return;
  }
  if(!before.some(el=>keep.has(el))) {
    const fragment=document.createDocumentFragment();
    for(const el of rows) fragment.append(el);
    return quick.replaceChildren(fragment);
  }
  for(const el of before) if(!keep.has(el)) el.remove();
  let next=quick.firstChild;
  for(const el of rows) {
    // When a single row moved down, take it out instead of shifting the rest.
    if(next && next.nextSibling===el) {
      next.classList.remove('arriving');
      next.remove();
      next=el;
    }
    if(el===next) next=next.nextSibling;
    else {
      // An animation would run again when its element is put back.
      if(el.isConnected) el.classList.remove('arriving');
      quick.insertBefore(el,next);
    }
  }
}
function choose(row) {
  if(row===chosenRow) return;
  chosenRow?.classList.remove('chosen');
  row?.classList.add('chosen');
  chosenRow=row;
}
function refreshMatches(list,newSection=false) {
  const matches=$('.matches'), [header,quick]=matches.children;
  const focused=matches.contains(document.activeElement)?document.activeElement:null;
  const markup=resultsHeader(list);
  if(markup!==headerMarkup) {
    header.innerHTML=headerMarkup=markup;
    header.hidden=!markup;
  }
  if(cachedItems!==library.items) {
    for(const cache of Object.values(rowCaches)) {
      for(const id of cache.keys()) if(!findItem(id)) cache.delete(id);
    }
    cachedItems=library.items;
  }
  const ordered=markup && manualOrder();
  rowCache=rowCaches[ordered?'ordered':picking?'picking':'plain'];
  const shown=ordered?library.items:markup?list:[];
  if(!shown.length) {
    quick.innerHTML=emptyState();
    placed=[];
    choose(null);
    shownIds.clear();
  } else {
    // Rows further down than one screen appear without an entrance.
    const entrances=Math.ceil(innerHeight/40);
    const entries=shown.map((t,i)=>rowFor(t,newSection && i<entrances));
    const missing=entries.filter(entry=>!entry.el);
    if(missing.length) {
      const template=document.createElement('template');
      template.innerHTML=missing.map(entry=>result(entry.t,ordered)).join('');
      const drawn=[...template.content.children];
      missing.forEach((entry,i)=>{entry.el=drawn[i];});
    }
    let delay=0;
    for(const {t,el} of entries.slice(0,entrances)) {
      if(t.divider || (!newSection && shownIds.has(t.id))) continue;
      el.classList.add('arriving');
      el.style.setProperty('--delay',Math.min(delay,90)+'ms');
      delay+=newSection?24:12;
    }
    shownIds=new Set(shown.map(t=>t.id));
    // A line separates neighbouring templates. Sibling selectors would restyle
    // the whole list for every change, so each row carries its own class.
    entries.forEach((entry,i)=>{
      const lined=i>0 && !entry.t.divider && !shown[i-1].divider;
      if(entry.lined!==lined) entry.el.classList.toggle('lined',entry.lined=lined);
      // Rows past the first screen are laid out only when scrolled near.
      const far=i>=entrances;
      if(entry.far!==far) entry.el.classList.toggle('far',entry.far=far);
    });
    placeRows(quick,entries.map(entry=>entry.el));
    choose(rowCache.get(current)?.el);
  }
  // Long lists keep the search box in reach.
  matches.parentElement.classList.toggle('long',shown.length>4 && !shown[4].divider);
  if(focused?.dataset.do && document.activeElement!==focused) {
    const {do:action,arg}=focused.dataset;
    const same=arg?`[data-do="${action}"][data-arg="${arg}"]`:`[data-do="${action}"]`;
    matches.querySelector(same)?.focus({preventScroll:true});
  }
}
function updatePrint() {
  const stamp=$('.center .stamp');
  const group=activeGroup()?.theme;
  if(Number(stamp.dataset.print)===printSeed(group)) return;
  stamp.querySelector('.outgoing')?.remove();
  const previous=stamp.querySelector('.landscape');
  stamp.dataset.print=printSeed(group);
  stamp.insertAdjacentHTML('beforeend',printArt(group));
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) previous.remove();
  else {
    previous.classList.add('outgoing');
    const fade=previous.animate([{opacity:1},{opacity:0}],{duration:380,easing:'ease-out'});
    fade.onfinish=fade.oncancel=()=>previous.remove();
  }
}
function updateSelectBar() {
  const bar=$('.selectbar');
  bar.hidden=!picking;
  document.body.classList.toggle('picking',picking);
  if(!picking) return;
  const target=$('#pick-target').value;
  const button=bar.querySelector('[data-do=assign]');
  $('#pick-count').textContent=picked.size+' selected';
  button.disabled=!picked.size || !target || target==='new';
  button.querySelector('span').textContent=target==='none'?'Remove from collection':'Add to collection';
}
function render() {
  for(const id of picked) if(!findItem(id)) picked.delete(id);
  updateSelectBar();
  const list=filtered();
  if(!list.some(t=>t.id===current)) current=list[0]?.id;
  const selected=$('aside .active');
  const newSection=!selected || filterValue(selected)!==filter;
  for(const button of app.querySelectorAll('nav [data-do=filter],nav [data-do=group]')) {
    const value=filterValue(button);
    const pressed=String(value===filter);
    if(button.getAttribute('aria-pressed')!==pressed) {
      button.classList.toggle('active',value===filter);
      button.setAttribute('aria-pressed',pressed);
    }
    const count=button.querySelector('small');
    if(!count) continue;
    const total=String(value==='All'?counts().all:counts().totals.get(button.dataset.arg)||0);
    if(count.textContent!==total) count.textContent=total;
  }
  updatePrint();
  if($('#search').value!==query) $('#search').value=query;
  $('.search kbd').hidden=!!query;
  $('.search button').hidden=!query;
  refreshMatches(list,newSection);
}
function drawer(open) {
  document.body.classList.toggle('drawer',open);
  $('main').inert=open;
  $('aside').inert=narrow.matches && !open;
  if(open) $('aside .mobile').focus();
  // Do not leave keyboard focus on a control in the hidden sidebar.
  else if(narrow.matches && document.activeElement?.closest('aside,.scrim')) $('main [data-do=drawer]').focus();
}
function resetView(group='All') {
  filter=group;
  query='';
  current=null;
  drawer(false);
  render();
  window.scrollTo(0,0);
}
function moveSelection(step) {
  const list=filtered();
  if(!list.length) return;
  current=list[(list.findIndex(t=>t.id===current)+step+list.length)%list.length].id;
  choose(rowCache.get(current)?.el);
  chosenRow?.scrollIntoView({block:'nearest'});
}

let viewing, clock;
function refreshDates() {
  if(!viewer.open || document.hidden) return;
  const text=fill(viewing.text);
  if(text!==viewing.rendered || viewing.formatted!==hasMd) {
    const prose=viewer.querySelector('.prose');
    prose.innerHTML=toHtml(text);
    viewing.formatted=hasMd;
    // Arabic or Hebrew paragraphs read right to left in the preview. Copied
    // HTML is left as it was so plain templates still paste as plain text.
    for(const block of prose.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th')) block.dir='auto';
    viewing.rendered=text;
  }
}
function openPreview(t) {
  document.body.append($('#notice'));
  viewing={id:t.id,text:t.text};
  viewer.innerHTML=`${postcard(groupFor(t.collection)?.theme)}
    <header>${badge(t)}${category(t)}<span class="grow"></span>${star(t)}${btn('close','x','Close')}</header>
    <h2 dir="auto">${esc(labelFor(t))}</h2><div class="prose"></div>
    <footer>${btn('edit','pen-line','Edit',t.id,'standard',true)}${copy(t,true)}</footer>`;
  viewer.showModal();
  refreshDates();
  if(!hasMd) loadMarkdown().then(refreshDates);
  viewer.scrollTop=0;
  // Only a preview with a live date or time needs to keep checking the clock.
  clearInterval(clock);
  if(/\{(date|time)[:}]/i.test(t.text)) clock=setInterval(refreshDates,1000);
}
viewer.addEventListener('close',()=>{if(!viewer.open) clearInterval(clock);});
document.addEventListener('visibilitychange',refreshDates);
window.addEventListener('focus',refreshDates);

const draft=()=>({title:fields.title.value,text:fields.body.value,collection:fields.group.value,color:fields.color.value});
const dirty=()=>editor.open && JSON.stringify(draft())!==JSON.stringify(initialDraft);
function edit(t) {
  if(library.error) return notify('Cannot save. Check Local library.');
  drawer(false);
  viewer.close();
  editing=t;
  $('#editorHeading').textContent=t?'Edit template':'New template';
  fields.title.value=t?.title || '';
  fields.body.value=t?.text || '';
  fields.group.value=t ? t.collection||'' : activeGroup()?.name||'';
  fields.color.value=t?.color||'';
  $('#delete').hidden=!t;
  initialDraft=draft();
  editor.showModal();
  fields.title.focus();
}
editor.oncancel=e=>{
  if(dirty() && !confirm('Discard unsaved changes?')) e.preventDefault();
};
// Chrome stops letting a page cancel repeated Escape presses, which would
// discard the draft. Ask before the browser turns Escape into a close request.
editor.addEventListener('keydown',e=>{
  if(e.key!=='Escape' || e.isComposing || !dirty()) return;
  e.preventDefault();
  if(confirm('Discard unsaved changes?')) editor.close();
});
window.addEventListener('beforeunload',e=>{
  if(dirty()) {e.preventDefault(); e.returnValue=true;}
});
function updateGroups() {
  $('#groups').innerHTML=collectionRows();
  const options=library.collections.map(g=>new Option(g.name,g.name));
  fields.group.replaceChildren(new Option('No collection',''),...options);
  // Option values carry a prefix so any collection name stays distinct.
  const target=$('#pick-target'), chosen=target.value;
  const placeholder=new Option('Choose a collection…','');
  placeholder.disabled=true;
  target.replaceChildren(placeholder,
    ...library.collections.map(g=>new Option(g.name,groupFilter(g.name))),
    new Option('New collection…','new'),new Option('Remove from collection','none'));
  target.value=chosen;
  if(target.selectedIndex<0) target.value='';
  updateSelectBar();
}
function setPicking(on) {
  picking=on;
  picked.clear();
  anchor=null;
  $('#pick-target').value='';
  render();
  (on?$('.matches [data-do=pick]'):$('.matches [data-do=select-mode]'))?.focus();
}
// Shift-click ticks or clears every visible template between the last click and this one.
function togglePick(id,range=false) {
  const on=!picked.has(id);
  const ids=filtered().map(t=>t.id);
  const from=ids.indexOf(anchor), to=ids.indexOf(id);
  const span=range && from>=0 && to>=0 ? ids.slice(Math.min(from,to),Math.max(from,to)+1) : [id];
  for(const each of span) on?picked.add(each):picked.delete(each);
  anchor=id;
  render();
}
function assignPicked(name) {
  const rows=[...picked].map(findItem).filter(Boolean);
  if(!rows.length) return false;
  if(!change(()=>library.assign(rows,name))) return false;
  const what=rows.length===1?'1 template':rows.length+' templates';
  setPicking(false);
  notify(name?`Added ${what} to “${name}”`:`Removed ${what} from collections`);
  return true;
}
const groupDialog=$('#group-dialog');
let editingGroup;
function openHelp() {
  document.body.append($('#notice'));
  help.innerHTML=libraryPanel();
  help.showModal();
  showInstallInfo();
}
function editGroup(index) {
  if(library.error) return notify('Cannot save. Check Local library.');
  if(library.collectionError) {
    openHelp();
    return notify('Collections cannot be changed yet.');
  }
  editingGroup=index==='' || index==null ? null : library.collections[Number(index)];
  document.body.append($('#notice'));
  groupDialog.innerHTML=collectionPanel(editingGroup);
  groupDialog.showModal();
  const groupForm=$('#group-form');
  groupForm.elements.groupName.select();
  groupForm.onsubmit=e=>{
    e.preventDefault();
    const values=new FormData(groupForm);
    const next={name:values.get('groupName'),icon:values.get('symbol'),theme:Number(values.get('theme'))};
    const selected=editingGroup && activeGroup()===editingGroup;
    const fill=!editingGroup && assignToNew;
    let saved;
    try { saved=library.saveCollection(editingGroup,next); }
    catch(err) {
      $('#group-error').textContent=err instanceof DOMException?'Unable to save. Check browser storage.':err.message;
      return;
    }
    groupDialog.close();
    updateGroups();
    // Chosen from the selection bar: file the selected templates in the new collection.
    const filled=fill && assignPicked(saved.name);
    if(!editingGroup || selected) resetView(groupFilter(saved.name));
    else {render(); drawer(false);}
    focusGroup(saved.name);
    if(!filled) notify(editingGroup?'Collection updated':'Collection created');
  };
}
groupDialog.addEventListener('close',()=>{
  if(!assignToNew) return;
  assignToNew=false;
  if($('#pick-target').value==='new') $('#pick-target').value='';
  updateSelectBar();
});
// Another tab or window saved the library. Show its changes here, and keep
// open dialogs attached to the same template or collection where it remains.
window.addEventListener('storage',e=>{
  if(e.storageArea!==localStorage || (e.key!==null && e.key!==LIBRARY_KEY && e.key!==COLLECTION_KEY)) return;
  library.reload();
  if(editing) editing=findItem(editing.id) || editing;
  if(editingGroup) editingGroup=library.collections.find(g=>g.name===editingGroup.name) || editingGroup;
  const shown=viewer.open && findItem(viewing.id);
  if(viewer.open && !shown) viewer.close();
  else if(shown) {
    const button=viewer.querySelector('[data-do=star]');
    button.classList.toggle('lit',!!shown.star);
    button.title=shown.star?'Unstar':'Star';
    button.setAttribute('aria-label',button.title);
  }
  const group=fields.group.value;
  updateGroups();
  fields.group.value=group;
  if(fields.group.value!==group) fields.group.append(new Option(group,group,false,true));
  if(filter.startsWith('collection:') && !activeGroup()) filter='All';
  render();
});
// Saving or deleting redraws the sidebar, which removes the pencil that opened
// the dialog. Put keyboard focus back on the matching control instead.
// On phones the sidebar has closed by now, so use its menu button instead.
function focusGroup(name) {
  if($('dialog[open]')) return;
  if($('aside').inert) return $('main [data-do=drawer]').focus();
  const index=library.collections.findIndex(g=>g.name===name);
  (index<0?$('aside h4 [data-do=edit-group]'):$(`#groups [data-do=edit-group][data-arg="${index}"]`))?.focus();
}
function deleteGroup() {
  const group=editingGroup;
  const count=library.items.filter(t=>t.collection===group.name).length;
  const keep=count===1?' Its template will stay in All templates.':
    count?` Its ${count} templates will stay in All templates.`:'';
  if(!confirm('Delete “'+group.name+'”?'+keep)) return;
  const selected=activeGroup()===group;
  if(!change(()=>library.deleteCollection(group))) return;
  groupDialog.close();
  updateGroups();
  if(selected) resetView();
  else {render(); drawer(false);}
  focusGroup(null);
  notify('Collection deleted');
}
fields.color.innerHTML='<option value="">Auto colour</option>'+join(Object.keys(colours),key=>`<option value="${key}">${key[0].toUpperCase()+key.slice(1)}</option>`);
$('#delete').innerHTML=icon('trash-2');
enableTools(editor,fields.body);
fields.title.onkeydown=e=>{
  if(e.key==='Enter' && !e.isComposing) {e.preventDefault(); fields.body.focus();}
};
form.onsubmit=e=>{
  e.preventDefault();
  const values=draft();
  if(!editing && !values.title.trim() && !values.text.trim()) return notify('Add a title or some text.');
  if(editing) {
    // Do not normalise existing whitespace or CRLF when editing other fields.
    for(const key of Object.keys(values)) if(values[key]===initialDraft[key]) delete values[key];
    if(!Object.keys(values).length) return editor.close();
    if(!change(()=>library.update(editing,values))) return;
    current=editing.id;
  } else {
    if(!change(()=>{ current=library.append([values]).id; })) return;
  }
  editor.close();
  if(!filtered().some(t=>t.id===current)) {filter='All';query='';}
  render();
  chosenRow?.scrollIntoView({block:'nearest'});
  notify('Template saved');
};
const feedbackTimers=new WeakMap();
function confirmCopy(id) {
  const container=viewer.open?viewer:app;
  const button=container.querySelector(`[data-do="copy"][data-arg="${id}"]`);
  if(!button) return false;
  const rect=button.getBoundingClientRect();
  if(rect.top<0 || rect.bottom>innerHeight) return false;
  clearTimeout(feedbackTimers.get(button));
  button.classList.add('copied');
  button.querySelector('svg').outerHTML=icon('check');
  if(container===viewer) button.lastChild.textContent='Copied';
  feedbackTimers.set(button,setTimeout(()=>{
    button.classList.remove('copied');
    button.querySelector('svg').outerHTML=icon('copy');
    if(container===viewer) button.lastChild.textContent='Copy';
  },1400));
  return true;
}


async function copyItem(t) {
  if(!t || t.divider) return;
  const ok=await copyText(fill(t.text).replace(/\r\n?/g,'\n'));
  if(!ok) return notify('Clipboard unavailable. Select the text to copy it.');
  const latest=findItem(t.id);
  if(!latest || !change(()=>library.update(latest,{uses:(latest.uses||0)+1,last:Date.now()}),true)) return;
  if(filter==='Recent' || filter==='Frequent') render();
  notify('Copied “'+labelFor(t)+'”',confirmCopy(t.id));
}
function download(text,name) {
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const a=document.createElement('a');
  a.download='paste-been-'+name+'-'+new Date().toISOString().slice(0,10)+'.json';
  a.href=url;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('#file').onchange=async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file) return;
  let parsed;
  try {parsed=parseBackup(await file.text());}
  catch {return alert('This is not a supported Paste Been backup. Your library is unchanged.');}
  if(!parsed.templates.length && !parsed.collections?.length) return notify('This backup is empty.');
  let first;
  if(!change(()=>{first=library.importBackup(parsed);})) return;
  help.close();
  updateGroups();
  resetView();
  if(first) $(`[data-id="${first.id}"]`)?.scrollIntoView({block:'center'});
  notify('Imported '+parsed.templates.filter(t=>!t.divider).length+' templates');
};
function focusSearch() {
  drawer(false);
  $('#search').focus();
  $('#search').select();
}
app.addEventListener('change',e=>{
  if(e.target.id!=='pick-target') return;
  if(e.target.value==='new') {
    editGroup(null);
    assignToNew=groupDialog.open;
    if(!assignToNew) e.target.value='';
  }
  updateSelectBar();
});
app.oninput=e=>{
  if(e.target.id!=='search') return;
  query=e.target.value;
  current=null;
  render();
};
document.addEventListener('click',e=>{
  const control=e.target.closest('[data-do]');
  if(!control) return;
  const arg=control.dataset.arg;
  const t=findItem(arg);
  switch(control.dataset.do) {
    case 'copy': copyItem(t); break;
    case 'select-mode': setPicking(!picking);break;
    case 'pick': if(t) togglePick(t.id,e.shiftKey);break;
    case 'pick-all': {
      const ids=filtered().map(t=>t.id);
      const all=ids.every(id=>picked.has(id));
      for(const id of ids) all?picked.delete(id):picked.add(id);
      render();
      break;
    }
    case 'assign': {
      const target=$('#pick-target').value;
      if(target.startsWith('collection:')) assignPicked(target.slice('collection:'.length));
      else if(target==='none') assignPicked('');
      break;
    }
    case 'preview': openPreview(t);break;
    case 'star':
      if(!change(()=>library.update(t,{star:!t.star}))) return;
      render();
      control.classList.toggle('lit',!t.star);
      control.classList.toggle('just-starred',!t.star);
      control.title=t.star?'Star':'Unstar';
      control.setAttribute('aria-label',control.title);
      break;
    case 'edit': edit(t);break;
    case 'close':
      if(control.closest('dialog')===editor && dirty() && !confirm('Discard unsaved changes?')) return;
      control.closest('dialog').close();break;
    case 'filter': e.preventDefault();resetView(arg);break;
    case 'group': resetView(groupFilter(arg));break;
    case 'edit-group': editGroup(arg);break;
    case 'delete-group': deleteGroup();break;
    case 'clear': query='';current=null;render();focusSearch();break;
    case 'drawer': drawer(!document.body.classList.contains('drawer'));break;
    case 'help': openHelp();break;
    case 'raw-collections': download(library.collectionRaw,'collections-recovery');break;
    case 'reset-collections':
      if(!confirm('Rebuild collections from your templates? Download the collection data first if you want to keep the damaged copy.')) return;
      if(!change(()=>library.resetCollections())) return;
      help.close();
      updateGroups();
      render();
      notify('Collections rebuilt');
      break;
    case 'install': installApp();break;
    case 'import': $('#file').click();break;
    case 'export': download(library.exportJSON(),'library');break;
    case 'backup': download(library.backup,'original');break;
    case 'raw': download(library.raw,'recovery');break;
    case 'date': case 'time': {
      const ta=fields.body;
      replace(ta,ta.selectionStart,ta.selectionEnd,'{'+control.dataset.do+'}');
      break;
    }
    case 'delete':
      if(editing && confirm('Delete this template?') && change(()=>library.remove(editing))) {
        editor.close();render();notify('Template deleted');
      }
      break;
    case 'divider': {
      let divider;
      if(!change(()=>{divider=library.append([{divider:true}]);})) return;
      render();
      $(`[data-id="${divider.id}"] .grip`).focus();
      break;
    }
    case 'remove-rule':
      if(t?.divider && change(()=>library.remove(t))) render();
      break;
  }
});
document.addEventListener('keydown',e=>{
  if(e.isComposing) return;
  const mod=e.ctrlKey||e.metaKey;
  if(editor.open && mod && e.key==='Enter') {e.preventDefault();form.requestSubmit();}
  if($('dialog[open]')) return;
  if(e.key==='Escape') {
    if(document.body.classList.contains('drawer')) {
      drawer(false);
      $('main [data-do=drawer]').focus();
    } else if(picking && !query) setPicking(false);
    else {query='';current=null;render();$('#search').blur();}
    return;
  }
  if((mod && e.key.toLowerCase()==='k') || (e.key==='/' && e.target.id!=='search')) {
    e.preventDefault();focusSearch();return;
  }
  if(e.target.id!=='search' || mod || e.altKey) return;
  if(['ArrowDown','ArrowUp'].includes(e.key)) {
    e.preventDefault();
    moveSelection(e.key==='ArrowDown'?1:-1);
  } else if(e.key==='Enter') {
    e.preventDefault();
    if(picking) {if(findItem(current)) togglePick(current);}
    else copyItem(findItem(current));
  }
});

app.innerHTML=shell();
updateGroups();
narrow.addEventListener('change',()=>drawer(false));
drawer(false);
render();
if(library.collectionError) notify('Collection settings could not be read. See Local library.');


// Reorder only the unfiltered list, where the displayed order is the saved order.
function moveRow(id,target) {
  const from=library.items.indexOf(findItem(id));
  if(from===target || !library.items[target]) return;
  if(!change(()=>library.move(from,target))) return;
  render();
  $(`[data-id="${id}"] .grip`)?.focus();
}
app.addEventListener('keydown',e=>{
  const row=e.target.closest('[data-id]');
  if(!row || !row.querySelector('.grip') || !['ArrowUp','ArrowDown'].includes(e.key)) return;
  if(!e.altKey && !e.target.matches('.grip')) return;
  e.preventDefault();
  const i=library.items.indexOf(findItem(row.dataset.id));
  moveRow(row.dataset.id,i+(e.key==='ArrowUp'?-1:1));
});
app.addEventListener('pointerdown',e=>{
  const handle=e.target.closest('.grip');
  if(!handle || !e.isPrimary || e.button!==0) return;
  const row=handle.closest('[data-id]');
  const rows=[...row.parentElement.children];
  const from=rows.indexOf(row);
  let target=from, y=e.clientY, frame, measured;
  function track() {
    const speed=y<70?-10:y>innerHeight-70?10:0;
    if(speed) window.scrollBy(0,speed);
    frame=requestAnimationFrame(track);
    // Measure only after the pointer or the page has moved.
    const position=y+scrollY;
    if(position===measured) return;
    measured=position;
    // Rows are in order down the page, so halve the range to find the pointer.
    let low=0, high=rows.length-1;
    while(low<high) {
      const middle=(low+high)>>1;
      if(rows[middle].getBoundingClientRect().bottom>y) high=middle;
      else low=middle+1;
    }
    if(low===target) return;
    rows[target].classList.remove('target','before');
    target=low;
    if(target!==from) {
      rows[target].classList.add('target');
      rows[target].classList.toggle('before',target<from);
    }
  }
  handle.setPointerCapture(e.pointerId);
  document.body.classList.add('dragging');
  row.classList.add('moving');
  handle.onpointermove=event=>{y=event.clientY;};
  frame=requestAnimationFrame(track);
  handle.onlostpointercapture=handle.onpointercancel=handle.onpointerup=event=>{
    cancelAnimationFrame(frame);
    document.body.classList.remove('dragging');
    row.classList.remove('moving');
    rows[target].classList.remove('target','before');
    handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null;
    if(event.type==='pointerup') moveRow(row.dataset.id,target);
  };
});

// Retain the sidebar preference from the previous app.
const sidebarKey='paste-been:sidebar-width';
const resize=$('#resize');
let preferredWidth=0;
try { preferredWidth=Number(localStorage.getItem(sidebarKey)) || 0; } catch {}
let shownWidth, shownMax;
function setWidth(value=preferredWidth,save=false) {
  const max=Math.max(210,Math.min(480,innerWidth-480));
  const width=Math.round(Math.min(max,Math.max(210,value||Math.min(282,Math.max(235,innerWidth*.19)))));
  // Changing the property restyles the whole page, so skip it when a resize
  // only changed the height, as phone address bars do.
  if(width!==shownWidth) {
    document.body.style.setProperty('--sidebar',width+'px');
    resize.setAttribute('aria-valuenow',shownWidth=width);
  }
  if(max!==shownMax) resize.setAttribute('aria-valuemax',shownMax=max);
  if(save) {
    preferredWidth=value?width:0;
    try {localStorage.setItem(sidebarKey,String(preferredWidth));} catch {notify('Sidebar width could not be saved.');}
  }
}
resize.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0) return;
  resize.setPointerCapture(e.pointerId);
  resize.onpointermove=event=>setWidth(event.clientX);
  resize.onpointerup=event=>setWidth(event.clientX,true);
  resize.onlostpointercapture=()=>{resize.onpointermove=resize.onpointerup=null;setWidth();};
};
resize.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home'].includes(e.key)) return;
  e.preventDefault();
  setWidth(e.key==='Home'?0:Number(resize.getAttribute('aria-valuenow'))+(e.key==='ArrowLeft'?-10:10),true);
};
resize.ondblclick=()=>setWidth(0,true);
window.addEventListener('resize',()=>setWidth());
setWidth();
resize.setAttribute('aria-valuemin','210');
