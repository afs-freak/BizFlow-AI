import {beforeEach,afterEach,test,expect} from '@jest/globals';
import request from 'supertest';
import {randomUUID} from 'node:crypto';
import {unlink} from 'node:fs/promises';
import {createStore} from '../src/store.js';
import {createApp} from '../src/app.js';
let app,path;
beforeEach(async()=>{path='work/test-'+randomUUID()+'.json';process.env.DEMO_DATA_FILE=path;const store=await createStore('demo');app=createApp(store);});
afterEach(async()=>{try{await unlink(path);}catch(e){if(e.code!=='ENOENT')throw e;}delete process.env.DEMO_DATA_FILE;});
test('dashboard derives totals from business records',async()=>{const before=await request(app).get('/api/dashboard').expect(200);await request(app).post('/api/customers').send({name:'Test Studio',email:'test@example.com'}).expect(201);const after=await request(app).get('/api/dashboard').expect(200);expect(after.body.customers).toBe(before.body.customers+1);});
test('customer lifecycle and interaction history',async()=>{const c=(await request(app).post('/api/customers').send({name:'Test Studio'}).expect(201)).body;await request(app).put('/api/customers/'+c.id).send({name:'Updated Studio'}).expect(200);await request(app).post('/api/interactions').send({customerId:c.id,note:'Kickoff',date:'2026-12-24'}).expect(201);const list=(await request(app).get('/api/interactions')).body;expect(list.some(x=>x.customerId===c.id)).toBe(true);await request(app).delete('/api/customers/'+c.id).expect(204);});
test('project and task assignment',async()=>{const p=(await request(app).post('/api/projects').send({name:'New launch',memberIds:['e1']}).expect(201)).body;const t=(await request(app).post('/api/tasks').send({name:'Draft',projectId:p.id,assigneeIds:['e1']}).expect(201)).body;await request(app).put('/api/tasks/'+t.id).send({name:'Draft',projectId:p.id,status:'Done',assigneeIds:['e1']}).expect(200);});
test('invoice payment updates balance',async()=>{const i=(await request(app).post('/api/invoices').send({number:'TEST-1',customerId:'c1',amount:10000,issuedDate:'2026-12-24'}).expect(201)).body;await request(app).post('/api/invoices/'+i.id+'/payments').send({amount:10000,date:'2026-12-24'}).expect(201);const row=(await request(app).get('/api/invoices/'+i.id)).body;expect(row.status).toBe('Paid');});
test('demo assistant streams a labeled data summary',async()=>{const r=await request(app).post('/api/assistant').send({message:'Summary'}).expect(200);expect(r.text).toContain('Demo workspace summary');expect(r.text).toContain('event: done');});

test('invalid business fields use the shared error response',async()=>{
 const r=await request(app).post('/api/customers').send({name:''}).expect(400);
 expect(typeof r.body.error).toBe('string');
});
test('reports connect projects, tasks and payment records',async()=>{
 const projects=(await request(app).get('/api/report/projects').expect(200)).body;
 const tasks=(await request(app).get('/api/report/tasks').expect(200)).body;
 const payments=(await request(app).get('/api/report/payments').expect(200)).body;
 expect(projects.some(p=>p.employee)).toBe(true);
 expect(tasks.some(t=>t.project&&t.employee)).toBe(true);
 expect(payments.some(p=>p.number&&p.customer)).toBe(true);
});
test('customer status report counts seeded records',async()=>{
 const r=await request(app).get('/api/report/customer-status').expect(200);
 expect(r.body.reduce((sum,x)=>sum+x.count,0)).toBe(6);
});

test('customer list filters by search and status',async()=>{
 const r=await request(app).get('/api/customers').query({search:'Northstar',status:'Active'}).expect(200);
 expect(r.body).toHaveLength(1);
 expect(r.body[0].name).toBe('Northstar Studio');
});

describe('AI assistant request validation',()=>{
 test('rejects empty messages',async()=>{
  await request(app).post('/api/assistant').send({message:''}).expect(400);
 });

 test('rejects whitespace-only messages',async()=>{
  await request(app).post('/api/assistant').send({message:'   '}).expect(400);
 });

 test('rejects messages longer than 4000 characters',async()=>{
  await request(app).post('/api/assistant').send({message:'A'.repeat(4001)}).expect(400);
 });

 test('rejects unknown request properties',async()=>{
  await request(app).post('/api/assistant').send({message:'Hello',admin:true}).expect(400);
 });

 test('rejects conversation IDs longer than 100 characters',async()=>{
  await request(app).post('/api/assistant').send({
   message:'Hello',
   conversationId:'A'.repeat(101)
  }).expect(400);
 });
});
