import {teamInk} from './cars.js';
import * as T from './lib/three.js';
import {colours} from './simulation.js';
import {carPaint,carPart,carDecal,carLight} from './fx.js';

const pi=Math.PI;
const vec=(...a)=>new T.Vector3(...a);
// shine picks the finish; the last value is only used by the no-GPU garage view.
function part(color,shine=44,props={},weave=false){const m=carPart({color,roughness:.5,metalness:.1,...props},weave);m.shininess=shine;return m}
// A cross section is [longitudinal position, half-width, height, half-depth, offset] in metres.
function surface(rows,detail=22,power=.86){
 const pos=[],idx=[],uv=[];
 const section=a=>Math.sign(a)*Math.abs(a)**power;
 rows.forEach(([z,w,y,h,cx=0],i)=>{
  for(let j=0;j<detail;j++){
    const a=2*pi*j/detail,n=detail*i+j,b=detail*i+(j+1)%detail;
    pos.push(cx+w*section(Math.cos(a)),y+h*section(Math.sin(a)),z);uv.push(j/detail,i/(rows.length-1));
    if(i)idx.push(n-detail,b-detail,b,n-detail,b,n);
  }
 });
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function paintTexture(w,h,draw){
 const b=document.createElement('canvas');b.width=w;b.height=h;draw(b.getContext('2d'),w,h);
 const m=new T.CanvasTexture(b);m.colorSpace=T.SRGBColorSpace;m.anisotropy=4;
 return carDecal(m);
}
function type(str,color='#fff',bg='',square=false){
 return paintTexture(square?256:768,square?256:128,(c,w,h)=>{
  if(bg){c.fillStyle=bg;c.fillRect(0,0,w,h)}
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
  c.font='italic 900 '+Math.round(h*.92)+'px Exo,Arial';
  c.fillText(str,w/2,h*.51,w*.95);
 });
}
// Curved stacked airfoil, with a radiused nose and thin trailing edge.
function foil(half,y,z,chord,rise,arc,sweep){
 const shape=[[0,0],[.055,-.012],[.35,-.014],[.75,-.011],[1,0],[.72,.009],[.3,.018],[.045,.012]];
 let p=[],idx=[];
 for(let i=0;i<=20;i++){
   const t=i/10-1,k=t*t;
   shape.forEach(([u,dy],j)=>{
     const v=i*8+j,b=i*8+(j+1)%8;
     p.push(half*t,y+rise*(.3*u+.7*u*u)+arc*k+dy,z+chord*u+sweep*k);
     if(i)idx.push(v-8,b-8,b,v-8,b,v);
   });
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
export function formula(car,bake,ghost=false){
 const group=new T.Group(),hero=car.human!==false&&!ghost;
 const col=(teamInk(car)||colours[car.color]),paint=carPaint(col),dark=part('#23262c',62,{roughness:.38,metalness:.25},true),
   graphite=part('#33373f',56,{roughness:.42,metalness:.6}),black=part('#0b0c0e',14,{roughness:.85,metalness:0}),silver=part('#b9bfc6',120,{roughness:.24,metalness:.95}),
   white=part('#f2f2f0',44,{roughness:.35,metalness:0}),rubber=part('#17181a',20,{roughness:.82,metalness:0});
 paint.shininess=111;
 const lens=part('#241b3a',114,{roughness:.05,metalness:1});
 const add=(geometry,mat,x=0,y=0,z=0,parent=group)=>{
   const o=new T.Mesh(geometry,mat);o.position.set(x,y,z);parent.add(o);return o;
 };
 const box=(w,h,d,x,y,z,m)=>add(new T.BoxGeometry(w,h,d),m,x,y,z);
 const shell=(rings,m,n=hero?28:18,k=.83)=>add(surface(rings,n,k),m);
 const ball=(w,h,d,x,y,z,m)=>{const o=add(new T.SphereGeometry(1,hero?26:16,hero?16:9),m,x,y,z);o.scale.set(w,h,d);return o};
 function cable(path,r,m){
  const curve=new T.CatmullRomCurve3(path.map(a=>vec(...a)));
  add(new T.TubeGeometry(curve,path.length===2?1:hero?17:8,r,hero?7:4,false),m);
 }
 function fin(x,points,width,m){
  let shape=new T.Shape();
  points.forEach(([z,y],i)=>i?shape.lineTo(-z,y):shape.moveTo(-z,y));
  shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false});
  add(geo,m,x-width/2,0,0).rotation.y=pi/2;
 }
 group.name='AP-07';group.wheels=[];
 const stripes=car.color===5?dark:white;
 // Underfloor, front keel, cockpit surround and tapered safety cell.
 shell([[-2.85,.075,.188,.044],[-2.78,.131,.218,.062],[-2.38,.153,.271,.092],[-1.9,.175,.366,.126],[-1.48,.215,.435,.168],[-1,.264,.47,.198],[-.72,.316,.459,.249],[-.43,.357,.432,.27],[0,.388,.438,.288],[.47,.408,.46,.303],[.88,.353,.458,.29],[1.56,.236,.411,.2],[2,.178,.378,.132],[2.22,.084,.36,.076]],paint);
 shell([[-1.2,.23,.13,.024],[-.95,.91,.093,.034],[-.76,.973,.092,.039],[1.21,.979,.09,.041],[1.45,.655,.115,.078],[1.92,.654,.164,.1],[2.34,.692,.213,.028]],dark,16,.41);
 shell([[.19,.114,.633,.177],[.34,.232,.734,.332],[.55,.248,.751,.392],[.83,.216,.716,.361],[1.19,.17,.645,.286],[1.6,.122,.569,.226],[2.04,.078,.486,.11]],paint);
 fin(0,[[.58,1.121],[1.15,1.055],[1.89,.87],[1.91,.541],[.92,.65]],.028,paint);
 ball(.154,.111,.117,0,1.029,.377,black);
 box(.337,.049,.092,0,1.191,.557,dark);
 box(.147,.057,.089,0,1.19,.558,paint);
 const pad=ball(.325,.09,.498,0,.7,-.139,black);
 const head=[ball(.192,.187,.207,0,.836,-.101,white),ball(.195,.10,.212,0,.86,-.104,lens),ball(.173,.061,.191,0,.959,-.10,paint),pad];head.forEach(o=>o.userData.moving=true);
 // Halo centre strut: kept separate so the driver's own view can look past it.
 const strutCurve=new T.CatmullRomCurve3([[0,.668,-.735],[0,.91,-.631],[0,1.034,-.552]].map(a=>vec(...a)));
 const strut=add(new T.TubeGeometry(strutCurve,8,.025,7,false),dark);strut.userData.moving=true;
 let wheelRim=null;
 if(hero){
  wheelRim=group.rim=new T.Group();wheelRim.position.set(0,.735,-.63);wheelRim.scale.setScalar(1.05);group.add(wheelRim);
  const part=(w,h,d,x,y,m)=>add(new T.BoxGeometry(w,h,d),m,x,y,0,wheelRim);
  part(.19,.1,.03,0,0,graphite);part(.1,.054,.004,0,.006,black).position.z=.018;
  for(const q of [-1,1]){part(.04,.13,.04,q*.118,-.008,black);part(.07,.025,.025,q*.09,.04,dark);part(.07,.025,.025,q*.09,-.048,dark)}
  [['#20dd9e',-.05],['#ff313a',0],['#80c2ff',.05]].forEach(([c,x])=>part(.028,.009,.005,x,.043,carLight(c)).position.z=.018);
  // Live dash: gear and speed on the wheel itself.
  const dash=document.createElement('canvas');dash.width=192;dash.height=96;const face=new T.CanvasTexture(dash);face.colorSpace=T.SRGBColorSpace;
  const screen=add(new T.PlaneGeometry(.088,.044),new T.MeshBasicMaterial({map:face}),0,.006,.0225,wheelRim);let shown='';
  group.dash=c=>{const k=c.gear+'/'+Math.round(c.v*3.6);if(k===shown)return;shown=k;const x=dash.getContext('2d');x.fillStyle='#07090d';x.fillRect(0,0,192,96);x.fillStyle='#ffd24a';x.textAlign='center';x.font='900 84px Exo,Arial';x.fillText(c.gear,48,78);x.fillStyle='#e9f3ff';x.font='700 50px Lap,Arial';x.fillText(Math.round(c.v*3.6),136,54);x.fillStyle='#5effed';x.fillRect(96,70,80*c.energy/100,10);face.needsUpdate=true};
  wheelRim.visible=false;
 }
 cable([[-.303,.694,.338],[-.372,.951,.11],[-.31,1.024,-.39],[0,1.034,-.556],[.31,1.024,-.39],[.372,.951,.11],[.303,.694,.338]],.035,dark);
 // Race number on the top of the nose, facing the grandstands.
 const number=type(String(car.num),car.color===5?'#171921':'#fff','',true);
 const decal=add(new T.PlaneGeometry(.241,.325),number,0,.508,-1.872);
 decal.rotation.order='YXZ';decal.rotation.x=-pi/2-.25;decal.rotation.z=pi;
 const sidewall=hero?paintTexture(512,512,(c,w,h)=>{
  c.fillStyle='#121316';c.fillRect(0,0,w,h);
  c.translate(w/2,h/2);c.strokeStyle=col;c.lineWidth=10;c.beginPath();c.arc(0,0,233,0,pi*2);c.stroke();
  c.lineWidth=3;c.strokeStyle='#81828c';c.beginPath();c.arc(0,0,178,0,pi*2);c.stroke();
  for(let i=0;i<2;i++){
    c.save();c.rotate(pi*i-.59);c.font='italic 900 30px Arial';c.fillStyle='#e4e6e7';c.textAlign='center';
    for(const ch of 'APEX GP'){c.rotate(.147);c.fillText(ch,0,-192)}
    c.restore();
  }
  c.fillStyle=col;c.fillRect(-213,-10,19,20);c.fillRect(194,-10,19,20);
 }):null;
 for(let q of [-1,1]){
   // Sidepod shoulders, inlets, cooler louvres and floor fences.
   const pod=[[-.814,.22,.461,.091,.581],[-.727,.328,.454,.156,.59],[-.52,.365,.436,.188,.57],[-.152,.36,.417,.206,.548],[.28,.341,.374,.202,.504],[.616,.308,.319,.176,.432],[.938,.252,.264,.118,.356],[1.238,.19,.234,.082,.297],[1.64,.115,.236,.069,.212]];
   shell(pod.map(([z,w,y,h,x])=>[z,w,y,h,x*q]),paint,hero?32:18,.71);
   ball(.28,.105,.046,.589*q,.464,-.781,black);
   cable(pod.slice(1,-1).map(([z,w,y,h,x])=>[(x+w*.986)*q,y-h*.26,z]),.016,stripes);
   if(hero){
    for(let l=0;l<7;l++){
     const strip=box(.155,.018,.046,q*(.63-.015*l),.609-.011*l,-.095+.079*l,dark);
     strip.rotation.set(.14,q*.33,-q*.17);
    }
    for(let l=0;l<3;l++)cable([[q*(.911-l*.007),.411,-.295+l*.082],[q*(.88-l*.011),.545,-.153+l*.082]],.016,stripes);
   }
   fin(q*.946,[[-.955,.12],[-.812,.271],[-.674,.239],[-.22,.128],[1.021,.161],[1.193,.117]],.032,dark);
   cable([[q*.284,.596,-.567],[q*.537,.672,-.589],[q*.661,.748,-.632]],.017,dark);
   ball(.135,.067,.078,q*.684,.753,-.627,paint);
   box(.205,.076,.015,q*.685,.752,-.565,silver);
   cable([[q*.091,.272,-2.755],[q*.133,.46,-2.02],[q*.17,.59,-1.475],[q*.235,.634,-.975]],.009,stripes);
   for(let z of [-1.721,1.68]){
    const steer=z<0,w=steer?.328:.414,x=q*(1.046-w/2);
    const pivot=new T.Group();pivot.position.set(x,.386,z);group.add(pivot);
    const spin=new T.Group();pivot.add(spin);
    const t=new T.LatheGeometry([[.233,-w/2],[.321,-w/2],[.364,-w*.47],[.38,-w*.39],[.383,-w*.29],[.383,w*.29],[.38,w*.39],[.364,w*.47],[.321,w/2],[.233,w/2]].map(v=>new T.Vector2(...v)),hero?48:28);
    add(t,rubber,0,0,0,spin).rotation.z=pi/2;
    for(let sign of [-1,1]){
      const v=sign*w/2;
      add(new T.CylinderGeometry(.243,.243,.014,hero?36:18),graphite,v,0,0,spin).rotation.z=pi/2;
      if(hero&&q===sign){
       add(new T.RingGeometry(.233,.337,48),sidewall,v+q*.002,0,0,spin).rotation.y=q*pi/2;
       add(new T.CylinderGeometry(.21,.21,.021,34),dark,v,0,0,spin).rotation.z=pi/2;
       for(let l=0;l<10;l++){
        let a=l*pi/5;
        add(new T.BoxGeometry(.014,.109,.022),graphite,v+q*.014,.143*Math.cos(a),.143*Math.sin(a),spin).rotation.x=a+.24;
       }
       add(new T.CylinderGeometry(.065,.065,.052,14),silver,v,0,0,spin).rotation.z=pi/2;
       add(new T.CylinderGeometry(.044,.044,.058,6),paint,v,0,0,spin).rotation.z=pi/2;
      }else add(new T.RingGeometry(.307,.324,26),paint,v+.002*sign,0,0,spin).rotation.y=pi/2;
    }
    bake(spin);group.wheels.push({pivot,spin,steer});
    for(let k of [-1,1]){
      cable([[q*.19,.453,z+k*.35],[q*.79,.413,z]],.028,dark);
      cable([[q*.218,.197,z+k*.342],[q*.78,.262,z]],.021,graphite);
    }
    cable([[q*.19,.586,z+.14],[q*.78,.247,z]],.025,silver);
   }
   fin(q*1.019,[[-2.893,.06],[-2.786,.284],[-2.465,.39],[-2.213,.35],[-2.225,.098],[-2.667,.061]],.024,paint);
   fin(q*1.035,[[-2.847,.084],[-2.605,.253],[-2.429,.281],[-2.734,.084]],.006,stripes);
   for(const x of [.32,.695,.972])fin(q*x,[[-2.798,.071],[-2.501,.204],[-2.263,.301],[-2.357,.091]],.012,dark);
   fin(q*.748,[[1.872,.961],[2.027,1.097],[2.408,1.095],[2.42,.538],[2.242,.421],[1.872,.679]],.03,dark);
   fin(q*.769,[[1.86,.969],[2.034,1.103],[2.399,1.1],[2.387,.783],[2.206,.71],[1.926,.772]],.02,paint);
   fin(q*.781,[[2.007,.81],[2.391,1.074],[2.391,1.015],[2.115,.813]],.004,stripes);
   cable([[q*.126,.365,2.18],[q*.171,.674,2.05],[q*.211,.857,2.046]],.032,dark);
   for(let i=1;i<5;i++)fin(q*i*.151,[[1.83,.073],[2.364,.064],[2.342,.235],[1.935,.196]],.019,black);
 }
 for(let i=0;i<4;i++)add(foil(1.024,.073+.044*i,-2.909+.153*i,.185,.045,.023+.007*i,.081),i===1?paint:dark);
 add(foil(.755,.741,1.848,.464,.143,.083,-.041),dark);
 add(foil(.761,.9,2.106,.267,.156,.019,-.017),dark);
 add(foil(.739,.442,2.096,.22,.076,.086,-.034),dark);
 box(1.51,.176,.061,0,.988,2.366,dark).rotation.x=.075;
 box(1.504,.019,.049,0,1.081,2.359,paint);
 add(new T.PlaneGeometry(1.19,.164),type('A P E X   G P','#fff','#0c0e14'),0,.987,2.401).rotation.x=.077;
 box(.192,.303,.117,0,.245,2.295,black);
 const lamp=add(new T.BoxGeometry(.106,.17,.04),carLight(0xf71422),0,.241,2.359);
 lamp.userData.moving=true;group.stop=lamp;
 if(hero){
   for(let i=1;i<4;i++)box(.005,.173,.01,-.053+.0265*i,.241,2.384,black);
   for(let i=1;i<6;i++)box(.109,.005,.01,0,.156+.0283*i,2.384,black);
 }
 const exhaust=add(new T.CylinderGeometry(.074,.069,.215,24,1,true),silver,0,.46,2.203);
 exhaust.rotation.x=pi/2;
 add(new T.CircleGeometry(.07,20),black,0,.46,2.283);
 bake(group);
 if(ghost){
  const see=new T.MeshBasicMaterial({color:'#78deff',transparent:true,opacity:.2,depthWrite:false});
  group.traverse(o=>{if(o.material){o.material.map?.dispose();o.material.dispose();o.material=see}});
 }else{
  // Soft contact shade right under the floor; the long shadow comes from the sun.
  const b=document.createElement('canvas');b.width=b.height=128;const c=b.getContext('2d'),gr=c.createRadialGradient(64,64,10,64,64,63);
  gr.addColorStop(0,'#000c');gr.addColorStop(.55,'#0007');gr.addColorStop(1,'#0000');c.fillStyle=gr;c.fillRect(0,0,128,128);
  const under=add(new T.PlaneGeometry(2.9,6.7),new T.MeshBasicMaterial({map:new T.CanvasTexture(b),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),0,.012,-.1);
  under.rotation.x=-pi/2;under.userData.shade=true;
 }
 group.traverse(o=>{if(o.isMesh&&!o.userData.shade&&!ghost)o.castShadow=o.receiveShadow=true});
 group.cockpit=(on,c)=>{strut.visible=!on;head.forEach(o=>o.visible=!on);if(wheelRim){wheelRim.visible=on;if(on&&c)group.dash(c)}};
 group.updateWheels=(angle,distance)=>{
  if(wheelRim)wheelRim.rotation.z=-clampTurn(angle)*1.5;
  for(const {pivot,spin,steer} of group.wheels){
   if(steer)pivot.rotation.y=-clampTurn(angle)*.31;
   spin.rotation.x=-distance/.383;
  }
 };
 return group;
}
function clampTurn(x){return Math.max(-1,Math.min(1,x||0))}

