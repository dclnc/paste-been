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
// The eye in the editor leads to the formatted preview.
async function openPreview(p,row='.result >> nth=0') {
  await p.click(`${row} >> .edit`);
  await p.click('#editor [data-do=preview]');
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
  await openPreview(p);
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
  assert.match(await p.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),/dark/);
});
test('nothing is left moving after a copy and quick collection switches',async t=>{
  const p=await newPage(t,{reducedMotion:'no-preference'});
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify(['hello','hello'])),key);
  await p.reload();
  await p.click('nav [data-arg=All]');
  const row=await p.locator('.result').first().elementHandle();
  await p.locator('.row-button').first().click();
  await p.waitForSelector('.row-button.copied');
  assert.equal(await row.evaluate(el=>el.isConnected),true);
  await p.evaluate(()=>{
    for(const group of ['Meetings','Personal','Development','Frequent']) {
      document.querySelector(`nav [data-arg="${group}"]`).click();
    }
  });
  await p.waitForFunction(()=>document.getAnimations().length===0);
  assert.deepEqual(await p.locator('nav [aria-current]').allInnerTexts(),['Home']);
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

test('the unreadable library notice shows its icon without stray text',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,'{bad'),key);
  await p.reload();
  assert.equal(await p.locator('.empty svg path').count()>0,true);
  assert.doesNotMatch(await p.innerHTML('.matches'),/undefined/);
});

test('repeated Escape presses keep an unsaved draft until the user discards it',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  const answers=[false,false,false,true];
  p.on('dialog',dialog=>answers.shift()?dialog.accept():dialog.dismiss());
  await p.click('main .new');
  await p.fill('[name=body]','Unsaved draft');
  for(let i=0;i<3;i++) {
    await p.keyboard.press('Escape');
    assert.equal(await p.evaluate(()=>editor.open),true);
  }
  assert.equal(await p.inputValue('[name=body]'),'Unsaved draft');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>editor.open),false);
  assert.equal(answers.length,0);
});

test('spaces alone are not a search, and an empty backup imports nothing',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify(['1','2','3','4','5'])),key);
  await p.reload();
  await p.fill('#search','   ');
  assert.equal(await p.locator('.result').count(),4);
  assert.notEqual(await p.innerText('.matches h1'),'Search results');
  await p.click('aside footer [data-do=help]');
  const chooser=p.waitForEvent('filechooser');
  await p.click('#help [data-do=import]');
  await (await chooser).setFiles({name:'empty.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({app:'paste-been',version:6,collections:[],templates:[]}))});
  await p.waitForFunction(()=>document.querySelector('#notice').textContent==='This backup is empty.');
  assert.equal(JSON.parse(await load(p)).length,5);
});

test('another tab’s copies, stars and edits appear without a reload or a save error',async t=>{
  const context=await browser.newContext({reducedMotion:'reduce'});
  t.after(()=>context.close());
  const errors=[], alerts=[];
  await context.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied=text,write:async()=>{}}});
  });
  const [a,b]=[await context.newPage(),await context.newPage()];
  for(const p of [a,b]) {
    p.setDefaultTimeout(4000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',dialog=>{alerts.push(dialog.message());dialog.dismiss();});
  }
  await a.goto(fileURL);
  await a.evaluate(key=>localStorage.setItem(key,JSON.stringify([{title:'One',text:'1'},{title:'Two',text:'2'}])),key);
  await a.reload();
  await b.goto(fileURL);
  await openPreview(a,'.result:has-text("One")');
  await b.click('.result:has-text("One") .row-button');
  await openPreview(b,'.result:has-text("One")');
  await b.click('#viewer [data-do=star]');
  await a.waitForFunction(()=>document.querySelector('#viewer [data-do=star]').classList.contains('lit'));
  await a.click('#viewer [data-do=copy]');
  await a.waitForFunction(()=>window.copied==='1');
  await a.keyboard.press('Escape');
  await b.keyboard.press('Escape');
  await b.click('main .new');
  await b.fill('[name=body]','Three');
  await b.click('#editor .primary');
  await a.click('nav [data-arg=All]');
  assert.deepEqual(await a.locator('.result .title').allInnerTexts(),['One','Two','Three']);
  const rows=JSON.parse(await load(a));
  assert.equal(rows[0].uses,2);
  assert.equal(rows[0].star,true);
  assert.deepEqual(alerts,[]);
  assert.deepEqual(errors,[]);
});

