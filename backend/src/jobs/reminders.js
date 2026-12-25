import {notify} from '../business.js';
export async function runDailyReminders(store,io,now=new Date()){
 if((await store.list('business'))[0]?.remindersEnabled===false)return 0;
 const today=now.toISOString().slice(0,10);
 let count=0;
 for(const task of await store.list('tasks')){
  if(task.deadline===today&&task.status!=='Done'){
   await notify(store,'Due today: '+task.name,io);
   count++;
  }
 }
 return count;
}
