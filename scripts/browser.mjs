import {launch} from '../src/server.cjs';
import {mkdtempSync,writeFileSync} from 'node:fs';
const folder=mkdtempSync('.runtime/browser-');
console.log(folder);
const app=await launch(folder+'/local.sqlite',0);
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';

const exe=process.platform==="darwin"?"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome":"C:/Program Files/Google/Chrome/Application/chrome.exe";
const chrome=spawn(exe,[
  '--headless','--disable-gpu','--no-first-run','--disable-background-networking','--disable-sync',
  '--remote-debugging-pipe','--user-data-dir='+resolve(folder+'/profile'),'about:blank'
],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
let serial=0,buffer='';
const pending=new Map();
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data',chunk=>{
  buffer+=chunk;
  while(buffer.includes('\0')){
    const end=buffer.indexOf('\0');
    const packet=JSON.parse(buffer.slice(0,end));
    buffer=buffer.slice(end+1);
    const callback=pending.get(packet.id);
    if(callback)callback(packet);
  }
});
function send(method,params={},sessionId){
  return new Promise((resolve,reject)=>{
    const id=++serial;
    const timeout=setTimeout(()=>reject(Error('Timeout '+method)),8000);
    pending.set(id,packet=>{
      clearTimeout(timeout);
      pending.delete(id);
      if(packet.error)reject(Error(packet.error.message)); else resolve(packet.result);
    });
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });
}
try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
  const page=(method,params)=>send(method,params,sessionId);
  async function read(expression){
    const response=await page('Runtime.evaluate',{expression,returnByValue:true});
    return response.result.value;
  }
  async function waitFor(expression){
    for(let i=0;i<300;i++){
      if(await read(expression))return;
      await sleep(50);
    }
    throw Error('Timeout '+expression);
  }
  async function key(key,code){
    for(const type of ['keyDown','keyUp']){
      await page('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode:code,
        ...(type==='keyDown'&&key==='Enter'?{text:'\r'}:{})});
    }
  }
  async function tab(selector){
    for(let n=0;n<16;n++){
      await key('Tab',9);
      if(await read('document.activeElement.matches('+JSON.stringify(selector)+')')){
        assert.ok(await read('parseFloat(getComputedStyle(document.activeElement).outlineWidth)>=2'),selector);
        return;
      }
    }
    throw Error('Unreachable '+selector);
  }

  async function theme(value){
    await page('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value}]});
    await sleep(100);
  }
  async function shot(name){
    const {data}=await page('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
    writeFileSync(folder+'/'+name+'.png',Buffer.from(data,'base64'));
  }
  const size=(width,height)=>page('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  const go=url=>page('Page.navigate',{url});
  const until=expression=>waitFor("document.querySelector('fieldset')?.disabled===false && ("+expression+")");
  const role=async org=>{
    await read("(()=>{const el=document.querySelector('#org');el.value='"+org+"';el.dispatchEvent(new Event('change',{bubbles:true}))})()");
    await until("document.querySelector('#org').value==='"+org+"'");
  };
  const click=async(name,expected)=>{
    const text=JSON.stringify(name);
    await until("[...document.querySelectorAll('button')].some(b=>!b.disabled&&b.textContent==="+text+")");
    await read("[...document.querySelectorAll('button')].find(b=>b.textContent==="+text+").click()");
    await until(expected);
  };
  const message=prefix=>"document.querySelector('[role=status]').textContent.startsWith("+JSON.stringify(prefix)+")";
  await size(1240,1100);
  await go(app.url);
  await until("!!document.querySelector('#land')");
  await tab('#land button');
  await key('Enter',13);
  await until(message("Landed"));
  await read("document.querySelector('#sensor input').value='5.4'");
  await click('Record reading',message("Sensor reading"));
  await click('Offer custody',message("Transfer offered"));
  await role(2);
  await click('Accept custody',message("Custody accepted"));
  await click('Split lots',message("Processed"));
  assert.equal(await read("document.querySelectorAll('.lot mark').length"),3);
  await click('Trace lot',message('Trace ready'));
  for(const mode of ['light','dark']){await theme(mode);await shot('processor-'+mode);}
  await click('Offer custody',message('Transfer offered'));
  await role(3);
  await click('Accept custody',message('Custody accepted'));
  await click('Mark sold',message('Sold'));
  await role(0);
  await click('Review recall',"!!document.querySelector('dl')");
  assert.equal(await read("document.querySelectorAll('.impact li').length"),2);
  await size(390,844);
  await sleep(100);
  assert.ok(await read('document.documentElement.scrollWidth<=390'));
  await shot('review-mobile');
  await click('Confirm recall',message('Recall issued'));
  assert.equal(await read("[...document.querySelectorAll('.lot')].filter(l=>l.innerText.includes('Recalled')).length"),3);
  await size(390,844);
  await sleep(100);
  assert.ok(await read('document.documentElement.scrollWidth<=390'));
  await shot('recall-mobile');
  console.log("PASS keyboard landing, simulated breach, two handoffs, split, trace, sale and three-lot recall");
} finally {
  try{await send('Browser.close');}finally{
    if(chrome.exitCode===null)chrome.kill();
    await app.close();
  }
}