test('collections have four different colours and the phone editor options fit on one row',async t=>{
  const p=await newPage(t,{viewport:{width:320,height:700}});
  await p.goto(fileURL);
  assert.equal(await p.evaluate(()=>new Set(collectionTones).size),4);
  await p.click('main .new');
  const tops=await p.evaluate(()=>[...document.querySelectorAll('.options > *')].map(e=>Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size,1);
  const tools=await p.evaluate(()=>[...document.querySelectorAll('.tools button')].map(e=>Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(tools).size,1);
  // Every control stays inside the dialog.
  assert.deepEqual(await p.evaluate(()=>{
    const edge=editor.getBoundingClientRect();
    return [...editor.querySelectorAll('button,input,select,textarea')].filter(e=>{
      const box=e.getBoundingClientRect();
      return box.width && (box.left<edge.left || box.right>edge.right);
    }).map(e=>e.getAttribute('aria-label')||e.textContent);
  }),[]);
  await p.evaluate(()=>notify('Collection settings could not be read. See Local library.'));
  assert.equal(await p.evaluate(()=>{const n=document.querySelector('#notice');return n.scrollWidth<=n.clientWidth && n.getBoundingClientRect().right<=innerWidth;}),true);
});

test('keyboard focus returns to the sidebar after saving or deleting a collection',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  p.on('dialog',dialog=>dialog.accept());
  await p.focus('#groups .group-edit >> nth=1');
  await p.keyboard.press('Enter');
  await p.fill('[name=groupName]','Calls');
  await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Edit Calls');
  await p.keyboard.press('Enter');
  await p.click('[data-do=delete-group]');
  assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('aria-label')),'New collection');
});

test('closing the phone sidebar never leaves focus on a hidden control',async t=>{
  const p=await newPage(t,{viewport:{width:390,height:844},hasTouch:true});
  await p.goto(fileURL);
  for(const close of ['aside header [data-do=drawer]','.scrim']) {
    await p.click('main [data-do=drawer]');
    assert.equal(await p.evaluate(()=>document.activeElement.closest('aside')!==null),true);
    await p.click(close,{position:close==='.scrim'?{x:370,y:400}:undefined});
    assert.equal(await p.evaluate(()=>document.activeElement.matches('main [data-do=drawer]')),true);
  }
});

test('right-to-left text, code blocks and sideways phones display correctly',async t=>{
  const p=await newPage(t,{viewport:{width:640,height:400}});
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify([{title:'مرحبا بالعالم.',text:'هذا نص عربي.\n\nEnglish line.\n\n```\ncode\n```'}])),key);
  await p.reload();
  assert.equal(await p.evaluate(()=>document.querySelector('#search').getBoundingClientRect().bottom<=innerHeight),true);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('.result .title')).direction),'rtl');
  await openPreview(p);
  assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#viewer .prose > *')].map(e=>getComputedStyle(e).direction)),['rtl','ltr','ltr']);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#viewer pre code')).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await p.evaluate(()=>toHtml('plain')),'<p>plain</p>\n');
});

test('on phones the sidebar closes after saving or deleting any collection',async t=>{
  const p=await newPage(t,{viewport:{width:390,height:844},hasTouch:true});
  await p.goto(fileURL);
  p.on('dialog',dialog=>dialog.accept());
  const closed=()=>p.evaluate(()=>!document.body.classList.contains('drawer') && document.activeElement.matches('main [data-do=drawer]'));
  await p.click('main [data-do=drawer]');
  await p.click('.group-row:has-text("Personal") .group-edit');
  await p.fill('[name=groupName]','Home');
  await p.click('#group-form [type=submit]');
  assert.equal(await closed(),true);
  assert.equal(await p.evaluate(()=>filter),'Frequent');
  await p.click('main [data-do=drawer]');
  await p.click('.group-row:has-text("Home") .group-edit');
  await p.click('[data-do=delete-group]');
  assert.equal(await closed(),true);
});

