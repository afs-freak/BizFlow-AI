import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import express from 'express';
import multer from 'multer';
import pdf from 'pdf-parse/lib/pdf-parse.js';
import {z} from 'zod';
import {ApplicationError} from './application-error.js';
import {parseEntity,parsePayment,parseDocumentMetadata} from './validation.js';import {CheckoutError} from './payments/provider.js';
import {createSandboxPaymentProvider} from './payments/sandbox-provider.js';
import {createPaymentCheckout} from './payments/checkout.js';
import {hoistingExamples} from './utils/javascript-concepts/index.js';
import {runEvaluationSet} from './evaluation/eval-sets.js';
import {analytics,businessData,logActivity,notify} from './business.js';
import {assistant,configured,embed,embeddingModel,businessSummary} from './ai.js';
import {hashPassword,verifyPassword} from './passwords.js';
import {issueToken,authenticateToken} from './auth.js';
const resources=['customers','employees','projects','tasks','invoices','interactions','business'];
const asyncRoute=handler=>(req,res,next)=>Promise.resolve().then(()=>handler(req,res,next)).catch(next);
function validateBusinessBody(req,_res,next){
 const key=req.params.resource;
 if(!resources.includes(key)||(req.method==='POST'&&key==='business'))return next();
 try{req.businessBody=parseEntity(key,req.body);next();}catch(e){next(e);}
}
export function createApp(store,{
  io,
  redis,
  paymentProvider=createSandboxPaymentProvider(),
  mockGatewayProvider=null
}={}){
 const checkout=createPaymentCheckout({store,provider:paymentProvider});
 const checkoutRoute=handler=>asyncRoute(async(req,res)=>{
   try{return await handler(req,res);}
   catch(error){
     if(error instanceof CheckoutError)return res.status(error.status).json({error:error.message});
     throw error;
   }
 });
 const app=express();app.use(express.json({limit:'1mb'}));
 app.use((req,res,next)=>{const start=Date.now();res.on('finish',()=>console.log(req.method,req.path,res.statusCode,Date.now()-start+'ms'));next();});
 app.get('/api/health',(_q,r)=>r.json({status:'ok',ai:configured()?'provider':'demo'}));
 app.get('/api/evaluations/llm',asyncRoute(async(_q,r)=>r.json(await runEvaluationSet())));
 app.get('/api/concepts/hoisting',(_q,r)=>r.json(hoistingExamples()));
 app.post('/api/auth/register',asyncRoute(async(req,res)=>{
   const input=z.object({
     name:z.string().trim().min(1).max(80),
     email:z.string().trim().email().max(254).transform(v=>v.toLowerCase()),
     password:z.string().min(8).max(72)
   }).parse(req.body);

   const passwordHash=await hashPassword(input.password);

   let user;
   try{
     user=await store.createUser({
       name:input.name,
       email:input.email,
       passwordHash
     });
   }catch(error){
     if(error.code==='DUPLICATE_EMAIL'){
       return res.status(409).json({error:'Email already registered'});
     }
     throw error;
   }

   const token=issueToken(user);
   res.status(201).json({
     token,
     user:{id:user.id,name:user.name,email:user.email}
   });
 }));

 app.post('/api/auth/login',asyncRoute(async(req,res)=>{
   const input=z.object({
     email:z.string().trim().email().max(254).transform(v=>v.toLowerCase()),
     password:z.string().min(1).max(72)
   }).parse(req.body);

   const user=await store.findUserByEmail(input.email);

   if(!user||!await verifyPassword(input.password,user.passwordHash)){
     return res.status(401).json({error:'Invalid email or password'});
   }

   const token=issueToken(user);
   res.json({
     token,
     user:{id:user.id,name:user.name,email:user.email}
   });
 }));

 app.get('/api/auth/me',authenticateToken,(req,res)=>{
   res.json({user:{id:req.user.id}});
 });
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
     if(v[field]&&!await store.get(target,v[field]))throw new ApplicationError(404,'Related '+target+' record not found');
   }
   for(const id of [...(v.memberIds||[]),...(v.assigneeIds||[])])if(!await store.get('employees',id))throw new ApplicationError(404,'Employee not found');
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
    if(paid+p.amount>invoice.amount)throw new ApplicationError(409,'Payment exceeds balance');
    payment=await store.create('payments',{...p,invoiceId:invoice.id});await store.update('invoices',invoice.id,{status:paid+p.amount===invoice.amount?'Paid':'Partial'});
  }
  await changed('invoices','Payment recorded for '+invoice.number);if((await store.list('business'))[0]?.paymentNotificationsEnabled!==false)await notify(store,'Payment recorded for '+invoice.number,io);r.status(201).json(payment);
 }catch(e){next(e);}});
 app.post('/api/invoices/:id/checkout',checkoutRoute(async(req,res)=>{
   const session=await checkout.create(req.params.id);

   res.status(201).json({
     sessionId:session.id,
     invoiceId:session.invoiceId,
     amount:session.amount,
     currency:session.currency,
     status:paymentProvider.name+'_pending',
     expiresAt:new Date(session.expiresAt).toISOString(),
     sandbox:paymentProvider.isSimulation
   });
 }));
 if(paymentProvider.name==='sandbox'&&paymentProvider.isSimulation){
 app.post('/api/payments/sandbox/:sessionId/cancel',checkoutRoute(async(req,res)=>{
   checkout.cancel(req.params.sessionId);
   res.json({status:'sandbox_cancelled',sandbox:true});
 }));
 app.post('/api/payments/sandbox/:sessionId/fail',checkoutRoute(async(req,res)=>{
   checkout.simulateFailure(req.params.sessionId);
   res.json({status:'sandbox_failed',sandbox:true});
 }));
 app.post('/api/payments/sandbox/:sessionId/confirm',checkoutRoute(async(req,res)=>{
   const {session,invoice,payment}=await checkout.confirm(req.params.sessionId);
   await changed('invoices','Sandbox payment recorded for '+invoice.number);
   res.status(200).json({
     status:paymentProvider.name+'_completed',
     sandbox:paymentProvider.isSimulation,
     sessionId:session.id,
     payment
   });
 }));
 }

 // Local mock gateway integration. Never connected to a live payment service.
