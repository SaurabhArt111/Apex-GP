// Local development server for the unpacked game. No third-party packages.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {networkInterfaces} from 'node:os';
import {attachRooms} from './server/rooms.mjs';

const types = {
  '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.webmanifest':'application/manifest+json',
  '.webp':'image/webp', '.jpg':'image/jpeg', '.bin':'application/octet-stream', '.png':'image/png', '.svg':'image/svg+xml',
  '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8'
};
const root = new URL('./dist/', import.meta.url);
const args = process.argv.slice(2);
const lan = args.includes('--lan');
const port = Number(args.find(a => a !== "--lan") || process.env.PORT || 8000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Choose a port between 1 and 65535.');
  process.exit(1);
}
const server = createServer(async (req,res) => {
  if (!['GET','HEAD'].includes(req.method)) {
    res.writeHead(405,{'Allow':'GET, HEAD'}).end();
    return;
  }
  let name = req.url.split('?')[0].slice(1) || 'index.html';
  // Tells the game whether other devices can reach this server. If not, it uses internet rooms instead.
  if (name === 'online.json') {
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({rooms:lan}));
    return;
  }
  const mime = types[extname(name)];
  if (!mime || !/^(?:lib\/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(name)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const data = await readFile(new URL(name,root));
    res.writeHead(200,{'Content-Type':mime,'Content-Length':data.length,'Cache-Control':'no-store'});
    res.end(req.method==='HEAD' ? undefined : data);
  } catch {
    res.writeHead(404).end('Not found');
  }
});
server.on('error',err=>{
  console.error(err.code==='EADDRINUSE' ? 'Port in use. Try node start.mjs 8081' : err.message);
  process.exitCode=1;
});
attachRooms(server);
server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', ()=>{
  console.log('Open http://127.0.0.1:'+port+'/ in your browser. Press Ctrl+C to stop.');
  if(!lan){console.log('To let other devices on your Wi-Fi join, run: node start.mjs --lan');return}
  for(const n of Object.values(networkInterfaces()).flat())
    if(n.family==='IPv4'&&!n.internal)console.log('Other players on your Wi-Fi open http://'+n.address+':'+port+'/');
});
