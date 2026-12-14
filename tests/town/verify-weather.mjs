import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
const server=spawn('node',['node_modules/astro/astro.js','preview','--host','127.0.0.1','--port','4339'],{stdio:'inherit'});
const url='http://127.0.0.1:4339/town/';
let browser;
const errors=[];
try {
  for(let i=0;i<70;i++) {
    if(await fetch(url).then(r=>r.ok).catch(()=>false)) break;
    await pause(300);
  }
  browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
  const p=await browser.newPage({viewport:{width:880,height:580},deviceScaleFactor:1});
  p.setDefaultTimeout(145000);
  p.on('pageerror',e=>{console.error('APP',String(e));errors.push(e.message)});
  p.on('console',m=>{if(m.type()==='error'&&/Shader|WebGL|GLSL|program|ReferenceError|TypeError/i.test(m.text())){console.error('GL',m.text().slice(0,2600));errors.push(m.text().slice(0,250))}});
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.locator('[data-town-play]').click();
  await p.waitForFunction(()=>window.__webster?.ready && window.__webster.metrics.frames>=3);
  const canvas=p.locator('[data-town-canvas]');
  await canvas.focus();
  async function frame(label) {
    const meta=await p.evaluate(()=>({weather:document.querySelector('[data-town-weather]').textContent,road:window.__webster.engine.edge.name,n:window.__webster.metrics.frames}));
    console.log('WEBSTER CHECK',label,JSON.stringify(meta));
    const jpg=await canvas.screenshot({type:'jpeg',quality:74,timeout:60000});
    assert(jpg.length>3700);
    for(const part of jpg.toString('base64').match(/.{1,6400}/g)) console.log('WEBSTER_IMAGE_'+label+' '+part);
  }
  await frame('start');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('ArrowUp');
  await p.waitForFunction(()=>window.__webster.engine.edge.name.includes('Church'));
  await p.keyboard.press('Space');
  await frame('church');
  await p.keyboard.press('t');
  await p.waitForFunction(()=>document.querySelector('[data-town-weather]').textContent.includes('Blue hour'));
  await p.keyboard.press('t');
  await p.keyboard.press('t');
  await p.waitForFunction(()=>document.querySelector('[data-town-weather]').textContent.includes('Summer rain'));
  await p.keyboard.press('Space');
  const n=await p.evaluate(()=>window.__webster.metrics.frames);
  await p.waitForFunction(n=>window.__webster.metrics.frames>n+8,n);
  await frame('rain');
  assert.deepEqual(errors,[]);
  console.log('VERIFIED WEBSTER DRIVE');
} finally { if(browser)await browser.close();server.kill(); }
