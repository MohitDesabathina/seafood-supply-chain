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

