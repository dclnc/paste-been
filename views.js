const paperTones=['#b54424','#486976','#526644','#986327'];
const themeNames=['Sunset','Coast','Forest','Autumn'];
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
function icon(name,size=18) {
  const key=name+size;
  let markup=iconMarkup.get(key);
  if(!markup) iconMarkup.set(key,markup=drawIcon(name,size));
  return markup;
}
const drawIcon=(name,size)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${icons[name]||''}</svg>`;
function btn(action,symbol,label,arg='',cls='',show=false) {
  return `<button class="${cls}" data-do="${action}" data-arg="${arg}" title="${esc(label)}" aria-label="${esc(label)}">${symbol?icon(symbol):''}${show?esc(label):''}</button>`;
}
const brand=()=>`<a class="brand" href="index.html" data-do="filter" data-arg="Frequent" title="Home"><img class="logo" alt="" src="icon.svg">Paste Been</a>`;
const add=()=>`<button class="primary new" data-do="edit" aria-label="New template">${icon('plus')}<span>New template</span></button>`;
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
function badge(t) {
  const group=groupFor(t.collection);
  const tone=Object.hasOwn(colours,t.color)?colours[t.color]:paperTones[group?.theme] || paperTones[0];
  return `<span class="badge" style="--tone:${tone}">${icon(group?.icon || 'file-text',19)}</span>`;
}
const category=t=>`<span class="category" dir="auto">${esc(t.collection || '')}</span>`;
function tab(value,symbol,label=value,count='') {
  return `<button data-do="filter" data-arg="${value}" class="${filter===value?'active':''}">${icon(symbol)}${label}${count!==''?`<small>${count}</small>`:''}</button>`;
}

const prints=new Map();
const printSeed=group=>[0,1,2,6][group] ?? 0;
function printArt(group) {
  const seed=printSeed(group);
  if(!prints.has(seed)) prints.set(seed,landscape(seed));
  return prints.get(seed);
}
function postcard(group) {
  return `<div class="stamp" data-print="${printSeed(group)}">${printArt(group)}</div>`;
}
function collectionRows() {
  return join(library.collections,(g,i)=>`<div class="group-row">
    <button data-do="group" data-arg="${esc(g.name)}" title="${esc(g.name)}">
      ${icon(g.icon)}<span dir="auto">${esc(g.name)}</span><small>0</small>
    </button>
    ${btn('edit-group','pen-line','Edit '+g.name,i,'group-edit')}
  </div>`) || '<button data-do="edit-group" class="group-empty">Add a collection</button>';
}
function collectionPanel(group) {
  const selected=group?.icon || 'folder', theme=group?.theme ?? library.collections.length%4;
  return `<form id="group-form">
    <header><strong id="group-heading">${group?'Edit collection':'New collection'}</strong>
      <button type="button" data-do="close" aria-label="Close">${icon('x')}</button></header>
    <label class="name-field">Name
      <input name="groupName" dir="auto" value="${esc(group?.name || '')}" placeholder="Collection name" maxlength="60" autocomplete="off" required autofocus>
    </label>
    <fieldset class="symbols"><legend>Icon</legend>
      ${join(Object.entries(collectionIcons),([key,label])=>`<label title="${label}">
        <input type="radio" name="symbol" value="${key}" aria-label="${label}" ${selected===key?'checked':''}>
        ${icon(key,21)}
      </label>`)}
    </fieldset>
    <fieldset class="themes"><legend>Landscape and colour</legend>
      ${join(themeNames,(label,i)=>`<label style="--tone:${paperTones[i]}">
        <input type="radio" name="theme" value="${i}" ${theme===i?'checked':''}>
        ${printArt(i)}<span>${label}</span>
      </label>`)}
    </fieldset>
    <p role="alert" id="group-error"></p>
    <footer>
      ${group?`<button type="button" data-do="delete-group" aria-label="Delete collection" title="Delete collection">${icon('trash-2')} Delete</button>`:''}
      <span class="grow"></span>
      <button type="button" data-do="close">Cancel</button>
      <button type="submit" class="primary">${group?'Save changes':'Create collection'}</button>
    </footer>
  </form>`;
}
function shell() {
  return `<button class="scrim" aria-label="Close sidebar" data-do="drawer" tabindex="-1"></button>
  <aside id="sidebar">
    <header>${brand()}${btn('drawer','x','Close sidebar','','mobile')}</header>
    ${add()}
    <nav aria-label="Library">${tab('Frequent','layers','Home')}${tab('All','library','All templates',0)}${tab('Starred','star')}${tab('Recent','history')}</nav>
    <h4>Collections${btn('edit-group','plus','New collection')}</h4>
    <nav aria-label="Collections" id="groups">${collectionRows()}</nav>
    <div class="install-slot"><button data-do="install" hidden>${icon('download',16)}Install app</button></div>
    <footer>${btn('help','hard-drive','Local library','','',true)}<span class="grow"></span>${btn('help','circle-help','Help and backups')}</footer>
  </aside>
  <div id="resize" role="separator" tabindex="0" aria-label="Sidebar width" aria-orientation="vertical" aria-controls="sidebar"></div>
  <main><header class="mobile">${btn('drawer','menu','Toggle sidebar','','mobile')}${brand()}${add()}</header>
    <div class="center">
      ${postcard(-1)}
      <h1>What do you need to copy?</h1>
      <div class="search">${icon('search',20)}
        <input id="search" dir="auto" aria-label="Search templates" autocomplete="off" placeholder="Search your templates…">
        <kbd>${MOD==='⌘'?'⌘ K':'Ctrl K'}</kbd>
        <button data-do="clear" aria-label="Clear search" hidden>${icon('x')}</button>
      </div>
      <div class="matches"><header hidden></header><div class="quick"></div></div>
    </div>
    <div class="selectbar" role="region" aria-label="Selected templates" hidden>
      <strong id="pick-count" aria-live="polite">0 selected</strong>
      <select id="pick-target" aria-label="Collection for the selected templates"></select>
      <button class="primary" data-do="assign">${icon('folder-input')}<span>Add to collection</span></button>
      ${btn('select-mode','x','Cancel selection','','cancel')}
    </div>
  </main>`;
}
function emptyState() {
  if (library.error) return `<div class="empty" role="alert">${icon('cloud-off',32)}<p>${esc(library.error)}</p>${btn('help','hard-drive','Local library','','standard',true)}</div>`;
  if (activeGroup() && !searching()) return `<div class="empty start">
    ${icon(activeGroup().icon,30)}<h3>No templates here yet</h3>
    <p>Create a template here or edit an existing one to move it into this collection.</p>
    ${btn('edit','plus','New template','','primary',true)}</div>`;
  if (!library.items.length) return `<div class="empty start">
    ${icon('layers',32)}<h3>Start your library</h3>
    <p>Create a template or import a Paste Been backup.</p>
    <div>${btn('edit','plus','New template','','primary',true)}${btn('import','upload','Import backup','','standard',true)}</div></div>`;
  const message=searching()?'No matching templates':filter==='Starred'?'No starred templates yet':filter==='Recent'?'Nothing copied yet':'No templates here yet';
  return `<div class="empty">${icon('inbox',28)}<h3>${message}</h3>${btn('filter','arrow-left','All templates','All','standard',true)}</div>`;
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
      <span class="tick">${icon(on?'square-check':'square',20)}</span>${badge(t)}<span class="title" dir="auto">${label}</span>${category(t)}</button></div>`;
  }
  return `<div class="result" data-id="${t.id}">
    ${grip}<button class="preview" data-do="preview" data-arg="${t.id}" title="${label}">${badge(t)}<span class="title" dir="auto">${label}</span>${category(t)}</button>${copy(t)}</div>`;
}
const manualOrder=()=>filter==='All' && !searching() && !picking;
function resultsHeader(list) {
  if(library.error || (!library.items.length && !activeGroup())) return '';
  const ordered=manualOrder();
  const home=list.some(t=>t.uses)?'Frequently used':'Your templates';
  const heading=searching()?'Search results':filter==='All'?'All templates':filter==='Frequent'?home:esc(activeGroup()?.name || filter);
  let action=ordered?btn('divider','plus','Divider','','',true):`<button data-do="filter" data-arg="All">View all ${icon('arrow-right',15)}</button>`;
  if(picking) {
    const all=list.length && list.every(t=>picked.has(t.id));
    action=`<button data-do="pick-all">${icon(all?'square':'square-check',15)}${all?'Clear selection':'Select all'}</button>`;
  } else if(list.length) {
    action=`<button data-do="select-mode" title="Select templates to add to a collection">${icon('list-checks',15)}Select</button>`+action;
  }
  return `<h3>${heading}</h3><span class="actions">${action}</span>`;
}
function libraryPanel() {
  const download=library.error
    ? (library.raw!=null?btn('raw','download','Download original data','','standard',true):'')
    : btn('export','download','Export backup','','standard',true)+btn('import','upload','Import backup','','standard',true);
  return `<header><strong>Local library</strong>${btn('close','x','Close')}</header>
    <p>${library.error?esc(library.error):'Templates are saved in this browser on this device. Export a JSON backup to move them. Import adds to your library and keeps every existing template.'}</p>
    <div class="backups">${download}${library.backup!=null?btn('backup','history','Download original snapshot','','standard',true):''}</div>
    ${library.collectionError?`<p role="alert">${esc(library.collectionError)}</p>
    <div class="backups">${btn('raw-collections','download','Download collection data','','standard',true)}${btn('reset-collections','history','Rebuild collections','','standard',true)}</div>`:''}
    <div id="install-info"></div>
    <h3>Shortcuts</h3>
    <p>Press <kbd>Ctrl K</kbd> to search, <kbd>↑</kbd> or <kbd>↓</kbd> to choose a result and <kbd>Enter</kbd> to copy. Click a title to read, star or edit it.</p>
    <p>Choose <strong>Select</strong> above a list to tick several templates, then add them all to a collection at once. Shift-click selects a range.</p>
    <p>In All templates, drag a handle or use <kbd>Alt ↑</kbd> and <kbd>Alt ↓</kbd> to move templates and dividers.</p>
    <p>Use Markdown for formatting. Insert <code>{date}</code> or <code>{time}</code> for live values. Save with <kbd>Ctrl Enter</kbd>.</p>`;
}
