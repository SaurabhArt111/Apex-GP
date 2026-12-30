// Export a self-contained browser build, including all fonts and third-party notices.
// Run with node standalone.mjs from the project root.
import {readFileSync as read,writeFileSync as write,readdirSync} from 'node:fs';
import {extname} from 'node:path';
const source=name=>read('dist/'+name,'utf8');
const types={'.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const data=name=>'data:'+types[extname(name)]+';base64,'+read('dist/'+name).toString('base64');
const imports={};
const mods=readdirSync('dist').filter(s=>s.endsWith('.js')&&!['pwa.js','sw.js'].includes(s)).concat('lib/three.js','lib/peerjs.js');
for(const name of mods){
 let code=source(name)
 .replace(/(['"])\.\/([\w./-]+\.js)\1/g,(_,q,path)=>q+'apex/'+path+q)
 .replace(/'(mountains|rear)\.webp'/g,(_,s)=>"'"+data(s+'.webp')+"'");
 imports['apex/'+name]='data:text/javascript;base64,'+Buffer.from(code).toString('base64');
}
const notices=readdirSync('dist/lib').filter(x=>x.endsWith('.txt')).map(f=>source('lib/'+f)).join('\n\n').replaceAll('--','—');
let html=source('index.html').replace(/<link [^>]*>/g,'').replaceAll('src="mark.svg"','src="'+data('mark.svg')+'"');
const style=['style.css','mobile.css','race.css','phone.css','garage.css','preview.css','view.css','pit.css'].map(source).join('\n').replace(/url\(([^)]+)\)/g,(_,p)=>'url('+data(p)+')');
html=html.replace('</head>',()=>'<style>'+style+'</style></head>')
 .replace(/<script type="module" src="main.js">.*<\/script>/,'<script type="importmap">'+JSON.stringify({imports})+'</script><script>globalThis.APEX_FILES='+JSON.stringify(Object.fromEntries(readdirSync('dist').filter(f=>f.endsWith('.bin')).map(f=>[f,read('dist/'+f).toString('base64')])))+'</script><script type="module">import "apex/main.js";</script>')
 .replace('</html>',()=>'<!--\n'+notices+'\n-->\n</html>');
write('Apex-GP-v9-Play.html',html);
