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

