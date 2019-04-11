const test=require("node:test");
const assert=require("node:assert/strict");
const {mkdtempSync,mkdirSync}=require("node:fs");
const {open}=require("../src/ledger.cjs");

function setup(t){
  mkdirSync(".runtime",{recursive:true});
  const path=mkdtempSync(".runtime/check-")+"/lots.sqlite";
  let db=open(path);
  t.after(()=>db.close());
  let n=0;
  const act=(org,data,key="request-"+(++n))=>db.submit(org,key,data);
  const land=(id,grams=100)=>act(1,{op:"land",id,grams,species:"COD"});
  const move=async(id,to=2,from=1)=>{
    await act(from,{op:"offer",id,to});
    await act(to,{op:"accept",id});
  };
  return {act,land,move,path,get db(){return db;},restart(){db.close();db=open(path);}};
}

test("custody boundaries, same-request retries and sensor threshold",async t=>{
  const s=setup(t);
  const row={op:"land",id:"LOT-1",grams:500,species:"COD"};
  await assert.rejects(s.act(2,row),/Forbidden/);
  const first=await s.act(1,row,"receipt-1");
  assert.deepEqual(await s.act(1,row,"receipt-1"),first);
  await assert.rejects(s.act(1,{...row,grams:20},"receipt-1"),/Conflict/);
  await assert.rejects(s.land("LOT-1"),/Duplicate/);
  await assert.rejects(s.land("BAD",-1));
  await assert.rejects(s.land("BAD",1.2));
  assert.equal((await s.db.list(2)).length,0);
  await s.act(1,{op:"offer",id:"LOT-1",to:2});
  assert.equal((await s.db.list(2))[0].pending,2);
  await assert.rejects(s.act(1,{op:"offer",id:"LOT-1",to:3}),/Pending/);
  await assert.rejects(s.act(3,{op:"accept",id:"LOT-1"}),/Forbidden/);
  await s.act(2,{op:"accept",id:"LOT-1"});
  assert.equal((await s.db.list(1)).length,0);
  await assert.rejects(s.act(1,{op:"read",id:"LOT-1",tenths:51}),/Forbidden/);
  const sample=tenths=>s.act(2,{op:"read",id:"LOT-1",tenths});
  await assert.rejects(sample(9999));
  await sample(40);
  assert.equal((await s.db.list(2))[0].alert,false);
  await sample(41);await sample(30);
  s.restart();
  const [lot]=await s.db.list(2);
  assert.equal(lot.alert,true);
  assert.equal(lot.tenths,30);
  assert.equal((await s.db.list(0))[0].events.length,6);
  await assert.rejects(s.db.trace(3,"LOT-1"),/Forbidden/);
});

test("split and merge conserve grams and recall reaches sold and in-transit siblings",async t=>{
  const s=setup(t);
  for(const id of ["A01","B01"]){await s.land(id);await s.move(id);}
  await s.land("OTHER");
  const process=(inputs,outputs)=>s.act(2,{op:"process",inputs,outputs});
  await assert.rejects(process(["A01","A01"],{X01:200}),/Invalid/);
  await assert.rejects(process(["A01"],{X01:90}),/Weight/);
  await assert.rejects(process(["A01"],{X01:40,B01:60}),/Duplicate/);
  assert.equal((await s.db.list(2)).length,2);
  await process(["A01"],{X01:40,Y01:60});
  await assert.rejects(process(["A01"],{Z01:100}),/Inactive/);
  await process(["X01","B01"],{M01:120,N01:20});
  await s.move("Y01",3,2);
  await s.act(3,{op:"sell",id:"Y01"});
  await s.act(2,{op:"offer",id:"N01",to:3});
  const trace=await s.db.trace(2,"M01");
  assert.equal(trace.impact,undefined);
  const first=(await s.db.trace(0,"M01")).impact;
  assert.deepEqual(first.totals,{sold:60,pending:20,held:120});
  assert.equal(first.lots.length,3);
  await s.act(2,{op:"read",id:"M01",tenths:44});
  await assert.rejects(s.act(0,{op:"recall",id:"M01",revision:first.revision}),/scope changed/);
  assert.equal((await s.db.list(0)).some(l=>l.recalled),false);
  const final=(await s.db.trace(0,"Y01")).impact;
  assert.notEqual(final.revision,first.revision);
  assert.equal(final.revision,(await s.db.trace(0,"M01")).impact.revision);
  assert.deepEqual(trace.origins,["A01","B01"]);
  assert.deepEqual(trace.affected,["A01","B01","M01","N01","X01","Y01"]);
  await assert.rejects(s.act(2,{op:"recall",id:"M01"}),/Forbidden/);
  await s.act(0,{op:"recall",id:"M01",revision:final.revision});
  s.restart();
  const rows=await s.db.list(0);
  assert.equal(rows.filter(r=>r.recalled).length,6);
  assert.equal(rows.find(r=>r.id==="Y01").state,"Sold");
  assert.equal(rows.find(r=>r.id==="OTHER").recalled,false);
  await assert.rejects(s.act(3,{op:"accept",id:"N01"}),/Recalled/);
  await assert.rejects(s.act(2,{op:"sell",id:"M01"}),/Recalled/);
});
