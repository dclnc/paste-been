const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../library.js'),'utf8');
const {openLibrary,parseBackup,LIBRARY_KEY:key,BACKUP_KEY:backup}=
  vm.runInThisContext('(()=>{'+source+'\nreturn {openLibrary,parseBackup,LIBRARY_KEY,BACKUP_KEY};})()');

function mock(raw) {
  const files=new Map();
  if(raw!=null) files.set(key,raw);
  return {
    getItem(k){return files.get(k)??null;},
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
  assert.deepEqual(parseBackup(lib.exportJSON()),parseBackup(before));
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
  assert.deepEqual(parseBackup(reopened.exportJSON()).slice(1,4),parseBackup(before).slice(1,4));
});
test('versioned backups and bare arrays append without collisions or deduplication',()=>{
  const store=mock(before);
  const lib=openLibrary(()=>store);
  for(const version of [1,2,3,4,5]) {
    lib.append(parseBackup(JSON.stringify({app:'paste-been',version,templates:old})));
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
