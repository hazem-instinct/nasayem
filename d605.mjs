import puppeteer from '/downloads/deen-islami/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';
import { spawn } from 'node:child_process';
const server = spawn('python3',['-m','http.server','8975','--bind','127.0.0.1'],{cwd:'/downloads/deen-islami',stdio:'ignore'});
await new Promise(r=>setTimeout(r,1200));
const b = await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox']});
const p = await b.newPage();
await p.setViewport({width:390,height:844,deviceScaleFactor:3});
await p.goto('http://127.0.0.1:8975/index.html',{waitUntil:'networkidle2'});
await p.evaluate(()=>{try{localStorage.setItem('deen.onboarded.v1','true')}catch(e){}});
for (const n of [1,2,604]) {
  await p.evaluate((x)=>{window.sessionStorage.setItem('deen-open-page',String(x)); location.hash='#/quran/mushaf/read';}, n);
  await p.reload({waitUntil:'networkidle2'});
  await p.waitForFunction(()=>document.querySelectorAll('.qcf-word').length>0,{timeout:25000});
  await new Promise(r=>setTimeout(r,900));
  const r = await p.evaluate(()=>{
    const leaves=[...document.querySelectorAll('.deen-leaf.is-printed')];
    const out=leaves.map(leaf=>{
      const text=leaf.querySelector('.deen-plines');
      if(!text) return {leaf:leaf.className,note:'no text'};
      const foot=leaf.querySelector('.deen-leaf-foot');
      const kids=[...text.children]; const last=kids[kids.length-1];
      const cs=getComputedStyle(text);
      return {cls:leaf.className.slice(0,80),
        textTop:Math.round(text.getBoundingClientRect().top), textBot:Math.round(text.getBoundingClientRect().bottom),
        footTop: foot?Math.round(foot.getBoundingClientRect().top):null,
        jc:cs.justifyContent, of:cs.overflow, fs:cs.fontSize,
        kids:kids.length, lastBot:Math.round(last.getBoundingClientRect().bottom), lastCls:last.className.slice(0,40),
        sumH:Math.round(kids.reduce((a,k)=>a+k.getBoundingClientRect().height,0))};
    });
    return {leaves:out};
  });
  console.log('PAGE',n, JSON.stringify(r,null,1));
}
await b.close(); server.kill();