test('select several templates, shift-click a range and add them to an existing or new collection',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify(['One','Two','Three','Four','Five'].map(title=>({title,text:title})))),key);
  await p.reload();
  await p.click('nav [data-arg=All]');
  const files=async()=>JSON.parse(await load(p)).map(t=>t.collection||'');
  await p.click('.matches [data-do=select-mode]');
  assert.equal(await p.locator('.grip').count(),0);
  assert.equal(await p.locator('.selectbar [data-do=assign]').isDisabled(),true);
  await p.click('.result:has-text("Two") [data-do=pick]');
  await p.click('.result:has-text("Four") [data-do=pick]',{modifiers:['Shift']});
  assert.equal(await p.innerText('#pick-count'),'3 selected');
  assert.equal(await p.getAttribute('.result:has-text("Three") [data-do=pick]','aria-checked'),'true');
  await p.selectOption('#pick-target','collection:Meetings');
  await p.click('.selectbar [data-do=assign]');
  assert.deepEqual(await files(),['','Meetings','Meetings','Meetings','']);
  assert.equal(await p.innerText('#notice'),'Added 3 templates to “Meetings”');
  assert.equal(await p.locator('.selectbar').isVisible(),false);
  // Selections survive a search, and a new collection can be made from the bar.
  await p.click('.matches [data-do=select-mode]');
  await p.fill('#search','One');
  await p.keyboard.press('Enter');
  await p.fill('#search','Five');
  await p.click('[data-do=pick-all]');
  assert.equal(await p.innerText('#pick-count'),'2 selected');
  await p.selectOption('#pick-target','new');
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.querySelector('#pick-target').value==='');   // the browser reports a closed dialog a moment later
  await p.selectOption('#pick-target','new');
  await p.fill('[name=groupName]','Starters');
  await p.click('#group-form [type=submit]');
  assert.deepEqual(await files(),['Starters','Meetings','Meetings','Meetings','Starters']);
  assert.equal(await p.innerText('.matches h1'),'Starters');
  assert.equal(await p.locator('.result').count(),2);
  // Escape leaves selection mode without changing anything.
  await p.click('.matches [data-do=select-mode]');
  await p.click('.result >> nth=0 >> [data-do=pick]');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.selectbar').isVisible(),false);
  assert.equal(await p.locator('.result [data-do=copy]').count(),2);
});

test('failed save keeps the edited draft and the previously stored library',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,'["original"]'),key);
  await p.reload();
  await p.click('.result .edit');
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
    await openPreview(p,`.result:has-text("${title}")`);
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
  await openPreview(p);
  assert.equal(await p.locator('.prose input:checked').count(),1);
  assert.match(await p.innerText('.prose'),/<name>[\s\S]*\d{2}:\d{2}/);
  await p.click('#viewer [data-do=edit]');
  await p.selectOption('[name=group]','Email');
  await p.click('#editor .primary');
  assert.deepEqual(JSON.parse(await load(p)),[{...record,collection:'Email'}]);
});

test('create, edit and delete collections on mobile without changing their templates',async t=>{
  const p=await newPage(t,{viewport:{width:390,height:800}});
  await p.goto(fileURL);
  const menu=()=>p.click('main [data-do=drawer]');
  await menu();
  await p.click('aside h2 [data-do=edit-group]');
  await p.fill('[name=groupName]',' email ');
  await p.click('#group-form .primary');
  assert.match(await p.innerText('#group-error'),/already exists/);
  await p.fill('[name=groupName]','Studio & "Art" <b>');
  await p.check('[name=symbol][value=palette]');
  await p.check('[name=theme][value="2"]');
  await p.click('#group-form .primary');
  assert.equal(await p.innerText('.matches h1'),'Studio & "Art" <b>');
  assert.equal(await p.evaluate(()=>activeGroup().theme),2);
  await p.click('main .new');
  assert.equal(await p.inputValue('[name=group]'),'Studio & "Art" <b>');
  await p.fill('[name=body]','Keep **this**');
  await p.click('#editor .primary');
  await p.reload();
  await menu();
  await p.locator('[data-do=group]').last().click();
  await menu();
  await p.locator('.group-edit').last().click();
  await p.fill('[name=groupName]','Recent');
  await p.check('[name=theme][value="1"]');
  await p.click('#group-form .primary');
  assert.equal(await p.innerText('.result .category'),'Recent');
  assert.equal(await p.evaluate(()=>document.querySelector('.result .badge').style.getPropertyValue('--tone')===collectionTones[1]),true);
  await menu();
  await p.locator('.group-edit').last().click();
  p.once('dialog',dialog=>dialog.dismiss());
  await p.click('[data-do=delete-group]');
  assert.equal(JSON.parse(await load(p))[0].collection,'Recent');
  p.once('dialog',dialog=>dialog.accept());
  await p.click('[data-do=delete-group]');
  await p.reload();
  const rows=JSON.parse(await load(p));
  assert.equal(rows.length,1);
  assert.equal(rows[0].collection,undefined);
  assert.equal(rows[0].text,'Keep **this**');
  assert.equal(await p.locator('.group-row').count(),4);
});

