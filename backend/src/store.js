import {randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {seedData} from './seed-data.js';
import {mongoModels,connectMongo} from './models.js';
const mongoKeys=new Set(['customers','interactions','documents','conversations','activities']);
const sqlKeys={employees:'employee',projects:'project',tasks:'task',invoices:'invoice',payments:'payment',notifications:'notification',business:'business'};
const clean=(row)=>{if(!row)return null; const r={...row}; if(r._id){r.id=String(r._id);delete r._id;} return r;};
export async function createStore(mode='demo') {
  if(mode==='demo'){
    const path=process.env.DEMO_DATA_FILE||fileURLToPath(new URL('../../backend/data/demo.json',import.meta.url));
    let data; try{data=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;data=seedData();}
    let queue=Promise.resolve();
    const save=()=>{const snapshot=JSON.stringify(data); queue=queue.then(async()=>{await mkdir(dirname(path),{recursive:true});await writeFile(path,snapshot);});return queue;};
    return {
      async list(key){return structuredClone(data[key]||[]);},
      async get(key,id){return structuredClone((data[key]||[]).find(x=>x.id===id)||null);},
      async create(key,value){const row={...value,id:randomUUID(),createdAt:new Date().toISOString()};(data[key]??=[]).push(row);await save();return structuredClone(row);},
      async update(key,id,value){const row=(data[key]||[]).find(x=>x.id===id);if(!row)return null;Object.assign(row,value,{id});await save();return structuredClone(row);},
      async remove(key,id){const rows=data[key]||[];const i=rows.findIndex(x=>x.id===id);if(i<0)return false;rows.splice(i,1);await save();return true;}
    };
  }
  const {PrismaClient}=await import('@prisma/client');
  const db=new PrismaClient();await db.$connect();await connectMongo(process.env.MONGODB_URI);
  const models=mongoModels();
  const include=(key)=>key==='projects'?{members:true}:key==='tasks'?{assignments:true}:undefined;
  function normalize(key,row){const r=clean(row);if(!r)return null;if(key==='projects'){r.memberIds=r.members?.map(x=>x.employeeId)||[];delete r.members;}if(key==='tasks'){r.assigneeIds=r.assignments?.map(x=>x.employeeId)||[];delete r.assignments;}return r;}
  function sqlData(key,value,update=false){
    const v={...value};delete v.id;delete v.createdAt;
    if(key==='projects'){const ids=v.memberIds;delete v.memberIds;if(ids)v.members={...(update?{deleteMany:{}}:{}),create:ids.map(employeeId=>({employeeId}))};v.businessId??='business';}
    if(key==='tasks'){const ids=v.assigneeIds;delete v.assigneeIds;if(ids)v.assignments={...(update?{deleteMany:{}}:{}),create:ids.map(employeeId=>({employeeId}))};}
    if(key==='invoices'||key==='employees')v.businessId??='business';
    return v;
  }
  return {
    async list(key){if(mongoKeys.has(key))return (await models[key].find().lean()).map(clean);return (await db[sqlKeys[key]].findMany({include:include(key)})).map(r=>normalize(key,r));},
    async get(key,id){if(mongoKeys.has(key)){if(!/^[a-f0-9]{24}$/i.test(id))return null;return clean(await models[key].findById(id).lean());}return normalize(key,await db[sqlKeys[key]].findUnique({where:{id},include:include(key)}));},
    async create(key,value){if(mongoKeys.has(key))return clean((await models[key].create(value)).toObject());return normalize(key,await db[sqlKeys[key]].create({data:sqlData(key,value),include:include(key)}));},
    async update(key,id,value){if(mongoKeys.has(key)){if(!/^[a-f0-9]{24}$/i.test(id))return null;return clean(await models[key].findByIdAndUpdate(id,value,{new:true,runValidators:true}).lean());}try{return normalize(key,await db[sqlKeys[key]].update({where:{id},data:sqlData(key,value,true),include:include(key)}));}catch(e){if(e.code==='P2025')return null;throw e;}},
    async remove(key,id){if(mongoKeys.has(key)){if(!/^[a-f0-9]{24}$/i.test(id))return false;return !!(await models[key].findByIdAndDelete(id));}try{await db[sqlKeys[key]].delete({where:{id}});return true;}catch(e){if(e.code==='P2025')return false;throw e;}},
    async customerCounts(){return models.customers.aggregate([{$group:{_id:'$status',count:{$sum:1}}},{$sort:{count:-1}}]);},
    async taskReport(){return db.$queryRaw`SELECT t.id, t.name, p.name AS project, e.name AS employee FROM "Task" t JOIN "Project" p ON p.id=t."projectId" LEFT JOIN "TaskAssignment" a ON a."taskId"=t.id LEFT JOIN "Employee" e ON e.id=a."employeeId" ORDER BY t.name`;},
    async paymentReport(){return db.$queryRaw`SELECT p.id, p.amount, p.date, i.number, i."customerId" FROM "Payment" p JOIN "Invoice" i ON i.id=p."invoiceId" ORDER BY p.date DESC`;},
    async projectReport(){return db.$queryRaw`SELECT p.id, p.name, e.name AS employee FROM "Project" p LEFT JOIN "ProjectMember" m ON m."projectId"=p.id LEFT JOIN "Employee" e ON e.id=m."employeeId" ORDER BY p.name`;},
    async recordPayment(invoiceId,amount,date,reference){return db.$transaction(async tx=>{const invoice=await tx.invoice.findUniqueOrThrow({where:{id:invoiceId}});const paid=await tx.payment.aggregate({where:{invoiceId},_sum:{amount:true}});if(amount<=0||amount>(invoice.amount-(paid._sum.amount||0)))throw new Error('Payment exceeds balance');const payment=await tx.payment.create({data:{invoiceId,amount,date,reference}});await tx.invoice.update({where:{id:invoiceId},data:{status:(paid._sum.amount||0)+amount===invoice.amount?'Paid':'Partial'}});return payment;});}
  };
}
