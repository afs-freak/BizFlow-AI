import React,{useEffect,useState} from 'react';
import {AreaChart,Area,CartesianGrid,XAxis,YAxis,Tooltip,ResponsiveContainer,PieChart,Pie,Cell} from 'recharts';
import {ArrowRight,Wallet,Users,Layers3,CheckSquare2,Sparkles,CalendarDays,Activity} from 'lucide-react';
import {api,money} from './api';
import {Card,State,Badge,Progress} from './components';
import {Link} from 'react-router-dom';
const colors=['#b7a7fb','#6655dc','#39bca6'];
export const loadDashboard=client=>client.get('/dashboard').then(response=>response.data);
export default function Dashboard(){
 const [data,setData]=useState(null),[error,setError]=useState(''),[range,setRange]=useState('7');
 const [summary,setSummary]=useState(null),[summarizing,setSummarizing]=useState(false),[summaryError,setSummaryError]=useState('');
 const summarize=async()=>{setSummarizing(true);setSummaryError('');try{setSummary((await api.post('/summary')).data);}catch(e){setSummaryError(e.message);}finally{setSummarizing(false);}};
 const load=()=>{setError('');loadDashboard(api).then(setData).catch(e=>setError(e.message));};
 useEffect(load,[]);
 return <DashboardView {...{data,error,load,summary,summarizing,summaryError,summarize,range,setRange}}/>;
}
export function DashboardView({data,error,load,summary,summarizing,summaryError,summarize,range,setRange}){
 if(error)return <State kind="error" text={error} onRetry={load}/>;
 if(!data)return <State kind="loading" text="Loading your overview…"/>;
 const currency=data.business?.currency||'USD';
 const metrics=[['Total revenue',money(data.revenue*100,currency),Wallet,'violet','Recorded payments'],['Customers',data.customers,Users,'sky','Customer records'],['Active projects',data.activeProjects,Layers3,'mint',data.completedProjects+' completed'],['Pending tasks',data.pendingTasks,CheckSquare2,'peach',data.unpaidInvoices+' unpaid invoices']];
 return <>
  <div className="welcome"><div><div className="eyebrow"><span className="eyedot"/> WORKSPACE OVERVIEW</div><h1>Business overview</h1><p>Here’s what’s happening across your workspace.</p></div><Link className="primary" to="/assistant"><Sparkles size={17}/> Ask BizFlow AI</Link></div>
  <div className="insight-strip"><span className="insight-icon"><Sparkles size={20}/></span><div><b>Business insight</b><p>{summary?.summary||"Generate a summary of your current workspace performance."}</p>{summary&&<small>{summary.mode==="demo"?"Demo data summary":"AI generated"}</small>}{summaryError&&<small>{summaryError}</small>}</div><button className="secondary" disabled={summarizing} onClick={summarize}>{summarizing?"Generating…":summary?"Refresh":"Generate summary"}</button></div>
  <div className="metrics">{metrics.map(([label,value,Icon,tone,detail])=><section className="metric" key={label}><div className={'metric-icon '+tone}><Icon size={21}/></div><div className="metric-label">{label}</div><strong>{value}</strong><div className="metric-detail">{detail}</div></section>)}</div>
  <div className="chart-grid">
   <Card title="Revenue overview" subtitle="Payments received over time" action={<select className="small-select" value={range} onChange={e=>setRange(e.target.value)}><option value="7">Last 7 months</option><option value="3">Last 3 months</option></select>}>
    <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data.months.slice(-Number(range))} margin={{top:12,right:12,left:0,bottom:0}}><defs><linearGradient id="rev" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7563e7" stopOpacity={0.32}/><stop offset="100%" stopColor="#7563e7" stopOpacity={0.015}/></linearGradient></defs><CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#e9eaf2"/><XAxis dataKey="month" minTickGap={12} axisLine={false} tickLine={false} tick={{fontSize:12,fill:'#82879a'}}/><YAxis width={53} axisLine={false} tickLine={false} tick={{fontSize:11,fill:'#82879a'}} tickFormatter={v=>v>=1000?(v/1000)+'k':v}/><Tooltip formatter={v=>money(v*100,currency)}/><Area type="monotone" dataKey="revenue" stroke="#6655dc" strokeWidth={3} fill="url(#rev)"/></AreaChart></ResponsiveContainer></div>
   </Card>
   <Card title="Task distribution" subtitle="Current workspace status">
    <div className="donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.taskDistribution} dataKey="value" innerRadius={60} outerRadius={82} paddingAngle={3} stroke="none">{data.taskDistribution.map((x,i)=><Cell key={x.name} fill={colors[i]}/>)}</Pie><Tooltip/></PieChart></ResponsiveContainer><div className="donut-label"><strong>{data.taskDistribution.reduce((a,x)=>a+x.value,0)}</strong><span>Tasks</span></div></div>
    <div className="legend">{data.taskDistribution.map((x,i)=><div key={x.name}><span><i style={{background:colors[i]}}/>{x.name}</span><b>{x.value}</b></div>)}</div>
   </Card>
  </div>
  <div className="lower-grid"><Card title="Project progress" subtitle="Track delivery across your projects" action={<Link className="text-link" to="/projects">View all <ArrowRight size={15}/></Link>}>
   <div className="project-list">{data.projects.slice(0,5).map((p,i)=><div className="project-line" key={p.id}><span className={'project-mark mark'+i}><Layers3 size={17}/></span><div className="project-info"><b>{p.name}</b><Progress value={p.progress}/></div><span className="percent">{p.progress}%</span></div>)}</div>
  </Card><Card title="Recent activity" subtitle="Latest changes in your workspace" action={<Activity size={19} className="muted"/>}>
   {data.activities.length?<div className="activity-list">{data.activities.slice(0,5).map(a=><div key={a.id}><span className="activity-dot"/><span>{a.message}<small>{a.createdAt?new Date(a.createdAt).toLocaleDateString():''}</small></span></div>)}</div>:<div className="activity-empty"><Activity size={24}/><p>Workspace changes will appear here.</p></div>}
   <div className="deadline"><CalendarDays size={17}/><span>{data.upcoming[0]?'Next due: '+data.upcoming[0].name:'No upcoming deadlines'}</span></div>
  </Card></div>
 </>;
}
