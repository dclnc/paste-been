const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../library.js'),'utf8');
const {openLibrary,parseBackup,LIBRARY_KEY:key,BACKUP_KEY:backup,COLLECTION_KEY:catalog}=
  vm.runInThisContext('(()=>{'+source+'\nreturn {openLibrary,parseBackup,LIBRARY_KEY,BACKUP_KEY,COLLECTION_KEY};})()');

function mock(raw) {
  const files=new Map();
  if(raw!=null) files.set(key,raw);
  return {
    getItem(k){return files.get(k)??null;},
    removeItem(k){files.delete(k);},
    setItem(k,v){
      if(this.full===k) throw new Error('quota');
      files.set(k,v);
    }
  };
}
const old=['  legacy\r\ntext  ',{title:'',text:'<name> **Hi** {date}'},{divider:true},
  {title:'name',text:'',color:'red'},'duplicate','duplicate','', {divider:true}];
const before=JSON.stringify(old,null,2);
test('loading and exporting old strings, objects and dividers never writes',()=>{
  const store=mock(before);
  const lib=openLibrary(()=>store);
  assert.equal(lib.error,'');
  assert.equal(lib.items.length,old.length);
  assert.deepEqual(parseBackup(lib.exportJSON()).templates,parseBackup(before).templates);
  assert.equal(store.getItem(key),before);
  assert.equal(store.getItem(backup),null);
});
test('first successful change preserves an exact snapshot and every other row',()=>{
  const store=mock(before);
  const lib=openLibrary(()=>store);
  lib.update(lib.items[4],{star:true});
  lib.update(lib.items[0],{collection:'Email',uses:2,last:100});
  const reopened=openLibrary(()=>store);
  assert.equal(reopened.items[0].text,old[0]);
  assert.equal(reopened.items[4].star,true);
  assert.equal(reopened.items[5].star,undefined);
  assert.equal(reopened.items[0].collection,'Email');
  assert.equal(reopened.items[0].uses,2);
  assert.equal(reopened.items[0].last,100);
  assert.equal(reopened.backup,before);
  assert.deepEqual(parseBackup(reopened.exportJSON()).templates.slice(1,4),parseBackup(before).templates.slice(1,4));
});
test('versioned backups and bare arrays append without collisions or deduplication',()=>{
  const store=mock(before);
  const lib=openLibrary(()=>store);
  for(const version of [1,2,3,4,5]) {
    lib.importBackup(parseBackup(JSON.stringify({app:'paste-been',version,templates:old})));
  }
  const count=old.length*6;
  assert.equal(lib.items.length,count);
  assert.equal(new Set(lib.items.map(i=>i.id)).size,count);
  assert.equal(store.getItem(backup),before);
});
test('malformed, foreign or newer backups are rejected as a whole',()=>{
  for(const raw of ['not-json','{}','["x",null]','[42]','[{"text":false}]','[{}]',
    '{"app":"foreign","templates":[]}','{"version":6,"templates":[]}']) {
    assert.throws(()=>parseBackup(raw));
  }
});
test('unreadable storage stays intact and available to download',()=>{
  for(const raw of ['{broken','["hi",null]','{}','null','[false]']) {
    const store=mock(raw);
    const lib=openLibrary(()=>store);
    assert.ok(lib.error);
    assert.throws(()=>lib.append([{title:'new',text:'x'}]));
    assert.equal(store.getItem(key),raw);
    assert.equal(lib.raw,raw);
  }
  assert.ok(openLibrary(()=>{throw new Error('blocked');}).error);
});
test('failed snapshot or save leaves memory and disk unchanged',()=>{
  for(const full of [backup,key]) {
    const store=mock(before);
    store.full=full;
    const lib=openLibrary(()=>store);
    assert.throws(()=>lib.remove(lib.items[0]),/quota/);
    assert.equal(lib.items.length,old.length);
    assert.equal(store.getItem(key),before);
  }
});
test('a stale tab cannot overwrite another tab’s saved templates',()=>{
  const store=mock(before);
  const first=openLibrary(()=>store), stale=openLibrary(()=>store);
  first.append([{text:'another tab',color:'green',title:''}]);
  assert.throws(()=>stale.move(0,1),/another tab/);
  assert.equal(JSON.parse(store.getItem(key)).at(-1).text,'another tab');
});

test('reloading picks up another tab’s changes and keeps IDs of unchanged rows',()=>{
  const store=mock(before);
  const first=openLibrary(()=>store), other=openLibrary(()=>store);
  const ids=first.items.map(row=>row.id);
  other.update(other.items[1],{uses:2,star:true});
  other.update(other.items[3],{text:'changed'});
  other.append([{title:'',text:'new',color:''}]);
  first.reload();
  assert.equal(first.items.length,old.length+1);
  assert.deepEqual(first.items.slice(0,3).map(row=>row.id),ids.slice(0,3));
  assert.equal(first.items[1].uses,2);
  assert.notEqual(first.items[3].id,ids[3]);
  assert.equal(new Set(first.items.map(row=>row.id)).size,first.items.length);
  first.move(0,1);
  assert.equal(JSON.parse(store.getItem(key)).at(-1).text,'new');
  store.setItem(key,'[broken');
  first.reload();
  assert.match(first.error,/could not be read/);
  assert.deepEqual(first.items,[]);
});

