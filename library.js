// Keep the original array readable by older versions of Paste Been. Row IDs
// belong to the current page only. Two identical templates are distinct rows.
const LIBRARY_KEY = 'paste-been:v1';
const BACKUP_KEY = 'paste-been:before-sunrise';
const COLLECTION_KEY = 'paste-been:collections:v1';
const defaultCollections = [
  {name:'Email', icon:'mail', theme:0},
  {name:'Meetings', icon:'calendar-days', theme:1},
  {name:'Development', icon:'code-xml', theme:2},
  {name:'Personal', icon:'user', theme:3}
];
const collectionIcons = {
  folder:'Folder', mail:'Email', 'calendar-days':'Calendar', 'code-xml':'Code',
  user:'Person', 'message-circle':'Chat', 'notebook-text':'Notes', plane:'Travel',
  terminal:'Terminal', send:'Send', palette:'Art', 'file-text':'Document'
};
const collectionKey = name => name.normalize('NFC').toLowerCase();
function validateName(value) {
  const name=typeof value==='string' ? value.trim() : '';
  if(!name || name.length>60 || /[\u0000-\u001f]/.test(name)) throw new Error('Enter a collection name of 1 to 60 characters.');
  return name;
}
function readCollections(entries) {
  if(!Array.isArray(entries)) throw new Error('Expected a collection list.');
  const seen=new Set();
  return entries.map(entry=>{
    const name=validateName(entry?.name), key=collectionKey(name);
    if(seen.has(key)) throw new Error('A collection with that name already exists.');
    seen.add(key);
    if(!Object.hasOwn(collectionIcons,entry.icon) || ![0,1,2,3].includes(entry.theme)) {
      throw new Error('Invalid collection appearance.');
    }
    return {name,icon:entry.icon,theme:entry.theme};
  });
}

// Older backups contain only names on the templates. Recover their collections,
// and keep local names and styles when merging a backup into an existing library.
function mergeCollections(base, incoming, templates) {
  const groups=new Map(base.map(group=>[collectionKey(group.name),group]));
  // Many templates share a few names, so normalise each distinct name once.
  const resolved=new Map();
  for(const group of incoming) {
    const key=collectionKey(group.name);
    if(!groups.has(key)) groups.set(key,group);
  }
  for(const item of templates) {
    if(!item.collection) continue;
    let name=resolved.get(item.collection);
    if(!name) {
      const key=collectionKey(item.collection);
      if(!groups.has(key)) {
        const preset=defaultCollections.find(g=>collectionKey(g.name)===key);
        groups.set(key,preset || {name:item.collection,icon:'folder',theme:0});
      }
      name=groups.get(key).name;
      resolved.set(item.collection,name);
    }
    item.collection=name;
  }
  return [...groups.values()];
}
const colours = {
  red: '#af382e', orange: '#b34e17', yellow: '#916211', green: '#46713c',
  teal: '#217570', blue: '#36639b', purple: '#734694', pink: '#a23866', grey: '#615f60'
};

function readItems(value) {
  if (!Array.isArray(value)) throw new Error('Expected a template list.');
  return value.map(entry => {
    if (typeof entry === 'string') return {title: '', text: entry, color: ''};
    if (entry && !Array.isArray(entry) && entry.divider === true) return {divider: true};
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
        !['title','text','color'].some(key => Object.hasOwn(entry,key)) ||
        ['title','text','color'].some(key => entry[key] != null && typeof entry[key] !== 'string')) {
      throw new Error('Unrecognised template. No entries were replaced.');
    }
    const item = {title: entry.title ?? '', text: entry.text ?? '', color: entry.color ?? ''};
    if (entry.collection) item.collection = validateName(entry.collection);
    if (entry.star === true) item.star = true;
    for (const key of ['uses','last']) {
      if (Number.isSafeInteger(entry[key]) && entry[key] > 0) item[key] = entry[key];
    }
    return item;
  });
}

