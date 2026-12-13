import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:600000,
  args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--disable-dev-shm-usage']});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const errors=[];
async function boot(extra=''){
 const p=await browser.newPage();
 await p.setViewport({width:640,height:360});
 p.on('console',m=>{if(!/GPU stall|favicon|already non-indexed/.test(m.text()) && !m.location().url?.includes('favicon')){console.log(m.type(), m.text().slice(0,600));if(m.type()==='error'&&!/404/.test(m.text()))errors.push(m.text().slice(0,160));}});
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
 await p.goto('http://127.0.0.1:8765/index.html?res=0.4'+extra,{timeout:60000});
 await p.waitForFunction(()=>window.__oneill?.loadStart,{timeout:180000,polling:500});
 console.log('booted',extra);
 await pause(40000);
 console.log('after 40s', await p.evaluate(()=>[window.__oneill.terrain.frame, document.querySelector('#fatal').textContent]));
 return p;
}
async function pic(p,name){
 const str=await p.screenshot({type:'jpeg',quality:86,encoding:'base64'});
 for(let i=0;i<str.length;i+=6000) console.log('FRAME.'+name+'.'+i+' '+str.slice(i,i+6000));
}
async function view(p,name,o,ms=140000){
 await p.evaluate(async o=>{const g=window.__oneill;await g.loadRegion(Math.floor(o.mx/(g.meta.C/16)),Math.floor(o.my/(g.meta.C/16)));g.debugView(o);if(o.h)g.player.place(o.mx,o.my,o.hdg,false,o.h,true)},o);
 let n=0, t=Date.now();
 while(Date.now()-t<ms&&n<4){
  await pause(1500);
  const done=await p.evaluate(()=>{const t=window.__oneill.terrain;return t.settled()&&!t.scatterQueue.length&&t.inflight.every(x=>!x)});
  n=done?n+1:0;
 }
 await pause(18000);
 console.log('scene',name,Date.now()-t,'ms',n,await p.evaluate(()=>[window.__oneill.terrain.drawn.length,window.__oneill.terrain.scatter.size,document.getElementById('fatal').textContent]));
 await pic(p,name);
}
try{

 const p=await boot('&q=med&leaves=1&shadow=2048&fresh=1');
 p.on('requestfailed',r=>console.log("load failed",r.url().slice(0,140),r.failure().errorText));
 await p.setViewport({width:1000,height:560});
 await p.evaluate(()=>{const g=window.__oneill;g.pixelRatio=.64;g.resize();g.play();g.sky.hours=14.5;g.sky.running=false;});
 await pause(44000);
 await pic(p,'default');
 await p.keyboard.press('KeyC');
 await pause(16500);
 await pic(p,'webster');
 const check=async()=>{const a=await p.evaluate(()=>{const g=window.__oneill;return [g.ortho?.slots.filter(s=>s.ready).length,g.ortho?.fail,g.U.uSurvey.value.toArray(),g.U.uMatTex.value.image.depth,g.renderer.getContext().getError(),g.player.cabin.visible,document.querySelector('#hud').classList.contains('seat'),g.player.car.mx]}); console.log("ORTHO",JSON.stringify(a)); return a};
 const c=await check();
 await p.keyboard.press('KeyC'); await p.keyboard.press('KeyC');
 await pause(2900);
 const chase=await check();
 await view(p,'above',{mx:148479,my:92273,agl:40,yaw:60,pitch:-44,hours:14.5,run:false},16000);
 await view(p,'square',{mx:148511,my:92295,agl:3.5,yaw:146,pitch:7,hours:14.5,run:false},12000);
 const high=await check();
 await p.evaluate(()=>{const g=window.__oneill;g.ortho=null;g.U.uSurvey.value.w=0;});

 await p.evaluate(()=>{const g=window.__oneill;g.pixelRatio=.56;g.resize()}); await view(p,'night',{mx:214500,my:124500,agl:420,yaw:55,pitch:6,hours:21,run:false},31000);
 console.log('post',await p.evaluate(()=>!!window.__oneill.dayPass));
 assert.ok(c[0]>2 && high[0]>2); assert.equal(c[4],0);assert.equal(high[4],0);
 assert.ok(c[5]&&c[6]&&!chase[5]&&!chase[6]&&Math.abs(c[7]-148480)<12);
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
