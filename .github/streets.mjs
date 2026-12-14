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
 const str=await p.screenshot({type:'jpeg',quality:92,encoding:'base64'});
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
 const scene=process.env.SCENE;
 const p=await boot(scene==='ramp'?'&q=med&at=220768.85,143865.47,48&shadow=2048&fresh=1':'&q=med&leaves=1&shadow=2048&fresh=1&at=148480,92275.5,57.65625');
 p.on('requestfailed',r=>console.log("load failed",r.url().slice(0,135),r.failure().errorText));
 await p.setViewport({width:1100,height:619});
 await p.evaluate(()=>{const g=window.__oneill;g.pixelRatio=.85;g.resize();g.play();g.sky.hours=14.5;g.sky.running=false;document.querySelector('#hud').style.display='none';});
 const shot=(name,mx,my,agl,yaw,pitch,ms=28000,hours=14.5)=>view(p,name,{mx,my,agl,yaw,pitch,hours,run:false},ms);
 if(scene==='ramp') {
  await shot('usone',220742,143842,31,32,-27,135000);
  await shot('crossing',220748,143860,2.3,48,4,40000);
  await shot('alewife',209521,130786,25,43,-26,120000);
 }else if(scene==='square') {
   await shot('square',148511,92295,3.5,146,7,82000);
   await shot('library',148527,92270,2,86,6);
   await view(p,'webster',{mx:148480,my:92275.5,hdg:57.65625,cam:1,pitch:0,drive:true,snap:true,hours:14.5,run:false},20000);
 }else if(scene==='hall') {
   await shot('hall',148512,92294,2,199,14,86000,11.5);
   await shot('station',148515,92312,2,329,6);
   await shot('overhead',148536,92354,89,182,-49);
 }else if(scene==='evening'){
   await shot('dusk',148500,92290,5,163,9,88000,18.5);
   await shot('nightSquare',148520,92297,7,176,4,30000,21);
 }else{
   await shot('night',214500,124500,420,55,6,135000,21);
   await shot('beacon',214655,124550,30,230,-16,110000,13.25);
 }
 console.log('ORTHO',await p.evaluate(()=>[window.__oneill.ortho?.slots.filter(s=>s.ready).length,window.__oneill.renderer.getContext().getError()]));
 assert.equal(await p.evaluate(()=>document.getElementById('fatal').textContent),'');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
