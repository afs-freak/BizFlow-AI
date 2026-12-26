
import {Server} from 'socket.io';
import {createServer} from 'node:http';
import {createApp} from './app.js';

export function createHttpServer(store,{redis,origin,paymentProvider}={}){
 const io=new Server({cors:{origin:origin||'http://localhost:5173'}});

 const server=createServer(
  createApp(store,{io,redis,paymentProvider})
 );

 io.attach(server);
 return {server,io};
}
