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
 const loc={wet:'215754.3,126413.3,250',city:'215754.3,126413.3,250',above:'220748,143860,50&h=36.7',ramp:'220748,143860,50&h=36.7',green:'148480,92275.5,57.65625',night:'214500,124500,55',building:'148480,92275.5,57.65625'};
 const p=await boot((scene==='night'?'':'&q=med&leaves=1&shadow=2048')+'&at='+loc[scene]+(scene==='wet'?'&wet=1':''));
 await p.setViewport({width:1060,height:596});
 await p.evaluate(()=>{const g=window.__oneill;g.pixelRatio=.78;g.resize();g.play();g.sky.hours=14;g.sky.running=false;g.ui.labelsOn=false;document.querySelector('#hud').style.display='none';});
 const shot=(name,mx,my,agl,yaw,pitch,hours=14,ms=90000)=>view(p,name,{mx,my,agl,yaw,pitch,hours,run:false},ms);
 const drive=(name,mx,my,hdg,hours=14,h)=>view(p,name,{mx,my,hdg,h,cam:1,pitch:0,drive:true,snap:!h,hours,run:false},110000);
 if(scene==='ramp'){
   await drive('road',220748,143860,50,14.5,36.7);
   console.log("DEBUG",await p.evaluate(()=>{const g=window.__oneill;let c=g.player.car;return [c.mx,c.my,c.h,c.tun,c.deck,c.hdg,g.player.camMap,g.groundUnderCam]}));
   await shot('foot',220748,143860,2.2,50,-5,14.5,32000);
 }else if(scene==='above'){
   await shot('above',220737,143845,44,47,-39);
   await shot('reverse',220805,143919,23,229,-26,14.5,30000);
 }else if(scene==='city'||scene==='wet'){
   await drive(scene,215754.3,126413.3,250,15);
   await shot('corner',215741,126409,1.75,282,8,15,42000);
   if(scene==='city')await shot('facade',215745,126392,4,349,11,12,18000);
 }else if(scene==='green'){
   await drive('green',148480,92275.5,57.65625,14.5);
   await shot('civic',148512,92294,2,199,14,11.5,32000);
 }else if(scene==='building'){
   await shot('houses',148269,92076,8,22,-7);
   await shot('pond',135127,162294,24,56,-19,14,71000);
 }else{
   await shot('night',214500,124500,420,55,6,21,135000);
 }
 console.log('RENDER',await p.evaluate(()=>{let g=window.__oneill;return [g.terrain.frame,!!g.dayPass,g.ortho?.slots.filter(s=>s.ready).length,g.renderer.getContext().getError(),g.drawCalls,g.drawTris]}));
 assert.equal(await p.evaluate(()=>document.getElementById('fatal').textContent),'');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}