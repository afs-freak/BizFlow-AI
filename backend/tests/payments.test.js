import {beforeEach,afterEach,test,expect} from '@jest/globals';
import request from 'supertest';
import {randomUUID} from 'node:crypto';
import {unlink} from 'node:fs/promises';
import {createStore} from '../src/store.js';
import {createApp} from '../src/app.js';

let app,path;

beforeEach(async()=>{
 path='work/test-'+randomUUID()+'.json';
 process.env.DEMO_DATA_FILE=path;
 const store=await createStore('demo');
 app=createApp(store);
});

afterEach(async()=>{
 try{await unlink(path);}catch(e){if(e.code!=='ENOENT')throw e;}
 delete process.env.DEMO_DATA_FILE;
});

test('creates a sandbox checkout for the unpaid invoice balance',async()=>{
 const checkout=await request(app)
  .post('/api/invoices/i7/checkout')
  .expect(201);

 expect(checkout.body.sandbox).toBe(true);
 expect(checkout.body.status).toBe('sandbox_pending');
 expect(checkout.body.sessionId).toBeTruthy();
 expect(checkout.body.invoiceId).toBe('i7');
 expect(checkout.body.amount).toBe(125000);
});

test('confirms a sandbox checkout and updates the invoice',async()=>{
 const checkout=(await request(app)
  .post('/api/invoices/i7/checkout')
  .expect(201)).body;

 const confirmation=await request(app)
  .post('/api/payments/sandbox/'+checkout.sessionId+'/confirm')
  .expect(200);

 expect(confirmation.body.sandbox).toBe(true);
 expect(confirmation.body.status).toBe('sandbox_completed');
 expect(confirmation.body.payment.reference).toBe('SANDBOX-'+checkout.sessionId);

 const invoice=(await request(app)
  .get('/api/invoices/i7')
  .expect(200)).body;

 expect(invoice.status).toBe('Paid');
});

test('rejects a second confirmation of the same sandbox checkout',async()=>{
 const checkout=(await request(app)
  .post('/api/invoices/i7/checkout')
  .expect(201)).body;

 await request(app)
  .post('/api/payments/sandbox/'+checkout.sessionId+'/confirm')
  .expect(200);

 const duplicate=await request(app)
  .post('/api/payments/sandbox/'+checkout.sessionId+'/confirm')
  .expect(409);

 expect(duplicate.body.error).toContain('already been used');
});

test('rejects checkout creation for an invoice with no remaining balance',async()=>{
 const response=await request(app)
  .post('/api/invoices/i1/checkout')
  .expect(409);

 expect(response.body.error).toContain('no remaining balance');
});

test('rejects confirmation for an unknown sandbox session',async()=>{
 const response=await request(app)
  .post('/api/payments/sandbox/'+randomUUID()+'/confirm')
  .expect(404);

 expect(response.body.error).toContain('not found');
});