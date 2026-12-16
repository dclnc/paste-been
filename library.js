// Keep the original array readable by older versions of Paste Been. Row IDs
// belong to the current page only. Two identical templates are distinct rows.
const LIBRARY_KEY = 'paste-been:v1';
const BACKUP_KEY = 'paste-been:before-sunrise';
const collections = ['Email', 'Meetings', 'Development', 'Personal'];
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
    if (collections.includes(entry.collection)) item.collection = entry.collection;
    if (entry.star === true) item.star = true;
    for (const key of ['uses','last']) {
      if (Number.isSafeInteger(entry[key]) && entry[key] > 0) item[key] = entry[key];
    }
    return item;
  });
}

function parseBackup(text) {
  const value = JSON.parse(text.replace(/^\uFEFF/, ''));
  if (Array.isArray(value)) return readItems(value);
  if (!value || (value.app != null && value.app !== 'paste-been') || value.version > 5) {
    throw new Error('Unsupported backup format.');
  }
  return readItems(value.templates);
}

function openLibrary(getStorage) {
  let storage, raw, backup, error = '', items = [], serial = 0;
  const identify = item => ({...item, id: ++serial});
  const records = rows => rows.map(({id, ...item}) => item);
  try {
    storage = getStorage();
    raw = storage.getItem(LIBRARY_KEY);
    backup = storage.getItem(BACKUP_KEY);
    if (raw !== null) items = readItems(JSON.parse(raw)).map(identify);
  } catch {
    error = typeof raw === 'string'
      ? 'The saved library could not be read. Download the original data before trying to repair it. Nothing was overwritten.'
      : 'Browser storage is unavailable. Allow site storage and reload to access your library.';
  }

  // Publish the next state only after both writes succeed. A full disk, a
  // blocked storage API or a newer edit in another tab must not lose a draft.
  function commit(next) {
    if (error) throw new Error(error);
    if (storage.getItem(LIBRARY_KEY) !== raw) {
      throw new Error('Your library changed in another tab. Keep a copy of any unsaved edits, then reload.');
    }
    if (raw !== null && backup === null) {
      storage.setItem(BACKUP_KEY, raw);
      backup = raw;
    }
    const encoded = JSON.stringify(records(next));
    storage.setItem(LIBRARY_KEY, encoded);
    raw = encoded;
    items = next;
  }

  return {
    get items() { return items; },
    get error() { return error; },
    get raw() { return raw; },
    get backup() { return backup; },
    exportJSON() {
      return JSON.stringify({app: 'paste-been', version: 5, templates: records(items)}, null, 2);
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
