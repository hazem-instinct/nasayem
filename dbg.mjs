import puppeteer from '/downloads/deen-islami/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { spawn } from 'node:child_process';
const s=spawn('python3',['-m','http.server','8985','--bind','127.0.0.1'],{cwd:'/downloads/deen-islami',stdio:'ignore'});
await new Promise(r=>setTimeout(r,900));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p=await b.newPage(); await p.setViewport({width:390,height:844,deviceScaleFactor:2});
await p.goto('http://127.0.0.1:8985/index.html',{waitUntil:'networkidle2'});
await p.evaluate(()=>{try{localStorage.setItem('deen.onboarded.v1','true')}catch(e){}});
await p.evaluate(()=>{window.sessionStorage.setItem('deen-open-page','300'); location.hash='#/quran/mushaf/read';});
await p.reload({waitUntil:'networkidle2'});
await p.waitForFunction(()=>document.querySelectorAll('.qcf-word').length>0,{timeout:25000});
await new Promise(r=>setTimeout(r,3000));
const leaf=await p.$('.deen-leaf'); const box=await leaf.boundingBox();
const cx=box.x+box.width/2, cy=box.y+box.height/2;
await p.mouse.move(cx+100, cy); await p.mouse.down();
for(let k=1;k<=26;k++){ await p.mouse.move(cx+150-k*13, cy); await new Promise(r=>setTimeout(r,25)); }
const info=await p.evaluate(()=>{
  const u=document.querySelector('.deen-flip-under');
  const g=document.querySelector('.deen-flip-under .deen-ghost');
  const r=g?g.getBoundingClientRect():null;
  const cs=g?getComputedStyle(g):null;
  return {under:!!u, ghost:!!g, rect:r?{x:r.x,y:r.y,w:r.width,h:r.height}:null,
    text:(g?g.textContent:'').length, font:cs?cs.fontFamily:null, op:cs?cs.opacity:null, z:u?getComputedStyle(u).zIndex:null,
    kids:g?g.children.length:0, firstKid:g&&g.children[0]?getComputedStyle(g.children[0]).fontFamily:null};
});
const loaded=await p.evaluate(()=>{
  const fam='QCF-P299';
  return {check:document.fonts.check('16px "QCF-P299"'), size:document.fonts.size};
});
const metrics=await p.evaluate(()=>{
  const leaf=document.querySelector('.deen-leaf');
  const words=[...leaf.querySelectorAll('.qcf-word')].slice(0,4);
  const c=document.createElement('canvas'); const ctx=c.getContext('2d');
  return words.map(el=>{
    const st=getComputedStyle(el); const r=el.getBoundingClientRect();
    ctx.font=`${parseFloat(st.fontSize)}px ${st.fontFamily}`;
    return {box:+r.width.toFixed(1), measured:+ctx.measureText(el.textContent||'').width.toFixed(1), fs:st.fontSize, fam:st.fontFamily.slice(0,20)};
  });
});
console.log(JSON.stringify(metrics));
await p.screenshot({path:'/downloads/shots/dbg-drag.png', clip:{x:0,y:40,width:390,height:600}});
await b.close(); s.kill();