if(mockGatewayProvider){
  app.post('/api/mock-gateway/invoices/:id/orders',
    asyncRoute(async(req,res)=>{
      const invoice=await store.get('invoices',req.params.id);

      if(!invoice){
        return res.status(404).json({error:'Invoice not found'});
      }

      const payments=await store.list('payments');
      const paid=payments
        .filter(payment=>payment.invoiceId===invoice.id)
        .reduce((sum,payment)=>sum+payment.amount,0);

      const amount=invoice.amount-paid;

      if(!Number.isSafeInteger(amount)||amount<=0){
        return res.status(409).json({error:'No remaining invoice balance'});
      }

      const currency=(await store.list('business'))[0]?.currency||'USD';

      const order=await mockGatewayProvider.createOrder({
        invoiceId:invoice.id,
        amount,
        currency
      });

      res.status(201).json({...order,mock:true});
    })
  );

  app.post('/api/mock-gateway/payments/verify',
    asyncRoute(async(req,res)=>{
      const input=z.object({
        orderId:z.string().min(1).max(100),
        paymentId:z.string().min(1).max(100),
        signature:z.string().regex(/^[a-f0-9]{64}$/i)
      }).strict().parse(req.body);

      const order=mockGatewayProvider.getOrder(input.orderId);

      if(!order||!mockGatewayProvider.verifyPayment(input)){
        return res.status(400).json({error:'Payment verification failed'});
      }

      const invoice=await store.get('invoices',order.invoiceId);

      if(!invoice){
        return res.status(404).json({error:'Invoice not found'});
      }

      const payments=await store.list('payments');
      const paid=payments
        .filter(payment=>payment.invoiceId===invoice.id)
        .reduce((sum,payment)=>sum+payment.amount,0);

      const currency=(await store.list('business'))[0]?.currency||'USD';

      if(order.amount!==invoice.amount-paid||order.currency!==currency){
        return res.status(409).json({error:'Invoice balance changed; create a new order'});
      }

      const payment=await store.recordPayment(
        invoice.id,
        order.amount,
        new Date().toISOString().slice(0,10),
        'MOCK-'+input.paymentId,
        input.paymentId
      );

      await changed('invoices','Mock gateway payment recorded for '+invoice.number);

      res.status(200).json({
        status:'mock_payment_completed',
        mock:true,
        payment
      });
    })
  );
}
 const upload=multer({
  storage:multer.memoryStorage(),
  limits:{
   fileSize:10*1024*1024,
   files:1
  },
  fileFilter:(_req,file,callback)=>{
   const isPdfExtension=/\.pdf$/i.test(file.originalname);
   const isPdfMime=file.mimetype==='application/pdf';

   if(!isPdfExtension||!isPdfMime){
  const error=new Error('Only PDF files are allowed');
  error.code='INVALID_FILE_TYPE';
  return callback(error);
}

   callback(null,true);
  }
 });
 app.post('/api/documents',upload.single('file'),async(q,r,next)=>{
  try {
    if(!q.file) {
      return r.status(400).json({error:'Choose a PDF file'});
    }

    if(
      q.file.buffer.length<5 ||
      q.file.buffer.subarray(0,5).toString()!=='%PDF-'
    ) {
      return r.status(400).json({error:'Invalid PDF file signature'});
    }

    const metadata=parseDocumentMetadata(q.body);

    if(metadata.projectId && !await store.get('projects',metadata.projectId)) {
      throw new ApplicationError(404,'Related project record not found');
    }

    if(metadata.customerId && !await store.get('customers',metadata.customerId)) {
      throw new ApplicationError(404,'Related customer record not found');
    }

    const parsed=await pdf(q.file.buffer);
    const text=parsed.text||'';
    const chunks=[];

    for(let i=0;i<text.length;i+=1200) {
      const part=text.slice(i,i+1200);
      chunks.push({
        text:part,
        vector:await embed(part,{taskType:'RETRIEVAL_DOCUMENT'})
      });
    }

    const dimensions=chunks[0]?.vector.length||0;

    if(chunks.some(c=>c.vector.length!==dimensions)) {
      throw new Error('Embedding dimensions changed during upload. Please try again.');
    }

    const row=await store.create('documents',{
      name:q.file.originalname,
      size:q.file.size,
      text,
      chunks,
      embeddingModel:dimensions?embeddingModel():undefined,
      embeddingDimensions:dimensions||undefined,
      content:q.file.buffer.toString('base64'),
      ...metadata
    });

    await changed('documents','Uploaded '+row.name);

    r.status(201).json({
      ...row,
      content:undefined,
      chunks:undefined
    });
  } catch(e) {
    next(e);
  }
});
 app.get('/api/documents/:id/file',async(q,r,next)=>{try{const d=await store.get('documents',q.params.id);if(!d)return r.sendStatus(404);r.type('application/pdf').send(Buffer.from(d.content,'base64'));}catch(e){next(e);}});
 app.patch('/api/notifications/:id',async(q,r,next)=>{try{const row=await store.update('notifications',q.params.id,{read:true});return row?r.json(row):r.sendStatus(404);}catch(e){next(e);}});
 app.post('/api/summary',(_q,r,next)=>businessSummary(store).then(x=>r.json(x)).catch(next));
 app.post('/api/assistant',(q,r,next)=>assistant(q,r,store).catch(next));

 // Serve the production frontend assets.
 const appDirectory=path.dirname(fileURLToPath(import.meta.url));
