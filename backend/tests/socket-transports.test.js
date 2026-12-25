import {beforeAll,afterAll,test,expect} from '@jest/globals';
import {randomUUID} from 'node:crypto';
import {unlink} from 'node:fs/promises';
import {io as connect} from 'socket.io-client';
import request from 'supertest';
import {createStore} from '../src/store.js';
import {createHttpServer} from '../src/http-server.js';

let server,io,url;
const path='work/socket-test-'+randomUUID()+'.json';
beforeAll(async()=>{
 process.env.DEMO_DATA_FILE=path;
 const store=await createStore('demo');
 ({server,io}=createHttpServer(store));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 url='http://127.0.0.1:'+server.address().port;
});
afterAll(async()=>{
 if(io)await new Promise(resolve=>io.close(resolve));
 delete process.env.DEMO_DATA_FILE;
 try{await unlink(path);}catch(e){if(e.code!=='ENOENT')throw e;}
});

test.each(['polling','websocket'])('%s stays connected alongside API requests and notifications',async transport=>{
 const socket=connect(url,{transports:[transport],forceNew:true,reconnection:false,timeout:3000});
 try{
  await new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('connect_error',reject);});
  expect(socket.io.engine.transport.name).toBe(transport);
  await request(server).get('/api/dashboard').expect(200);
  await request(server).get('/api/business').expect(200);
  await request(server).get('/api/notifications').expect(200);
  const notification=new Promise(resolve=>socket.once('notification',resolve));
  await request(server).post('/api/tasks').send({name:'Transport check',projectId:'p1'}).expect(201);
  expect(await notification).toMatchObject({message:'New task: Transport check'});
  // Allow a follow-up polling cycle to complete while the API stays available.
  await new Promise(resolve=>setTimeout(resolve,100));
  expect(socket.connected).toBe(true);
  await request(server).get('/api/health').expect(200);
 }finally{socket.close();}
},10000);
