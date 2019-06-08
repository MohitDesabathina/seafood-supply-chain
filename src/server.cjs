"use strict";
const {createServer}=require("node:http");
const {mkdirSync,readFileSync}=require("node:fs");
const {open}=require("./ledger.cjs");
async function launch(path,port=8761){
  const db=open(path);
  const server=createServer(async(req,res)=>{
    const send=(status,data)=>{
      res.writeHead(status,{"Content-Type":"application/json"});
      res.end(JSON.stringify(data));
    };
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Security-Policy","default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    try{
      const host="127.0.0.1:"+req.socket.localPort;
      if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=="http://"+host))
        return send(403,{error:"Local requests only."});
      const route=req.url;
      if(req.method==="GET" && ["/","/app.js","/style.css"].includes(route)){
        const [path,type]=route==="/"?["ui/index.html","text/html"]:route==="/app.js"?[".runtime/app.js","text/javascript"]:["ui/style.css","text/css"];
        const asset=readFileSync(path);
        res.writeHead(200,{"Content-Type":type+"; charset=utf-8"});
        return res.end(asset);
      }
      if(req.method!=="POST"||!["/lots","/submit","/trace"].includes(route))return send(404,{error:"Unknown route."});
      if(req.headers["x-harbor"]!=="demo")return send(403,{error:"Missing intent."});
      if(req.headers["content-type"]!=="application/json")return send(415,{error:"Expected JSON."});
      let bytes=0;
      const chunks=[];
      for await(const chunk of req){
        bytes+=chunk.length;
        if(bytes>10000)return send(413,{error:"Request too large."});
        chunks.push(chunk);
      }
      let body;
      try{body=JSON.parse(Buffer.concat(chunks).toString());}
      catch{return send(400,{error:"Malformed data."});}
      if(!body || ![0,1,2,3].includes(body.org))return send(422,{error:"Choose a demo role."});
      if(route==="/lots")return send(200,await db.list(body.org));
      if(route==="/trace")return send(200,await db.trace(body.org,body.id));
      if(!body.action)return send(422,{error:"Missing action."});
      send(200,await db.submit(body.org,body.request,body.action));
    }catch(e){
      if(e.message==="Recall scope changed")return send(409,{error:"Lots changed. Review the recall again."});
      if(["Forbidden","Invalid input","Duplicate","Weight mismatch","Species mismatch","Missing lot",
        "Recalled","Inactive","Pending","Conflict","Invalid operation"].includes(e.message))
        return send(e.message==="Forbidden"?403:409,{error:e.message+". Refresh the queue or check the lot."});
      send(503,{error:"Storage unavailable. Retry the same action."});
    }
  });
  server.requestTimeout=12000;
  server.headersTimeout=8000;
  try{
    await new Promise((ok,fail)=>{
      server.once("error",fail);
      server.listen(port,"127.0.0.1",()=>{server.off("error",fail);ok();});
    });
  }catch(error){db.close();throw error;}
  return {url:"http://127.0.0.1:"+server.address().port,close:async()=>{
    await new Promise(resolve=>server.close(resolve));db.close();
  }};
}
module.exports={launch};
if(require.main===module){
  mkdirSync(".runtime",{recursive:true});
  launch(".runtime/harbor.sqlite").then(app=>{
    console.log("Harbor lite",app.url);
    process.once("SIGINT",()=>app.close());
    process.once("SIGTERM",()=>app.close());
  });
}
