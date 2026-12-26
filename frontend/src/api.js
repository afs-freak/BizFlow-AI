import axios from 'axios';

export const api=axios.create({baseURL:import.meta.env.VITE_API_URL||'/api'});

export const money=(cents,currency='USD')=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:0}).format(cents/100);

export const today=()=>new Date().toISOString().slice(0,10);

export function getErrorMessage(error,fallback='Something went wrong.'){
 return error?.response?.data?.error||error?.message||fallback;
}

// Function declarations are hoisted, so formatLabel can be called before its declaration.
export function invoiceActivityLabel(number){
 return formatLabel(number);
 function formatLabel(value){
  return 'Invoice '+value;
 }
}

export function debounce(fn,delay=250){
 let timer;
 return (...args)=>{
  clearTimeout(timer);
  timer=setTimeout(()=>fn(...args),delay);
 };
}
