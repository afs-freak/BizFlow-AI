import express from 'express';
import multer from 'multer';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import {z} from 'zod';
import {parseEntity,parsePayment} from './validation.js';
import {analytics,businessData,logActivity,notify} from './business.js';
import {assistant,configured,embed,embeddingModel,businessSummary} from './ai.js';
const resources=['customers','employees','projects','tasks','invoices','interactions','business'];
const asyncRoute=handler=>(req,res,next)=>Promise.resolve().then(()=>handler(req,res,next)).catch(next);
function validateBusinessBody(req,_res,next){
 const key=req.params.resource;
 if(!resources.includes(key)||(req.method==='POST'&&key==='business'))return next();
 try{req.businessBody=parseEntity(key,req.body);next();}catch(e){next(e);}
}
export function createApp(store,{io,redis}={}){
 const app=express();app.use(express.json({limit:'1mb'}));
 app.use((req,res,next)=>{const start=Date.now();res.on('finish',()=>console.log(req.method,req.path,res.statusCode,Date.now()-start+'ms'));next();});
 app.get('/api/health',(_q,r)=>r.json({status:'ok',ai:configured()?'provider':'demo'}));
 app.get('/api/dashboard',asyncRoute(async(_q,r)=>{
   if(redis?.isReady){const cached=await redis.get('dashboard');if(cached)return r.json(JSON.parse(cached));}
   const d=await businessData(store);const result={...analytics(d),activities:d.activities.slice(-8).reverse(),business:d.business[0]};
   if(redis?.isReady)await redis.setEx('dashboard',20,JSON.stringify(result));r.json(result);
 }));
 app.get('/api/report/customer-status',async(_q,r,next)=>{try{
   if(store.customerCounts)return r.json(await store.customerCounts());
   const counts={};for(const c of await store.list('customers'))counts[c.status]=(counts[c.status]||0)+1;
   r.json(Object.entries(counts).map(([status,count])=>({_id:status,count})));
 }catch(e){next(e);}});
 app.get('/api/report/tasks',async(_q,r,next)=>{try{
   if(store.taskReport)return r.json(await store.taskReport());
   const d=await businessData(store);r.json(d.tasks.flatMap(t=>(t.assigneeIds?.length?t.assigneeIds:[null]).map(id=>({id:t.id,name:t.name,project:d.projects.find(p=>p.id===t.projectId)?.name,employee:d.employees.find(e=>e.id===id)?.name||null}))));
 }catch(e){next(e);}});
 app.get('/api/report/payments',async(_q,r,next)=>{try{
   const d=await businessData(store);
   const rows=store.paymentReport?await store.paymentReport():d.payments.map(p=>({...p,number:d.invoices.find(i=>i.id===p.invoiceId)?.number,customerId:d.invoices.find(i=>i.id===p.invoiceId)?.customerId}));
   r.json(rows.map(p=>({...p,customer:d.customers.find(c=>c.id===p.customerId)?.name||null})));
 }catch(e){next(e);}});
 app.get('/api/report/projects',async(_q,r,next)=>{try{if(store.projectReport)return r.json(await store.projectReport());const d=await businessData(store);r.json(d.projects.flatMap(p=>p.memberIds.map(id=>({id:p.id,name:p.name,employee:d.employees.find(e=>e.id===id)?.name}))));}catch(e){next(e);}});
 app.get('/api/:resource',async(q,r,next)=>{try{const key=q.params.resource;if(![...resources,'documents','activities','notifications','payments','conversations'].includes(key))return r.sendStatus(404);
  let rows=await store.list(key);if(q.query.search){const s=String(q.query.search).toLowerCase();rows=rows.filter(x=>JSON.stringify(x).toLowerCase().includes(s));}
  if(q.query.status)rows=rows.filter(x=>x.status===q.query.status);
  if(key==='documents')rows=rows.map(({content,chunks,text,...rest})=>rest);
  r.json(rows);
 }catch(e){next(e);}});
 app.get('/api/:resource/:id',async(q,r,next)=>{try{if(![...resources,'documents','conversations'].includes(q.params.resource))return r.sendStatus(404);const row=await store.get(q.params.resource,q.params.id);return row?r.json(row):r.sendStatus(404);}catch(e){next(e);}});
 const changed=async(key,message)=>{await logActivity(store,message,key,io);if(redis?.isReady)await redis.del('dashboard');};
 async function references(key,v){
   for(const [field,target] of [['customerId','customers'],['projectId','projects']]){
     if(v[field]&&!await store.get(target,v[field]))throw new Error('Related '+target+' record not found');
   }
   for(const id of [...(v.memberIds||[]),...(v.assigneeIds||[])])if(!await store.get('employees',id))throw new Error('Employee not found');
 }
 app.post('/api/:resource',validateBusinessBody,async(q,r,next)=>{if(['documents','assistant','summary'].includes(q.params.resource))return next();try{const key=q.params.resource;if(!resources.includes(key)||key==='business')return r.sendStatus(404);
  const value=q.businessBody;await references(key,value);if(key==='invoices')value.status='Unpaid';
  const row=await store.create(key,value);await changed(key,'Created '+(row.name||row.number||key));if(key==='tasks'&&(await store.list('business'))[0]?.taskNotificationsEnabled!==false)await notify(store,'New task: '+row.name,io);r.status(201).json(row);
 }catch(e){next(e);}});
 app.put('/api/:resource/:id',validateBusinessBody,async(q,r,next)=>{try{const key=q.params.resource;if(!resources.includes(key))return r.sendStatus(404);
  const value=q.businessBody;if(key==='invoices')delete value.status;await references(key,value);const row=await store.update(key,q.params.id,value);if(!row)return r.sendStatus(404);await changed(key,'Updated '+(row.name||row.number||key));r.json(row);
 }catch(e){next(e);}});
 app.delete('/api/:resource/:id',async(q,r,next)=>{try{const key=q.params.resource;if(!['customers','projects','tasks','documents','interactions'].includes(key))return r.sendStatus(404);
  const ok=await store.remove(key,q.params.id);if(!ok)return r.sendStatus(404);await changed(key,'Deleted '+key+' record');r.sendStatus(204);
 }catch(e){next(e);}});
 app.post('/api/invoices/:id/payments',async(q,r,next)=>{try{
  const p=parsePayment(q.body);const invoice=await store.get('invoices',q.params.id);if(!invoice)return r.sendStatus(404);
  let payment;if(store.recordPayment){payment=await store.recordPayment(invoice.id,p.amount,p.date,p.reference);}else{
    const paid=(await store.list('payments')).filter(x=>x.invoiceId===invoice.id).reduce((a,x)=>a+x.amount,0);
    if(paid+p.amount>invoice.amount)throw new Error('Payment exceeds balance');
    payment=await store.create('payments',{...p,invoiceId:invoice.id});await store.update('invoices',invoice.id,{status:paid+p.amount===invoice.amount?'Paid':'Partial'});
  }
  await changed('invoices','Payment recorded for '+invoice.number);if((await store.list('business'))[0]?.paymentNotificationsEnabled!==false)await notify(store,'Payment recorded for '+invoice.number,io);r.status(201).json(payment);
 }catch(e){next(e);}});
 const upload=multer({storage:multer.memoryStorage()});
 app.post('/api/documents',upload.single('file'),async(q,r,next)=>{try{
  if(!q.file)return r.status(400).json({error:'Choose a PDF file'});
  const parsed=await pdf(q.file.buffer);const text=parsed.text||'';const chunks=[];
  for(let i=0;i<text.length;i+=1200){const part=text.slice(i,i+1200);chunks.push({text:part,vector:await embed(part,{taskType:'RETRIEVAL_DOCUMENT'})});}
  const dimensions=chunks[0]?.vector.length||0;
  if(chunks.some(c=>c.vector.length!==dimensions))throw new Error('Embedding dimensions changed during upload. Please try again.');
  const row=await store.create('documents',{name:q.file.originalname,size:q.file.size,text,chunks,embeddingModel:dimensions?embeddingModel():undefined,embeddingDimensions:dimensions||undefined,content:q.file.buffer.toString('base64'),projectId:q.body.projectId||undefined,customerId:q.body.customerId||undefined});
  await changed('documents','Uploaded '+row.name);r.status(201).json({...row,content:undefined,chunks:undefined});
 }catch(e){next(e);}});
 app.get('/api/documents/:id/file',async(q,r,next)=>{try{const d=await store.get('documents',q.params.id);if(!d)return r.sendStatus(404);r.type('application/pdf').send(Buffer.from(d.content,'base64'));}catch(e){next(e);}});
 app.patch('/api/notifications/:id',async(q,r,next)=>{try{const row=await store.update('notifications',q.params.id,{read:true});return row?r.json(row):r.sendStatus(404);}catch(e){next(e);}});
 app.post('/api/summary',(_q,r,next)=>businessSummary(store).then(x=>r.json(x)).catch(next));
 app.post('/api/assistant',(q,r,next)=>assistant(q,r,store).catch(next));
 app.use((e,_q,r,_next)=>{const message=e instanceof z.ZodError?e.issues.map(x=>x.path.join('.')+': '+x.message).join('; '):e.message;r.status(400).json({error:message||'Request failed'});});
 return app;
}
