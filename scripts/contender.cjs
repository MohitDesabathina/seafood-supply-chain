const {open}=require("../src/ledger.cjs");
const db=open(process.argv[2]);
process.on("message",async()=>{
  try{
    await db.submit(1,"transfer-"+process.argv[3],{op:"offer",id:"NET-1",to:Number(process.argv[3])});
    process.exitCode=0;
  }catch(e){process.exitCode=e.message==="Pending"?10:11;}
  finally{db.close();process.disconnect();}
});
process.send("ready");
