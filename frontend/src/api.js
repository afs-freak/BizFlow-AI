import axios from 'axios';
export const api=axios.create({baseURL:import.meta.env.VITE_API_URL||'/api'});
export const money=(cents,currency='USD')=>new Intl.NumberFormat('en-US',{style:'currency',currency,maximumFractionDigits:0}).format(cents/100);
export const today=()=>new Date().toISOString().slice(0,10);
export function debounce(fn,delay=250){let timer;return (...args)=>{clearTimeout(timer);timer=setTimeout(()=>fn(...args),delay);};}
