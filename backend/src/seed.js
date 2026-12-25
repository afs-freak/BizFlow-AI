import './config.js';
import {PrismaClient} from '@prisma/client';
import {createStore} from './store.js';
import {seedData} from './seed-data.js';
if(process.env.DATA_MODE!=='database'){console.log('Demo data is created automatically on first use.');process.exit(0);}
const db=new PrismaClient();
await db.business.upsert({where:{id:'business'},update:{},create:{id:'business',name:'Acme Workspace',currency:'USD'}});
const store=await createStore('database');
if((await store.list('customers')).length){console.log('Workspace already contains customers; seed skipped.');await db.$disconnect();process.exit(0);}
const d=seedData(),map={};
for(const key of ['customers','employees','projects','tasks','invoices','payments']){
 map[key]={};
 for(const row of d[key]){
  const v={...row};delete v.id;
  if(v.customerId)v.customerId=map.customers[v.customerId];
  if(v.projectId)v.projectId=map.projects[v.projectId];
  if(v.invoiceId)v.invoiceId=map.invoices[v.invoiceId];
  if(v.memberIds)v.memberIds=v.memberIds.map(id=>map.employees[id]);
  if(v.assigneeIds)v.assigneeIds=v.assigneeIds.map(id=>map.employees[id]);
  const created=await store.create(key,v);map[key][row.id]=created.id;
 }
}
await db.$disconnect();console.log('Business seed complete.');process.exit(0);
