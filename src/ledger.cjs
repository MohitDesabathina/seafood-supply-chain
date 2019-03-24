"use strict";
const {DatabaseSync}=require("node:sqlite");
const {randomUUID}=require("node:crypto");
const {contracts,msps}=require("../chaincode/index.cjs");
function open(path){
  const db=new DatabaseSync(path,{timeout:1500});
  try{
    db.exec("PRAGMA synchronous=FULL;BEGIN IMMEDIATE");
    const version=db.prepare("PRAGMA user_version").get().user_version;
    const app=db.prepare("PRAGMA application_id").get().application_id;
    if(!version && !app && !db.prepare("SELECT 1 FROM sqlite_master").get()){
      db.exec(`CREATE TABLE world(k TEXT PRIMARY KEY,v BLOB NOT NULL) STRICT;
        PRAGMA application_id=1212240450;PRAGMA user_version=1`);
    }else if(version!==1||app!==1212240450)throw Error("Unsupported store");
    if(db.prepare("PRAGMA quick_check").get().quick_check!=="ok")throw Error("Damaged store");
    const find=db.prepare("SELECT v FROM world WHERE k=?");
    const put=db.prepare("INSERT INTO world VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v");
    const range=db.prepare("SELECT k,v FROM world WHERE k>=? AND k<? ORDER BY k");
    db.exec("COMMIT");
    const contract=new contracts[0]();
    let tail=Promise.resolve();
    function transact(org,method,...args){
      const run=tail.then(async()=>{
        if(!Number.isInteger(org)||!msps[org])throw Error("Forbidden");
        const tx=randomUUID();
        const writes=new Map();
        const ctx={clientIdentity:{getMSPID:()=>msps[org]},stub:{
          getTxID:()=>tx,
          getState:async key=>Buffer.from(find.get(key)?.v??[]),
          putState:async(key,bytes)=>{writes.set(key,bytes);},
          getStateByRange:async(low,high)=>{
            const cursor=range.iterate(low,high);
            return {next:async()=>{
              const row=cursor.next();
              return row.done?{done:true}:{done:false,value:{key:row.value.k,value:row.value.v}};
            },close:async()=>cursor.return()};
          }
        }};
        db.exec(method==="Submit"?"BEGIN IMMEDIATE":"BEGIN");
        try{
          const answer=JSON.parse(await contract[method](ctx,...args));
          for(const [key,bytes] of writes)put.run(key,bytes);
          db.exec("COMMIT");
          return answer;
        }catch(error){
          if(db.isTransaction)db.exec("ROLLBACK");
          throw error;
        }
      });
      tail=run.then(()=>{},()=>{});
      return run;
    }
    return {submit:(org,key,action)=>transact(org,"Submit",key,JSON.stringify(action)),
      list:org=>transact(org,"List"),trace:(org,id)=>transact(org,"Trace",id),close:()=>db.close()};
  }catch(e){if(db.isTransaction)db.exec("ROLLBACK");db.close();throw e;}
}
module.exports={open};
