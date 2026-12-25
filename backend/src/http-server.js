import {createServer} from 'node:http';
import {Server} from 'socket.io';
import {createApp} from './app.js';

export function createHttpServer(store,{redis,origin}={}){
 const io=new Server({cors:{origin:origin||'http://localhost:5173'}});
 // Attach Socket.IO after Express so Engine.IO can dispatch its own requests
 // and delegate all other requests to the existing Express listener.
 const server=createServer(createApp(store,{io,redis}));
 io.attach(server);
 return {server,io};
}