test('PWA installs at the project path and opens the same library offline',async t=>{
  const http=require('node:http');
  const mime={html:'text/html',css:'text/css',js:'text/javascript',webmanifest:'application/manifest+json',
    woff2:'font/woff2',png:'image/png',svg:'image/svg+xml'};
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const file=url.pathname.slice('/paste-been/'.length)||'index.html';
    if(!url.pathname.startsWith('/paste-been/') || !/^(assets\/)?[\w.-]+$/.test(file) ||
       !Object.hasOwn(mime,file.split('.').at(-1)) || !fs.existsSync(path.join(root,file))) {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]});
    fs.createReadStream(path.join(root,file)).pipe(res);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const url=`http://127.0.0.1:${server.address().port}/paste-been/`;
  // Incognito contexts are ineligible for installation. The empty directory
  // argument asks Playwright to create and clean up a separate temporary profile.
  const profile=await chromium.launchPersistentContext('',{channel:process.env.CHROME_CHANNEL||'chrome',reducedMotion:'reduce'});
  t.after(()=>profile.close());
  const p=profile.pages()[0];
  p.setDefaultTimeout(5000);
  const session=await p.context().newCDPSession(p);
  await p.goto(url);
  await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  assert.equal(await p.evaluate(async()=>(await navigator.serviceWorker.ready).scope),url);
  const manifest=await session.send('Page.getAppManifest');
  assert.deepEqual(manifest.errors,[]);
  const config=JSON.parse(manifest.data);
  for(const field of ['id','scope','start_url']) assert.equal(new URL(config[field],manifest.url).href,url);
  assert.equal(config.display,'standalone');
  assert.deepEqual((await session.send('Page.getInstallabilityErrors')).installabilityErrors,[]);
  await p.evaluate(()=>{
    const event=new Event('beforeinstallprompt',{cancelable:true});
    event.prompt=async()=>{window.requested=true;};
    event.userChoice=Promise.resolve({outcome:'dismissed'});
    dispatchEvent(event);
  });
  await p.click('.install-slot button');
  assert.equal(await p.evaluate(()=>window.requested),true);
  await p.evaluate(()=>dispatchEvent(new Event('appinstalled')));
  assert.equal(await p.locator('.install-slot button').isVisible(),false);
  await p.click('main .new');
  await p.fill('[name=body]','Available offline');
  await p.click('#editor .primary');
  await p.context().setOffline(true);
  await p.goto(url+'index.html?offline=1');
  assert.equal(await p.innerText('.result .title'),'Available offline');
  for(const address of ['#section','index.html#section','?ref=1#section']) {
    await p.goto(url+address);
    assert.equal(await p.innerText('.result .title'),'Available offline');
  }
  await p.click('.result .edit');
  await p.fill('[name=body]','Saved offline');
  await p.click('#editor .primary');
  await p.goto(url);
  assert.equal(await p.innerText('.result .title'),'Saved offline');
  assert.equal(await p.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(24, 24, 26)');
});

test('long lists redraw only the rows that changed and match a full redraw',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify(Array.from({length:120},(_,i)=>
    i===4?{divider:true}:{title:'T '+i,text:'text '+i%13,collection:['Email','Meetings'][i%3]}))),key);
  await p.reload();
  const result=await p.evaluate(()=>{
    const quick=document.querySelector('.quick');
    const redrawn=action=>{
      const before=new Set(quick.children);
      action();
      return [...quick.children].filter(el=>!before.has(el)).length;
    };
    const order=()=>[...quick.children].map(el=>Number(el.dataset.id)).join()===
      (manualOrder()?library.items:filtered()).map(t=>t.id).join();
    resetView('All');
    const out={far:quick.querySelectorAll('.far').length>0};
    out.star=redrawn(()=>{library.update(library.items[50],{star:true});render();});
    out.move=redrawn(()=>{library.move(2,90);render();});
    out.moved=order();
    query='text 1'; render();
    out.search=order();
    out.refine=redrawn(()=>{query='text 11';render();});
    out.refined=order();
    query=''; render();
    out.cleared=order();
    setPicking(true);
    out.tick=redrawn(()=>togglePick(library.items[60].id));
    out.lines=[...quick.children].every((el,i,all)=>el.classList.contains('lined')===(i>0 && all[i-1].matches('.result') && el.matches('.result')));
    return out;
  });
  assert.deepEqual(result,{far:true,star:1,move:0,moved:true,search:true,refine:0,refined:true,
    cleared:true,tick:1,lines:true});
});