const frontendDist=path.resolve(appDirectory,'../../frontend/dist');
 app.use('/assets',express.static(path.join(frontendDist,'assets')));

 // Keep unknown API routes as API 404 responses.
 app.use('/api',(_req,res)=>res.sendStatus(404));

 // Render React pages on the server.

app.get('*',(req,res,next)=>{
  (async()=>{
    const template=readFileSync(path.join(frontendDist,'index.html'),'utf8');
    const serverEntry=pathToFileURL(path.join(frontendDist,'server','entry-server.js')).href;
    const {render}=await import(serverEntry);
    const {html}=render(req.originalUrl);

    const page=template.replace(
      '<div id="root"></div>',
      `<div id="root">${html}</div>`
    );

    res.status(200).type('html').send(page);
  })().catch(next);
});

 app.use((e,_q,r,next)=>{
   if(r.headersSent)return next(e);
     if(e instanceof multer.MulterError||e.code==='INVALID_FILE_TYPE'){
    return r.status(400).json({error:'Invalid PDF upload'});
  }
   if(e instanceof z.ZodError){
     const message=e.issues.map(x=>x.path.join('.')+': '+x.message).join('; ');
     return r.status(400).json({error:message||'Invalid request'});
   }
   if(e instanceof ApplicationError||e instanceof CheckoutError)return r.status(e.status).json({error:e.message});
   if(e.type==='entity.parse.failed')return r.status(400).json({error:'Invalid JSON request'});
   if(e.type==='entity.too.large')return r.status(413).json({error:'Request is too large'});
   return r.status(500).json({error:'Internal server error'});
 });
 return app;
}
