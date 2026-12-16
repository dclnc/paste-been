const groupIcons=['mail','calendar-days','code-xml','user'];
const paperTones=['#b54424','#486976','#526644','#986327'];
const join=(list,fn)=>list.map(fn).join('');
const icon=(name,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${icons[name]}</svg>`;
function btn(action,symbol,label,arg='',cls='',show=false) {
  return `<button class="${cls}" data-do="${action}" data-arg="${arg}" title="${esc(label)}" aria-label="${esc(label)}">${symbol?icon(symbol):''}${show?esc(label):''}</button>`;
}
const brand=()=>`<a class="brand" href="index.html" data-do="filter" data-arg="Frequent" title="Home"><img class="logo" alt="" src="icon.svg">Paste Been</a>`;
const add=()=>`<button class="primary new" data-do="edit" aria-label="New template">${icon('plus')}<span>New template</span></button>`;
const star=t=>btn('star','star',t.star?'Unstar':'Star',t.id,t.star?'lit':'');
const copy=(t,show=false)=>btn('copy','copy','Copy',t.id,show?'primary':'copy',show);
function labelFor(t) {
  if(t.title.trim()) return t.title.trim();
  for(const line of t.text.split('\n')) {
    const first=plainLine(line.slice(0,500));
    if(first) return first.slice(0,80);
  }
  return 'Untitled';
}
function badge(t) {
  const group=collections.indexOf(t.collection);
  const tone=Object.hasOwn(colours,t.color)?colours[t.color]:paperTones[group] || paperTones[0];
  return `<span class="badge" style="--tone:${tone}">${icon(groupIcons[group] || 'file-text',19)}</span>`;
}
const category=t=>`<span class="category">${esc(t.collection || '')}</span>`;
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
function shell() {
  return `<button class="scrim" aria-label="Close sidebar" data-do="drawer" tabindex="-1"></button>
  <aside id="sidebar">
    <header>${brand()}${btn('drawer','x','Close sidebar','','mobile')}</header>
    ${add()}
    <nav aria-label="Library">${tab('Frequent','layers','Home')}${tab('All','library','All templates',0)}${tab('Starred','star')}${tab('Recent','history')}</nav>
    <h4>Collections</h4>
    <nav aria-label="Collections">${join(collections,(g,i)=>tab(g,groupIcons[i],g,0))}</nav>
    <footer>${btn('help','hard-drive','Local library','','',true)}<span class="grow"></span>${btn('help','circle-help','Help and backups')}</footer>
  </aside>
  <div id="resize" role="separator" tabindex="0" aria-label="Sidebar width" aria-orientation="vertical" aria-controls="sidebar"></div>
  <main><header class="mobile">${btn('drawer','menu','Toggle sidebar','','mobile')}${brand()}${add()}</header>
    <div class="center">
      ${postcard(-1)}
      <h1>What do you need to copy?</h1>
      <div class="search">${icon('search',20)}
        <input id="search" aria-label="Search templates" autocomplete="off" placeholder="Search your templates…">
        <kbd>${MOD==='⌘'?'⌘ K':'Ctrl K'}</kbd>
        <button data-do="clear" aria-label="Clear search" hidden>${icon('x')}</button>
      </div>
      <div class="matches"></div>
    </div>
  </main>`;
}
function emptyState() {
  if (library.error) return `<div class="empty" role="alert">${icon('cloud-off',32)}<p>${esc(library.error)}</p>${btn('help','hard-drive','Local library','','standard',true)}</div>`;
  if (!library.items.length) return `<div class="empty start">
    ${icon('layers',32)}<h3>Start your library</h3>
    <p>Create a template or import a Paste Been backup.</p>
    <div>${btn('edit','plus','New template','','primary',true)}${btn('import','upload','Import backup','','standard',true)}</div></div>`;
  const message=query?'No matching templates':filter==='Starred'?'No starred templates yet':filter==='Recent'?'Nothing copied yet':'No templates here yet';
  return `<div class="empty">${icon('inbox',28)}<h3>${message}</h3>${btn('filter','arrow-left','All templates','All','standard',true)}</div>`;
}
function result(t,ordered) {
  const grip=ordered?btn('move','grip-vertical','Drag to reorder or use Alt + ↑ / ↓',t.id,'grip'):'';
  if(t.divider) return `<div class="divider" data-id="${t.id}">${grip}<hr>${btn('remove-rule','x','Remove divider',t.id)}</div>`;
  const label=esc(labelFor(t));
  return `<div class="result ${t.id===current?'chosen':''}" data-id="${t.id}">
    ${grip}<button class="preview" data-do="preview" data-arg="${t.id}" title="${label}">${badge(t)}<span class="title">${label}</span>${category(t)}</button>${copy(t)}</div>`;
}
function focusResults(list) {
  if(library.error || !library.items.length) return `<div class="quick">${emptyState()}</div>`;
  const ordered=filter==='All' && !query;
  const home=list.some(t=>t.uses)?'Frequently used':'Your templates';
  const heading=query?'Search results':filter==='All'?'All templates':filter==='Frequent'?home:filter;
  const action=ordered?btn('divider','plus','Divider','','',true):`<button data-do="filter" data-arg="All">View all ${icon('arrow-right',15)}</button>`;
  const rows=ordered?library.items:list;
  return `<header><h3>${heading}</h3>${action}</header>
    <div class="quick">${join(rows,t=>result(t,ordered))||emptyState()}</div>`;
}
function libraryPanel() {
  const download=library.error
    ? (library.raw!=null?btn('raw','download','Download original data','','standard',true):'')
    : btn('export','download','Export backup','','standard',true)+btn('import','upload','Import backup','','standard',true);
  return `<header><strong>Local library</strong>${btn('close','x','Close')}</header>
    <p>${library.error?esc(library.error):'Templates are saved in this browser on this device. Export a JSON backup to move them. Import adds to your library and keeps every existing template.'}</p>
    <div class="backups">${download}${library.backup!=null?btn('backup','history','Download original snapshot','','standard',true):''}</div>
    <h3>Shortcuts</h3>
    <p>Press <kbd>Ctrl K</kbd> to search, <kbd>↑</kbd> or <kbd>↓</kbd> to choose a result and <kbd>Enter</kbd> to copy. Click a title to read, star or edit it.</p>
    <p>In All templates, drag a handle or use <kbd>Alt ↑</kbd> and <kbd>Alt ↓</kbd> to move templates and dividers.</p>
    <p>Use Markdown for formatting. Insert <code>{date}</code> or <code>{time}</code> for live values. Save with <kbd>Ctrl Enter</kbd>.</p>`;
}
