const {fork}=require("node:child_process");
const {once}=require("node:events");
const {mkdirSync,mkdtempSync}=require("node:fs");
const {DatabaseSync}=require("node:sqlite");
const {open}=require("../src/ledger.cjs");
const assert=require("node:assert/strict");
async function run(){
  if(process.argv[2]){
    const db=open(process.argv[2]);
    await db.submit(1,"save-lot-01",{op:"land",id:"COD-01",species:"COD",grams:300});
    db.close();
    const raw=new DatabaseSync(process.argv[2]);
    raw.exec("BEGIN IMMEDIATE; UPDATE world SET v=x'0102'");
    process.send("uncommitted");
    setInterval(()=>{},1000);
    return;
  }
  mkdirSync(".runtime",{recursive:true});
  const path=mkdtempSync(".runtime/crash-")+"/check.sqlite";
  const worker=fork(__filename,[path],{windowsHide:true});
  const exit=once(worker,"exit");
  try{
    const [message]=await once(worker,"message",{signal:AbortSignal.timeout(30000)});
    assert.equal(message,"uncommitted");
  }finally{worker.kill("SIGKILL");await exit;}
  const db=open(path);
  try{
    const rows=await db.list(1);
    assert.equal(rows.length,1);assert.equal(rows[0].grams,300);
    const saved=await db.submit(1,"save-lot-01",{op:"land",id:"COD-01",species:"COD",grams:300});
    assert.equal(saved.tx,rows[0].events[0].tx);
    console.log("PASS process termination with pending write, reopen and receipt replay");
  }finally{db.close();}
}
run();
