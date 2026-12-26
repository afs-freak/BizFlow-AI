import {randomUUID} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {seedData} from './seed-data.js';
import {mongoModels,connectMongo} from './models.js';
import {ApplicationError} from './application-error.js';
const mongoKeys=new Set(['users','customers','interactions','documents','conversations','activities']);
const sqlKeys={employees:'employee',projects:'project',tasks:'task',invoices:'invoice',payments:'payment',notifications:'notification',business:'business'};
const clean=(row)=>{if(!row)return null; const r={...row}; if(r._id){r.id=String(r._id);delete r._id;} return r;};
export async function createStore(mode='demo') {
  if(mode==='demo'){
    const path=process.env.DEMO_DATA_FILE||fileURLToPath(new URL('../../backend/data/demo.json',import.meta.url));
    let data; try{data=JSON.parse(await readFile(path,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;data=seedData();}
    let queue=Promise.resolve();
    const save=()=>{const snapshot=JSON.stringify(data); queue=queue.then(async()=>{await mkdir(dirname(path),{recursive:true});await writeFile(path,snapshot);});return queue;};
    return {
                async findUserByEmail(email){
        return structuredClone((data.users||[]).find(x=>x.email===email.toLowerCase())||null);
      },
      async createUser(value){
        const email=value.email.trim().toLowerCase();
        if((data.users||[]).some(x=>x.email.toLowerCase()===email)){
          const error=new Error('Email already registered');
          error.code='DUPLICATE_EMAIL';
          throw error;
        }
        const row={...value,email,id:randomUUID(),createdAt:new Date().toISOString()};
        (data.users??=[]).push(row);
        await save();
        return structuredClone(row);
      },
      async recordPayment(invoiceId,amount,date,reference,gatewayPaymentId){
  const invoice=(data.invoices||[]).find(x=>x.id===invoiceId);
  if(!invoice)throw new ApplicationError(404,'Invoice not found');

  if(gatewayPaymentId&&(data.payments||[]).some(
    x=>x.gatewayPaymentId===gatewayPaymentId
  )){
    throw new ApplicationError(409,'Gateway payment already recorded');
  }

  const paid=(data.payments||[])
    .filter(x=>x.invoiceId===invoiceId)
    .reduce((sum,x)=>sum+x.amount,0);

  if(!Number.isSafeInteger(amount)||amount<=0||paid+amount>invoice.amount){
    throw new ApplicationError(409,'Payment exceeds balance');
  }

  const payment={
    id:randomUUID(),
    invoiceId,
    amount,
    date,
    reference,
    ...(gatewayPaymentId?{gatewayPaymentId}:{}),
    createdAt:new Date().toISOString()
  };

  (data.payments??=[]).push(payment);
  invoice.status=paid+amount===invoice.amount?'Paid':'Partial';

  await save();
  return structuredClone(payment);
},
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
  async function mongoList(key){
    let query=models[key].find();
    if(key==='interactions')query=query.populate('customer','name email status');
    const rows=await query.lean();
    return rows.map(row=>{
      const result=clean(row);
      if(key==='interactions'&&result.customer?._id){
        result.customer={...result.customer,id:String(result.customer._id)};
        delete result.customer._id;
      }
      return result;
    });
  }

  async function mongoGet(key,id){
    if(!/^[a-f0-9]{24}$/i.test(id))return null;
    let query=models[key].findById(id);
    if(key==='interactions')query=query.populate('customer','name email status');
    const row=await query.lean();
    if(!row)return null;
    const result=clean(row);
    if(key==='interactions'&&result.customer?._id){
      result.customer={...result.customer,id:String(result.customer._id)};
      delete result.customer._id;
    }
    return result;
  }
  function sqlData(key,value,update=false){
    const v={...value};delete v.id;delete v.createdAt;
    if(key==='projects'){const ids=v.memberIds;delete v.memberIds;if(ids)v.members={...(update?{deleteMany:{}}:{}),create:ids.map(employeeId=>({employeeId}))};v.businessId??='business';}
    if(key==='tasks'){const ids=v.assigneeIds;delete v.assigneeIds;if(ids)v.assignments={...(update?{deleteMany:{}}:{}),create:ids.map(employeeId=>({employeeId}))};}
    if(key==='invoices'||key==='employees')v.businessId??='business';
    return v;
  }
  return {
    async findUserByEmail(email){
      const row=await models.users.findOne({email:email.toLowerCase()})
        .select('+passwordHash')
        .lean();
      return clean(row);
    },
    async createUser(value){
      try{
        const row=await models.users.create({
          ...value,
          email:value.email.trim().toLowerCase()
        });
        return clean(row.toObject());
      }catch(error){
        if(error.code===11000){
          const duplicate=new Error('Email already registered');
          duplicate.code='DUPLICATE_EMAIL';
          throw duplicate;
        }
        throw error;
      }
    },
    async list(key){
      if(mongoKeys.has(key))return mongoList(key);
      return (await db[sqlKeys[key]].findMany({include:include(key)})).map(r=>normalize(key,r));
    },
    async get(key,id){
      if(mongoKeys.has(key))return mongoGet(key,id);
      return normalize(key,await db[sqlKeys[key]].findUnique({where:{id},include:include(key)}));
    },
    async create(key,value){
      if(mongoKeys.has(key)){
        const data=key==='interactions'?{...value,customer:value.customerId}:value;
        const created=await models[key].create(data);
        return key==='interactions'?mongoGet(key,String(created._id)):clean(created.toObject());
      }
      return normalize(key,await db[sqlKeys[key]].create({data:sqlData(key,value),include:include(key)}));
    },
    async update(key,id,value){
      if(mongoKeys.has(key)){
        if(!/^[a-f0-9]{24}$/i.test(id))return null;
        const data=key==='interactions'&&value.customerId
          ?{...value,customer:value.customerId}
          :value;
        const row=await models[key].findByIdAndUpdate(id,data,{new:true,runValidators:true}).lean();
        if(!row)return null;
        return key==='interactions'?mongoGet(key,id):clean(row);
      }
      try{return normalize(key,await db[sqlKeys[key]].update({where:{id},data:sqlData(key,value,true),include:include(key)}));}
      catch(e){if(e.code==='P2025')return null;throw e;}
    },
    async remove(key,id){if(mongoKeys.has(key)){if(!/^[a-f0-9]{24}$/i.test(id))return false;return !!(await models[key].findByIdAndDelete(id));}try{await db[sqlKeys[key]].delete({where:{id}});return true;}catch(e){if(e.code==='P2025')return false;throw e;}},
    async customerCounts(){return models.customers.aggregate([{$group:{_id:'$status',count:{$sum:1}}},{$sort:{count:-1}}]);},
    async taskReport(){return db.$queryRaw`SELECT t.id, t.name, p.name AS project, e.name AS employee FROM "Task" t JOIN "Project" p ON p.id=t."projectId" LEFT JOIN "TaskAssignment" a ON a."taskId"=t.id LEFT JOIN "Employee" e ON e.id=a."employeeId" ORDER BY t.name`;},
    async paymentReport(){return db.$queryRaw`SELECT p.id, p.amount, p.date, i.number, i."customerId" FROM "Payment" p JOIN "Invoice" i ON i.id=p."invoiceId" ORDER BY p.date DESC`;},
    async projectReport(){return db.$queryRaw`SELECT p.id, p.name, e.name AS employee FROM "Project" p LEFT JOIN "ProjectMember" m ON m."projectId"=p.id LEFT JOIN "Employee" e ON e.id=m."employeeId" ORDER BY p.name`;},
    async recordPayment(invoiceId,amount,date,reference,gatewayPaymentId){
  return db.$transaction(async tx=>{
    const invoice=await tx.invoice.findUnique({
      where:{id:invoiceId}
    });

    if(!invoice)throw new ApplicationError(404,'Invoice not found');

    if(gatewayPaymentId){
      const existing=await tx.payment.findUnique({
        where:{gatewayPaymentId}
      });

      if(existing){
        throw new ApplicationError(409,'Gateway payment already recorded');
      }
    }

    const paid=await tx.payment.aggregate({
      where:{invoiceId},
      _sum:{amount:true}
    });

    const alreadyPaid=paid._sum.amount||0;

    if(!Number.isSafeInteger(amount)||amount<=0||
       amount>(invoice.amount-alreadyPaid)){
      throw new ApplicationError(409,'Payment exceeds balance');
    }

    const payment=await tx.payment.create({
      data:{
        invoiceId,
        amount,
        date,
        reference,
        ...(gatewayPaymentId?{gatewayPaymentId}:{})
      }
    });

    await tx.invoice.update({
      where:{id:invoiceId},
      data:{
        status:alreadyPaid+amount===invoice.amount?'Paid':'Partial'
      }
    });

    return payment;
  });
}
  };
}
