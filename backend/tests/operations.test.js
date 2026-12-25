import {test,expect,jest} from '@jest/globals';
import request from 'supertest';
import {parseRuntimeSettings} from '../src/runtime-settings.js';
import {runDailyReminders} from '../src/jobs/reminders.js';
import {seedData} from '../src/seed-data.js';
import {createApp} from '../src/app.js';

test('runtime settings use demo defaults and parse the port',()=>{
 expect(parseRuntimeSettings({})).toEqual({port:4000,mode:'demo'});
 expect(parseRuntimeSettings({PORT:'4100',DATA_MODE:'demo'})).toEqual({port:4100,mode:'demo'});
 expect(()=>parseRuntimeSettings({PORT:'invalid'})).toThrow();
});
test('database mode requires service endpoints',()=>{
 expect(()=>parseRuntimeSettings({DATA_MODE:'database'})).toThrow('DATABASE_URL');
 expect(parseRuntimeSettings({DATA_MODE:'database',DATABASE_URL:'postgresql://local/db',MONGODB_URI:'mongodb://local/db',REDIS_URL:'redis://local'}).mode).toBe('database');
});
test('daily reminders emit only unfinished tasks due today',async()=>{
 const created=[];const io={emit:jest.fn()};
 const store={list:async k=>k==='business'?[{}]:[
  {name:'Due',status:'To do',deadline:'2026-12-24'},
  {name:'Finished',status:'Done',deadline:'2026-12-24'},
  {name:'Later',status:'To do',deadline:'2026-12-25'}
 ],create:async(k,v)=>{created.push({k,...v});return v;}};
 expect(await runDailyReminders(store,io,new Date('2026-12-24T09:00:00Z'))).toBe(1);
 expect(created[0].message).toBe('Due today: Due');
 expect(io.emit).toHaveBeenCalledWith('notification',expect.objectContaining({message:'Due today: Due'}));
});
test('disabled reminders produce no notifications',async()=>{
 const store={list:async()=>[{remindersEnabled:false}],create:jest.fn()};
 expect(await runDailyReminders(store)).toBe(0);expect(store.create).not.toHaveBeenCalled();
});
test('dashboard caches reads and invalidates after a business change',async()=>{
 const data=seedData(),cache=new Map();
 const store={list:async k=>structuredClone(data[k]||[]),create:async(k,v)=>{const row={...v,id:'new-'+k};(data[k]??=[]).push(row);return row;}};
 const redis={isReady:true,get:jest.fn(async k=>cache.get(k)),setEx:jest.fn(async(k,_ttl,v)=>cache.set(k,v)),del:jest.fn(async k=>cache.delete(k))};
 const app=createApp(store,{redis});
 const first=await request(app).get('/api/dashboard').expect(200);
 await request(app).get('/api/dashboard').expect(200);
 expect(redis.setEx).toHaveBeenCalledTimes(1);
 await request(app).post('/api/customers').send({name:'New customer'}).expect(201);
 const next=await request(app).get('/api/dashboard').expect(200);
 expect(redis.del).toHaveBeenCalledWith('dashboard');
 expect(next.body.customers).toBe(first.body.customers+1);
});
