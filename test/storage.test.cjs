const test=require("node:test");
const assert=require("node:assert/strict");
const {fork}=require("node:child_process");
const {once}=require("node:events");
const {DatabaseSync}=require("node:sqlite");
const {mkdirSync,mkdtempSync,readFileSync,writeFileSync}=require("node:fs");
const {open}=require("../src/ledger.cjs");
const fixture=()=>{
  mkdirSync(".runtime",{recursive:true});
  return mkdtempSync(".runtime/check-")+"/data.sqlite";
};
const land={op:"land",id:"NET-1",species:"HAKE",grams:1000};

test("real Fabric shim loads the package entry point and generates transaction metadata",()=>{
  const Bootstrap=require("fabric-shim/lib/contract-spi/bootstrap");
  const Router=require("fabric-shim/lib/contract-spi/chaincodefromcontract");
  const info=Bootstrap.getInfoFromContract(process.cwd());
  const actual=new Router(info.contracts,info.serializers,{},info.title,info.version);
  assert.deepEqual(actual.metadata.contracts.Harbor.transactions.map(t=>t.name).sort(),["List","Submit","Trace"]);
});

test("independent connections race to offer one lot",async()=>{
  const path=fixture();
  const db=open(path);
  const workers=[];
  try{
    await db.submit(1,"original",land);
    const ready=[2,3].map(to=>{
      const child=fork("scripts/contender.cjs",[path,String(to)],{windowsHide:true});
      workers.push(child);
      return once(child,"message",{signal:AbortSignal.timeout(30000)});
    });
    await Promise.all(ready);
    const done=workers.map(w=>once(w,"exit",{signal:AbortSignal.timeout(30000)}));
    workers.forEach(w=>w.send("go"));
    const codes=(await Promise.all(done)).map(([code])=>code).sort((a,b)=>a-b);
    assert.deepEqual(codes,[0,10]);
    const [lot]=await db.list(1);
    assert.ok([2,3].includes(lot.pending));
    assert.equal(lot.events.length,2);
  }finally{
    workers.forEach(w=>{if(w.exitCode===null)w.kill();});
    db.close();
  }
});

test("second output failure rolls back parent and first output",async()=>{
  const path=fixture();
  const db=open(path),writer=new DatabaseSync(path);
  try{
    await db.submit(1,"land-one",land);
    await db.submit(1,"pass-one",{op:"offer",id:"NET-1",to:2});
    await db.submit(2,"take-one",{op:"accept",id:"NET-1"});
    await db.submit(2,"temp-one",{op:"read",id:"NET-1",tenths:52});
    const before=await db.list(2);
    writer.exec("CREATE TRIGGER fault BEFORE INSERT ON world WHEN NEW.k='lot:OUT-2' BEGIN SELECT RAISE(ABORT,'injected'); END");
    await assert.rejects(db.submit(2,"split-one",{op:"process",inputs:["NET-1"],outputs:{"OUT-1":800,"OUT-2":200}}),/injected/);
    assert.deepEqual(await db.list(2),before);
    assert.equal(writer.prepare("SELECT count(*) n FROM world WHERE k='receipt:2:split-one'").get().n,0);
    await db.submit(2,"split-one",{op:"process",inputs:["NET-1"],outputs:{"OUT-1":800,"OUT-3":200}});
    assert.ok((await db.list(2)).every(row=>row.alert));
    writer.exec("BEGIN IMMEDIATE");
    await assert.rejects(db.submit(1,"land-two",{...land,id:"NET-2"}),/locked/);
    writer.exec("ROLLBACK");
  }finally{writer.close();db.close();}
});

test("corrupt, unrelated and future-version files remain unchanged",()=>{
  for(const sql of ["","CREATE TABLE other(value TEXT)","PRAGMA user_version=100"]){
    const path=fixture();
    if(!sql)writeFileSync(path,"broken".repeat(1000));
    else{const db=new DatabaseSync(path);db.exec(sql);db.close();}
    const before=readFileSync(path);
    assert.throws(()=>open(path));
    assert.deepEqual(readFileSync(path),before);
  }
});
