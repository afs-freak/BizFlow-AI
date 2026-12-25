export function debounce(fn,delay=200){let timer;return (...args)=>{clearTimeout(timer);timer=setTimeout(()=>fn(...args),delay);};}
export function runningTotal(){let total=0;return amount=>(total+=amount);}
export function invoiceLabel(number){return formatLabel(number);function formatLabel(n){return 'Invoice '+n;}}
export function scopedCount(){const values=[];function add(v){values.push(v);}add(1);add(2);return values.length;}
export async function eventLoopOrder(){const order=[];order.push('sync');const timer=new Promise(resolve=>setTimeout(()=>{order.push('timer');resolve();},0));Promise.resolve().then(()=>order.push('microtask'));await timer;return order;}
export function callbackTotal(values,callback){queueMicrotask(()=>callback(null,values.reduce((a,b)=>a+b,0)));}
export function totalPromise(values){return new Promise((resolve,reject)=>callbackTotal(values,(error,total)=>error?reject(error):resolve(total)));}
