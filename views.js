// A collection stores the number of its colour.
const collectionTones=['#d9826b','#7fa6bd','#8fae7c','#cfa75c'];
const toneNames=['Red','Blue','Green','Yellow'];
// The library replaces its lists instead of changing them, so anything worked
// out from a list stays valid until that list is a different object.
function derive(source,build) {
  let from, value;
  return ()=>{
    const list=source();
    if(list!==from) {value=build(list); from=list;}
    return value;
  };
}
const groupsByName=derive(()=>library.collections,groups=>new Map(groups.map(g=>[g.name,g])));
const groupFor=name=>groupsByName().get(name);
// Prefix collection filters so names like "All" or "Recent" remain valid.
const groupFilter=name=>'collection:'+name;
const activeGroup=()=>filter.startsWith('collection:')?groupFor(filter.slice('collection:'.length)):undefined;
const filterValue=button=>button.dataset.do==='group'?groupFilter(button.dataset.arg):button.dataset.arg;
const join=(list,fn)=>list.map(fn).join('');
// Spaces alone do not count as a search.
const searching=()=>!!query.trim();
const iconMarkup=new Map();
function icon(name,size=16) {
  const key=name+size;
  let markup=iconMarkup.get(key);
  if(!markup) iconMarkup.set(key,markup=drawIcon(name,size));
  return markup;
}
const drawIcon=(name,size)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="${36/size}" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${icons[name]||''}</svg>`;
function btn(action,symbol,label,arg='',cls='',show=false) {
  return `<button type="button" class="btn ${show?'':'icon-only '}${cls}" data-do="${action}" data-arg="${arg}" ${show?'':`title="${esc(label)}"`} aria-label="${esc(label)}">${symbol?icon(symbol):''}${show?esc(label):''}</button>`;
}
const star=t=>btn('star','star',t.star?'Unstar':'Star',t.id,t.star?'lit':'');
const copy=(t,show=false)=>btn('copy','copy','Copy',t.id,show?'primary':'copy',show);
const labels=new WeakMap();
function labelFor(t) {
  let label=labels.get(t);
  if(label===undefined) labels.set(t,label=findLabel(t));
  return label;
}
function findLabel(t) {
  if(t.title.trim()) return t.title.trim();
  for(const line of t.text.split('\n')) {
    const first=plainLine(line.slice(0,500));
    if(first) return first.slice(0,80);
  }
  return 'Untitled';
}
// Only a template with a colour, or in a collection, has a coloured icon.
function badge(t) {
  const group=groupFor(t.collection);
  const tone=Object.hasOwn(colours,t.color)?colours[t.color]:collectionTones[group?.theme];
  return `<span class="badge" ${tone?`style="--tone:${tone}"`:''}>${icon(group?.icon || 'file-text')}</span>`;
}
const category=t=>`<span class="category" dir="auto">${esc(t.collection || '')}</span>`;
function tab(value,symbol,label=value) {
  return `<button data-do="filter" data-arg="${value}">${icon(symbol)}${label}</button>`;
}

function collectionRows() {
  return join(library.collections,(g,i)=>`<div class="group-row">
    <button data-do="group" data-arg="${esc(g.name)}" title="${esc(g.name)}">
      ${icon(g.icon)}<span dir="auto">${esc(g.name)}</span>
    </button>
    ${btn('edit-group','pen-line','Edit '+g.name,i,'group-edit')}
  </div>`) || '';
}
function collectionPanel(group) {
  const selected=group?.icon || 'folder', theme=group?.theme ?? library.collections.length%4;
  return `<form id="group-form">
    <header><h1 id="group-heading">${group?'Edit collection':'New collection'}</h1></header>
    <div class="row"><label for="group-name">Name</label>
      <input class="field" id="group-name" name="groupName" dir="auto" value="${esc(group?.name || '')}" maxlength="60" autocomplete="off" required autofocus></div>
    <div class="row"><span>Icon</span>
      <fieldset class="symbols" aria-label="Icon">${join(Object.entries(collectionIcons),([key,label])=>`<label title="${label}">
        <input type="radio" name="symbol" value="${key}" aria-label="${label}" ${selected===key?'checked':''}>
        ${icon(key)}
      </label>`)}</fieldset></div>
    <div class="row"><span>Colour</span>
      <fieldset class="segments themes" aria-label="Colour">${join(toneNames,(label,i)=>`<label style="--tone:${collectionTones[i]}">
        <input type="radio" name="theme" value="${i}" ${theme===i?'checked':''}><span>${label}</span>
      </label>`)}</fieldset></div>
    <p class="error" role="alert" id="group-error"></p>
    <footer>
      ${group?btn('delete-group','trash-2','Delete collection'):''}
      <span class="grow"></span>
      <button class="btn" type="button" data-do="close">Cancel</button>
      <button type="submit" class="btn primary">${group?'Save changes':'Create collection'}</button>
    </footer>
  </form>`;
}
function shell() {
  return `<button class="scrim" aria-label="Close sidebar" data-do="drawer" tabindex="-1"></button>
  <aside id="sidebar" class="sidebar">
    <header><a class="brand" href="index.html" data-do="filter" data-arg="Frequent"><img class="logo" alt="" src="icon.svg">Paste Been</a>${btn('drawer','x','Close sidebar','','mobile')}</header>
    <nav aria-label="Library">${tab('Frequent','layers','Home')}${tab('All','library','All templates')}${tab('Starred','star')}${tab('Recent','history')}</nav>
    <h2>Collections${btn('edit-group','plus','New collection')}</h2>
    <nav aria-label="Collections" id="groups">${collectionRows()}</nav>
    <footer><div class="install-slot"><button data-do="install" hidden>${icon('download')}Install app</button></div>
      <button data-do="help" title="Backups and shortcuts">${icon('hard-drive')}Local library</button></footer>
  </aside>
  <div id="resize" role="separator" tabindex="0" aria-label="Sidebar width" aria-orientation="vertical" aria-controls="sidebar"></div>
  <main>
    <div class="toolbar">
      ${btn('drawer','menu','Toggle sidebar','','mobile')}
      <label class="search field">${icon('search')}
        <input id="search" dir="auto" aria-label="Search templates" autocomplete="off" placeholder="Search templates">
        <kbd>${MOD==='⌘'?'⌘ K':'Ctrl K'}</kbd>
        <button class="btn icon-only" type="button" data-do="clear" aria-label="Clear search" hidden>${icon('x')}</button>
      </label>
      <button class="btn primary new" data-do="edit" aria-label="New template">${icon('plus')}<span>New template</span></button>
    </div>
    <div class="matches"><header class="page-head" hidden></header><div class="quick"></div></div>
    <div class="selectbar" role="region" aria-label="Selected templates" hidden>
      <strong id="pick-count" aria-live="polite">0 selected</strong>
      <select class="field" id="pick-target" aria-label="Collection for the selected templates"></select>
      <button class="btn primary" data-do="assign"><span>Add to collection</span></button>
      ${btn('select-mode','x','Cancel selection','','cancel')}
    </div>
  </main>`;
}
function emptyState() {
  if (library.error) return `<div class="empty" role="alert">${icon('cloud-off',24)}<p>${esc(library.error)}</p>${btn('help','','Local library','','',true)}</div>`;
  if (!library.items.length && !activeGroup()) return `<div class="empty"><h2>No templates yet</h2>${btn('import','','Import backup','','',true)}</div>`;
  const message=searching()?'No matching templates':filter==='Starred'?'No starred templates yet':filter==='Recent'?'Nothing copied yet':'No templates here yet';
  return `<div class="empty"><h2>${message}</h2></div>`;
}
function result(t,ordered) {
  const grip=ordered?btn('move','grip-vertical','Drag to reorder or use Alt + ↑ / ↓',t.id,'grip'):'';
  if(t.divider) return `<div class="divider" data-id="${t.id}">${grip}<hr>${btn('remove-rule','x','Remove divider',t.id)}</div>`;
  const label=esc(labelFor(t));
  // While selecting, a row toggles its checkbox instead of opening a preview.
  if(picking) {
    const on=picked.has(t.id);
    return `<div class="result ${on?'picked':''}" data-id="${t.id}">
    <button class="preview pick" data-do="pick" data-arg="${t.id}" role="checkbox" aria-checked="${on}" title="${label}">
      <span class="tick">${icon(on?'square-check':'square')}</span>${badge(t)}<span class="title" dir="auto">${label}</span>${category(t)}</button></div>`;
  }
  return `<div class="result" data-id="${t.id}">
    ${grip}<button class="preview" data-do="preview" data-arg="${t.id}" title="${label}">${badge(t)}<span class="title" dir="auto">${label}</span>${category(t)}<span class="chevron">${icon('chevron-right')}</span></button>${copy(t)}</div>`;
}
const manualOrder=()=>filter==='All' && !searching() && !picking;
function resultsHeader(list) {
  if(library.error || (!library.items.length && !activeGroup())) return '';
  const ordered=manualOrder();
  const home=list.some(t=>t.uses)?'Frequently used':'Your templates';
  const heading=searching()?'Search results':filter==='All'?'All templates':filter==='Frequent'?home:esc(activeGroup()?.name || filter);
  let action=ordered?btn('divider','','Add divider','','',true):filter==='Frequent' || searching()?btn('filter','','View all','All','',true):'';
  if(picking) {
    const all=list.length && list.every(t=>picked.has(t.id));
    action=btn('pick-all','',all?'Clear selection':'Select all','','',true);
  } else if(list.length) action=btn('select-mode','','Select','','',true)+action;
  return `<h1>${heading}</h1><span class="actions">${action}</span>`;
}
function libraryPanel() {
  const download=library.error
    ? (library.raw!=null?btn('raw','','Download original data','','',true):'')
    : btn('export','','Export backup','','',true)+btn('import','','Import backup','','',true);
  const shortcut=(label,...keys)=>`<div class="row"><span>${label}</span><span class="actions">${join(keys,key=>`<kbd>${key}</kbd>`)}</span></div>`;
  const mod=MOD==='⌘'?'⌘':'Ctrl';
  return `<header><h1>Local library</h1>${btn('close','x','Close')}</header>
    <p class="quiet">${library.error?esc(library.error):'Templates are saved in this browser only. Importing a backup keeps your existing templates.'}</p>
    <div class="actions">${download}${library.backup!=null?btn('backup','','Download original snapshot','','',true):''}</div>
    ${library.collectionError?`<p class="error" role="alert">${esc(library.collectionError)}</p>
    <div class="actions">${btn('raw-collections','','Download collection data','','',true)}${btn('reset-collections','','Rebuild collections','','',true)}</div>`:''}
    <div id="install-info"></div>
    <h2>Shortcuts</h2>
    ${shortcut('Search',mod+' K')}
    ${shortcut('Choose a result','↑','↓')}
    ${shortcut('Copy the chosen result','Enter')}
    ${shortcut('Save a template',mod+' Enter')}
    ${shortcut('Move a template or divider in All templates','Alt ↑','Alt ↓')}
    ${shortcut('Select a range of templates','Shift click')}
    <h2>Dates and times</h2>
    <p class="quiet">Type <code>{date}</code> or <code>{time}</code> in a template to fill in the current date or time when you copy it.</p>`;
}
