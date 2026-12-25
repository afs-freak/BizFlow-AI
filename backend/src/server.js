import './config.js';
import {createClient} from 'redis';
import cron from 'node-cron';
import {createStore} from './store.js';
import {createHttpServer} from './http-server.js';
import {runDailyReminders} from './jobs/reminders.js';
import {parseRuntimeSettings} from './runtime-settings.js';
const runtime=parseRuntimeSettings(process.env);
const store=await createStore(runtime.mode);
let redis;
if(process.env.DATA_MODE==='database'&&process.env.REDIS_URL){redis=createClient({url:process.env.REDIS_URL});redis.on('error',e=>console.error('Redis:',e.message));await redis.connect();}
const {server,io}=createHttpServer(store,{redis,origin:process.env.FRONTEND_URL});
cron.schedule('0 9 * * *',async()=>{try{
 await runDailyReminders(store,io);
}catch(e){console.error('Reminder:',e.message);}});
server.listen(runtime.port,process.env.HOST||'127.0.0.1',()=>console.log('BizFlow API on port '+(process.env.PORT||4000)));
