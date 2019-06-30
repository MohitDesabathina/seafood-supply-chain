import {createRoot} from "react-dom/client";
import {useEffect,useState} from "react";

const roles=["Recall desk","Landing crew","Processor","Retailer"];
const ops={land:"Landed",offer:"Transfer offered",accept:"Custody accepted",read:"Sensor reading",process:"Processed",recall:"Recall issued",sell:"Sold"};
const pendingKey="harbor.request";
const temperature=n=>n===null?"No reading":(n/10).toFixed(1)+" °C";
const uid=()=>"LOT-"+crypto.randomUUID().slice(0,8).toUpperCase();
async function request(route,body){
  const response=await fetch("/"+route,{method:"POST",headers:{"X-Harbor":"demo","Content-Type":"application/json"},
    body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(response.status>=500)throw Error();
  return response.json();
}
function Impact({impact}){
  const labels={sold:"Sold",pending:"Transfer pending",held:"In custody"};
  return <section className="impact" aria-label="Recall exposure">
    <h3>Recall exposure</h3>
    <p>Only final lots contribute weight. Processed inputs are still included in the freeze.</p>
    <div className="weights">{Object.entries(labels).map(([key,label])=>
      <div key={key}>{label}<strong>{impact.totals[key].toLocaleString()} g</strong></div>
    )}</div>
    <ul>{impact.lots.map(r=><li key={r.id}>
      <b>{r.id}</b> · {r.grams.toLocaleString()} g · {labels[r.bucket]} · {roles[r.owner]}
      {r.pending?" → "+roles[r.pending]:""}{r.alert?" · Temperature alert":""}
    </li>)}</ul>
  </section>;
}
function App(){
  const [org,setOrg]=useState(1);
  const [rows,setRows]=useState([]);
  const [selected,setSelected]=useState("");
  const [graph,setGraph]=useState();
  const [busy,setBusy]=useState(false);
  const [pending,setPending]=useState(()=>sessionStorage.getItem(pendingKey));
  const [message,setMessage]=useState("Loading ledger…");
  const [confirm,setConfirm]=useState(false);
  const [merge,setMerge]=useState("");
  const lot=rows.find(row=>row.id===selected);
  const available=rows.filter(row=>row.id!==selected && row.state==="Active" && !row.recalled && !row.pending &&
    row.owner===org && row.species===lot?.species);
  const total=(lot?.grams??0)+(available.find(r=>r.id===merge)?.grams??0);
  function choose(id){
    setSelected(id);setGraph(undefined);setMerge("");setConfirm(false);
  }
  async function refresh(role=org,focus=selected,note=""){
    setBusy(true);
    try{
      const next=await request("lots",{org:role});
      if(!Array.isArray(next))throw Error();
      setRows(next);setOrg(role);choose(next.some(r=>r.id===focus)?focus:next[0]?.id??"");
      setMessage(note);
    }catch{setRows([]);choose("");setMessage("Queue unavailable. Reload to try again.");}
    finally{setBusy(false);}
  }
  useEffect(()=>{refresh();},[]);
  async function submit(action){
    if(busy)return;
    const body=action?{org,action,request:crypto.randomUUID()}:JSON.parse(pending);
    setBusy(true);
    try{
      const encoded=JSON.stringify(body);
      sessionStorage.setItem(pendingKey,encoded);
      setPending(encoded);
      const result=await request("submit",body);
      sessionStorage.removeItem(pendingKey);
      setPending(null);
      const focus=body.action.op==="process"?Object.keys(body.action.outputs)[0]:body.action.id;
      await refresh(body.org,focus,result.error??ops[result.op]+" · "+result.ids.length+" lot(s)");
    }catch{setMessage("Response unavailable. Retry the saved request.");}
    finally{setBusy(false);}
  }
  async function trace(review=false){
    setBusy(true);
    setConfirm(false);
    try{
      const result=await request("trace",{org,id:lot.id});
      if(!result.affected)throw Error();
      setGraph(result);
      if(review===true&&result.impact?.revision)setConfirm(true);
      setMessage("Trace ready · "+result.affected.length+" related lots");
    }catch{setGraph(undefined);setMessage("Unable to trace this lot.");}
    finally{setBusy(false);}
  }
  const free=lot && !lot.recalled && lot.state==="Active" && lot.owner===org && !lot.pending;
  return <>
    <header><strong>≋ &nbsp; Harbor</strong><span>Lite ledger · Synthetic data</span></header>
    <main>
    <div className="bar"><div><small>SEAFOOD TRACEABILITY</small><h1>Custody log</h1></div>
      <label>Demo organization<select id="org" disabled={busy||!!pending} value={org} onChange={e=>refresh(Number(e.target.value),"")}>
        {roles.map((role,i)=><option key={i} value={i}>{role}</option>)}
      </select></label>
    </div>
    <div className="bar"><p>Simulated readings above 4.0 °C flag a lot for review.</p><button disabled={busy||!!pending} className="plain" onClick={()=>refresh()}>Refresh</button></div>
    <div role="status">{message}</div>
    {pending&&!busy&&<button onClick={()=>submit()}>Retry same request</button>}
    <fieldset disabled={busy||!!pending}>
    {org===1&&<form id="land" onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      submit({op:"land",id:uid(),species:data.get("species"),grams:Number(data.get("grams"))});
    }}>
      <label>Species<select name="species"><option>COD</option><option>HAKE</option><option>TUNA</option></select></label>
      <label>Weight (g)<input required type="number" name="grams" min="1" max="1000000000" defaultValue="1500"/></label>
      <button>Land catch</button>
    </form>}
    <div className="layout"><section><h2>My lots · {rows.length}</h2>
      {!rows.length&&<p>No lots in this queue.</p>}
      <div className="list">{rows.map(r=><button key={r.id} className="lot" aria-pressed={selected===r.id} onClick={()=>choose(r.id)}>
        <b>{r.id}</b><span>{r.species} · {r.grams} g</span>
        <span>{r.pending===org?"Incoming":r.pending?"In transit":r.state}</span>
        {r.alert&&<mark>Temperature alert</mark>}{r.recalled&&<mark>Recalled</mark>}
      </button>)}</div>
    </section>
    <section className="detail">{lot?<><div className="bar"><h2>{lot.id}</h2><button className="plain" onClick={trace}>Trace lot</button></div>
      <p>{lot.species} · {lot.grams} g · {lot.state}</p>
      <p>Custodian · {roles[lot.owner]}{lot.pending?" → "+roles[lot.pending]:""}</p>
      <p>Latest reading · {temperature(lot.tenths)}</p>
      {lot.alert&&<mark>Temperature alert</mark>} {lot.recalled&&<mark>Recalled · handling frozen</mark>}
      {graph&&<dl>{["origins","upstream","downstream","affected"].map(key=><div key={key}><dt>{key}</dt><dd>{graph[key].join(", ")}</dd></div>)}</dl>}
      {lot.pending===org&&!lot.recalled&&<button onClick={()=>submit({op:"accept",id:selected})}>Accept custody</button>}
      {free&&<>
        <form key={"read"+selected} id="sensor" onSubmit={e=>{e.preventDefault();
          submit({op:"read",id:selected,tenths:Math.round(10*Number(new FormData(e.currentTarget).get("temp")))});
        }}><label>Temperature (°C)<input type="number" name="temp" required step="0.1" min="-80" max="80" defaultValue="3.0"/></label><button>Record reading</button></form>
        <form key={"offer"+org+selected} onSubmit={e=>{e.preventDefault();submit({op:"offer",id:selected,to:Number(new FormData(e.currentTarget).get("target"))});}}>
          <label>Transfer to<select name="target" defaultValue={org===3?2:org+1}>
          {[1,2,3].filter(n=>n!==org).map(n=><option key={n} value={n}>{roles[n]}</option>)}</select></label>
          <button>Offer custody</button>
        </form>
        {org===2&&<form id="split" onSubmit={e=>{e.preventDefault();
          const grams=Number(new FormData(e.currentTarget).get("portion"));
          submit({op:"process",inputs:merge?[selected,merge]:[selected],outputs:{[uid()]:grams,[uid()]:total-grams}});
        }}>
          <label>Combine with<select value={merge} onChange={e=>setMerge(e.target.value)}><option value="">This lot only</option>
            {available.map(r=><option value={r.id} key={r.id}>{r.id} · {r.grams} g</option>)}</select></label>
          <label>First portion of {total} g<input key={total} name="portion" type="number" min="1" max={total-1} required defaultValue={Math.floor(total/2)}/></label>
          <button disabled={total<2}>Split lots</button>
        </form>}
        {org!==1&&<button className="plain" onClick={()=>submit({op:"sell",id:selected})}>Mark sold</button>}
      </>}
      {org===0&&graph?.impact&&<Impact impact={graph.impact}/>}
      {org===0&&!lot.recalled&&(!confirm?<button className="danger" onClick={()=>trace(true)}>Review recall</button>:
        graph&&<div><p>Freeze all {graph.affected.length} related lots, including siblings and sold records?</p>
          <button className="danger" onClick={()=>submit({op:"recall",id:selected,revision:graph.impact.revision})}>Confirm recall</button>
          <button className="plain" onClick={()=>setConfirm(false)}>Cancel</button></div>)}
      <h3>Activity</h3><ol>{lot.events.toReversed().map(event=><li key={event.tx}><b>{ops[event.op]}</b> · {roles[event.org]}
        {event.reading!==null?" · "+temperature(event.reading):""}{event.pending?" → "+roles[event.pending]:""}</li>)}</ol>
    </>:<p>Select a lot to review its history.</p>}</section></div>
    </fieldset></main>
  </>;
}
createRoot(document.querySelector("#app")).render(<App/>);