test('damaged collection settings keep templates usable and stay stored until rebuilt',()=>{
  const store=mock(JSON.stringify([{title:'a',text:'1',collection:'Email'},{title:'b',text:'2',collection:'Custom'}]));
  store.setItem(catalog,'{bad');
  const lib=openLibrary(()=>store);
  assert.equal(lib.error,'');
  assert.match(lib.collectionError,/could not be read/);
  assert.deepEqual(lib.collections.map(g=>g.name),['Email','Custom']);
  lib.append([{title:'c',text:'3',color:''}]);
  assert.equal(store.getItem(catalog),'{bad');
  assert.throws(()=>lib.saveCollection(null,{name:'New',icon:'folder',theme:0}),/could not be read/);
  assert.equal(lib.collectionRaw,'{bad');
  lib.resetCollections();
  assert.equal(lib.collectionError,'');
  assert.deepEqual(JSON.parse(store.getItem(catalog)).map(g=>g.name),['Email','Custom']);
  assert.equal(JSON.parse(store.getItem(key)).length,3);
});

test('renaming and deleting a preset keeps every template, divider, colour and usage statistic',()=>{
  const item={title:'hello',text:'**world**',color:'blue',star:true,last:230,uses:7};
  const initial=JSON.stringify([{...item,collection:'Email'},{divider:true},{...item,collection:'Email'}]);
  const store=mock(initial);
  const lib=openLibrary(()=>store);
  const renamed=lib.saveCollection(lib.collections[0],{name:'  Receipts ',icon:'folder',theme:2});
  assert.deepEqual(lib.collections[0],{name:'Receipts',icon:'folder',theme:2});
  assert.equal(openLibrary(()=>store).items[2].collection,'Receipts');
  assert.throws(()=>lib.saveCollection(null,{...renamed,name:'receipts'}),/already exists/);
  lib.deleteCollection(renamed);
  assert.deepEqual(JSON.parse(store.getItem(key)),[item,{divider:true},item]);
  assert.equal(store.getItem(backup),initial);
  assert.equal(openLibrary(()=>store).collections.length,3);
});
test('v6 backups restore custom styles and empty collections, or merge into an existing library',()=>{
  const store=mock(before);
  const lib=openLibrary(()=>store);
  for(const group of lib.collections) lib.deleteCollection(group);
  assert.equal(openLibrary(()=>store).collections.length,0);
  lib.saveCollection(null,{name:'All',icon:'user',theme:1});
  lib.saveCollection(null,{name:'Empty',icon:'plane',theme:3});
  lib.update(lib.items[0],{collection:'All'});
  const exported=lib.exportJSON();
  const fresh=mock(null);
  openLibrary(()=>fresh).importBackup(parseBackup(exported));
  assert.equal(openLibrary(()=>fresh).exportJSON(),exported);
  const other=openLibrary(()=>mock(before));
  other.saveCollection(null,{name:'ALL',icon:'folder',theme:0});
  other.importBackup(parseBackup(exported));
  assert.equal(other.collections.length,6);
  assert.equal(other.items[old.length].collection,'ALL');
  assert.equal(other.collections[4].icon,'folder');
});
test('failed two-key edits roll back and stale tabs cannot erase collection changes',()=>{
  const store=mock(JSON.stringify([{text:'test',collection:'Meetings'}]));
  const lib=openLibrary(()=>store), other=openLibrary(()=>store);
  store.full=key;
  assert.throws(()=>lib.deleteCollection(lib.collections[1]),/quota/);
  assert.equal(store.getItem(catalog),null);
  assert.equal(lib.items[0].collection,'Meetings');
  store.full=null;
  lib.saveCollection(null,{name:'New',icon:'plane',theme:2});
  assert.throws(()=>other.deleteCollection(other.collections[0]),/another tab/);
});
test('assigning many templates files them in one write and skips dividers',()=>{
  const store=mock(before);
  const lib=openLibrary(()=>store);
  const rows=[lib.items[0],lib.items[2],lib.items[4],lib.items[5]];
  let writes=0;
  const set=store.setItem;
  store.setItem=function(k,v){if(k===key) writes++; return set.call(this,k,v);};
  assert.equal(lib.assign(rows,'Email'),3);
  assert.equal(writes,1);
  assert.deepEqual(openLibrary(()=>store).items.map(t=>t.collection),
    ['Email',undefined,undefined,undefined,'Email','Email',undefined,undefined]);
  assert.equal(openLibrary(()=>store).items[0].text,old[0]);
  assert.equal(lib.assign([lib.items[0]],'Email'),0);
  assert.equal(lib.assign([lib.items[0],lib.items[4]],''),2);
  assert.equal(Object.hasOwn(lib.items[0],'collection'),false);
  assert.throws(()=>lib.assign([lib.items[5]],'Missing'),/not found/);
  const stale=lib.items[5];
  lib.update(stale,{star:true});
  assert.throws(()=>lib.assign([stale],'Email'),/select them again/);
});
test('saved rows are encoded exactly as before, and a reload keeps unchanged row objects',()=>{
  const store=mock(before);
  const lib=openLibrary(()=>store), other=openLibrary(()=>store);
  lib.update(lib.items[1],{star:true,note:undefined});
  lib.move(0,3);
  lib.update(lib.items[2],{star:false});
  assert.equal(store.getItem(key),JSON.stringify(lib.items.map(({id,...item})=>item)));
  other.reload();
  const rows=other.items;
  other.reload();
  assert.equal(other.items,rows);
  lib.update(lib.items[4],{uses:1});
  other.reload();
  assert.equal(other.items[3],rows[3]);
  assert.notEqual(other.items[4],rows[4]);
  assert.equal(other.items[4].id,rows[4].id);
  assert.equal(other.backup,before);
});
