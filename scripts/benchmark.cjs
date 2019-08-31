const {open}=require("../src/ledger.cjs");
const {mkdirSync,mkdtempSync,writeFileSync}=require("node:fs");
const {cpus,totalmem,release}=require("node:os");
const assert=require("node:assert/strict");
mkdirSync(".runtime",{recursive:true});
const folder=mkdtempSync(".runtime/perf-");
const db=open(folder+"/ledger.sqlite");
const report={utc:new Date().toISOString(),cpu:cpus()[0].model,memory:totalmem(),os:release(),node:process.version,seed:201906,samples:{}};
const submit=(org,action)=>db.submit(org,"sample-"+(++n),action);
let n=0,seed=201906;
const pick=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*250);};
async function bench(name,count,fn){
  const raw=[];
  for(let i=0;i<count;i++){
    const start=performance.now();
    await fn(i);
    raw.push(performance.now()-start);
  }
  const sorted=[...raw].sort((a,b)=>a-b);
  const percentile=p=>sorted[Math.ceil(count*p/100)-1];
  const stats={count,p50:percentile(50),p95:percentile(95),p99:percentile(99)};
  report.samples[name]={...stats,ms:raw};
  console.log(name,JSON.stringify(stats));
}
async function run(){
  console.log(folder);
  for(let i=0;i<250;i++){
    const id="F-"+i;
    await submit(1,{op:"land",id,grams:1500,species:"COD"});
    await submit(1,{op:"offer",id,to:2});
    await submit(2,{op:"accept",id});
    await submit(2,{op:"process",inputs:[id],outputs:{["A-"+i]:500,["B-"+i]:500,["C-"+i]:500}});
  }
  assert.equal((await db.list(0)).length,1000);
  await bench("trace",500,async()=>assert.equal((await db.trace(2,"C-"+pick())).affected.length,4));
  await bench("reading",250,async i=>submit(2,{op:"read",id:"A-"+pick(),tenths:i%51}));
  await bench("auditView",50,async()=>assert.equal((await db.list(0)).length,1000));
  await bench("recall",100,async i=>assert.equal((await submit(0,{op:"recall",id:"B-"+i})).ids.length,4));
  assert.equal((await db.list(0)).filter(x=>x.recalled).length,400);
  writeFileSync(folder+"/samples.json",JSON.stringify(report,null,2)+"\n");
}
run().finally(()=>db.close());
