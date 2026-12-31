// Second route for internet rooms. When two networks refuse a direct link (common on mobile data, hostels and offices),
// messages travel through a public message service over an ordinary secure web connection instead.
// It speaks the small part of MQTT 3.1.1 that the game needs. Public services are free, for light use, and carry no guarantee:
// anyone could read the car positions and driver names there, so never send anything private this way.
// To use your own service set globalThis.APEX_RELAY=['wss://your-broker:8084/mqtt'] before main.js loads.
const SERVERS=globalThis.APEX_RELAY||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt','wss://broker-cn.emqx.io:8084/mqtt'];
const enc=new TextEncoder(),dec=new TextDecoder();
const str=s=>{const b=enc.encode(s);return [b.length>>8,b.length&255,...b]};
const packet=(head,body)=>{const out=[head];let n=body.length;do{let b=n%128;n=n>>7;if(n)b|=128;out.push(b)}while(n);const r=new Uint8Array(out.length+body.length);r.set(out);r.set(body,out.length);return r};
export const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(9)),x=>(x%36).toString(36)).join('');

// One heartbeat per second for everything online. It runs in a worker, because browsers slow the timers of a hidden page down to one a minute.
const beats=new Set();let heart=null;
export function every(fn){
  beats.add(fn);
  if(!heart){
    const beat=()=>{for(const f of [...beats])try{f(Date.now())}catch(e){console.warn(e)}};
    try{heart=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000)'],{type:'text/javascript'})));heart.onmessage=beat;heart.onerror=()=>{heart.onerror=null;setInterval(beat,1000)}}catch{heart=setInterval(beat,1000);heart.unref?.()}
  }
  return ()=>beats.delete(fn);
}

class Line{
  // will: {topic,text,keep} is sent by the service if this page vanishes without saying goodbye.
  constructor(url,topics,will,on){
    this.url=url;this.ready=false;this.buf=new Uint8Array(0);this.born=this.last=this.pinged=Date.now();this.on=on;
    let ws;try{ws=this.ws=new WebSocket(url,'mqtt')}catch{this.gone=true;return}
    ws.binaryType='arraybuffer';
    ws.onopen=()=>{
      const w=will?[...str(will.topic),...str(will.text)]:[];
      ws.send(packet(0x10,[...str('MQTT'),4,will?will.keep?0x26:6:2,0,60,...str('apex'+randomId()),...w]));
    };
    ws.onmessage=e=>{
      this.last=Date.now();
      const add=new Uint8Array(e.data),all=new Uint8Array(this.buf.length+add.length);all.set(this.buf);all.set(add,this.buf.length);let at=0;
      for(;;){
        let i=at+1,n=0,k=1,b;if(all.length<at+2)break;
        do{b=all[i++];if(b===undefined){n=-1;break}n+=(b&127)*k;k*=128}while(b&128&&i<at+6);
        if(n<0||n>200000||all.length<i+n)break;
        const kind=all[at]>>4,p=all.subarray(i,i+n);at=i+n;
        if(kind===2){if(p[1]!==0)return this.drop();ws.send(packet(0x82,[0,1,...topics.flatMap(t=>[...str(t),0])]))}
        else if(kind===9){if(p.subarray(2).includes(128))return this.drop();this.ready=true;on.up?.(this)}
        else if(kind===3){const l=p[0]<<8|p[1];let m;try{m=JSON.parse(dec.decode(p.subarray(2+l)))}catch{continue}if(m&&typeof m==='object')on.message(dec.decode(p.subarray(2,2+l)),m,this)}
      }
      this.buf=all.slice(at);
    };
    ws.onclose=()=>this.drop();
  }
  // Looks after the line once a second. A line can be dead without the browser noticing, so silence counts too.
  check(now){
    if(this.gone)return;
    if(now-(this.seen||now)>5000){this.last=Math.max(this.last,now-19000);this.pinged=0}// This page slept: ask again before giving up.
    this.seen=now;
    if(!this.ready){if(now-this.born>12000)this.drop();return}
    if(now-this.pinged>=10000){this.pinged=now;this.raw(new Uint8Array([0xC0,0]))}
    if(now-this.last>24000)this.drop();
  }
  drop(){
    if(this.gone)return;this.gone=true;const was=this.ready;this.ready=false;
    if(this.ws){this.ws.onclose=this.ws.onmessage=this.ws.onopen=null;try{this.ws.close()}catch{}}
    this.on.down?.(this,was);
  }
  raw(b){try{if(this.ws?.readyState===1)this.ws.send(b)}catch{}}
  get busy(){return (this.ws?.bufferedAmount||0)>30000}
  // keep: the service hands this message to everybody who comes later. An empty one deletes it.
  send(topic,m,keep=false){if(this.ready)this.raw(packet(keep?0x31:0x30,[...str(topic),...(m===null?[]:enc.encode(JSON.stringify(m)))]))}
  close(){this.raw(new Uint8Array([0xE0,0]));this.gone=true;const ws=this.ws;if(ws){ws.onclose=ws.onmessage=null;setTimeout(()=>ws.close(),60)}this.ready=false}
}
// Opens a line to every service at once. The first one that answers is enough. A service that fails is tried less and less often.
export class Relay{
  constructor(topics,will,on,servers=SERVERS){
    this.shut=false;this.fails=new Map();
    this.make=url=>new Line(url,topics,will,{...on,up:l=>{this.fails.set(url,0);on.up?.(l)},down:(l,was)=>{const n=was?0:(this.fails.get(url)||0)+1;this.fails.set(url,n);l.again=Date.now()+(was?1200:Math.min(60000,3000*2**n));on.down?.(l,was)}});
    this.lines=servers.map(this.make);
    this.stop=every(now=>{for(const [i,l] of this.lines.entries()){l.check(now);if(l.gone&&on.keep&&!this.shut&&now>=(l.again||0))this.lines[i]=this.make(l.url)}});
  }
  get ready(){return this.lines.some(l=>l.ready)}
  get count(){return this.lines.filter(l=>l.ready).length}
  // Keep the line that answered and one spare on another service.
  trim(line){const spare=this.lines.find(l=>l!==line&&l.ready)||this.lines.find(l=>l!==line);for(const l of this.lines)if(l!==line&&l!==spare)l.close();this.lines=[line,spare].filter(Boolean)}
  // After the phone slept or changed network: test the open lines and retry the closed ones at once.
  wake(){if(this.shut)return;const now=Date.now();for(const l of this.lines){if(l.gone)l.again=0;else if(l.ready){l.last=Math.max(l.last,now-19000);l.pinged=0}l.check(now)}}
  close(){this.shut=true;this.stop();for(const l of this.lines)l.close()}
}
export const relayServers=SERVERS;
