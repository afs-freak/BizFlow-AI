export function analytics(data) {
  const {invoices,projects,tasks,customers,payments}=data;
  const months=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-6+i);const key=d.toISOString().slice(0,7);return {key,month:d.toLocaleString('en',{month:'short'}),revenue:payments.filter(p=>p.date?.startsWith(key)).reduce((a,p)=>a+p.amount,0)/100};});
  const taskDistribution=['To do','In progress','Done'].map(name=>({name,value:tasks.filter(t=>t.status===name).length}));
  const upcoming=tasks.filter(t=>t.status!=='Done'&&t.deadline).sort((a,b)=>a.deadline.localeCompare(b.deadline)).slice(0,5);
  return {revenue:payments.reduce((a,p)=>a+p.amount,0)/100,customers:customers.length,activeProjects:projects.filter(p=>p.status==='Active').length,completedProjects:projects.filter(p=>p.status==='Completed').length,pendingTasks:tasks.filter(t=>t.status!=='Done').length,unpaidInvoices:invoices.filter(i=>i.status!=='Paid').length,months,taskDistribution,upcoming,projects:projects.map(p=>({id:p.id,name:p.name,progress:p.progress,status:p.status,deadline:p.deadline}))};
}
export async function businessData(store){const keys=['customers','employees','projects','tasks','invoices','payments','activities','notifications','business'];return Object.fromEntries(await Promise.all(keys.map(async k=>[k,await store.list(k)])));}
export async function logActivity(store,message,entity,io){const row=await store.create('activities',{message,entity});if(io)io.emit('activity',row);return row;}
export async function notify(store,message,io){const row=await store.create('notifications',{message,read:false,createdAt:new Date().toISOString()});if(io)io.emit('notification',row);return row;}
