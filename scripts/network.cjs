"use strict";
const {spawnSync}=require("node:child_process");
const {readFileSync,existsSync}=require("node:fs");
const {randomUUID,createPrivateKey}=require("node:crypto");
const grpc=require("@grpc/grpc-js");
const {connect,signers}=require("@hyperledger/fabric-gateway");
const assert=require("node:assert/strict");
const config=".runtime/fabric-local.json";
const ids=["AuditMSP","Org1MSP","Org2MSP","Org3MSP"];
function preflight(){
  const docker=spawnSync("docker",["--version"],{encoding:"utf8",timeout:10000,windowsHide:true});
  if(docker.status!==0 || !existsSync(config)){
    console.error("BLOCKED Fabric verification. Docker CLI "+(docker.status===0?"available":"missing")+
      ". Dedicated local network configuration "+(existsSync(config)?"available.":"missing."));
    process.exitCode=2;
    return;
  }
  const options=JSON.parse(readFileSync(config,"utf8"));
  assert.equal(options.syntheticOnly,true);
  assert.equal(options.channel,"harbor-lab");
  assert.equal(options.chaincode,"harbor");
  return options;
}
function clientFor(entry,mspId){
  assert.ok(Number.isInteger(entry.port) && entry.port>1024 && entry.port<=65535);
  assert.match(entry.host,/^[a-z0-9.-]+$/);
  const identity={mspId,credentials:readFileSync(entry.certificate)};
  const signer=signers.newPrivateKeySigner(createPrivateKey(readFileSync(entry.key)));
  const client=new grpc.Client("127.0.0.1:"+entry.port,grpc.credentials.createSsl(readFileSync(entry.tlsRoot)),
    {"grpc.ssl_target_name_override":entry.host});
  const deadline=()=>({deadline:Date.now()+25000});
  const gateway=connect({client,identity,signer,endorseOptions:deadline,submitOptions:deadline,
    evaluateOptions:deadline,commitStatusOptions:deadline});
  return {contract:gateway.getNetwork("harbor-lab").getContract("harbor","Harbor"),
    close(){gateway.close();client.close();}};
}
async function run(){
  const settings=preflight();
  if(!settings)return;
  const clients=[];
  try{
    for(const msp of ids)clients.push(clientFor(settings.members[msp],msp));
    const id="F-"+randomUUID().replaceAll("-","").slice(0,16).toUpperCase();
    async function write(org,action){
      const submit=await clients[org].contract.submitAsync("Submit",{arguments:[randomUUID(),JSON.stringify(action)]});
      const status=await submit.getStatus();
      assert.equal(status.successful,true);
      const response=JSON.parse(Buffer.from(submit.getResult()).toString());
      assert.equal(response.tx,status.transactionId);
      console.log("Committed",action.op,status.transactionId,String(status.blockNumber));
    }
    await write(1,{op:"land",id,species:"COD",grams:1000});
    await write(1,{op:"offer",id,to:2});
    await write(2,{op:"accept",id});
    await write(2,{op:"read",id,tenths:51});
    const a=id+"-A",b=id+"-B";
    await write(2,{op:"process",inputs:[id],outputs:{[a]:700,[b]:300}});
    await write(2,{op:"offer",id:a,to:3});
    await write(3,{op:"accept",id:a});
    await write(3,{op:"sell",id:a});
    await write(0,{op:"recall",id:b});
    const trace=JSON.parse(Buffer.from(await clients[0].contract.evaluateTransaction("Trace",a)).toString());
    assert.deepEqual(trace.affected,[id,a,b]);
    const audit=JSON.parse(Buffer.from(await clients[0].contract.evaluateTransaction("List")).toString());
    assert.equal(audit.filter(row=>trace.affected.includes(row.id)&&row.alert&&row.recalled).length,3);
    console.log("PASS Fabric commits and recall");
  }finally{for(const client of clients)client.close();}
}
run().catch(()=>{console.error("Fabric integration failed. Verify dedicated test identities and commit status.");process.exitCode=1;});
