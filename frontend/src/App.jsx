import React,{useEffect,useState} from 'react';
import {Routes,Route,NavLink,Link,useNavigate,useLocation} from 'react-router-dom';
import {LayoutDashboard,ContactRound,Layers3,CheckSquare2,ReceiptText,Files,Sparkles,UsersRound,ChartNoAxesCombined,Settings2,PanelLeft,Search,Bell,Sun,Moon,ChevronDown,Menu,Check,X} from 'lucide-react';
import {io} from 'socket.io-client';
import {api} from './api';
import Dashboard from './Dashboard';
import ModulePage from './ModulePage';
import Assistant from './Assistant';
import {State} from './components';
const nav=[['Overview','/',LayoutDashboard],['CRM','/customers',ContactRound],['Projects','/projects',Layers3],['Tasks','/tasks',CheckSquare2],['Invoices','/invoices',ReceiptText],['Documents','/documents',Files],['AI Assistant','/assistant',Sparkles],['Team','/employees',UsersRound],['Analytics','/analytics',ChartNoAxesCombined],['Settings','/settings',Settings2]];
export default function App(){

const [dark,setDark]=useState(()=>typeof window!=='undefined'&&window.localStorage.getItem('theme')==='dark');
const [workspace,setWorkspace]=useState('Local workspace');
const [notifications,setNotifications]=useState([]);
const [toast,setToast]=useState('');
const [search,setSearch]=useState('');
const [results,setResults]=useState([]);
const [mobile,setMobile]=useState(false);
const [panel,setPanel]=useState(false);
const [profile,setProfile]=useState(false);
const navigate=useNavigate(),location=useLocation();

 useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light';localStorage.setItem('theme',dark?'dark':'light');},[dark]);
 useEffect(()=>{api.get('/business').then(r=>setWorkspace(r.data[0]?.name||'Local workspace')).catch(()=>{});},[location.pathname]);
 useEffect(()=>{api.get('/notifications').then(r=>setNotifications(r.data)).catch(()=>{});const socket=io(import.meta.env.VITE_SOCKET_URL||window.location.origin,{path:'/socket.io'});socket.on('notification',n=>setNotifications(old=>[n,...old]));return ()=>socket.disconnect();},[]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),3000);return ()=>clearTimeout(t);},[toast]);
 useEffect(()=>{if(search.trim().length<2){setResults([]);return;}let active=true;const t=setTimeout(async()=>{try{const rows=await Promise.all(['customers','projects','tasks','invoices'].map(k=>api.get('/'+k,{params:{search}}).then(r=>r.data.map(x=>({key:k,id:x.id,label:x.name||x.number})))));if(active)setResults(rows.flat().slice(0,8));}catch{if(active)setResults([]);}},250);return ()=>{active=false;clearTimeout(t);};},[search]);
 const read=async n=>{await api.patch('/notifications/'+n.id);setNotifications(a=>a.map(x=>x.id===n.id?{...x,read:true}:x));};
 const unread=notifications.filter(n=>!n.read).length;
 const current=nav.find(x=>x[1]===location.pathname)?.[0]||'Workspace';
 return <div className="shell">
  {mobile&&<div className="mobile-shade" onClick={()=>setMobile(false)}/>}
  <aside className={'sidebar '+(mobile?'open':'')}><Link to="/" className="brand" onClick={()=>setMobile(false)}><span className="brand-icon"><Layers3 size={24}/></span><span>BizFlow <em>AI</em></span></Link>
   <div className="workspace-label">WORKSPACE</div>
   <nav>{nav.map(([label,path,Icon],i)=><React.Fragment key={path}>{i===7&&<div className="workspace-label second">MANAGEMENT</div>}<NavLink end={path==='/'} to={path} onClick={()=>setMobile(false)} className={({isActive})=>'nav-item '+(isActive?'selected':'')}><Icon size={19}/><span>{label}</span>{label==='AI Assistant'&&<i className="nav-spark">AI</i>}</NavLink></React.Fragment>)}</nav>
   <Link to="/settings" className="sidebar-footer"><div className="workspace-avatar">{workspace.charAt(0)}</div><div><b>{workspace}</b><small>Local workspace</small></div><ChevronDown size={15}/></Link>
  </aside>
  <div className="main"><header className="topbar"><button className="icon-btn mobile-menu" onClick={()=>setMobile(true)} aria-label="Open menu"><Menu size={20}/></button><div className="crumb">Workspace <span>/</span> <b>{current}</b></div>
   <div className="top-actions"><div className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search workspace…"/>{search&&<button onClick={()=>setSearch('')}><X size={14}/></button>}
    {search.length>=2&&<div className="popover search-results">{results.length?results.map(r=><button key={r.key+r.id} onClick={()=>{navigate('/'+r.key);setSearch('');}}>{r.label}<small>{r.key}</small></button>):<p>No matches</p>}</div>}</div>
    <button className="icon-btn" onClick={()=>setDark(!dark)} aria-label="Toggle theme">{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
    <div className="popover-wrap"><button className="icon-btn bell" onClick={()=>setPanel(!panel)} aria-label="Notifications"><Bell size={19}/>{unread>0&&<i/>}</button>
    {panel&&<div className="popover notification-pop"><h3>Notifications</h3>{notifications.length?notifications.slice(0,10).map(n=><button key={n.id} onClick={()=>read(n)}><span>{n.message}</span>{!n.read&&<Check size={15}/>}</button>):<p>No notifications yet.</p>}</div>}</div>
    <div className="popover-wrap"><button className="avatar-btn" onClick={()=>setProfile(!profile)}><span className="avatar">BF</span><ChevronDown size={15}/></button>{profile&&<div className="popover"><p>Local workspace</p><button onClick={()=>{navigate('/settings');setProfile(false);}}>Workspace settings</button></div>}</div>
   </div>
  </header><main className="content"><Routes><Route path="/" element={<Dashboard/>}/><Route path="/analytics" element={<Dashboard/>}/><Route path="/assistant" element={<Assistant/>}/>{['customers','projects','tasks','invoices','documents','employees','settings'].map(k=><Route key={k} path={'/'+k} element={<ModulePage key={k} type={k} onToast={setToast}/>}/>)}<Route path="*" element={<State text="Page not found"/>}/></Routes></main></div>
  {toast&&<div className="toast"><Check size={16}/> {toast}</div>}
 </div>;
}
