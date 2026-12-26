export async function searchWorkspace(api,query){
 try{
  const modules=['customers','projects','tasks','invoices'];
  const rows=await Promise.all(modules.map(key=>api.get('/'+key,{params:{search:query}})
   .then(response=>response.data.map(row=>({key,id:row.id,label:row.name||row.number})))));
  return {query,status:'success',results:rows.flat().slice(0,8)};
 }catch{
  return {query,status:'error',results:[]};
 }
}
