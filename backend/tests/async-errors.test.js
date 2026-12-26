import {test,expect} from '@jest/globals';
import request from 'supertest';
import {createApp} from '../src/app.js';
test('dashboard forwards an asynchronous store failure to the shared handler',async()=>{
 const store={list:async()=>{throw new Error('Workspace data unavailable');}};
 const response=await request(createApp(store)).get('/api/dashboard').expect(500);
 expect(response.body).toEqual({error:'Internal server error'});
});

test('invalid business input and malformed JSON return 400',async()=>{
 const app=createApp({});
 const invalid=await request(app).post('/api/customers').send({name:''}).expect(400);
 expect(typeof invalid.body.error).toBe('string');
 await request(app).post('/api/customers').type('json').send('{').expect(400);
});

test('missing related records and missing resource IDs return 404',async()=>{
 const app=createApp({get:async()=>null});
 const related=await request(app).post('/api/invoices').send({
  number:'TEST',customerId:'missing',amount:100,issuedDate:'2026-12-24'
 }).expect(404);
 expect(related.body.error).toMatch(/not found/i);
 await request(app).get('/api/customers/missing').expect(404);
});
