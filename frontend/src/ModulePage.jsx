import React,{useEffect,useRef,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {Plus,Search,Edit3,Trash2,Upload,FileText,Eye,ReceiptText,MessageSquare,Settings2,Check,CreditCard} from 'lucide-react';
import {api,money,today,invoiceActivityLabel,getErrorMessage} from './api';
import {Modal,State,Badge,Progress,FormError} from './components';
import {validPage,recordPage} from './ui-utils.mjs';
const config={
 customers:{title:'Customer CRM',singular:'customer',desc:'Manage customer relationships and interaction history.',fields:[['name','Company name'],['contact','Contact name'],['email','Email','email'],['status','Status',['Active','Prospect','Archived']]]},
 projects:{title:'Projects',singular:'project',desc:'Plan delivery and monitor project progress.',fields:[['name','Project name'],['description','Description'],['customerId','Customer','customers'],['status','Status',['Planning','Active','Completed']],['progress','Progress (%)','number'],['deadline','Deadline','date'],['memberIds','Team members','employees[]']]},
 tasks:{title:'Tasks',singular:'task',desc:'Track work, deadlines and assignments.',fields:[['name','Task name'],['projectId','Project','projects'],['status','Status',['To do','In progress','Done']],['priority','Priority',['Low','Medium','High']],['deadline','Deadline','date'],['assigneeIds','Assignees','employees[]']]},
 invoices:{title:'Invoices',singular:'invoice',desc:'Manage billing and recorded payments.',fields:[['number','Invoice number'],['customerId','Customer','customers'],['projectId','Project','projects'],['amount','Amount (currency units)','number'],['issuedDate','Issue date','date'],['dueDate','Due date','date']]},
 documents:{title:'Documents',singular:'document',desc:'Store and find workspace PDF documents.'},
 employees:{title:'Team',singular:'team member',desc:'Manage the people in your workspace.',fields:[['name','Full name'],['email','Email','email'],['title','Job title']]},
 settings:{title:'Business settings',singular:'business profile',desc:'Update your workspace profile.',fields:[['name','Company name'],['currency','Currency',['USD','EUR','GBP','INR']],['logo','Logo URL','url'],['remindersEnabled','Daily reminders','boolean'],['taskNotificationsEnabled','Task notifications','boolean'],['paymentNotificationsEnabled','Payment notifications','boolean']]}
};
const refs=['customers','projects','employees'];
export function MissingRecordNotice({onDismiss}){
 return <p className="record-notice" role="status">That record could not be found. It may have been deleted. <button className="secondary" onClick={onDismiss}>Dismiss</button></p>;
}
function HoistingExamples(){
 const [examples,setExamples]=useState(null),[error,setError]=useState('');
 const load=async event=>{
  if(!event.currentTarget.open||examples)return;
  try{setError('');setExamples((await api.get('/concepts/hoisting')).data);}
  catch{setError('Unable to load the JavaScript examples.');}
 };
 return <details className="card settings-card concept-examples" onToggle={load}>
  <summary>JavaScript hoisting examples</summary>
  <p>Observed results from the backend invoice examples.</p>
  <p>Function declarations can be called before their declaration. A var binding
   starts as undefined until assignment. Accessing let or const before
   initialization throws a ReferenceError. Function expressions assigned to
   var cannot be called before assignment.</p>
  {error&&<p>{error}</p>}
  {examples&&<div className="detail-list">
   <div><b>Function declaration before definition</b><span>{examples.declarationResult}</span></div>
   <div><b>var before assignment</b><span>{examples.varBeforeAssignment} → {examples.subtotal}</span></div>
   <div><b>let / const before initialization</b><span>{examples.letBeforeInitialization} / {examples.constBeforeInitialization}</span></div>
   <div><b>Function expression before assignment</b><span>{examples.expressionBeforeAssignment} → {examples.expressionResult}</span></div>
  </div>}
 </details>;
}
function EvaluationExamples(){
 const [report,setReport]=useState(null),[error,setError]=useState(''),[running,setRunning]=useState(false);
 const run=async()=>{
  setRunning(true);setError('');
  try{setReport((await api.get('/evaluations/llm')).data);}
  catch{setError('Unable to run the evaluation. Please try again.');}
  finally{setRunning(false);}
 };
 return <details className="card settings-card concept-examples">
  <summary>LLM evaluation set</summary>
  <p>Run deterministic mock cases locally. This does not evaluate live model quality.</p>
  <button className="secondary" disabled={running} onClick={run}>{running?'Running…':'Run evaluation'}</button>
  {error&&<p role="alert">{error}</p>}
  {report&&<><p>{report.passed} passed, {report.failed} failed out of {report.total} cases.</p>
   <div className="detail-list">{report.results.map(result=><div key={result.id}><b>{result.id}</b><span>{result.passed?'Passed':'Failed'}</span></div>)}</div></>}
 </details>;
}
export default function ModulePage({type,onToast}){
 const c=config[type],key=type==='settings'?'business':type;
 const [params,setParams]=useSearchParams();
 const recordId=params.get('record'),handledRecord=useRef(null),selectedRow=useRef(null);
 const [rows,setRows]=useState(null),[lookup,setLookup]=useState({}),[error,setError]=useState(''),[search,setSearch]=useState(()=>params.get('search')||''),[filter,setFilter]=useState(''),[modal,setModal]=useState(null),[form,setForm]=useState({}),[busy,setBusy]=useState(false),[page,setPage]=useState(0),[sort,setSort]=useState('default'),[detail,setDetail]=useState(null);
 const [formError,setFormError]=useState('');
 useEffect(()=>{setFormError('');},[modal]);
 const load=()=>{setError('');Promise.all([api.get('/'+key),...refs.map(k=>api.get('/'+k))]).then(([r,...rest])=>{setRows(r.data);setLookup(Object.fromEntries(refs.map((k,i)=>[k,rest[i].data])));}).catch(e=>setError(getErrorMessage(e,'Unable to load records.')));};
 useEffect(()=>{load();setPage(0);},[type]);
 const open=(row=null)=>{const defaults={status:type==='customers'?'Active':type==='projects'?'Planning':type==='tasks'?'To do':undefined,priority:'Medium',progress:0,memberIds:[],assigneeIds:[],issuedDate:today(),deadline:today(),dueDate:today(),currency:'USD'};setForm(row?{...row,amount:row.amount===undefined?undefined:row.amount/100}:{...defaults});setModal({kind:'edit',row});};
 const set=(name,value)=>setForm(f=>({...f,[name]:value}));
 const save=async e=>{e.preventDefault();setFormError('');setBusy(true);try{
  if(modal.kind==='upload'){const fd=new FormData();fd.append('file',form.file);if(form.projectId)fd.append('projectId',form.projectId);if(form.customerId)fd.append('customerId',form.customerId);await api.post('/documents',fd);}
  else if(modal.kind==='payment'){await api.post('/invoices/'+modal.row.id+'/payments',{amount:Math.round(Number(form.amount)*100),date:form.date,reference:form.reference});}
  else if(modal.kind==='interaction'){await api.post('/interactions',{customerId:modal.row.id,note:form.note,date:form.date});}
  else {const data=Object.fromEntries((c.fields||[]).filter(([id])=>form[id]!==undefined).map(([id])=>[id,form[id]]));if(type==='invoices')data.amount=Math.round(Number(data.amount)*100);for(const f of c.fields||[]){if(f[2]==='number'&&type!=='invoices')data[f[0]]=Number(data[f[0]]||0);if(f[2]==='date'&&!data[f[0]])data[f[0]]=null;if(refs.includes(f[2])&&!data[f[0]])data[f[0]]=null;if(f[0]==='logo'&&!data[f[0]])data[f[0]]=null;}
   if(modal.row)await api.put('/'+key+'/'+modal.row.id,data);else await api.post('/'+key,data);}
  setModal(null);onToast('Changes saved');load();
 }catch(e){const message=getErrorMessage(e,modal.kind==='upload'?'Unable to upload the PDF. Please try again.':'Unable to save. Please try again.');
  if(['edit','upload','interaction'].includes(modal.kind))setFormError(message);else onToast(message);
 }finally{setBusy(false);}};
 const startCheckout=async row=>{
  setBusy(true);
  try{
   const response=await api.post('/invoices/'+row.id+'/checkout');
   setModal({kind:'checkout',row,session:response.data});
  }catch(e){onToast(getErrorMessage(e,'Unable to start sandbox checkout.'));}
  finally{setBusy(false);}
 };
 const confirmSandboxCheckout=async()=>{
  if(!modal?.session?.sessionId)return;
  setBusy(true);
  try{
   await api.post('/payments/sandbox/'+modal.session.sessionId+'/confirm');
   setModal(null);
   setDetail(null);
   load();
   onToast('Sandbox payment recorded successfully');
  }catch(e){onToast(getErrorMessage(e,'Sandbox payment could not be confirmed.'));}
  finally{setBusy(false);}
 };
 const closeModal=async()=>{
  if(busy)return;
  if(modal?.kind==='checkout'){
   setBusy(true);
   try{await api.post('/payments/sandbox/'+modal.session.sessionId+'/cancel');}
   catch(e){onToast(getErrorMessage(e,'Unable to cancel checkout.'));}
   finally{setBusy(false);}
  }
  setModal(null);
 };
 const simulateFailure=async()=>{
  if(!modal?.session?.sessionId||busy)return;
  setBusy(true);
  try{
   await api.post('/payments/sandbox/'+modal.session.sessionId+'/fail');
   setModal(null);
   onToast('Sandbox failure simulated. No payment was recorded.');
  }catch(e){onToast(getErrorMessage(e,'Unable to simulate failure.'));}
  finally{setBusy(false);}
 };
 const remove=async row=>{setBusy(true);try{await api.delete('/'+key+'/'+row.id);setModal(null);onToast('Record deleted');load();}catch(e){onToast(getErrorMessage(e,'Unable to complete the operation.'));}finally{setBusy(false);}};
 const showDetail=async row=>{setDetail({row,extra:null});const related={customers:['interactions','customerId'],projects:['tasks','projectId'],invoices:['payments','invoiceId']}[type];
 if(related){try{const r=await api.get('/'+related[0]);setDetail({row,extra:r.data.filter(x=>x[related[1]]===row.id)});}catch{setDetail({row,extra:[]});}}};
 const name=(k,id)=>lookup[k]?.find(x=>x.id===id)?.name||'—';
 const filtered=(rows||[]).filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase())&&(!filter||r.status===filter)).sort((a,b)=>sort==='name'?(a.name||a.number||'').localeCompare(b.name||b.number||''):sort==='deadline'?(a.deadline||'9999').localeCompare(b.deadline||'9999'):0);
 const currentPage=validPage(page,filtered.length);
 useEffect(()=>{if(page!==currentPage)setPage(currentPage);},[page,currentPage]);
 useEffect(()=>{
  if(!recordId){handledRecord.current=null;return;}
  if(!rows||handledRecord.current===recordId)return;
  handledRecord.current=recordId;
  const targetPage=recordPage(rows,recordId);
  if(targetPage===null)return;
  setSearch('');setFilter('');setSort('default');setPage(targetPage);
 },[recordId,rows]);
 useEffect(()=>{if(recordId)selectedRow.current?.scrollIntoView?.({block:'nearest'});},[recordId,rows,currentPage]);
 const clearRecord=()=>{if(!recordId)return;const next=new URLSearchParams(params);next.delete('record');setParams(next,{replace:true});};
 const recordMissing=!!recordId&&!!rows&&!rows.some(row=>row.id===recordId);
 const statuses=[...new Set((rows||[]).map(r=>r.status).filter(Boolean))];
 function field([id,label,kind]){
  const value=form[id]??'';
  if(kind==='boolean')return <label className="check-field" key={id}><input type="checkbox" checked={form[id]!==false} onChange={e=>set(id,e.target.checked)}/>{label}</label>;
  if(Array.isArray(kind))return <label key={id}>{label}<select value={value} onChange={e=>set(id,e.target.value)}>{kind.map(o=><option key={o}>{o}</option>)}</select></label>;
  if(kind?.endsWith('[]')){const opts=lookup[kind.slice(0,-2)]||[];return <label key={id}>{label}<select multiple value={form[id]||[]} onChange={e=>set(id,Array.from(e.target.selectedOptions,o=>o.value))}>{opts.map(o=><option value={o.id} key={o.id}>{o.name}</option>)}</select></label>;}
  if(refs.includes(kind))return <label key={id}>{label}<select value={value} required={id==='projectId'&&type==='tasks'||id==='customerId'&&type==='invoices'} onChange={e=>set(id,e.target.value)}><option value="">Select {kind.slice(0,-1)}</option>{(lookup[kind]||[]).map(o=><option value={o.id} key={o.id}>{o.name}</option>)}</select></label>;
  return <label key={id}>{label}<input type={kind||'text'} min={kind==='number'?0:undefined} max={id==='progress'?100:undefined} step={kind==='number'?'any':undefined} required={['name','number','email','issuedDate'].includes(id)} value={value} onChange={e=>set(id,e.target.value)}/></label>;
 }
 const primary=type==='settings'?null:type==='documents'?()=>{setForm({});setModal({kind:'upload'});}:()=>open();
 return <>
 <div className="welcome"><div><div className="eyebrow"><span className="eyedot"/> WORKSPACE</div><h1>{c.title}</h1><p>{c.desc}</p></div>{primary&&<button className="primary" onClick={primary}>{type==='documents'?<Upload size={17}/>:<Plus size={17}/>} {type==='documents'?'Upload PDF':'New '+c.singular}</button>}</div>
{recordMissing&&<MissingRecordNotice onDismiss={clearRecord}/>}
 {error?<State kind="error" text={error} onRetry={load}/>:!rows?<State kind="loading" text="Loading records…"/>:type==='settings'?<><section className="card settings-card"><h2>Business profile</h2><p>Workspace name and reporting currency.</p><div className="settings-row"><b>{rows[0]?.name}</b><span>{rows[0]?.currency}</span></div>{rows[0]&&<button className="secondary" onClick={()=>open(rows[0])}><Edit3 size={16}/> Edit profile</button>}</section><HoistingExamples/><EvaluationExamples/></>:
 <section className="card table-card"><div className="table-toolbar"><div className="search-box"><Search size={17}/><input placeholder={'Search '+c.title.toLowerCase()+'…'} value={search} onChange={e=>{clearRecord();setSearch(e.target.value);setPage(0);}}/></div>{type==='projects'&&<select className="small-select" value={sort} onChange={e=>{clearRecord();setSort(e.target.value);}}><option value="default">Default order</option><option value="name">Name</option><option value="deadline">Deadline</option></select>}{statuses.length>0&&<select className="small-select" value={filter} onChange={e=>{clearRecord();setFilter(e.target.value);setPage(0);}}><option value="">All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}</select>}</div>
 {!filtered.length?<State text="No matching records."/>:<div className="table-scroll"><table><thead><tr><th>Name</th><th>Details</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.slice(currentPage*10,currentPage*10+10).map(r=><tr key={r.id} ref={r.id===recordId?selectedRow:null} className={r.id===recordId?'selected-record':undefined}><td><div className="table-name"><span className="table-icon">{type==='documents'?<FileText size={17}/>:<ReceiptText size={17}/>}</span><b>{type==='invoices'?invoiceActivityLabel(r.number):(r.name||r.number)}</b></div></td>
 <td>{type==='projects'?<div className="table-progress"><Progress value={r.progress}/>{r.progress}%</div>:type==='tasks'?name('projects',r.projectId):type==='invoices'?money(r.amount):type==='customers'?r.email:type==='employees'?r.title:type==='documents'?Math.ceil(r.size/1024)+' KB':'—'}</td><td>{r.status?<Badge value={r.status}/>:r.priority?<Badge value={r.priority}/>: '—'}</td>
 <td><div className="row-actions">{type==='documents'?<a className="icon-btn" href={'/api/documents/'+r.id+'/file'} target="_blank" rel="noreferrer" aria-label="View PDF"><Eye size={16}/></a>:<button className="icon-btn" onClick={()=>showDetail(r)} aria-label="View details"><Eye size={16}/></button>}
 {type!=='documents'&&<button className="icon-btn" onClick={()=>open(r)} aria-label="Edit"><Edit3 size={16}/></button>}
  {type==='invoices'&&r.status!=='Paid'&&<><button className="icon-btn" disabled={busy} onClick={()=>startCheckout(r)} aria-label="Start sandbox checkout" title="Sandbox checkout"><CreditCard size={16}/></button><button className="icon-btn" disabled={busy} onClick={()=>{setForm({amount:r.amount/100,date:today()});setModal({kind:'payment',row:r});}} aria-label="Record payment"><ReceiptText size={16}/></button></>}
 {['customers','projects','tasks','documents'].includes(type)&&<button className="icon-btn" onClick={()=>setModal({kind:'delete',row:r})} aria-label="Delete"><Trash2 size={16}/></button>}</div></td></tr>)}</tbody></table></div>}
 <div className="pagination"><span>{filtered.length} records</span><div><button disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous</button><button disabled={(currentPage+1)*10>=filtered.length} onClick={()=>setPage(currentPage+1)}>Next</button></div></div></section>}
 {modal&&<Modal title={modal.kind==='delete'?'Delete record?':modal.kind==='upload'?'Upload PDF':modal.kind==='payment'?'Record payment':modal.kind==='checkout'?'Sandbox checkout':modal.kind==='interaction'?'Add interaction':(modal.row?'Edit ':'New ')+c.singular} onClose={closeModal}>
  {modal.kind==='checkout'?<><p><b>Sandbox payment simulation</b></p><p>Invoice: {modal.row.number}</p><p>Amount: <b>{money(modal.session.amount,modal.session.currency)}</b></p><p>Session status: {modal.session.status}</p><p>This is a simulated transaction. No real payment will be collected.</p><div className="modal-actions"><button type="button" className="secondary" disabled={busy} onClick={closeModal}>Cancel</button><button type="button" className="secondary" disabled={busy} onClick={simulateFailure}>Simulate failure</button><button type="button" className="primary" disabled={busy} onClick={confirmSandboxCheckout}><Check size={16}/>{busy?'Processing…':'Confirm sandbox payment'}</button></div></>:modal.kind==='delete'?<><p>Delete {modal.row.name||modal.row.number}? This cannot be undone.</p><div className="modal-actions"><button className="secondary" onClick={()=>setModal(null)}>Cancel</button><button className="danger" disabled={busy} onClick={()=>remove(modal.row)}>Delete</button></div></>:
 <form onSubmit={save}><FormError message={formError}/><div className="form-grid">
 {modal.kind==='edit'&&(c.fields||[]).map(field)}
 {modal.kind==='upload'&&<><label>PDF file<input type="file" accept="application/pdf,.pdf" required onChange={e=>set('file',e.target.files[0])}/></label>{field(['projectId','Project','projects'])}{field(['customerId','Customer','customers'])}</>}
 {modal.kind==='payment'&&<><label>Amount (currency units)<input type="number" min="0.01" step="0.01" required value={form.amount||''} onChange={e=>set('amount',e.target.value)}/></label>{field(['date','Payment date','date'])}{field(['reference','Reference'])}</>}
 {modal.kind==='interaction'&&<>{field(['note','Interaction note'])}{field(['date','Date','date'])}</>}
 </div><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal(null)}>Cancel</button><button className="primary" disabled={busy}><Check size={16}/> Save</button></div></form>}</Modal>}
 {detail&&<Modal title={detail.row.name||detail.row.number||'Record details'} onClose={()=>setDetail(null)}><div className="detail-list">{Object.entries(detail.row).filter(([k])=>!['id','createdAt','content'].includes(k)).map(([k,v])=><div key={k}><b>{k.replace(/([A-Z])/g,' $1')}</b><span>{Array.isArray(v)?v.join(', '):String(v??'—')}</span></div>)}</div>{['projects','invoices'].includes(type)&&<><h3>{type==='projects'?'Project tasks':'Payment history'}</h3>{detail.extra?.length?detail.extra.map(x=><p key={x.id}>{x.name||x.date} {x.amount?money(x.amount):x.status}</p>):<p>No related records yet.</p>}</>}{type==='customers'&&<><h3>Interaction history</h3>{detail.extra?.length?detail.extra.map(i=><p key={i.id}>{i.date}: {i.note}</p>):<p>No interactions yet.</p>}<button className="secondary" onClick={()=>{setModal({kind:'interaction',row:detail.row});setForm({date:today()});setDetail(null);}}><MessageSquare size={16}/> Add interaction</button></>}</Modal>}
 </>;
}
