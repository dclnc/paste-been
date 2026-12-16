const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const fileURL=pathToFileURL(path.join(root,'index.html')).href;
const key='paste-been:v1';
const backup='paste-been:before-sunrise';
const load=(page,name=key)=>page.evaluate(name=>localStorage.getItem(name),name);
let browser;
before(async()=>{browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'});});
after(async()=>{await browser?.close();});
async function newPage(t,options={}) {
  const p=await browser.newPage({colorScheme:'dark',reducedMotion:'reduce',...options});
  const errors=[];
  p.setDefaultTimeout(4000);
  p.on('pageerror',e=>errors.push(e.message));
  t.after(async()=>{await p.close();assert.deepEqual(errors,[]);});
  await p.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async text=>window.copied=text,
      write:async ([item])=>{
        window.copied=await (await item.getType('text/plain')).text();
        window.rich=await (await item.getType('text/html')).text();
      }
    }});
  });
  return p;
}
async function download(p,selector) {
  const ready=p.waitForEvent('download');
  await p.click(selector);
  return fs.readFileSync(await (await ready).path(),'utf8');
}
test('upgrade through the previous UI on the same origin, preserve order and export a recovery copy',async t=>{
  const p=await newPage(t);
  const url='http://localhost/paste-been/index.html';
  const previous=execFileSync('git',['show','674ef9f:index.html'],{cwd:root,encoding:'utf8'});
  let old=true;
  // Serve both releases at one address in a fresh browser. No request leaves the test.
  await p.route('**/*',route=>{
    const target=route.request().url();
    if(old && target===url) return route.fulfill({contentType:'text/html',body:previous});
    if(!old && target.startsWith('http://localhost/paste-been/')) {
      return route.fulfill({path:path.join(root,target.slice('http://localhost/paste-been/'.length))});
    }
    return route.abort();
  });
  await p.goto(url);
  await p.fill('.box .title','Welcome');
  await p.fill('.box textarea','Hi <name> 👋\n**Important** {date:YYYY}');
  await p.click('.box .color');
  await p.click('#palette [value="purple"]');
  await p.click('#addRule');
  await p.click('#add');
  await p.locator('.box textarea').last().fill('Untitled message');
  await p.click('#add');
  await p.locator('.box textarea').last().fill('Untitled message');
  const original=await load(p);
  const exported=JSON.parse(await download(p,'#export'));
  assert.equal(exported.version,4);
  assert.deepEqual(exported.templates,JSON.parse(original));
  assert.equal(exported.templates[0].color,'purple');
  assert.equal(exported.templates[1].divider,true);
  old=false;
  await p.reload();
  assert.equal(await p.locator('.result').count(),3);
  assert.equal(await load(p),original);
  assert.equal(await load(p,backup),null);
  await p.click('nav [data-arg=All]');
  assert.deepEqual(await p.locator('.quick > div').evaluateAll(rows=>rows.map(row=>row.querySelector('.title')?.textContent??'divider')),
    ['Welcome','divider','Untitled message','Untitled message']);
  await p.locator('.preview').first().click();
  assert.match(await p.innerText('.prose'),/Hi <name> 👋/);
  assert.equal(await p.innerText('.prose strong'),'Important');
  assert.equal(await load(p),original);
  await p.click('#viewer [data-do=copy]');
  await p.waitForSelector('#viewer .copied');
  assert.match(await p.evaluate(()=>window.rich),/<strong>Important<\/strong> \d{4}/);
  assert.equal(await load(p,backup),original);
  await p.click('#viewer [data-do=star]');
  await p.click('#viewer [data-do=edit]');
  await p.selectOption('[name=group]','Personal');
  await p.click('#editor .primary');
  await p.reload();
  await p.click('nav [data-arg=Starred]');
  assert.equal(await p.innerText('.result .title'),'Welcome');
  await p.locator('aside [data-do=help]').first().click();
  assert.equal(await download(p,'[data-do=backup]'),original);
  const next=JSON.parse(await download(p,'[data-do=export]'));
  assert.equal(next.templates[0].collection,'Personal');
  assert.equal(next.templates[0].text,exported.templates[0].text);
  assert.equal(next.templates[0].color,'purple');
  assert.deepEqual(next.templates.slice(1),exported.templates.slice(1));
  await p.setInputFiles('#file',{name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
  await p.waitForSelector('.result:nth-child(8)');
  assert.deepEqual(JSON.parse(await load(p)),[...next.templates,...exported.templates]);
  assert.equal(await load(p,backup),original);
});
test('phone layout, empty start, new template, search, shortcuts and manual ordering',async t=>{
  const p=await newPage(t,{viewport:{width:390,height:844}});
  await p.goto(fileURL);
  assert.equal(await load(p),null);
  assert.equal(await p.locator('.result').count(),0);
  await p.click('main .new');
  await p.fill('[name=body]','My draft');
  await p.keyboard.press('Control+a');
  await p.keyboard.press('Control+b');
  await p.selectOption('[name=color]','blue');
  await p.keyboard.press('Control+Enter');
  await p.reload();
  await p.keyboard.press('Control+k');
  await p.keyboard.type('draft');
  await p.keyboard.press('Enter');
  await p.waitForFunction(()=>window.copied==='**My draft**');
  await p.keyboard.press('Escape');
  await p.click('main [data-do=drawer]');
  await p.click('nav [data-arg=All]');
  await p.click('[data-do=divider]');
  await p.keyboard.press('Alt+ArrowUp');
  assert.equal(JSON.parse(await load(p))[0].divider,true);
  await p.click('[data-do=remove-rule]');
  assert.equal(JSON.parse(await load(p))[0].color,'blue');
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),390);
  assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
  assert.match(await p.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),/light/);
});
test('motion settles, copy does not restart the scene, quick collection switches leave one print',async t=>{
  const p=await newPage(t,{reducedMotion:'no-preference'});
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify(['hello','hello'])),key);
  await p.reload();
  await p.waitForFunction(()=>document.getAnimations().some(a=>a.animationName==='daybreak'));
  const artwork=await p.locator('.landscape').elementHandle();
  await p.locator('.copy').first().click();
  assert.equal(await artwork.evaluate(el=>el.isConnected),true);
  await p.evaluate(()=>{
    for(const group of ['Meetings','Personal','Development','Frequent']) {
      document.querySelector(`nav [data-arg="${group}"]`).click();
    }
  });
  await p.waitForFunction(()=>document.getAnimations().length===0,null,{timeout:6500});
  assert.equal(await p.locator('.landscape').count(),1);
});
test('malformed library cannot be silently replaced with an empty list',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,'["partial"'),key);
  await p.reload();
  assert.match(await p.innerText('[role=alert]'),/could not be read/);
  await p.click('.empty [data-do=help]');
  assert.equal(await download(p,'[data-do=raw]'),'["partial"');
  assert.equal(await load(p),'["partial"');
});

