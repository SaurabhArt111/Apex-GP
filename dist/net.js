// Browser side of online racing: the connection, and copying car state in and out of a Race.
export class Net{
  constructor(on){this.on=on;this.ws=null;this.room=null;this.last=0}
  open(first){
    this.close();
    let ws;
    try{ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')}catch{return this.on({t:'closed'})}
    this.ws=ws;
    ws.onopen=()=>this.send(first);
    ws.onmessage=e=>{if(this.ws!==ws)return;const m=JSON.parse(e.data);if(m.t==='room')this.room=m;this.on(m)};
    ws.onclose=()=>{if(this.ws!==ws)return;this.ws=null;this.room=null;this.on({t:'closed'})};
  }
  send(m){if(this.ws?.readyState===1)this.ws.send(JSON.stringify(m))}
  close(){const ws=this.ws;this.ws=null;this.room=null;ws?.close()}
  // 30 updates a second for the cars this computer is responsible for.
  publish(race,now){
    if(now-this.last<33)return;
    this.last=now;
    const r=v=>Math.round(v*1000)/1000;
    this.send({t:'state',cars:[...race.owned].map(id=>{const c=race.cars[id];return [id,r(c.s),r(c.d),r(c.v),r(c.yaw),r(c.steer),c.gear,r(c.brake),c.boost?1:0,r(c.finish),c.lap,Number.isFinite(c.best)?r(c.best):null,r(c.last)]})});
  }
}
export function applyState(race,cars){
  for(const [id,s,d,v,yaw,steer,gear,brake,boost,finish,lap,best,last] of cars){
    const c=race.cars[id];if(!c||race.owned.has(id))continue;
    const ds=s-c.s,dd=d-c.d;
    if(Math.abs(ds)>20){c.s=s;c.d=d;c.err={s:0,d:0};c.prev=null}else c.err={s:ds,d:dd};
    Object.assign(c,{v,yaw,steer,gear,brake,boost:!!boost,finish,lap,best:best??Infinity,last});
  }
}