function parseBackup(text) {
  const value = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (Array.isArray(value)) return {templates:readItems(value)};
  if (!value || (value.app != null && value.app !== 'paste-been') || value.version > 6) {
    throw new Error('Unsupported backup format.');
  }
  return {templates:readItems(value.templates), collections:value.version===6?readCollections(value.collections):undefined};
}

function openLibrary(getStorage) {
  let storage, raw, backup, error = '', items = [], serial = 0;
  let collectionRaw, groups=[], collectionError='';
  const identify = item => ({...item, id: ++serial});
  const records = rows => rows.map(({id, ...item}) => item);
  // Rows are replaced rather than changed, so each one is encoded only once.
  // Joining them gives exactly what JSON.stringify(records(rows)) would.
  const encodedRows = new WeakMap();
  function encodeRow(row) {
    let text = encodedRows.get(row);
    if (text === undefined) {
      const {id, ...item} = row;
      encodedRows.set(row, text = JSON.stringify(item));
    }
    return text;
  }
  const encode = rows => '[' + rows.map(encodeRow).join(',') + ']';
  // A row keeps its ID across a reload while its title and text are unchanged
  // at the same position, so open previews and selections stay attached.
  const same = (a, b) => a && b && !a.divider === !b.divider && a.title === b.title && a.text === b.text;
  // Keep the row object itself when nothing changed, so work cached for it is reused.
  const unchanged = (a, b) => ['color','collection','star','uses','last'].every(key => (a[key] || '') === (b[key] || ''));
  const keep = (item, old) => !same(item, old) ? identify(item) : unchanged(item, old) ? old : {...item, id: old.id};
  // The snapshot can be as large as the library. Read it only when needed.
  function readBackup() {
    if (backup === undefined) backup = storage.getItem(BACKUP_KEY);
    return backup;
  }
  function load(previous = []) {
    const loaded = raw;
    raw = backup = undefined;
    try {
      storage = getStorage();
      const nextRaw = storage.getItem(LIBRARY_KEY);
      raw = nextRaw;
      // One save can announce itself once per key. Parse the library only once.
      if (loaded !== undefined && !error && loaded === nextRaw && storage.getItem(COLLECTION_KEY) === collectionRaw) return;
      const rows = nextRaw === null ? [] : readItems(JSON.parse(nextRaw));
      const nextCollectionRaw = storage.getItem(COLLECTION_KEY);
      // Damaged collection settings must not hide the templates. Rebuild the
      // list from template names and leave the stored value untouched.
      let base = defaultCollections, problem = '';
      if (nextCollectionRaw !== null) {
        try { base = readCollections(JSON.parse(nextCollectionRaw)); }
        catch {
          base = [];
          problem = 'Collection settings could not be read, so collections are rebuilt from your templates. Download the collection data, then rebuild to edit collections again.';
        }
      }
      const nextGroups = mergeCollections(base,[],rows);
      items = rows.map((item, i) => keep(item, previous[i]));
      collectionRaw = nextCollectionRaw;
      groups = nextGroups;
      collectionError = problem;
      error = '';
    } catch {
      items = [];
      groups = [];
      collectionError = '';
      error = typeof raw === 'string'
        ? 'The saved library could not be read. Download the original data before trying to repair it. Nothing was overwritten.'
        : 'Browser storage is unavailable. Allow site storage and reload to access your library.';
    }
  }
  load();

  // Publish the next state only after both writes succeed. A full disk, a
  // blocked storage API or a newer edit in another tab must not lose a draft.
  function commit(next, nextGroups=groups) {
    if (error) throw new Error(error);
    if (collectionError && nextGroups !== groups) throw new Error(collectionError);
    if (storage.getItem(LIBRARY_KEY) !== raw || storage.getItem(COLLECTION_KEY)!==collectionRaw) {
      throw new Error('Your library changed in another tab. Keep a copy of any unsaved edits, then reload.');
    }
    if (next!==items && raw !== null && readBackup() === null) {
      storage.setItem(BACKUP_KEY, raw);
      backup = raw;
    }
    const encoded = next===items ? raw : encode(next);
    const catalog = nextGroups===groups ? collectionRaw : JSON.stringify(nextGroups);
    // Save collection metadata first. If the template write fails, undo the
    // metadata change. Never remove a template when removing a collection.
    if(catalog!==collectionRaw) storage.setItem(COLLECTION_KEY,catalog);
    try {
      if(encoded!==raw) storage.setItem(LIBRARY_KEY,encoded);
    } catch(err) {
      if(catalog!==collectionRaw) {
        if(collectionRaw===null) storage.removeItem(COLLECTION_KEY);
        else storage.setItem(COLLECTION_KEY,collectionRaw);
      }
      throw err;
    }
    groups=nextGroups;
    collectionRaw=catalog;
    raw = encoded;
    items = next;
  }

  return {
    get items() { return items; },
    get collections() { return groups; },
    get error() { return error; },
    get raw() { return raw; },
    get backup() {
      try { return readBackup(); } catch { return null; }
    },
    get collectionError() { return collectionError; },
    get collectionRaw() { return collectionRaw; },
    // Replace damaged collection settings with the list rebuilt from templates.
    resetCollections() {
      const problem = collectionError;
      collectionError = '';
      try { commit(items, groups.slice()); }
      catch (err) { collectionError = problem; throw err; }
    },
    // Pick up changes saved by another tab or window.
    reload() { load(items); },
    exportJSON() {
      return JSON.stringify({app: 'paste-been', version: 6, collections:groups, templates: records(items)}, null, 2);
    },
    importBackup({templates,collections}) {
      const rows=templates.map(identify);
      const fresh=!items.length && collectionRaw===null && collections;
      const catalog=mergeCollections(fresh?[]:groups,collections||[],rows);
      commit(items.concat(rows),catalog);
      return rows[0];
    },
    saveCollection(previous,values) {
      if(previous && !groups.includes(previous)) throw new Error('Reopen the collection before editing.');
      const catalog=readCollections(previous?groups.map(g=>g===previous?values:g):groups.concat(values));
      const saved=catalog[previous?groups.indexOf(previous):catalog.length-1];
      const rename=previous && previous.name!==saved.name;
      const next=rename?items.map(t=>t.collection===previous.name?{...t,collection:saved.name}:t):items;
      commit(next,catalog);
      return saved;
    },
    deleteCollection(group) {
      if(!groups.includes(group)) throw new Error('Collection not found.');
      const next=items.map(t=>{
        if(t.collection!==group.name) return t;
        const {collection,...unfiled}=t;
        return unfiled;
      });
      commit(next,groups.filter(g=>g!==group));
    },
    // File many templates at once. An empty name leaves them unfiled.
    // Returns how many templates changed collection.
    assign(rows,name) {
      if(name && !groups.some(g=>g.name===name)) throw new Error('Collection not found. Choose another collection.');
      const chosen=new Set(rows), present=new Set(items);
      if(rows.some(row=>!present.has(row))) throw new Error('The templates changed. Please select them again.');
      let moved=0;
      const next=items.map(t=>{
        if(!chosen.has(t) || t.divider || (t.collection||'')===name) return t;
        moved++;
        if(name) return {...t,collection:name};
        const {collection,...unfiled}=t;
        return unfiled;
      });
      if(moved) commit(next);
      return moved;
    },
    append(entries) {
      const rows = entries.map(identify);
      commit(items.concat(rows));
      return rows[0];
    },
    update(row, changes) {
      if (!items.includes(row)) throw new Error('The template changed. Please reopen it.');
      commit(items.map(item => item === row ? {...item, ...changes} : item));
    },
    remove(row) { commit(items.filter(item => item !== row)); },
    move(from, to) {
      if (from === to || !items[from] || !items[to]) return;
      const next = items.slice();
      next.splice(to, 0, ...next.splice(from, 1));
      commit(next);
    }
  };
}
