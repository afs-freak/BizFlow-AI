import {test,expect} from '@jest/globals';
import request from 'supertest';
import {createApp} from '../src/app.js';
test('dashboard forwards an asynchronous store failure to the shared handler',async()=>{
 const store={list:async()=>{throw new Error('Workspace data unavailable');}};
 const response=await request(createApp(store)).get('/api/dashboard').expect(400);
 expect(response.body).toEqual({error:'Workspace data unavailable'});
});
