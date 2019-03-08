"use strict";
const {Contract}=require("fabric-contract-api");
const {createHash}=require("node:crypto");
const msps=["AuditMSP","Org1MSP","Org2MSP","Org3MSP"];
function check(ok,message="Invalid input"){
  if(!ok)throw new Error(message);
}
function role(ctx){
  const org=msps.indexOf(ctx.clientIdentity.getMSPID());
  check(org>=0,"Forbidden");
  return org;
}
function code(id){
  check(typeof id==="string" && /^[A-Z][A-Z0-9-]{1,31}$/.test(id));
  return id;
}
function weight(n){
  check(Number.isSafeInteger(n) && n>0 && n<=1000000000);
  return n;
}
function fields(a,names){
  check(a && typeof a==="object" && !Array.isArray(a) && Object.keys(a).sort().join(",")===names);
}
const read=async(ctx,k)=>{
  const value=await ctx.stub.getState(k);
  return value.length?JSON.parse(value.toString("utf8")):null;
};
const put=(ctx,k,v)=>ctx.stub.putState(k,Buffer.from(JSON.stringify(v)));
async function fetchLot(ctx,id){
  const lot=await read(ctx,"lot:"+code(id));
  check(lot,"Missing lot");
  return lot;
}
function visible(lot,org){
  return org===0 || lot.owner===org || lot.pending===org;
}
function active(lot){
  check(!lot.recalled,"Recalled");
  check(lot.state==="Active","Inactive");
}
function controlled(lot,org){
  active(lot);
  check(lot.owner===org,"Forbidden");
  check(lot.pending===null,"Pending");
}
function make(id,species,grams,owner,parents=[]){
  return {id:code(id),species,grams:weight(grams),owner,parents,children:[],state:"Active",
    pending:null,alert:false,tenths:null,recalled:false,events:[]};
}
async function graph(ctx,start,initial){
  const nodes=new Map();
  const pending=new Set([start]);
  for(const id of pending){
    const lot=initial && id===start?initial:await fetchLot(ctx,id);
    nodes.set(id,lot);
    for(const next of [...lot.parents,...lot.children])pending.add(next);
  }
  return nodes;
}
function review(nodes){
  const digest=createHash("sha256");
  const totals={sold:0,pending:0,held:0};
  const lots=[];
  for(const id of [...nodes.keys()].sort()){
    const lot=nodes.get(id);
    digest.update(JSON.stringify([id,lot.events.length,lot.events.at(-1).tx]));
    // Processed ancestors remain in the freeze scope but their grams
    // have already moved into their descendants.
    if(lot.children.length)continue;
    const bucket=lot.state==="Sold"?"sold":lot.pending!==null?"pending":"held";
    totals[bucket]+=lot.grams;
    check(Number.isSafeInteger(totals[bucket]));
    lots.push({id,bucket,grams:lot.grams,owner:lot.owner,pending:lot.pending,alert:lot.alert});
  }
  return {totals,lots,revision:digest.digest("hex")};
}
function reachable(nodes,id,edge){
  const visited=new Set([id]);
  for(const current of visited)for(const next of nodes.get(current)[edge])visited.add(next);
  return [...visited].sort();
}
class Harbor extends Contract {
  constructor(){super("Harbor");}
  async Submit(ctx,request,json){
    const org=role(ctx);
    check(typeof request==="string" && /^[a-zA-Z0-9_-]{8,80}$/.test(request));
    check(typeof json==="string" && Buffer.byteLength(json)<=8192);
    const key="receipt:"+org+":"+request;
    const previous=await read(ctx,key);
    if(previous){
      check(previous.json===json,"Conflict");
      return JSON.stringify(previous.result);
    }
    const a=JSON.parse(json);
    check(a && typeof a.op==="string");
    const changed=[];
    if(a.op==="land"){
      fields(a,"grams,id,op,species");
      check(org===1,"Forbidden");
      check(["COD","HAKE","TUNA"].includes(a.species));
      check(!await read(ctx,"lot:"+code(a.id)),"Duplicate");
      changed.push(make(a.id,a.species,a.grams,org));
    }else if(a.op==="process"){
      fields(a,"inputs,op,outputs");
      check(org===2,"Forbidden");
      check(Array.isArray(a.inputs) && a.inputs.length>=1 && a.inputs.length<=20 &&
        new Set(a.inputs).size===a.inputs.length && a.outputs && typeof a.outputs==="object" && !Array.isArray(a.outputs));
      const inputs=a.inputs.map(code).sort(),outputs=Object.keys(a.outputs).map(code).sort();
      check(outputs.length>=1 && outputs.length<=20);
      let grams=0,alert=false,species;
      for(const id of inputs){
        const source=await fetchLot(ctx,id);
        controlled(source,org);
        check(!species || species===source.species,"Species mismatch");
        species=source.species;
        source.children=outputs;
        source.state="Processed";
        changed.push(source);
        grams+=source.grams;
        alert=alert||source.alert;
      }
      for(const id of outputs){
        check(!await read(ctx,"lot:"+id),"Duplicate");
        const next=make(id,species,a.outputs[id],org,inputs);
        grams-=next.grams;
        next.alert=alert;
        changed.push(next);
      }
      check(grams===0,"Weight mismatch");
    }else if(a.op==="recall"){
      const reviewed=Object.hasOwn(a,"revision");
      fields(a,reviewed?"id,op,revision":"id,op");
      check(org===0,"Forbidden");
      const nodes=await graph(ctx,code(a.id));
      check(!nodes.get(a.id).recalled,"Recalled");
      if(reviewed)check(a.revision===review(nodes).revision,"Recall scope changed");
      for(const id of [...nodes.keys()].sort()){
        const lot=nodes.get(id);
        lot.recalled=true;
        changed.push(lot);
      }
    }else{
      const lot=await fetchLot(ctx,a.id);
      active(lot);
      if(a.op==="accept"){
        fields(a,"id,op");
        check(lot.pending===org,"Forbidden");
        lot.owner=org;lot.pending=null;
      }else{
        controlled(lot,org);
        if(a.op==="offer"){
          fields(a,"id,op,to");
          check([1,2,3].includes(a.to) && a.to!==org);
          lot.pending=a.to;
        }else if(a.op==="read"){
          fields(a,"id,op,tenths");
          check(Number.isInteger(a.tenths) && a.tenths>=-800 && a.tenths<=800);
          lot.tenths=a.tenths;
          lot.alert=lot.alert || a.tenths>40;
        }else if(a.op==="sell"){
          fields(a,"id,op");
          check(org===2 || org===3,"Forbidden");lot.state="Sold";
        }else throw Error("Invalid operation");
      }
      changed.push(lot);
    }
    const tx=ctx.stub.getTxID();
    for(const lot of changed){
      lot.events.push({tx,op:a.op,org,owner:lot.owner,pending:lot.pending,
        reading:a.op==="read"?a.tenths:null,source:a.op==="recall"?a.id:null});
      await put(ctx,"lot:"+lot.id,lot);
    }
    const result={tx,op:a.op,ids:changed.map(l=>l.id)};
    await put(ctx,key,{json,result});
    return JSON.stringify(result);
  }
  async List(ctx){
    const org=role(ctx);
    const iterator=await ctx.stub.getStateByRange("lot:","lot;");
    const lots=[];
    try{
      while(true){
        const {done,value}=await iterator.next();
        if(done)break;
        const lot=JSON.parse(Buffer.from(value.value).toString("utf8"));
        if(visible(lot,org))lots.push(lot);
      }
    }finally{await iterator.close();}
    return JSON.stringify(lots);
  }
  async Trace(ctx,id){
    const org=role(ctx);
    const lot=await fetchLot(ctx,id);
    check(visible(lot,org),"Forbidden");
    const nodes=await graph(ctx,id,lot);
    const upstream=reachable(nodes,id,"parents");
    const downstream=reachable(nodes,id,"children");
    return JSON.stringify({origins:upstream.filter(k=>nodes.get(k).parents.length===0),
      upstream,downstream,affected:[...nodes.keys()].sort(),
      ...(org===0?{impact:review(nodes)}:{})});
  }
}
module.exports={contracts:[Harbor],msps};