test('failed save keeps the edited draft and the previously stored library',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,'["original"]'),key);
  await p.reload();
  await p.click('.preview');
  await p.click('#viewer [data-do=edit]');
  await p.fill('[name=body]','unsaved draft');
  await p.evaluate(()=>{ Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError');}; });
  let warning;
  p.on('dialog',async dialog=>{warning=dialog.message();await dialog.accept();});
  await p.click('#editor .primary');
  assert.match(warning,/storage is full/);
  assert.equal(await p.inputValue('[name=body]'),'unsaved draft');
  assert.equal(await load(p),'["original"]');
  assert(await p.locator('#editor').isVisible());
});
test('drag order and sidebar size persist and previewing again works after a copy',async t=>{
  const p=await newPage(t,{viewport:{width:1440,height:900}});
  await p.goto(fileURL);
  await p.evaluate(key=>{
    localStorage.setItem('paste-been:sidebar-width','312');
    localStorage.setItem(key,JSON.stringify(['first',{divider:true},'last']));
  },key);
  await p.reload();
  assert.equal((await p.locator('aside').boundingBox()).width,312);
  await p.locator('#resize').press('ArrowRight');
  await p.click('nav [data-arg=All]');
  const grips=p.locator('.grip');
  const from=await grips.first().boundingBox(),to=await grips.last().boundingBox();
  await p.mouse.move(from.x+8,from.y+9);
  await p.mouse.down();
  await p.mouse.move(to.x+8,to.y+8,{steps:10});
  await p.waitForSelector('.result.target');
  await p.mouse.up();
  await p.reload();
  assert.equal((await p.locator('aside').boundingBox()).width,322);
  const saved=JSON.parse(await load(p));
  assert.equal(saved[0].divider,true);
  assert.equal(saved[1].text,'last');
  assert.equal(saved[2].text,'first');
  for(const title of ['first','last']) {
    await p.getByTitle(title,{exact:true}).click();
    await p.click('#viewer [data-do=copy]');
    await p.waitForSelector('#viewer .copied');
    assert.equal(await p.evaluate(()=>window.copied),title);
    await p.keyboard.press('Escape');
  }
});
test('editing metadata preserves line endings, Markdown and placeholder text',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  const record={title:'  Notes  ',text:'<name>\r\n- [x] one\r\n- [ ] two\r\n\r\n{time:HH:mm}  ',color:'teal'};
  await p.evaluate(({key,record})=>localStorage.setItem(key,JSON.stringify([record])),{key,record});
  await p.reload();
  await p.click('.preview');
  assert.equal(await p.locator('.prose input:checked').count(),1);
  assert.match(await p.innerText('.prose'),/<name>[\s\S]*\d{2}:\d{2}/);
  await p.click('#viewer [data-do=edit]');
  await p.selectOption('[name=group]','Email');
  await p.click('#editor .primary');
  assert.deepEqual(JSON.parse(await load(p)),[{...record,collection:'Email'}]);
});
