export function money(cents,currency='USD'){
 return new Intl.NumberFormat('en-US',{
  style:'currency',currency,minimumFractionDigits:cents%100===0?0:2,maximumFractionDigits:2
 }).format(cents/100);
}

export function validPage(page,count,pageSize=10){
 const last=Math.max(0,Math.ceil(count/pageSize)-1);
 return Math.max(0,Math.min(page,last));
}

export function recordPage(rows,id,pageSize=10){
 const index=rows.findIndex(row=>row.id===id);
 return index<0?null:Math.floor(index/pageSize);
}

export function recordRoute(module,id){
 return '/'+module+'?'+new URLSearchParams({record:id});
}
