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
 const at=scene==='road'?'220768.85,143865.47,48':scene==='beacon'?'215754.3,126413.3,250':scene==='centre'?'148480,92275.5,57.65625':'209650,165368,36&h=16.9';
 const p=await boot(scene==='city'?'':scene==='road'?'&at=220748,143860,50&h=36.7&cam=1,0,0':'&q=med&leaves=1&shadow=2048&at='+at);
 await p.setViewport({width:960,height:540});
 await p.evaluate(()=>{const g=window.__oneill;g.pixelRatio=.68;g.resize();g.play();g.sky.hours=14;g.sky.running=false;g.ui.labelsOn=false;document.querySelector('#hud').style.display='none';});
 const shot=(name,mx,my,agl,yaw,pitch,ms=28000,hours=14.5)=>view(p,name,{mx,my,agl,yaw,pitch,hours,run:false},ms);
 if(scene==='road'){
   await view(p,'car',{mx:220748,my:143860,hdg:50,h:36.7,cam:1,pitch:0,drive:true,snap:false,hours:14.5,run:false},85000);
 }else if(scene==='city'){
   await shot('night',214500,124500,420,55,6,120000,21);
 }else if(scene==='beacon') {
   await view(p,'beacon',{mx:215754.3,my:126413.3,hdg:250,cam:1,pitch:0,drive:true,snap:true,hours:15,run:false},100000);

 }else if(scene==='centre') {
   await shot('centre',148512,92294,3.5,199,14,87000,11.5);
   await shot('library',148527,92270,2,86,6,43000);
 }else {
   await view(p,'ramp',{mx:209650,my:165368,h:16.9,hdg:36,cam:1,pitch:0,drive:true,snap:false,hours:14.5,run:false},75000);
   await p.keyboard.down('w');await pause(7000);await p.keyboard.up('w');await pause(6000);
   await pic(p,'rolling');
 }
 console.log('ORTHO',await p.evaluate(()=>[window.__oneill.ortho?.slots.filter(s=>s.ready).length,window.__oneill.renderer.getContext().getError()]));
 assert.equal(await p.evaluate(()=>document.getElementById('fatal').textContent),'');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
