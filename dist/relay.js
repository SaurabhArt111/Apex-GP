// Second route for internet rooms. When two networks refuse a direct link (common on mobile data, hostels and offices),
// messages travel through a public message service over an ordinary secure web connection instead.
// It speaks the small part of MQTT 3.1.1 that the game needs. Public services are free, for light use, and carry no guarantee:
// anyone could read the car positions and driver names there, so never send anything private this way.
// To use your own service set globalThis.APEX_RELAY=['wss://your-broker:8084/mqtt'] before main.js loads.
const SERVERS=globalThis.APEX_RELAY||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt','wss://test.mosquitto.org:8081/mqtt'];
const enc=new TextEncoder(),dec=new TextDecoder();
const str=s=>{const b=enc.encode(s);return [b.length>>8,b.length&255,...b]};
const packet=(head,body)=>{const out=[head];let n=body.length;do{let b=n%128;n=n>>7;if(n)b|=128;out.push(b)}while(n);const r=new Uint8Array(out.length+body.length);r.set(out);r.set(body,out.length);return r};
export const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(9)),x=>(x%36).toString(36)).join('');

class Line{
  constructor(url,topics,will,on){
    this.url=url;this.ready=false;this.buf=new Uint8Array(0);
    let ws;try{ws=this.ws=new WebSocket(url,'mqtt')}catch{return}
    ws.binaryType='arraybuffer';
    ws.onopen=()=>{
      const w=will?[...str(will),...str('{"t":"bye"}')]:[];
      ws.send(packet(0x10,[...str('MQTT'),4,will?6:2,0,20,...str('apex'+randomId()),...w]));
    };
    ws.onmessage=e=>{
      const add=new Uint8Array(e.data),all=new Uint8Array(this.buf.length+add.length);all.set(this.buf);all.set(add,this.buf.length);let at=0;
      for(;;){
        let i=at+1,n=0,k=1,b;if(all.length<at+2)break;
        do{b=all[i++];if(b===undefined){n=-1;break}n+=(b&127)*k;k*=128}while(b&128&&i<at+6);
        if(n<0||n>200000||all.length<i+n)break;
        const kind=all[at]>>4,p=all.subarray(i,i+n);at=i+n;
        if(kind===2){if(p[1]!==0){ws.close();return}ws.send(packet(0x82,[0,1,...topics.flatMap(t=>[...str(t),0])]))}
        else if(kind===9){if(p[2]===128){ws.close();return}this.ready=true;this.beat=setInterval(()=>this.raw(new Uint8Array([0xC0,0])),12000);on.up?.(this)}
        else if(kind===3){const l=p[0]<<8|p[1];let m;try{m=JSON.parse(dec.decode(p.subarray(2+l)))}catch{continue}if(m&&typeof m==='object')on.message(dec.decode(p.subarray(2,2+l)),m,this)}
      }
      this.buf=all.slice(at);
    };
    ws.onclose=()=>{clearInterval(this.beat);const was=this.ready;this.ready=false;on.down?.(this,was)};
  }
  raw(b){try{if(this.ws?.readyState===1)this.ws.send(b)}catch{}}
  get busy(){return (this.ws?.bufferedAmount||0)>30000}
  send(topic,m){if(this.ready)this.raw(packet(0x30,[...str(topic),...enc.encode(JSON.stringify(m))]))}
  close(){clearInterval(this.beat);this.raw(new Uint8Array([0xE0,0]));const ws=this.ws;if(ws){ws.onclose=null;setTimeout(()=>ws.close(),60)}this.ready=false}
}
// Opens a line to every service at once. The first one that answers is enough.
export class Relay{
  constructor(topics,will,on){this.shut=false;this.lines=[];this.make=url=>{const l=new Line(url,topics,will,{...on,down:(line,was)=>{on.down?.(line,was);if(!this.shut&&on.keep)setTimeout(()=>{if(!this.shut)this.lines[this.lines.indexOf(line)]=this.make(url)},was?2500:9000)}});return l};this.lines=SERVERS.map(this.make)}
  get ready(){return this.lines.some(l=>l.ready)}
  // Keep the line that answered and one spare on another service.
  trim(line){const spare=this.lines.find(l=>l!==line&&l.ready)||this.lines.find(l=>l!==line);for(const l of this.lines)if(l!==line&&l!==spare)l.close();this.lines=[line,spare].filter(Boolean)}
  // After the phone slept or changed network: open the dead lines again at once.
  wake(){if(this.shut)return;this.lines=this.lines.map(l=>{if(l.ready&&l.ws?.readyState===1||l.ws?.readyState===0)return l;l.close();return this.make(l.url)})}
  close(){this.shut=true;for(const l of this.lines)l.close()}
}
