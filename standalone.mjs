// Export a self-contained browser build, including all fonts and third-party notices.
// Run with node standalone.mjs from the project root.
import {readFileSync as read,writeFileSync as write,readdirSync} from 'node:fs';
import {extname} from 'node:path';
const source=name=>read('dist/'+name,'utf8');
const types={'.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'};
const data=name=>'data:'+types[extname(name)]+';base64,'+read('dist/'+name).toString('base64');
const imports={};
const mods=readdirSync('dist').filter(s=>s.endsWith('.js')&&!['pwa.js','sw.js'].includes(s)).concat('lib/three.js');
for(const name of mods){
 let code=source(name)
 .replace(/(['"])\.\/([\w./-]+\.js)\1/g,(_,q,path)=>q+'apex/'+path+q)
 .replace(/'(mountains|rear)\.webp'/g,(_,s)=>"'"+data(s+'.webp')+"'");
 if(name==='main.js'){
  code=code.replace("action('online','Play online (own screens)')",JSON.stringify('<p class="tip">This edition supports local split screen. To host a room, launch the source package with node start.mjs --lan.</p>'));
 }
 imports['apex/'+name]='data:text/javascript;base64,'+Buffer.from(code).toString('base64');
}
const notices=readdirSync('dist/lib').filter(x=>x.endsWith('.txt')).map(f=>source('lib/'+f)).join('\n\n').replaceAll('--','—');
let html=source('index.html').replace(/<link [^>]*>/g,'').replace('src="mark.svg"','src="'+data('mark.svg')+'"');
const style=['style.css','mobile.css','race.css'].map(source).join('\n').replace(/url\(([^)]+)\)/g,(_,p)=>'url('+data(p)+')');
html=html.replace('</head>',()=>'<style>'+style+'</style>\n<script type="importmap">'+JSON.stringify({imports})+'</script></head>')
 .replace(/<script type="module" src="main.js">.*<\/script>/,'<script type="module">import "apex/main.js";</script>')
 .replace('</html>',()=>'<!--\n'+notices+'\n-->\n</html>');
write('Apex-GP-v4-Play.html',html);
