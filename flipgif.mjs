import puppeteer from '/downloads/deen-islami/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const s=spawn('python3',['-m','http.server','8981','--bind','127.0.0.1'],{cwd:'/downloads/deen-islami',stdio:'ignore'});
await new Promise(r=>setTimeout(r,1000));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:390,height:844,deviceScaleFactor:2});
await p.goto('http://127.0.0.1:8981/index.html',{waitUntil:'networkidle2'});
await p.evaluate(()=>{try{localStorage.setItem('deen.onboarded.v1','true')}catch(e){}});
await p.evaluate(()=>{window.sessionStorage.setItem('deen-open-page','300'); location.hash='#/quran/mushaf/read';});
await p.reload({waitUntil:'networkidle2'});
await p.waitForFunction(()=>document.querySelectorAll('.qcf-word').length>0,{timeout:25000});
await new Promise(r=>setTimeout(r,1200));
fs.rmSync('/tmp/flipframes',{recursive:true,force:true}); fs.mkdirSync('/tmp/flipframes');
const leaf=await p.$('.deen-leaf');
const box=await leaf.boundingBox();
const cx=box.x+box.width/2, cy=box.y+box.height/2;
await p.mouse.move(cx+120, cy);
await p.mouse.down();
let i=0;
const shot=async()=>{ await p.screenshot({path:`/tmp/flipframes/f${String(i).padStart(3,'0')}.png`, clip:{x:0,y:box.y-6,width:390,height:box.height+18}}); i++; };
await shot();
// slow drag to the right over ~2.4s
for (let k=1;k<=36;k++){
  await p.mouse.move(cx+120 - k*6.0, cy);
  if (k%2===0) await shot();
  await new Promise(r=>setTimeout(r,55));
}
// hold at the far end briefly
await new Promise(r=>setTimeout(r,150)); await shot();
// release: the leaf swings home and the next page lands
await p.mouse.up();
for (let k=0;k<10;k++){ await new Promise(r=>setTimeout(r,60)); await shot(); }
console.log('frames',i, JSON.stringify(await p.evaluate(()=>({page:document.querySelector('.deen-top-page')?.textContent}))));
await b.close(); s.kill();
