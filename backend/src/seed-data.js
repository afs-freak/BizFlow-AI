export function seedData() {
  const date = (offset) => { const d = new Date(); d.setDate(d.getDate()+offset); return d.toISOString().slice(0,10); };
  const month = (offset) => { const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()+offset); return d.toISOString().slice(0,10); };
  const customers = [
    ['Northstar Studio','Maya Chen','maya@northstar.example','Active'],
    ['Vertex Retail','Daniel Brooks','daniel@vertex.example','Active'],
    ['Evergreen Co.','Amelia Rivera','amelia@evergreen.example','Active'],
    ['Atlas Partners','Noah Patel','noah@atlas.example','Prospect'],
    ['Lumina Health','Olivia Grant','olivia@lumina.example','Active'],
    ['Harbor Labs','Ethan Park','ethan@harbor.example','Prospect']
  ].map(([name,contact,email,status],i)=>({id:'c'+(i+1),name,contact,email,status}));
  const employees=[['Alex Morgan','Owner'],['Jordan Lee','Manager'],['Sam Taylor','Designer'],['Priya Shah','Developer']].map(([name,title],i)=>({id:'e'+(i+1),name,title,email:name.toLowerCase().replace(' ','.')+'@example.com'}));
  const projects=[
    ['Website redesign','c1','Active',72,10],['Retail analytics portal','c2','Active',48,17],
    ['Brand identity','c3','Active',86,5],['Customer onboarding','c5','Planning',20,25],
    ['Launch campaign','c4','Completed',100,-5]
  ].map(([name,customerId,status,progress,offset],i)=>({id:'p'+(i+1),name,customerId,status,progress,deadline:date(offset),description:'Delivery and coordination for '+name,memberIds:['e2','e3']}));
  const tasks=[
    ['Review homepage designs','p1','In progress','High',2],['Build reporting views','p2','In progress','High',6],
    ['Approve brand guidelines','p3','To do','Medium',3],['Prepare onboarding flow','p4','To do','Medium',12],
    ['Review campaign results','p5','Done','Low',-2],['Finalize content','p1','Done','Medium',-1],
    ['Check portal data','p2','To do','Low',9],['Export brand assets','p3','Done','Low',-3]
  ].map(([name,projectId,status,priority,offset],i)=>({id:'t'+(i+1),name,projectId,status,priority,deadline:date(offset),assigneeIds:['e'+(i%3+2)]}));
  const invoices=[180000,245000,195000,320000,280000,420000,125000,210000].map((amount,i)=>({
    id:'i'+(i+1),number:'INV-'+String(i+1).padStart(4,'0'),customerId:'c'+(i%6+1),amount,
    status:i<6?'Paid':'Unpaid',issuedDate:month(i-5<0?i-5:0),dueDate:date(i<6?-10: i+2)
  }));
  const payments=invoices.filter(i=>i.status==='Paid').map(i=>({id:'pay'+i.id,invoiceId:i.id,amount:i.amount,date:i.issuedDate}));
  return {users:[],customers,employees,projects,tasks,invoices,payments,documents:[],interactions:[],conversations:[],activities:[],notifications:[],business:[{id:'business',name:'Acme Workspace',currency:'USD'}]};
}