test('copying before the Markdown parser has loaded still copies formatted text',async t=>{
  const p=await newPage(t);
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  await p.route('http://localhost/paste-been/**',async route=>{
    const file=route.request().url().slice('http://localhost/paste-been/'.length);
    if(file.endsWith('marked.umd.js')) await held;
    await route.fulfill({path:path.join(root,file)});
  });
  await p.addInitScript(key=>localStorage.setItem(key,'["**Bold**"]'),key);
  await p.goto('http://localhost/paste-been/index.html',{waitUntil:'commit'});
  await p.click('.result .row-button');
  await openPreview(p);
  assert.equal(await p.locator('.prose strong').count(),0);
  assert.equal(await p.evaluate(()=>window.rich),undefined);
  release();
  await p.waitForSelector('.prose strong');
  await p.waitForFunction(()=>window.rich==='<p><strong>Bold</strong></p>\n');
});

test('live dates keep updating only while a preview needs them',async t=>{
  const p=await newPage(t);
  await p.clock.install({time:new Date(2026,0,1,9,0,0)});
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,JSON.stringify(['{time:HH:mm:ss}'])),key);
  await p.reload();
  await openPreview(p);
  const first=await p.innerText('.prose');
  await p.clock.runFor(3000);
  assert.notEqual(await p.innerText('.prose'),first);
  await p.keyboard.press('Escape');
  await p.evaluate(()=>new Promise(resolve=>queueMicrotask(resolve)));
  const closed=await p.evaluate(()=>viewing.rendered);
  await p.clock.runFor(3000);
  assert.equal(await p.evaluate(()=>viewing.rendered),closed);
});

test('a click anywhere on a row copies it, and the pencil edits without copying',async t=>{
  for(const viewport of [{width:1280,height:800},{width:390,height:844}]) {
    const p=await newPage(t,{viewport});
    await p.goto(fileURL);
    await p.evaluate(key=>localStorage.setItem(key,JSON.stringify([{title:'One',text:'1',collection:'Email'},{title:'Two',text:'2'}])),key);
    await p.reload();
    const copied=()=>p.evaluate(()=>{const text=window.copied;delete window.copied;return text;});
    const uses=()=>load(p).then(raw=>JSON.parse(raw)[0].uses||0);
    for(const view of ['Frequent','All']) {
      await p.evaluate(view=>resetView(view),view);
      const row=p.locator('.result:has-text("One")');
      const icon=await row.locator('.badge').innerHTML();
      const {width,height}=await row.boundingBox();
      // Corners and edges included, on either side of the pencil too.
      for(const position of [{x:1,y:1},{x:width/2,y:height/2},{x:width-2,y:height/2},{x:width-20,y:1}]) {
        const before=await uses();
        await row.click({position});
        await p.waitForFunction(({key,before})=>JSON.parse(localStorage.getItem(key))[0].uses===before+1,{key,before});
        assert.equal(await copied(),'1');
      }
      assert.equal(await p.locator('dialog[open]').count(),0);
      // The tick gives way to the template's own icon, even after repeated copies.
      await row.locator('.copied').waitFor();
      await p.waitForFunction(()=>!document.querySelector('.copied'));
      assert.equal(await row.locator('.badge').innerHTML(),icon);
      const before=await uses();
      await row.locator('.edit').click();
      assert.equal(await p.inputValue('[name=body]'),'1');
      assert.equal(await copied(),undefined);
      assert.equal(await uses(),before);
      await p.keyboard.press('Escape');
    }
    await p.click('.matches [data-do=select-mode]');
    await p.locator('.result').first().click({position:{x:1,y:1}});
    assert.equal(await p.innerText('#pick-count'),'1 selected');
    assert.equal(await copied(),undefined);
  }
});

test('previewing from the editor asks before discarding a draft, and new templates have no preview',async t=>{
  const p=await newPage(t);
  await p.goto(fileURL);
  await p.evaluate(key=>localStorage.setItem(key,'["saved"]'),key);
  await p.reload();
  let accept=false;
  p.on('dialog',dialog=>accept?dialog.accept():dialog.dismiss());
  await p.click('.result .edit');
  await p.fill('[name=body]','draft');
  await p.click('#preview');
  assert.equal(await p.inputValue('[name=body]'),'draft');
  assert.equal(await p.locator('#viewer').isVisible(),false);
  accept=true;
  await p.click('#preview');
  assert.equal((await p.innerText('.prose')).trim(),'saved');
  assert.equal(await p.locator('#editor').isVisible(),false);
  await p.keyboard.press('Escape');
  await p.click('main .new');
  assert.equal(await p.locator('#preview').isVisible(),false);
});
