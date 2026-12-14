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
  const p=await browser.newPage({viewport:{width:475,height:732},deviceScaleFactor:1});
  p.setDefaultTimeout(360000);
  p.on('pageerror',e=>{console.error('APP',String(e));errors.push(e.message)});
  p.on('console',m=>{if(m.type()==='error'&&/Shader|WebGL|GLSL|program|ReferenceError|TypeError/i.test(m.text())){console.error('GL',m.text().slice(0,2600));errors.push(m.text().slice(0,250))}});
  // A software GPU needs time to read back the three screenshots. Only
  // hold animation callbacks after the game has actually presented a frame.
  await p.addInitScript(()=>{
    const raf=window.requestAnimationFrame.bind(window);
    let pending=[];
    let end=3;
    window.requestAnimationFrame=fn=>raf(t=>{
      const w=window.__webster;
      if(w?.ready && w.metrics.frames>=end) pending.push(fn);
      else fn(t);
    });
    window.goFrames=n=>{end=(window.__webster?.metrics.frames||0)+n;
      const batch=pending;pending=[];
      for(const fn of batch)window.requestAnimationFrame(fn);
    };
  });
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.locator('[data-town-play]').click();
  await p.waitForFunction(()=>window.__webster?.ready && window.__webster.metrics.frames>=3,undefined,{polling:650});
  const canvas=p.locator('[data-town-canvas]');
  await canvas.evaluate(c=>c.focus());await canvas.evaluate(c=>c.scrollIntoView({block:'center'}));
  async function frame(label) {
    const meta=await p.evaluate(()=>({weather:document.querySelector('[data-town-weather]').textContent,road:window.__webster.engine.edge.name,n:window.__webster.metrics.frames,shadows:window.__webster.renderer.shadowMap.enabled,canvas:document.querySelector('[data-town-canvas]').width}));
    console.log('WEBSTER CHECK',label,JSON.stringify(meta));
    const jpg=await p.screenshot({type:'jpeg',quality:71,timeout:360000});
    assert(jpg.length>3700);
    for(const part of jpg.toString('base64').match(/.{1,6400}/g)) console.log('WEBSTER_IMAGE_'+label+' '+part);
  }
  await frame('start');
  await p.keyboard.press('ArrowLeft');
  await p.waitForFunction(()=>window.__webster.engine.queued==='LEFT',undefined,{polling:320});
  const before=await p.evaluate(()=>{
    const g=window.__webster;
    const e=g.engine;
    for(let i=0;i<224;i++){e.advance(.5);if(/church/i.test(e.edge.name)&&e.phase==='ROAD')break}
    e.advance(10);
    g.redraw();window.goFrames(3);
    return g.metrics.frames;
  });
  await p.waitForFunction(n=>/church/i.test(window.__webster.engine.edge.name)&&window.__webster.metrics.frames>n+1,before,{polling:480});
  await frame('church');
  await p.keyboard.press('h');
  await frame('clear');
  assert.deepEqual(errors,[]);
  console.log('VERIFIED WEBSTER DRIVE');
} finally { if(browser)await browser.close();server.kill(); }
