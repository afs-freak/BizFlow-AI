import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {money,validPage,recordPage,recordRoute} from '../src/ui-utils.mjs';
import {searchWorkspace} from '../src/workspace-search.mjs';
import {createServer} from 'vite';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {StaticRouter} from 'react-router-dom/server.js';
import {createMemoryRouter} from 'react-router-dom';
import axios from 'axios';

test('currency formatting preserves cents without adding decimals to whole amounts',()=>{
 assert.equal(money(1250),'$12.50');
 assert.equal(money(1201),'$12.01');
 assert.equal(money(1200),'$12');
 assert.equal(money(0,'EUR'),'€0');
 assert.equal(money(12345,'GBP'),'£123.45');
 assert.match(money(1250,'INR'),/12\.50$/);
});

test('pagination stays within the remaining filtered records',()=>{
 assert.equal(validPage(2,20),1);
 assert.equal(validPage(1,10),0);
 assert.equal(validPage(3,1),0);
 assert.equal(validPage(1,0),0);
 assert.equal(validPage(1,11),1);
 assert.equal(validPage(-1,30),0);
});

test('search routes identify the record and locate its page',()=>{
 const rows=Array.from({length:21},(_,i)=>({id:'id'+i}));
 assert.equal(recordRoute('projects','id 20'),'/projects?record=id+20');
 assert.equal(recordPage(rows,'id0'),0);
 assert.equal(recordPage(rows,'id20'),2);
 assert.equal(recordPage(rows,'deleted'),null);
});

test('workspace search returns records with their module and ID',async()=>{
 const calls=[];
 const api={get:async(path,options)=>{
  calls.push([path,options.params.search]);
  return {data:path==='/projects'?[{id:'p1',name:'Launch'}]:[]};
 }};
 const result=await searchWorkspace(api,'Launch');
 assert.deepEqual(result,{query:'Launch',status:'success',results:[{key:'projects',id:'p1',label:'Launch'}]});
 assert.deepEqual(calls.map(([path])=>path),['/customers','/projects','/tasks','/invoices']);
 assert.ok(calls.every(([,query])=>query==='Launch'));
});

test('workspace search distinguishes a successful empty result',async()=>{
 const result=await searchWorkspace({get:async()=>({data:[]})},'nothing');
 assert.deepEqual(result,{query:'nothing',status:'success',results:[]});
});

test('workspace search reports failure even if another module returned results',async()=>{
 const api={get:async path=>{
  if(path==='/tasks')throw new Error('offline');
  return {data:[{id:'c1',name:'Customer'}]};
 }};
 assert.deepEqual(await searchWorkspace(api,'Customer'),{query:'Customer',status:'error',results:[]});
});

test('assistant starts with loading states before health and history resolve',async()=>{
 const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {default:Assistant}=await server.ssrLoadModule('/src/Assistant.jsx');
  const html=renderToStaticMarkup(React.createElement(Assistant));
  assert.match(html,/Checking assistant connection/);
  assert.match(html,/Loading conversation history/);
  assert.doesNotMatch(html,/Demo summary mode/);
 }finally{await server.close();}
});

test('form errors render as an accessible inline alert only when present',async()=>{
 const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 try{
  const {FormError}=await server.ssrLoadModule('/src/components.jsx');
  assert.equal(renderToStaticMarkup(React.createElement(FormError,{message:''})), '');
  const html=renderToStaticMarkup(React.createElement(FormError,{message:'Unable to upload the PDF. Please try again.'}));
  assert.match(html,/role="alert"/);
  assert.match(html,/Unable to upload the PDF/);
 }finally{await server.close();}
});

// Server rendering checks the real components without adding a browser test dependency.
let assessmentServer,components,App,DashboardView,loadDashboard,MissingRecordNotice;
before(async()=>{
 assessmentServer=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
 components=await assessmentServer.ssrLoadModule('/src/components.jsx');
 ({default:App}=await assessmentServer.ssrLoadModule('/src/App.jsx'));
 ({DashboardView,loadDashboard}=await assessmentServer.ssrLoadModule('/src/Dashboard.jsx'));
 ({MissingRecordNotice}=await assessmentServer.ssrLoadModule('/src/ModulePage.jsx'));
});
after(async()=>{await assessmentServer?.close();});
const render=element=>renderToStaticMarkup(element);
const element=(component,props,...children)=>React.createElement(component,props,...children);

test('module routes render and selected record URLs retain their ID',async()=>{
 const url=recordRoute('projects','project-42');
 const router=createMemoryRouter([{path:'*',element:null}],{initialEntries:['/']});
 await router.navigate(url);
 const location=router.state.location;
 assert.equal(location.pathname,'/projects');
 assert.equal(new URLSearchParams(location.search).get('record'),'project-42');
 const html=render(element(StaticRouter,{location:location.pathname+location.search},element(App)));
 router.dispose();
 assert.ok(/Loading records/.test(html));
 assert.ok(/class="nav-item selected" href="\/projects"/.test(html));
 assert.equal(new URL(url,'http://localhost').searchParams.get('record'),'project-42');
 assert.equal(recordPage([{id:'project-42'}],'project-42'),0);
 assert.equal(recordPage([{id:'other'}],'project-42'),null);
 const notice=render(element(MissingRecordNotice,{onDismiss:()=>{}}));
 assert.ok(/record could not be found/.test(notice));
 const missing=render(element(StaticRouter,{location:'/missing-module'},element(App)));
 assert.ok(/Page not found/.test(missing));
});

test('dashboard requests and renders loading, success and error states',async()=>{
 const view=props=>render(element(StaticRouter,{location:'/'},element(DashboardView,props)));
 assert.match(view({}),/Loading your overview/);
 assert.match(view({error:'Request failed',load:()=>{}}),/Request failed/);
 const data={revenue:12,customers:2,activeProjects:1,completedProjects:0,pendingTasks:1,unpaidInvoices:0,months:[],taskDistribution:[],projects:[],activities:[],upcoming:[]};
 const client=axios.create({adapter:async config=>{
  assert.equal(config.url,'/dashboard');return {data,status:200,statusText:'OK',headers:{},config};
 }});
 const result=await loadDashboard(client);
 assert.match(view({data:result,range:'7'}),/Business overview/);
 assert.match(view({data:result,range:'7'}),/\$12/);
 await assert.rejects(loadDashboard({get:async()=>{throw new Error('Offline');}}),/Offline/);
});

test('cards, dialogs and state variants render their content',()=>{
 assert.match(render(element(components.Card,{title:'Example'},'Card child')),/Card child/);
 const dialog=render(element(components.Modal,{title:'Edit'},'Dialog child'));
 assert.match(dialog,/role="dialog"/);
 assert.match(dialog,/Dialog child/);
 assert.doesNotMatch(render(element(React.Fragment,null)),/role="dialog"/);
 for(const kind of ['loading','error','empty']){
  const html=render(element(components.State,{kind,text:kind,onRetry:()=>{}}));
  assert.match(html,new RegExp(kind));
  assert.match(html,/Try again/);
 }
});
