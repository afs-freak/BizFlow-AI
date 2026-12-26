import {beforeEach,afterEach,test,expect} from '@jest/globals';
import request from 'supertest';
import {randomUUID} from 'node:crypto';
import {unlink} from 'node:fs/promises';
import {createStore} from '../src/store.js';
import {createApp} from '../src/app.js';
import {createSandboxPaymentProvider} from '../src/payments/sandbox-provider.js';
import {createMockGatewayProvider} from '../src/payments/mock-gateway-provider.js';

let app,path,store,mockGatewayProvider;

beforeEach(async()=>{
 path='work/test-'+randomUUID()+'.json';
 process.env.DEMO_DATA_FILE=path;
 store=await createStore('demo');
 mockGatewayProvider=createMockGatewayProvider();
 app=createApp(store,{mockGatewayProvider});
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

test('cancelling checkout prevents recording a payment',async()=>{
 const {body}=await request(app).post('/api/invoices/i7/checkout').expect(201);
 await request(app).post('/api/payments/sandbox/'+body.sessionId+'/cancel').expect(200);
 await request(app).post('/api/payments/sandbox/'+body.sessionId+'/confirm').expect(409);
 const invoice=await request(app).get('/api/invoices/i7').expect(200);
 expect(invoice.body.status).toBe('Unpaid');
});

test('expired sandbox sessions cannot be completed',()=>{
 let time=100;
 const provider=createSandboxPaymentProvider({now:()=>time,lifetimeMs:10});
 const session=provider.create('invoice',100,'USD');
 time=110;
 expect(()=>provider.begin(session.id)).toThrow('expired');
});

test('failed sandbox sessions cannot be reused',()=>{
 const provider=createSandboxPaymentProvider();
 const session=provider.create('invoice',100,'USD');
 provider.begin(session.id);
 provider.finish(session.id,'failed');
 expect(()=>provider.begin(session.id)).toThrow('already been used');
});

test('simulated payment failure leaves the invoice unpaid',async()=>{
 const {body}=await request(app).post('/api/invoices/i7/checkout').expect(201);
 const failure=await request(app).post('/api/payments/sandbox/'+body.sessionId+'/fail').expect(200);
 expect(failure.body).toMatchObject({sandbox:true,status:'sandbox_failed'});
 await request(app).post('/api/payments/sandbox/'+body.sessionId+'/confirm').expect(409);
 expect((await request(app).get('/api/invoices/i7').expect(200)).body.status).toBe('Unpaid');
});

test('checkout detects a balance change before recording',async()=>{
 const {body}=await request(app).post('/api/invoices/i7/checkout').expect(201);
 await request(app).post('/api/invoices/i7/payments').send({amount:100,date:'2026-12-24'}).expect(201);
 await request(app).post('/api/payments/sandbox/'+body.sessionId+'/confirm').expect(409);
 expect((await request(app).get('/api/invoices/i7').expect(200)).body.status).toBe('Partial');
});

test('recorded installments persist and move the invoice from partial to paid',async()=>{
 const first=await store.recordPayment('i7',25000,'2026-12-24','installment-1');
 expect(first).toMatchObject({invoiceId:'i7',amount:25000});
 expect((await store.get('invoices','i7')).status).toBe('Partial');
 await store.recordPayment('i7',100000,'2026-12-25','installment-2');
 const reopened=await createStore('demo');
 expect((await reopened.get('invoices','i7')).status).toBe('Paid');
 const payments=(await reopened.list('payments')).filter(p=>p.invoiceId==='i7');
 expect(payments.reduce((sum,p)=>sum+p.amount,0)).toBe(125000);
});

test('rejects duplicate gateway payment IDs without changing invoice balance', async () => {
  const paymentId = 'pay_test_duplicate_123';

  await store.recordPayment(
    'i7',
    25000,
    '2026-12-24',
    'gateway-payment-1',
    paymentId
  );

  await expect(
    store.recordPayment(
      'i7',
      25000,
      '2026-12-24',
      'gateway-payment-2',
      paymentId
    )
  ).rejects.toThrow('Gateway payment already recorded');

  const payments = (await store.list('payments'))
    .filter(payment => payment.invoiceId === 'i7');

  expect(payments.filter(
    payment => payment.gatewayPaymentId === paymentId
  )).toHaveLength(1);

  expect(payments.reduce(
    (total, payment) => total + payment.amount, 0
  )).toBe(25000);
});

test('a payment recording failure is returned without completing sandbox checkout',async()=>{
 const failingStore={
  get:async()=>({id:'i7',number:'INV-7',amount:125000}),
  list:async key=>key==='business'?[{currency:'USD'}]:[],
  recordPayment:async()=>{throw new Error('Recording failed');}
 };
 const failingApp=createApp(failingStore);
 const {body}=await request(failingApp).post('/api/invoices/i7/checkout').expect(201);
 await request(failingApp).post('/api/payments/sandbox/'+body.sessionId+'/confirm').expect(500);
 await request(failingApp).post('/api/payments/sandbox/'+body.sessionId+'/confirm').expect(409);
});

test('creates a mock gateway order for an unpaid invoice',async()=>{
 const order=await request(app)
  .post('/api/mock-gateway/invoices/i7/orders')
  .expect(201);

 expect(order.body.mock).toBe(true);
 expect(order.body.invoiceId).toBe('i7');
 expect(order.body.amount).toBe(125000);
 expect(order.body.id).toMatch(/^mock_order_/);
});

test('rejects an invalid mock gateway payment signature',async()=>{
 const order=(await request(app)
  .post('/api/mock-gateway/invoices/i7/orders')
  .expect(201)).body;

 await request(app)
  .post('/api/mock-gateway/payments/verify')
  .send({
   orderId:order.id,
   paymentId:'mock_pay_invalid',
   signature:'0'.repeat(64)
  })
  .expect(400);

 const payments=(await store.list('payments'))
  .filter(payment=>payment.invoiceId==='i7');

 expect(payments).toHaveLength(0);
});

test('verifies a mock gateway payment and prevents duplicate recording',async()=>{
 const order=(await request(app)
  .post('/api/mock-gateway/invoices/i7/orders')
  .expect(201)).body;

 const paymentId='mock_pay_test_123';
 const signature=mockGatewayProvider.createTestSignature(
  order.id,paymentId
 );

 const result=await request(app)
  .post('/api/mock-gateway/payments/verify')
  .send({orderId:order.id,paymentId,signature})
  .expect(200);

 expect(result.body.status).toBe('mock_payment_completed');
 expect(result.body.payment.gatewayPaymentId).toBe(paymentId);

 await request(app)
  .post('/api/mock-gateway/payments/verify')
  .send({orderId:order.id,paymentId,signature})
  .expect(409);

 const payments=(await store.list('payments'))
  .filter(payment=>payment.invoiceId==='i7');

 expect(payments).toHaveLength(1);
});