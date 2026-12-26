// Browser regression using a private data directory and the supplied preview packs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require(process.env.STARMATES_PLAYWRIGHT||'playwright-core');
const dir=fs.mkdtempSync(path.resolve('.build/prefs-'));
const packs=path.resolve(process.argv[2]||'release/StarMates-Phase7/characters');
const app=path.resolve(process.argv[3]||'.');
const child=spawn(process.argv[3]?path.join(app,'node.exe'):process.execPath,['server.mjs'],{cwd:app,windowsHide:true,env:{...process.env,
  PORT:'0',STARMATES_DATA:dir,STARMATES_PREVIEW_PACKS:packs,STARMATES_DESKTOP:'1',
  USERPROFILE:dir,LOCALAPPDATA:dir,APPDATA:dir,CODEX_HOME:dir,CLAUDE_CONFIG_DIR:dir}});
child.stderr.on('data',s=>console.error(String(s)));
child.stdout.once('data',async data=>{
  let browser;
  try{
    const url=String(data).trim().split(' ').at(-1);
    browser=await chromium.launch({headless:true});
    const page=await browser.newPage({viewport:{width:1260,height:840}});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.setDefaultTimeout(8000);
    const pref=k=>page.locator('#content [data-pref="'+k+'"]');
    const saved=()=>page.waitForFunction(()=>document.querySelector('[data-save-note]')?.textContent==='已保存');
    await page.goto(url+'/#settings',{waitUntil:'domcontentloaded'});
    await pref('size').waitFor();
    await pref('idlePetCount').selectOption('2');
    await pref('idleFirst').selectOption('gemini');
    await pref('idleSecond').selectOption('grok');
    await saved();
    assert.ok(await pref('idleFirst').locator('[value=grok]').evaluate(o=>o.disabled));
    assert.equal(await page.locator('.pref-cast figure').count(),2);
    for(const width of [1260,1024,800,550,375]){
      await page.setViewportSize({width,height:840});
      await page.waitForTimeout(290);
      await page.screenshot({path:'.build/prefs-'+width+'.png',fullPage:true});
      const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('main,.pref-body,.pref-timing')].map(el=>el.scrollWidth-el.clientWidth));
      assert.ok(overflow.every(n=>n<=1),width+' overflow '+overflow);
    }
    await page.setViewportSize({width:1260,height:840});
    const external=patch=>page.evaluate(async data=>{
      const res=await fetch('/api/pet/settings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      if(!res.ok)throw Error('external save failed');
    },patch);
    await external({powerSave:true});
    await page.waitForFunction(()=>document.querySelector('#content [data-pref=powerSave]').checked);
    await external({powerSave:false});
    await page.waitForFunction(()=>!document.querySelector('#content [data-pref=powerSave]').checked);
    await pref('mode').selectOption('quiet');
    assert.ok(await pref('visits').isDisabled());
    await pref('mode').selectOption('normal');
    await pref('visits').selectOption('off');
    assert.ok(await pref('facilities').isDisabled());
    await pref('recordBonds').uncheck();
    await pref('powerSave').check();
    await pref('size').press('ArrowRight');
    await pref('opacity').press('ArrowLeft');
    await saved();
    await page.locator('.pref-timing summary').click();
    await pref('idleToWaitSec').fill('40');
    await external({facilities:false});
    await page.waitForFunction(()=>!document.querySelector('#content [data-pref=facilities]').checked);
    assert.equal(await pref('idleToWaitSec').inputValue(),'40');
    await pref('idleToWaitSec').fill('200');
    await pref('idleToWaitSec').blur();
    assert.equal(await pref('idleToWaitSec').inputValue(),'15');
    await pref('idleToWaitSec').fill('42');
    await pref('idleToWaitSec').blur();
    await saved();
    await page.locator('[data-reset-time]').click();
    await saved();
    await page.reload({waitUntil:'domcontentloaded'});
    await pref('powerSave').waitFor();
    assert.ok(await pref('powerSave').isChecked());
    assert.equal(await pref('idleToWaitSec').inputValue(),'15');
    assert.equal(await pref('opacity').inputValue(),'95');
    assert.equal(await pref('size').inputValue(),'105');
    assert.equal(await pref('idleSecond').inputValue(),'grok');
    assert.ok(!await pref('recordBonds').isChecked());
    await page.locator('#decor [data-editor]').click();
    assert.equal(await page.locator('#pet-editor [data-pref=idleSecond]').inputValue(),'grok');
    await page.locator('#pet-editor [data-pref=idlePetCount]').selectOption('1');
    await saved();
    await page.locator('[data-close-editor]').click();
    assert.ok(await pref('idleSecond').isHidden());
    await page.locator('[data-nav=crew]').click();
    await page.locator('[data-bonds]').first().click();
    await page.locator('[data-bond-notice]').waitFor();
    await page.locator('[data-bond-notice] a').click();
    await pref('recordBonds').waitFor();
    await page.route('**/api/pet/settings',route=>route.request().method()==='POST'?route.fulfill({status:500,body:''}):route.continue());
    await pref('recordBonds').click();
    await page.locator('.save-error[data-save-note]').waitFor();
    assert.ok(!await pref('recordBonds').isChecked());
    assert.deepEqual(errors,[]);
    console.log('Settings: five window sizes, quick edits, validation, reset, persistence, shared editor, album and rollback OK');
  }catch(e){console.error(e);process.exitCode=1;}
  finally{await browser?.close();child.stdin.end();}
});
