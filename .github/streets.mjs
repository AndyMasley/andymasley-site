import puppeteer from 'puppeteer-core';
import assert from 'node:assert/strict';
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:600000,
  args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--disable-dev-shm-usage']});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const errors=[];
async function boot(extra=''){
 const p=await browser.newPage();
 await p.setViewport({width:1120,height:630});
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
 await p.evaluate(o=>window.__oneill.debugView(o),o);
 let n=0, t=Date.now();
 while(Date.now()-t<ms&&n<2){
  await pause(1500);
  const done=await p.evaluate(()=>{const t=window.__oneill.terrain;return t.settled()&&!t.scatterQueue.length&&t.inflight.every(x=>!x)});
  n=done?n+1:0;
 }
 await pause(name==='night'?24000:2300);
 console.log('scene',name,Date.now()-t,'ms',n,await p.evaluate(()=>[window.__oneill.terrain.drawn.length,window.__oneill.terrain.scatter.size,document.getElementById('fatal').textContent]));
 await pic(p,name);
}
try{
 const a=await boot(); await a.close();
 const p=await boot('&q=med&leaves=1&shadow=2048');
 await p.setViewport({width:1120,height:630});
 await view(p,'night',{mx:214500,my:124500,agl:420,yaw:55,pitch:6,hours:21,run:false});
 await p.evaluate(()=>{const g=window.__oneill;g.pixelRatio=.85;g.resize()});
 await view(p,'beacon',{mx:215754.3,my:126413.3,drive:true,snap:true,hdg:250,hours:14.5,run:false});
 await p.keyboard.press('m');
 await p.waitForFunction(()=>window.__oneill.ui.atlas,{timeout:25000});
 await p.focus('#map-search'); await p.keyboard.type('main st webster');
 await pause(1200);
 await pic(p,'map');
 const result=await p.evaluate(()=>document.querySelector('#places button')?.textContent);assert.equal(result,'Main Street, Webster');
 await p.keyboard.press('Enter');
 await pause(1500);
 await view(p,'webster',{mx:148480,my:92275.5,drive:true,snap:true,hdg:57.65625,hours:14.5,run:false});
 await view(p,'walk',{mx:215754.3,my:126413.3,walk:true,snap:true,hdg:250,yaw:310,pitch:8,hours:14.5,run:false});
 console.log('post',await p.evaluate(()=>!!window.__oneill.dayPass));
 if(false)await view(p,'webster',{mx:148006.2,my:92215.7,drive:true,snap:true,hdg:98,hours:14.5,run:false});
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
