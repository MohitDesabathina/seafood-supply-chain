const test=require("node:test");
const assert=require("node:assert/strict");
const {mkdirSync,mkdtempSync}=require("node:fs");
const {launch}=require("../src/server.cjs");
test("HTTP origin, scoping, malformed input, restart and trace",async()=>{
  mkdirSync(".runtime",{recursive:true});
  const file=mkdtempSync(".runtime/http-")+"/test.sqlite";
  let app=await launch(file,0);
  const call=async(route,payload,status=200,headers={})=>{
    const response=await fetch(app.url+route,{method:"POST",headers:{"X-Harbor":"demo","Content-Type":"application/json",...headers},
      body:typeof payload==="string"?payload:JSON.stringify(payload)});
    assert.equal(response.status,status);
    return response.json();
  };
  try{
    assert.ok((await (await fetch(app.url)).text()).includes("Harbor"));
    const land={org:1,request:"create-lot",action:{op:"land",id:"HAKE-7",grams:80,species:"HAKE"}};
    await call("/submit",land,403,{Origin:"https://example.invalid"});
    await call("/submit",land,403,{"X-Harbor":""});
    await call("/submit",land,415,{"Content-Type":"text/plain"});
    await call("/submit","{",400);
    await call("/submit","z".repeat(11000),413);
    await call("/lots",{org:9},422);
    const first=await call("/submit",land);
    await app.close();app=await launch(file,0);
    assert.deepEqual(await call("/submit",land),first);
    assert.deepEqual(await call("/lots",{org:2}),[]);
    await call("/trace",{org:2,id:"HAKE-7"},403);
    assert.deepEqual((await call("/trace",{org:0,id:"HAKE-7"})).origins,["HAKE-7"]);
    await call("/submit",{org:0,request:"recall-01",action:{op:"recall",id:"HAKE-7"}});
    assert.equal((await call("/lots",{org:1}))[0].recalled,true);
  }finally{await app.close();}
});
