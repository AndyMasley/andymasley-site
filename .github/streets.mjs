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
 const p=await boot('&q=med&leaves=1&shadow=2048&at='+({homes:'148480,92275.5,57.65625',beacon:'215754.3,126413.3,250',express:'209650,165368,36&h=16.9'})[scene]);
 p.on('requestfailed',r=>console.log("load failed",r.url().slice(0,135),r.failure().errorText));
 await p.setViewport({width:1024,height:576});
 await p.evaluate(()=>{const g=window.__oneill;g.pixelRatio=.85;g.resize();g.play();g.sky.hours=14.5;g.sky.running=false;document.querySelector('#hud').style.display='none';});
 const shot=(name,mx,my,agl,yaw,pitch,ms=28000,hours=14.5)=>view(p,name,{mx,my,agl,yaw,pitch,hours,run:false},ms);
 const car=(name,mx,my,hdg,h,hours=13.25)=>view(p,name,{mx,my,hdg,h,drive:true,cam:1,pitch:0,snap:true,hours,run:false},84000);
 const drive=async name=>{
  await p.keyboard.down('KeyW');await pause(4300);await p.keyboard.up('KeyW');
  await pic(p,name);
  console.log("DRIVE",await p.evaluate(()=>[...window.__oneill.camMap]));
 };
 if(scene==='homes'){
   await car('webster',148480,92275.5,57.65625,undefined,14.5);
   await drive('moving');
   await shot('neighbourhood',148905,92373,9,233,-12,81000);
 }else if(scene==='beacon'){
   await car('beacon',215754.3,126413.3,250);
   await drive('turn');
   await shot('steps',215724,126401,3,310,13,20000);
 }else{
   await car('ramp',209650,165368,36,16.9,13.7);
   await drive('rampdrive');
   await shot('leverett',214823.55,128885.15,45,202,-46,105000);
 }
 console.log('ORTHO',await p.evaluate(()=>[window.__oneill.ortho?.slots.filter(s=>s.ready).length,window.__oneill.renderer.getContext().getError()]));
 assert.equal(await p.evaluate(()=>document.getElementById('fatal').textContent),'');
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
