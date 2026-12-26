import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Sparkles,Plus,Send,MessageSquare,Check,X,Database,ArrowRight} from 'lucide-react';
import {api} from './api';
import {State} from './components';
const suggestions=['Summarize my business','Which invoices are unpaid?','Show pending projects','Which tasks are overdue?'];
const connectionLabels={loading:'Checking assistant connection…',provider:'LLM provider configured',demo:'Demo summary mode',error:'Unable to check assistant connection'};
function HistoryList({threads,history,selectionError,select,refresh,id,selecting,busy}){
 return <div className="history-list">
  {history==='loading'&&<p role="status">Loading conversation history…</p>}
  {history==='error'&&<p role="alert">Could not load conversation history. <button className="secondary" onClick={refresh}>Retry history</button></p>}
  {selectionError&&<p role="alert">{selectionError}</p>}
  {history==='ready'&&!threads.length&&<p>No conversations yet.</p>}
  {threads.map(t=><button className={'thread '+(id===t.id?'chosen':'')} key={t.id} disabled={busy||!!selecting}
   onClick={()=>select(t)}><MessageSquare size={16}/><span>{selecting===t.id?'Opening…':t.messages?.find(m=>m.role==='user')?.content||'Conversation'}</span></button>)}
 </div>;
}
export default function Assistant(){
 const [threads,setThreads]=useState([]),[id,setId]=useState(null),[messages,setMessages]=useState([]),[input,setInput]=useState(''),[busy,setBusy]=useState(false),[mode,setMode]=useState('loading');
 const [history,setHistory]=useState('loading'),[selectionError,setSelectionError]=useState(''),[selecting,setSelecting]=useState(null);
 const bottom=useRef(null),requestRef=useRef(null),historyRequest=useRef(null),healthRequest=useRef(null),selection=useRef(0),selectingRef=useRef(false),mobileHistory=useRef(null),mounted=useRef(false);
 useEffect(()=>()=>requestRef.current?.abort("unmounted"),[]);
 const refresh=useCallback(()=>{
  if(historyRequest.current)return historyRequest.current;
  setHistory('loading');
  const pending=api.get('/conversations').then(r=>{if(mounted.current){setThreads(r.data.slice().reverse());setHistory('ready');}})
   .catch(()=>{if(mounted.current)setHistory('error');}).finally(()=>{if(historyRequest.current===pending)historyRequest.current=null;});
  historyRequest.current=pending;return pending;
 },[]);
 const checkConnection=useCallback(()=>{
  if(healthRequest.current)return healthRequest.current;
  setMode('loading');
  const pending=api.get('/health').then(r=>{if(mounted.current)setMode(['provider','demo'].includes(r.data.ai)?r.data.ai:'error');})
   .catch(()=>{if(mounted.current)setMode('error');}).finally(()=>{if(healthRequest.current===pending)healthRequest.current=null;});
  healthRequest.current=pending;return pending;
 },[]);
 useEffect(()=>{mounted.current=true;void refresh();void checkConnection();return ()=>{mounted.current=false;selection.current++;};},[refresh,checkConnection]);
 useEffect(()=>{bottom.current?.scrollIntoView({behavior:'smooth',block:'nearest'});},[messages]);
 const start=()=>{selection.current++;selectingRef.current=false;setSelecting(null);setSelectionError('');setId(null);setMessages([]);setInput('');};
 const select=async t=>{
  if(busy||selectingRef.current||t.id===id)return;
  const attempt=++selection.current;selectingRef.current=true;setSelecting(t.id);setSelectionError('');
  try{
   const r=await api.get('/conversations/'+encodeURIComponent(t.id));
   if(!mounted.current||attempt!==selection.current)return;
   setId(t.id);setMessages(r.data.messages||[]);setInput('');
   if(mobileHistory.current)mobileHistory.current.open=false;
  }catch{if(mounted.current&&attempt===selection.current)setSelectionError('Could not open that conversation. Please try again.');}
  finally{if(attempt===selection.current){selectingRef.current=false;if(mounted.current)setSelecting(null);}}
 };
 async function send(text){
  if(!text.trim()||busy||selectingRef.current)return;
  setInput('');setBusy(true);setMessages(m=>[...m,{role:'user',content:text},{role:'assistant',content:''}]);
  const controller=new AbortController();requestRef.current=controller;
  const configuredTimeout=Number(import.meta.env.VITE_CHAT_TIMEOUT_MS);
  const timeoutMs=Number.isSafeInteger(configuredTimeout)&&configuredTimeout>0?configuredTimeout:150000;
  const timer=setTimeout(()=>controller.abort('timeout'),timeoutMs);
  const patch=fn=>setMessages(m=>{const copy=m.slice();copy[copy.length-1]=fn({...copy[copy.length-1]});return copy;});
  let terminal=false,reader;
  try{
   const response=await fetch((import.meta.env.VITE_API_URL||'/api')+'/assistant',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:text,conversationId:id||undefined}),signal:controller.signal
   });
   if(!response.ok||!response.body)throw new Error('The assistant could not start. Please try again.');
   reader=response.body.getReader();const decoder=new TextDecoder();let buffer='';
   stream:while(true){
    const {value,done}=await reader.read();
    buffer+=done?decoder.decode():decoder.decode(value,{stream:true});
    const parts=buffer.split(/\r?\n\r?\n/);buffer=parts.pop();
    for(const part of parts){
     const lines=part.split(/\r?\n/);
     const event=lines.find(x=>x.startsWith('event:'))?.slice(6).trim();
     const raw=lines.filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trimStart()).join('\n');
     if(!raw)continue;
     const data=JSON.parse(raw);
     if(event==='delta')patch(m=>({...m,content:m.content+data}));
     if(event==='tool')patch(m=>({...m,tool:data}));
     if(event==='sources')patch(m=>({...m,sources:data}));
     if(event==='proposal')patch(m=>({...m,proposal:data}));
     if(event==='error'){terminal=true;patch(m=>({...m,content:'Unable to complete request. '+data}));break stream;}
     if(event==='done'){
      terminal=true;setId(data.conversationId);
      patch(m=>({...m,content:m.content||'The assistant returned no text.',usage:data.usage,cost:data.cost}));
      break stream;
     }
    }
    if(done)break;
   }
   if(!terminal)throw new Error('The response ended unexpectedly. Please try again.');
   refresh();
  }catch(e){
   const message=controller.signal.aborted
    ? controller.signal.reason==='timeout'?'The assistant took too long to respond. Please try again.':'Request cancelled.'
    : e instanceof SyntaxError?'The response was incomplete. Please try again.':e.message||'Unable to reach the assistant. Please try again.';
   patch(m=>({...m,content:message}));
  }finally{
   clearTimeout(timer);if(reader)void reader.cancel().catch(()=>{});
   if(requestRef.current===controller)requestRef.current=null;
   setBusy(false);
  }
 }
 async function confirm(index,proposal){try{await api.post('/projects',{...proposal,status:'Planning',progress:0,memberIds:[]});setMessages(m=>m.map((x,i)=>i===index?{...x,confirmed:true}:x));}catch(e){setMessages(m=>m.map((x,i)=>i===index?{...x,content:x.content+' '+(e.response?.data?.error||e.message)}:x));}}
 return <><div className="welcome"><div><div className="eyebrow"><span className="eyedot"/> BUSINESS INTELLIGENCE</div><h1>AI Assistant</h1><p>Explore your workspace and plan your next move.</p></div></div>
 <details className="mobile-chat-history" ref={mobileHistory}>
  <summary>Conversation history</summary>
  <HistoryList {...{threads,history,selectionError,select,refresh,id,selecting,busy}}/>
 </details>
 <div className="chat-layout card"><aside className="chat-sidebar"><button className="primary" disabled={busy} onClick={start}><Plus size={17}/> New conversation</button><h3>History</h3><HistoryList {...{threads,history,selectionError,select,refresh,id,selecting,busy}}/></aside>
 <section className="chat-main"><div className="chat-head"><span className="metric-icon violet"><Sparkles size={19}/></span><div><b>BizFlow Assistant</b><button className="secondary mobile-new-chat" disabled={busy} onClick={start}><Plus size={15}/> New chat</button><small role="status">{connectionLabels[mode]}</small>{mode==='error'&&<button className="secondary" onClick={checkConnection}>Retry connection</button>}</div></div>
 <div className="messages">{!messages.length?<div className="chat-empty"><div className="ai-orb"><Sparkles size={28}/></div><h2>How can I help your business?</h2><p>Ask about your workspace data or explore a suggested question.</p><div className="suggestions">{suggestions.map(s=><button key={s} onClick={()=>send(s)}>{s}<ArrowRight size={16}/></button>)}</div></div>:messages.map((m,i)=><div key={i} className={'message '+m.role}><div className="message-tag">{m.role==='user'?'You':'BizFlow AI'}</div><div className="bubble">{m.content||'Thinking…'}{m.tool&&<small className="tool-tag"><Database size={13}/> {m.tool}</small>}
 {m.sources?.length>0&&<small className="tool-tag"><Database size={13}/> Sources: {m.sources.join(', ')}</small>}
 {m.proposal&&<div className="proposal"><b>Proposed project</b><p>{m.proposal.name}</p><p>{m.proposal.description}</p>{m.confirmed?<span>Created</span>:<div className="modal-actions"><button className="secondary" onClick={()=>setMessages(a=>a.map((x,j)=>j===i?{...x,proposal:null}:x))}><X size={15}/> Dismiss</button><button className="primary" onClick={()=>confirm(i,m.proposal)}><Check size={15}/> Confirm</button></div>}</div>}
 {m.usage&&<small className="tool-tag">{m.usage.input+m.usage.output} tokens · ${m.cost?.toFixed(4)}</small>}</div></div>)}<div ref={bottom}/></div>
 <form className="composer" onSubmit={e=>{e.preventDefault();send(input);}}><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask about your business…"/>{busy?<button type="button" className="secondary" onClick={()=>requestRef.current?.abort("cancelled")}>Stop</button>:<button className="primary" disabled={!input.trim()} aria-label="Send"><Send size={17}/></button>}</form></section></div></>;
}
