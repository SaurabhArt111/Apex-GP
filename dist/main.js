import {newSeason,recordResult,table,POINTS,CALENDAR} from './season.js';
import {TYRES} from './strategy.js';
import {qrImage,linkFor} from './invite.js';
import {tracks,Race,mod,clamp,colours,fmt,rpm} from './simulation.js';
import {TouchInput,Tilt,isPhone,thumbDevice,inApp,isTouchScreen,displayMode,blockSelection,installDisplay} from './mobile.js';
import {Net,testConnection,applyState,cleanOptions,findRoom,findServer,MAX_PLAYERS} from './net.js';
import {Showroom} from './showroom.js';
import {Renderer,raceRenderer} from './world.js';
import {ic,mapSVG} from './icons.js';
import {ReplayTape,ReplayPlayer} from './replay.js';
import {HUD,Sound} from './telemetry.js';
import {EFFECTS,on} from './fx.js';
import {modelsReady} from './carmodel.js';
import {CARS,RATINGS,rating,GRID} from './cars.js';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const area=$('#screen'),head=$('#utility'),foot=$('#footer'),ui=$('#interface'),game=$('#game');
const modes=['Quick Race','Time Trial','Multiplayer','Garage','Championship'],images=['race','timer','users','garage','record'];
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let db;
try{db=JSON.parse(localStorage.getItem('apexGP1'))}catch{}
const seasons=db?.seasons||[null,null];
const cfg={tags:1,guide:1,pits:1,pitcall:0,track:0,mode:0,laps:3,ai:7,skill:4,level:.45,easy:1,swap:0,padsize:1,buzz:1,quality:1,assist:1,line:1,camera:0,manual:0,sound:1,ghost:1,slot:0,touch:0,open:1,motion:1,radar:1,fx:{},auto:isPhone()?1:0,...db?.cfg};
// Version 6 starts phones with automatic gas and guided driving. Both can be changed in Settings.
if(!(cfg.v>=6)){if(isPhone()){cfg.auto=1;cfg.assist=2}cfg.v=6}
// Version 9: pit stops on, AI that follows the player's own pace, easy steering and arrow buttons on phones.
if(!(cfg.v>=9)){if(db?.cfg){cfg.level=[.3,.6,.9,1.05][cfg.skill]??.6;cfg.touch=cfg.touch===1?0:cfg.touch}cfg.skill=4;cfg.pits=1;cfg.v=9}
if(!tracks[cfg.track])cfg.track=0;
if(!cfg.fx||typeof cfg.fx!=='object')cfg.fx={};
for(const [k] of EFFECTS)on[k].value=cfg.fx[k]===0?0:1;
let drivers=db?.drivers||[{name:'Driver 01',color:0,num:7},{name:'Driver 02',color:1,num:21}];
drivers.forEach((d,i)=>{if(!CARS[d.car])d.car=i;d.paint=d.paint===1?1:0});
let records=db?.records||{},history=db?.history||[0,0];
const driver=i=>drivers[(cfg.slot+i)%2];
const statsKey=()=>cfg.slot+'-'+cfg.track;
const saved=()=>records[statsKey()]||{};
let toastTimer;
function toast(msg){const e=$('#toast');e.textContent=msg;e.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.hidden=true,2300)}
function save(){try{localStorage.setItem('apexGP1',JSON.stringify({cfg,drivers,records,history,seasons}))}catch{toast('Local storage unavailable. Progress lasts this session.')}}
blockSelection(document);
const touch=new TouchInput(),tilt=new Tilt(),display=installDisplay(()=>{if(page==='race')pause()},toast,why=>outside(why),()=>{if(page==='race')pause();else if(page!=='home'&&!playback)leave();else if(playback)playback.action('exit')});
let page='home',focus=0,homeFocus=0,tab=isTouchScreen()?4:0,editor=0,prev='home',prevFocus=0;
let tape,playback;
let renderer,studio,race,hud,angle=2.21,drag=0,dragging=false,spinning=!matchMedia('(prefers-reduced-motion: reduce)').matches;
const audio=new Sound(cfg);
let menuPad=false,paused=false;
let trail=['/'],popping=false,moved=1,upright=false;
let filter='all',trackFrom='setup',garageFrom='',shareable=false,codeText='',loadState=[],goNow=null;
const invite=/^#join-([a-z]{4})$/i.exec(location.hash)?.[1]?.toUpperCase()||'';
let net,online=false,netError='',finishedAt=0,resultsKey='',openRooms=[],wait='';
const me=()=>({name:driver(0).name,color:driver(0).color,num:driver(0).num,car:driver(0).car,paint:driver(0).paint,tyre:driver(0).tyre||0});
function cupPage(){
 const season=seasons[cfg.slot],done=season?.round===CALENDAR.length;
 const num=season?.round||0,now=tracks[CALENDAR[num]];
 const ranking=season?table(season):[];
 const ranked=ranking.map((v,i)=>'<div class="standing'+(v.id===0?' player':'')+'"><b>'+(i+1)+'</b><span>'+v.team+(v.id===0?' · You':'')+'</span><b>'+v.points+'</b></div>').join('');
 const scheduleList=CALENDAR.map((id,i)=>'<div class="standing'+(i===num?' player':'')+'"><b>0'+(i+1)+'</b><span>'+tracks[id].name+'</span><b>'+(i<num?'P'+(season.history[i].indexOf(0)+1):i===num?'Next':'')+'</b></div>').join('');
 const prep=(!season?rows(['cupcar','laps','skill','assist','guide',...pitKeys()])+pitText():'<p class="tip">'+escape(season.driver.name)+' &nbsp; / &nbsp; '+CARS[season.driver.car].name+' &nbsp; / &nbsp; '+season.laps+' lap'+(season.laps===1?'':'s')+'</p>');
 return pane('Championship &nbsp; / &nbsp; '+(done?'Final standings':('Round '+(num+1)+' of 5')),done?(ranking[0].id===0?'You win!':ranking[0].team+' wins'):now.name,
 '<div class="cupgrid"><div>'+prep+(!done?primary('round',season?'Continue championship':'Start championship','record'):'')+
 '<div class="cuphead">Calendar</div>'+scheduleList+(season?'<div class="rows resetcup">'+action('resetcup',done?'New championship':'Reset championship')+'</div>':'')+'</div>'+
 '<div><div class="cuphead">'+(season?'Standings &nbsp; / &nbsp; points':'Grid &nbsp; / &nbsp; 11 teams')+'</div>'+
 (season?ranked:GRID.map((id,i)=>'<div class="standing"><b>'+(i+1)+'</b><span>'+CARS[id].team+'</span><b>'+(id===cupCar()?'You':'AI')+'</b></div>').join(''))+
 '<p class="tip">One car per team. Points for the first ten finishers. Ties go to the driver with more wins, then more second places and so on. Progress saves on this device after each round.</p></div></div>','cup wide');
}
const cupCar=()=>GRID.includes(driver(0).car)?driver(0).car:0;
const pitKeys=()=>cfg.laps>=3?['pits',...(cfg.pits?['tyre','pitcall']:[])]:[];
const pitsOn=()=>cfg.laps>=3&&!!cfg.pits;
const pitText=()=>pitsOn()?'<p class="tip pitinfo">Nobody stops on a fixed lap. Tyres wear with your driving, and the engineer weighs wear, damage, traffic and the laps left. '+(cfg.pitcall?'You decide when to stop: press P or BOX.':'The team calls you in. Press P or BOX to decide yourself.')+' Soft is quick and wears fast, Hard lasts.</p>':'';
// Shows which ways to other players are open from this network.
function netTest(){
 const d=document.createElement('dialog');d.className='outside nettest';
 const names={intro:['Meeting service','Finds rooms by their code'],direct:['Direct link','Fastest, player to player'],relay:['Internet relay','Backup when networks block each other'],room:['Test room','Opens a room and joins it through the relay']};
 d.innerHTML='<h2>Connection test</h2><ul class="steps big">'+Object.entries(names).map(([k,[n,t]])=>'<li class="now" data-k="'+k+'"><b>'+n+'</b><small>'+t+'</small></li>').join('')+'</ul><p class="verdict">Checking…</p><div><button class="yes">Close</button></div>';
 d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();d.onkeydown=e=>{if(e.code!=='Escape')e.stopPropagation()};document.body.append(d);d.showModal?d.showModal():d.setAttribute('open','');
 testConnection((k,ok,info)=>{const li=d.querySelector('[data-k='+k+']');li.className=ok?'ok':k==='direct'?'soft':'no';li.querySelector('small').textContent=k==='relay'?info.map(([h,ms])=>h.replace(/^(broker|mqtt)[.]/,'')+(ms===null?' no answer':' '+ms+' ms')).join(' · '):k==='room'?(ok?'Joined in '+(info.ms/1000).toFixed(1)+' s':'The room did not answer'+(typeof info.why==='string'?' ('+info.why+')':'')):k==='direct'?(info==='easy'?'Works from this network':info==='hard'?'Unlikely from this network, so the relay is used':'Blocked by this network, so the relay is used'):ok?'Works':'Blocked by this network'})
 .then(o=>d.querySelector('.verdict').textContent=o.room?'Online racing works from here, also with friends on other networks. Let your friend run the same test.':o.intro&&o.direct==='easy'?'Direct links work from here, the relay does not. Some friends may not get in.':'This network blocks online racing. Try mobile data or another Wi-Fi.');
}
function hub(){
 const entry=(a,ico,title,desc)=>'<button data-do="'+a+'" class="nav mpchoice">'+ic(ico)+'<span><b>'+title+'</b><small>'+desc+'</small></span>'+ic('next')+'</button>';
 return pane('Race together','Multiplayer','<div class="mpentries">'+
 entry('create','users','Create a room','Invite friends by QR or code')+
 entry('online','enter','Join a room','Enter a code or browse local rooms')+
 entry('split','split','Local split screen','Two drivers on one device')+
 entry('quick','timer','Quick match','Find a race or host one')+'</div>'+(net?.kind==='claude'?'':'<div class="rows" style="margin-top:.8em">'+action('nettest','Connection test <span class="value">'+ic('next')+'</span>')+'</div>'),'mphub');
}
function roomInvite(room){
 if(!shareable||!inviteLink())return '<p class="tip lead">Enter '+escape(room.code)+' on the other device in Join a room. For QR invites, open the game at a shared web or Wi-Fi address.</p>';
 const url=inviteLink(),qr=qrImage(url);
 return '<div class="inviteCard">'+(qr?'<button class="nav qr" aria-label="Enlarge QR code" data-do="qr">'+qr+'</button>':'')+'<div><strong>'+(qr?'Scan to join':'Invite friends')+'</strong><small>'+(qr?'Use your phone camera or enter the room code.':'Share the link or enter the code.')+'</small><button class="nav sendLink" data-do="invite">Share link '+ic('next')+'</button></div></div>';
}
function expandQR(){
 const dlg=document.createElement('dialog');
 dlg.className='qrbig';dlg.innerHTML='<h2>Scan to join</h2>'+qrImage(inviteLink())+'<strong>'+escape(net.room.code)+'</strong><button>Close</button>';
 dlg.querySelector('button').onclick=()=>dlg.close();dlg.onclose=()=>dlg.remove();
 dlg.onkeydown=e=>e.stopPropagation();document.body.append(dlg);dlg.showModal();
}
const roomOptions=()=>cleanOptions({track:cfg.track,laps:cfg.laps,ai:cfg.ai,skill:cfg.skill,pits:cfg.laps>=3?cfg.pits:0,level:cfg.level,guide:cfg.guide,open:cfg.open});
function lobby(){
 const room=net?.room;
 if(!room){
  if(wait)return pane('Online race','Connecting','<p class="tip busy" role="status">'+escape(wait)+'</p>'+stepList()+primary('back','Cancel','prev'));
  const rooms=openRooms.length?'<div class="label" style="margin:1.1em 0 .5em;font-weight:700">Open rooms</div><div class="rows">'+openRooms.map(o=>'<button class="nav row" data-do="joinroom" data-code="'+escape(o.code)+'"><span><b>'+escape(o.code)+'</b> &nbsp; '+escape(o.host)+'</span><span class="value">'+tracks[o.track].name+' &nbsp; '+o.n+' / '+MAX_PLAYERS+'</span></button>').join('')+'</div>':'';
  return pane('Online race','Join a room','<p class="tip lead">Scan the host’s QR with your phone camera or enter the four letters below. Everyone needs version 9 of the game. It works on Wi-Fi and on mobile data.</p><div class="rows"><label class="field">Room code<input class="nav" id="roomcode" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD" value="'+escape(codeText)+'"'+(isTouchScreen()?' readonly inputmode="none"':'')+'></label></div>'+primary('join','Join room','users')+(netError?'<p class="tip bad" role="alert">'+escape(netError)+'</p>':'')+rooms+'<div class="rows" style="margin-top:1em">'+action('create','Create a room '+ic('next'))+action('back','Multiplayer menu')+'</div>');
 }
 const o=room.opts;
 const list='<div class="scores">'+room.players.map((p,i)=>'<div class="line'+(i===room.you?' mine':'')+'" style="--col:'+colours[p.color]+'"><b>'+(i+1)+'</b><b>'+escape(p.name)+'</b><small>'+(i===room.you?'You':'')+' '+escape(CARS[p.car]?.name||'')+'</small><span>#'+p.num+'</span></div>').join('')+'</div>';
 const setup=room.host?rows(['track','laps',...pitKeys(),'guide','ai',...(o.ai?['skill']:[]),'open']):'<div class="rows"><div class="row trackrow">'+trackLine(tracks[o.track])+'</div></div><p class="tip">'+o.laps+(o.laps===1?' lap':' laps')+' &nbsp; / &nbsp; '+o.ai+' AI'+(o.pits&&o.laps>=3?' &nbsp; / &nbsp; Pit stops':'')+'</p>';
 const ask=room.started?'':roomInvite(room);
 const route=net?.link?.relayed?'<p class="tip">Connected through the internet relay, because a direct link between your networks was not possible.</p>':'';
 return pane('Share this code','Room '+escape(room.code),ask+(room.host&&!room.started&&net?.kind==='peer'?reachLine():'')+list+(room.started?'':rows(['car',...(room.opts.pits&&room.opts.laps>=3&&!room.host?['tyre','pitcall']:[])]))+'<div style="height:.5em"></div>'+route+setup+(room.started?'<p class="tip">A race is running. You are in the next one.</p>':room.host?primary('netstart','Start race')+(room.players.length<2?'<p class="tip">Nobody else is here yet. Share the code and keep this page open: if you switch to another app, come back before your friend joins. You can also start and race the AI.</p>':''):'<p class="tip busy">Waiting for the host to start.</p>'));
}
const askRooms=()=>{if(page==='online'&&!net?.room&&net?.link)net.send({t:'list'})};
function onNet(m){
 if(m.t==='room'){if(m.host)Object.assign(cfg,cleanOptions(m.opts));netError=wait='';if(page==='online')show('online',focus);else if(online&&!m.started){endRace();show('online',0)}}
 else if(m.t==='rooms'){const k=JSON.stringify(m.rooms);if(k!==JSON.stringify(openRooms)){openRooms=m.rooms;if(page==='online'&&!net.room&&document.activeElement?.id!=='roomcode')show('online',focus)}}
 else if(m.t==='step'){joinSteps={...joinSteps,[m.k]:m.ok};if(m.k==='room'&&m.ok&&wait)wait='Room '+(net?.wanted||'')+' found. Connecting…';if(page==='online'&&!net?.room&&wait)show('online',focus)}
 else if(m.t==='reach'){reach=m;const e=$('#reach');if(e)e.outerHTML=reachLine()}
 else if(m.t==='error'){joinSteps=null;netError=m.msg;wait='';net.close();if(page==='online')show('online',0);else if(online){home();toast(m.msg)}}
 else if(m.t==='start')startOnline(m);
 else if(m.t==='loading'){loadState=m.list;loadList()}
 else if(m.t==='go'){goNow?.();goNow=null}
 else if(m.t==='state'){if(online&&race)applyState(race,m)}
 else if(m.t==='gone'){if(online&&race?.cars[m.id]&&!race.cars[m.id].gone){race.cars[m.id].gone=true;toast(race.cars[m.id].name+' left the race')}}
 else if(m.t==='away'){if(online&&race?.cars[m.id]){race.cars[m.id].away=true;toast(race.cars[m.id].name+' lost connection')}}
 else if(m.t==='back'){if(online&&race?.cars[m.id]){race.cars[m.id].away=false;toast(race.cars[m.id].name+' is back')}}
 else if(m.t==='reconnecting')toast('Connection lost. Reconnecting…');
 else if(m.t==='resumed'){toast('Reconnected');if(online&&race){const mine=race.humans[0].id;race.owned=new Set(race.cars.filter(c=>c.id===mine||m.host&&!c.human).map(c=>c.id))}}
 else if(m.t==='host'){if(online&&race){for(const c of race.cars)if(!c.human){race.owned.add(c.id);c.err=null;c.aim=c.d}}if(net.room)net.room.host=true}
 else if(m.t==='unhost'){if(online&&race)race.owned=new Set([race.humans[0].id]);if(net.room)net.room.host=false}
 else if(m.t==='hostgone'){
  // The host's browser ran this room. Keep the race going against the AI instead of throwing everyone out.
  wait='';netError='The host closed the room.';
  if(net&&net.at===null){net.at=net.clock.now()+4000;goNow?.();goNow=null}
  if(online&&race&&page!=='results'){for(const c of race.cars)if(c!==race.humans[0]){if(c.human)c.gone=true;else{race.owned.add(c.id);c.err=null;c.aim=c.d}}toast('The host left. You are racing the AI now.')}
  else if(online){home();toast('The host closed the room')}else if(page==='online')show('online',0);
 }
 else if(m.t==='closed'){
  wait='';netError='Could not reach the room. Check your connection and try again.';
  if(online){home();toast('Connection to the room was lost')}else if(page==='online')show('online',0);
 }
}
let stages=[],joinSteps=null,reach=null;
// For the host: can friends get in right now?
const reachLine=()=>'<p class="tip" id="reach" role="status"><i class="'+(!reach?'':reach.intro||reach.relay?'ok':'no')+'"></i>'+(!reach?'Opening the room to the internet…':reach.relay?'Friends can join from any network ('+reach.relay+' relay'+(reach.relay>1?'s':'')+' working)':reach.intro?'Friends can join with a direct link. The internet relay is not connected yet':'Not reachable at the moment. Connecting again…')+'</p>';
const STEP={intro:'Meeting service',room:'Room found',direct:'Direct link',relay:'Internet relay'};
const stepList=()=>joinSteps?'<ul class="steps">'+Object.entries(STEP).map(([k,n])=>'<li class="'+(k in joinSteps?joinSteps[k]===true?'ok':joinSteps[k]===false?'no':'now':'')+'">'+n+'</li>').join('')+'</ul>':'';
// Says what is going on while a room is being looked for, instead of one word for twenty seconds.
function stage(first){
 stages.forEach(clearTimeout);stages=[];if(first.t!=='join'&&first.t!=='quick')return;
 const say=(ms,text)=>stages.push(setTimeout(()=>{if(wait&&page==='online'&&!net?.room){wait=typeof text==='string'?text:text();show('online',focus)}},ms)),found=()=>joinSteps?.room===true;
 if(first.t==='quick')return say(9000,'Still looking. A new room opens if nobody is waiting.');
 say(4000,()=>found()?'Room '+first.code+' found. Connecting…':'Looking for room '+first.code+'…');
 for(const ms of [11000,22000,40000,58000])say(ms,()=>found()?'Room '+first.code+' exists, but your friend\'s game is not answering. Ask them to bring the game back to the front of their screen.':'No open room '+first.code+' yet. Check the four letters, and ask your friend to keep the room open on their screen.');
}
function connect(first,text='Connecting…'){netError='';joinSteps=first.t==='join'?{}:null;if(first.t!=='list')reach=null;wait=text;stage(first);net||=new Net(onNet);net.wanted=first.code;net.open(first);if(page==='online'&&first.t!=='list')show('online',focus)}
const inviteLink=()=>linkFor(location.href,net.room.code);
async function sendInvite(){
 const url=inviteLink(),text='Race me in Apex GP. Room code '+net.room.code;
 try{if(navigator.share&&isTouchScreen()){await navigator.share({title:'Apex GP',text,url});return}}catch(e){if(e?.name==='AbortError')return}
 try{await navigator.clipboard.writeText(url);toast('Invite link copied. Send it to your friends.')}catch{toast('Room code: '+net.room.code)}
}
// A link can be shared unless the game runs inside an artifact, or only this computer can open the address.
Promise.all([findRoom(),findServer()]).then(([room])=>{shareable=!room&&/^https?:$/.test(location.protocol)&&!/^(localhost|127\.|\[::1)/.test(location.host);if(page==='online'&&net?.room)show('online',focus)});
function endRace(){dropReplay();tape=null;paused=false;online=false;finishedAt=0;game.hidden=true;game.className='';$('#art').hidden=false;audio.silence();race=null;clearInputs()}
const touchMode=()=>displayMode(cfg.touch,thumbDevice());
const light=text=>'<div class="eyebrow"><i class="stripes"></i>'+text+'</div>';
const pane=(s,title,contents,cl='')=>'<section class="pane '+cl+'">'+light(s)+'<h1>'+title+'</h1>'+contents+'</section>';
const locationLabel=t=>'<div class="location"><span class="flag '+t.iso+'"></span>'+t.country+' <i></i> '+t.km.toFixed(1)+' km</div>';
const iconBtn=(id,name,icon)=>'<button class="icon" data-do="'+id+'" aria-label="'+name+'" title="'+name+'">'+ic(icon)+'</button>';
const key=k=>'<kbd>'+k+'</kbd>';
const primary=(id,txt,ico='race')=>'<button class="primary nav" data-do="'+id+'"><span>'+ic(ico)+'<b>'+txt+'</b></span></button>';
const choices={
 car2:['P2 car',CARS.map(c=>c.name)],guide:['Safety car',['Off','BMW M4 CSL','AMG GT']],cupcar:['Your car',GRID.map(i=>CARS[i].name)],pits:['Pit stops',['Off','On']],tyre:['Start tyres',['Team picks','Soft','Medium','Hard']],pitcall:['Who calls the stop',['The team','You']],track:['Circuit',tracks.map(t=>t.name)],laps:['Laps',[1,2,3,5,7,9,10]],skill:['AI difficulty',['Rookie','Sport','Expert','Elite','Adaptive']],ai:['AI opponents',[0,3,5,7,9]],
 motion:['Camera motion',['Steady','Balanced','Dynamic']],radar:['Proximity alerts',['Off','On']],assist:['Driving assists',['Pro','Sport','Guided']],camera:['Starting camera',['Chase','Cockpit','Nose','Onboard']],tags:['Name tags',['Off','On']],line:['Racing line',['Off','On']],sound:['Audio',['Off','On']],ghost:['Best lap ghost',['Off','On']],quality:['Graphics',['Performance','Adaptive','High']],open:['Who can join',['Code only','Anyone']],manual:['Transmission',['Automatic','Manual']],auto:['Automatic gas',['Off','On']],touch:['Touch controls',['Automatic','Slide','Arrows','Off','Tilt','Tap sides']],easy:['Steering help',['Normal','Easy']],swap:['Steering side',['Left hand','Right hand']],padsize:['Button size',['Small','Medium','Large']],buzz:['Vibration',['Off','On']],slot:['Active driver',[]],car:['Your car',CARS.map(c=>c.name)]
};
const trackLine=t=>mapSVG(t)+'<span class="what"><b>'+t.name+'</b>'+locationLabel(t)+'</span>';
function row(k){
 if(k==='track')return '<button class="nav row trackrow" data-do="tracks">'+trackLine(tracks[page==='online'&&net?.room?net.room.opts.track:cfg.track])+'<span class="value">Change '+ic('next')+'</span></button>';
 let [name,list]=choices[k],val=k==='car2'?CARS[driver(1).car].name:k==='cupcar'?CARS[cupCar()].name:k==='tyre'?list[driver(0).tyre||0]:k==='car'?CARS[driver(0).car].name:k==='laps'||k==='ai'?cfg[k]:k==='slot'?escape(driver(0).name):list[cfg[k]];
 return '<button class="nav row" data-do="choice" data-key="'+k+'">'+name+'<span class="value"><span data-minus="1">'+ic('prev')+'</span>'+val+'<span>'+ic('next')+'</span></span></button>';
}
const rows=arr=>'<div class="rows">'+arr.map(row).join('')+'</div>';
const action=(id,label)=>'<button class="nav row" data-do="'+id+'">'+label+'</button>';
function engineLine(){
 const x=renderer;if(!x)return '3D details appear here after your first race or garage visit.';
 if(!x.gpu)return 'Simple 2D view in use. '+escape(x.report||'')+' Update your browser, or turn on hardware acceleration, for full 3D.';
 return 'Full 3D on '+escape(x.gpu)+(x.hdr?'':', simple mode')+(x.report?'. '+escape(x.report):'');
}
function footer(){
 const pad=menuPad,home=page==='home',help=page==='controls',back=page==='pause'?'Resume':page==='results'?'Main menu':page==='online'&&net?.room?'Leave room':'Back';
 const up=$('#goback');up.hidden=home;if(up.dataset.text!==back){up.dataset.text=back;up.innerHTML=ic('prev')+'<span>'+back+'</span>'}
 foot.className=pad?'pad':'';
 foot.innerHTML='<div class="hints"><span class="hint navigate"><span class="keyset">'+(pad?key('D-pad'):key(ic('up'))+key(ic('down')))+'</span>Navigate</span><button class="hint" data-do="select">'+key(pad?'A':'Enter')+'Select</button>'+
 (!home?'<button class="hint" data-do="back">'+key(pad?'B':'Esc')+back+'</button>':'')+'</div>'+
 (help?'<span class="hint">'+ic('pad')+pads.length+' connected</span>':'<button class="hint" data-do="controls">'+ic('pad')+' Controls</button>');
}
function utilities(){
 head.innerHTML='<div class="utils">'+iconBtn('sound',cfg.sound?'Mute audio':'Enable audio',cfg.sound?'sound':'mute')+iconBtn('full','Fullscreen','expand')+iconBtn('settings','Settings','settings')+'</div>'+
 '<button class="profile" data-do="profile" aria-label="Driver profile"><span class="helmet" style="background:'+colours[driver(0).color]+';color:'+(driver(0).color===5?'#111':'#fff')+'">'+ic('helmet')+'</span><span class="label">'+escape(driver(0).name)+'<small>Local profile</small></span>'+ic('down')+'</button>';
}
const padTips=['','Slide a thumb left or right to steer.','Hold the arrows to steer.','','Tilt the phone to steer.','Touch the left or right half of the screen to steer, both halves to brake.'];
const assistTips=['Pro reduces steering assistance. Brake before corners and steer through each turn.','Sport helps you follow bends. Brake when the line turns red and aim for the green markers.','Guided helps steer and brake for turns. Use the throttle and steer to overtake.'];
const tabs=['Player 1','Player 2','Mouse','Gamepad','Touch'];
const helpLists=[
 [['Steer','A D'],['Throttle','W'],['Brake','S'],['Boost','Shift'],['Shift up / down','E Q'],['Camera','C'],['Look back','V'],['Reset car','R'],['Pit stop','P'],['Pause / back','Esc'],['Fullscreen','F']],
 [['Steer','← →'],['Throttle','↑'],['Brake','↓'],['Boost','Space'],['Shift up / down','K J'],['Camera','L'],['Look back','M'],['Reset car','O'],['Pit stop','N'],['Pause / back','Esc'],['Fullscreen','F']],
 [['Steer','Move horizontally'],['Throttle','Left button'],['Brake','Right button'],['Boost','Middle button'],['Shift up / down','Scroll up / down'],['Camera','Camera icon'],['Look back','Hold eye icon'],['Reset car','Reset icon'],['Pause','Pause icon'],['Toggle steering','Mouse icon']],
 [['Steer','Left stick'],['Throttle','RT / R2'],['Brake','LT / L2'],['Boost','A / Cross'],['Shift up / down','RB / LB'],['Camera','Y / Triangle'],['Look back','B / Circle'],['Reset car','X / Square'],['Pit stop','View / Share'],['Pause','Start'],['Navigate','D-pad'],['Select / Back','A / B'],['Controls','View'],['Settings in menu','X / Square'],['Start race in setup','Start']],
 [['Steer','Arrows, slide, tilt or tap'],['Gas','Automatic, or hold Gas'],['Brake','Hold Brake'],['Go straight','Lift your thumb'],['Boost','Hold ERS'],['Pit stop','BOX button'],['Change view','Camera icon'],['Manual shifts','− / +'],['Replay, reset, full screen','Pause menu']]
];
function controls(){
 const text=['Arrow keys also work in solo races. Use Player 1 and Player 2 keys together for split screen.','In split screen, Player 2 can use these keys or a connected controller.','Hold left click to drive. While a button is held, move left or right of the screen center to steer. Keyboard steering always takes priority.','Press a button to connect. In split screen one pad controls Player 2. With two pads the first controls Player 1.','Pick what suits you in Settings: arrow buttons, a sliding thumb, tilting the phone, or touching the left and right half of the screen. Easy steering follows the road for you. Buttons can be larger and change sides.'];
 return pane('Input guide','Controls','<div class="tabs">'+tabs.map((x,i)=>'<button class="nav tab '+(tab===i?'chosen':'')+'" data-do="helpTab" data-num="'+i+'">'+x+'</button>').join('')+'</div><div class="control-grid">'+helpLists[tab].map(([n,k])=>'<div class="line">'+n+'<b>'+(tab<2?k.split(' ').map(key).join(''):k)+'</b></div>').join('')+'</div><p class="tip">'+text[tab]+'</p><p class="tip">Boost uses battery power. Braking recharges it. Manual shifts are available in Settings.</p>','controls');
}
function show(pageName,index=0){
 const same=page===pageName, scrollOffset=same?$('.pane')?.scrollTop||0:0;
 page=pageName;focus=index;document.body.dataset.page=page;route();turnCheck();
 ui.hidden=page==='race'||page==='replay'||page==='watch';
 watchBar();if(ui.hidden)return;
 const t=tracks[cfg.track];
 document.body.className=page==='home'?'':'inner';
 utilities();footer();display.sync();
 let html='';
 if(page==='home'){
  html='<section class="home">'+light('Main menu')+'<div class="menu">'+modes.map((m,i)=>'<button class="tile nav" data-do="mode" data-num="'+i+'"><span>'+ic(images[i])+'<b>'+m+'</b></span></button>').join('')+'</div></section><button id="feature" data-do="circuits" title="Choose circuit">'+mapSVG(t)+'<span class="feature-line"></span><span><span class="sport">'+t.name+'</span>'+locationLabel(t)+'</span></button>';
 }else if(page==='cup'){html=cupPage();
 }else if(page==='view'){html=viewer();
 }else if(page==='multi'){html=hub();
 }else if(page==='setup'){
  const trial=cfg.mode===1,duo=cfg.mode===2;
  let opts=trial?['track','car','laps','ghost','assist']:['track','car',...(duo?['car2']:[]),'laps',...pitKeys(),'guide','ai',...(cfg.ai?['skill']:[]),'assist'];if(touchMode()!==3)opts.push('touch','easy');
  const tip=touchMode()!==3?(duo?'One driver per half. ':'')+padTips[touchMode()]+' '+(cfg.auto||touchMode()===5?'The gas is automatic.':'Hold Gas and Brake with the other thumb.')+' Hold ERS for boost.'+(cfg.easy?' Easy steering follows the road and brakes for corners.':''):duo?'Local split screen. '+escape(driver(0).name)+' uses WASD and '+escape(driver(1).name)+' uses the arrow keys. One gamepad controls Player 2.':trial?'Set a personal best and race your saved ghost on this circuit. '+assistTips[cfg.assist]:assistTips[cfg.assist]+(cfg.skill===4&&cfg.ai?' Adaptive AI learns your pace after every race.':'');
  html=pane('Race setup',duo?'Split screen':modes[cfg.mode],rows(opts)+(trial?'':pitText())+'<p class="tip">'+tip+'</p>'+primary('start',duo?'Start split screen':'Start race'))+
  '<aside class="side place '+t.look.sky+'">'+mapSVG(t,true)+locationLabel(t)+'<h2>'+t.name+'</h2><div class="sub">'+t.theme+' &nbsp; / &nbsp; '+t.time+'</div><div class="line">Best lap <span class="big-time">'+fmt(saved().time)+'</span></div></aside>';
 }else if(page==='tracks'){
  const kinds=[['all','All'],['day','Daytime'],['night','Night'],['street','City'],['short','Short']],city=t=>t.look.homes!=='villa',ok=t=>({all:true,night:t.look.night,day:!t.look.night,street:city(t),short:t.km<4.6})[filter];
  html=pane(tracks.length+' circuits','Choose circuit','<div class="tabs chips">'+kinds.map(([k,n])=>'<button class="tab '+(filter===k?'chosen':'')+'" data-do="filter" data-key="'+k+'">'+n+'</button>').join('')+'</div><div class="cards">'+tracks.map((t,i)=>!ok(t)?'':'<button class="nav card '+t.look.sky+(i===cfg.track?' chosen':'')+'" data-do="pick" data-num="'+i+'">'+mapSVG(t)+'<b>'+t.name+'</b>'+locationLabel(t)+'<small>'+t.theme+(records[cfg.slot+'-'+i]?.time?' <em>'+fmt(records[cfg.slot+'-'+i].time)+'</em>':'')+'</small></button>').join('')+'</div>','wide');
 }else if(page==='online')html=lobby();
 else if(page==='controls')html=controls();
 else if(page==='settings'){
  html=pane('Preferences','Settings',rows(['quality','motion'])+'<div class="rows" style="margin-top:.47em">'+action('effects','Visual effects <span class="value">'+EFFECTS.filter(([k])=>on[k].value).length+' / '+EFFECTS.length+' on '+ic('next')+'</span>')+'</div><div style="height:.47em"></div>'+rows(['assist','manual','line','radar','tags','camera','sound'])+'<div class="label">Touch controls</div>'+rows(['touch',...(touchMode()!==3?['auto','easy','padsize','swap',...(navigator.vibrate?['buzz']:[])]:[])])+(globalThis.apexApp?.available?'<div class="label">App</div><div class="rows">'+(apexApp.installed()?'<div class="row">Installed on this device<span class="value">'+ic('settings')+'</span></div>':action('install','Install as an app <span class="value">'+ic('next')+'</span>'))+'</div>':'')+'<p class="tip">'+assistTips[cfg.assist]+' '+padTips[touchMode()]+(touchMode()!==3&&cfg.easy?' Easy steering follows the road, keeps you off the grass and brakes for corners.':'')+'</p><p class="tip engine">'+engineLine()+'</p>'+primary('back','Done','settings'));
 }else if(page==='effects'){
  html=pane('Graphics','Visual effects','<p class="tip" style="margin:0 0 1em">Switch each effect on or off. Pause a race to compare them live. The Performance level, and Adaptive on slower devices, may skip some to keep the game smooth.</p><div class="rows fx">'+EFFECTS.map(([k,n,d])=>'<button class="nav row" data-do="fx" data-key="'+k+'" aria-pressed="'+!!on[k].value+'"><span>'+n+'<small>'+d+'</small></span><span class="switch"></span></button>').join('')+'</div>'+primary('back','Done','settings'),'effects');
 }else if(page==='garage'||page==='profile'){
  const d=drivers[editor],profile=page==='profile';
  let form='<div class="tabs">'+drivers.map((a,i)=>'<button class="tab nav '+(editor===i?'chosen':'')+'" data-num="'+i+'" data-do="edit">'+escape(a.name)+'</button>').join('')+'</div><div class="label first">11 teams &nbsp; / &nbsp; 2 special cars</div><div class="garagecars">'+[...GRID,5,6].map(i=>{const c=CARS[i];return '<button style="--ink:'+(c.body||colours[c.color])+'" class="nav carpick'+(d.car===i?' chosen':'')+'" data-do="pickcar" data-num="'+i+'"><b>'+c.name+'</b><small>'+c.about+'</small></button>'}).join('')+'</div><div class="rows"><label class="field">Driver name<input class="nav" id="playername" value="'+escape(d.name)+'" maxlength="13" autocomplete="off"></label><button class="row nav" data-do="number">Race number<span class="value"><span data-minus="1">'+ic('prev')+'</span>'+String(d.num).padStart(2,0)+ic('next')+'</span></button></div>';
  html=pane(profile?'Local drivers':'Car setup',profile?'Driver profile':'Garage',form+'<div class="sub">'+history[editor]+(history[editor]===1?' race':' races')+' completed &nbsp; / &nbsp; '+(editor===cfg.slot?'Active driver':'Second driver')+'</div>'+primary('use',editor===cfg.slot?'Done':'Use driver','helmet')+'<p class="tip credits">AMG GT by Ddiaz Design, simplified and recoloured for noncommercial use, CC BY-NC-SA 4.0. Other 3D models from Sketchfab, CC BY 4.0, changed for this game: Dave Love SketchFab, amogusstrikesback2 (McLaren), Mpgs Studios (BMW), SDC PERFORMANCE (steering wheel). Unofficial, not connected with Formula 1 or any team.</p>','garage')+'<aside class="side carside"><div id="showcar"></div><div class="carfoot"><div class="carwho"><div class="sport" id="carname" style="color:'+colours[d.color]+'">#'+String(d.num).padStart(2,0)+' &nbsp; '+escape(d.name)+'</div><p class="sub">'+CARS[d.car].name+(CARS[d.car].base?'<br>Team colours on a shared car body':'')+'</p><button class="nav open3d" data-do="view3d">'+ic('expand')+' Full 3D view and paint</button></div><div class="stats">'+RATINGS.map(([k,n])=>{const v=rating(CARS[d.car],k);return '<div><span>'+n+'</span><i style="--v:'+v*10+'%"></i><b>'+v+'</b></div>'}).join('')+'</div></div></aside>';
 }else if(page==='pause'){
  html=pane('Lap '+Math.min(race.laps,race.humans[0].lap+1)+' / '+race.laps+' &nbsp; '+race.track.name,online?'Race menu':'Paused',(online?'<p class="tip">The online race keeps running while this menu is open.</p>':'')+primary('resume','Resume','play')+'<div class="rows" style="margin-top:1em">'+replayLink()+(online?'':action('restart','Restart race'))+(touchMode()!==3?action('rescue','Put my car back on track')+action('full','Full screen on / off'):'')+action('controls','Controls')+action('settings','Settings')+action('home','Exit to main menu')+'</div>');
 }else if(page==='report'){
  html=pane(race.track.name+' / Race data','Lap analysis',race.humans.map(analysis).join('')+primary('back','Results','race'),'report');
 }else if(page==='results'){
  const c=race.humans[0],title=race.trial?'Time trial':race.duo?escape(race.humans.slice().sort((a,b)=>a.finish-b.finish)[0].name)+' wins':c.rank===1?'Victory':'Finished P'+c.rank;
  html=pane(race.track.name+' / '+race.laps+(race.laps===1?' lap':' laps'),title,'<div class="board2"><div class="line">Best lap <span class="big-time">'+fmt(Math.min(...race.humans.map(x=>x.best)))+'</span></div><p class="tip">'+(learned||'Standings at the finish')+'</p><div class="scores">'+race.order.map(c=>'<div style="--col:'+colours[c.color]+'" class="line '+(c.human?'mine':'')+'"><b>'+c.rank+'</b><b>'+escape(c.name)+'</b><small>'+(c.human?(online?(race.humans[0]===c?'You':'Online'):'P'+(c.id+1)):'AI')+'</small><span class="big-time">'+(c.gone?'Left':c.finish?fmt(c.finish):Math.ceil(race.laps*race.track.L-c.s)+' m left')+'</span></div>').join('')+'</div></div><div class="next2">'+(online?(net.room?.host?primary('netlobby','Back to room'):'<p class="tip">The host can take everyone back to the room.</p>'):race.cfg.field?primary('standings','Standings','record'):primary('restart','Race again'))+'<div class="rows" style="margin-top:.7em">'+(rivals().length?action('watch','Watch the others race <span class="value">'+rivals().length+' still driving '+ic('next')+'</span>'):'')+replayLink()+(race.humans.some(c=>c.times.length)?action('report','Lap analysis '+ic('next')):'')+action('home','Main menu')+'</div></div>','results');
 }
 area.innerHTML=html;
 if(!same){$('.qrbig')?.close();area.scrollTop=0;area.classList.remove('fwd','rev');void area.offsetWidth;area.classList.add(moved<0?'rev':'fwd')}
 if(scrollOffset&&$('.pane'))$('.pane').scrollTop=scrollOffset;
 if($('#showcar'))garage();else studio=null;
 select(index,false);
}
function select(i,sfx=true){
 const nav=$$('.nav');if(!nav.length)return;
 const n=mod(i,nav.length);
 if(sfx&&n!==focus)audio.blip(530,.034);
 focus=n;
 nav.forEach((el,j)=>el.classList.toggle(page==='home'?'selected':'active',j===focus));
 if(page==='home')homeFocus=n;
 const el=nav[n];
 if(sfx)el.scrollIntoView({block:'nearest',behavior:'instant'});
}
function change(k,dir){
 let list=choices[k][1];
 if(k==='cupcar'){driver(0).car=GRID[mod(GRID.indexOf(cupCar())+dir,GRID.length)];save();return show(page,focus)}
 if(k==='tyre'){driver(0).tyre=mod((driver(0).tyre||0)+dir,4);save();if(net?.room)net.send({t:'driver',...me()});return show(page,focus)}
 if(k==='car'||k==='car2'){const d=driver(k==='car2'?1:0),list=[...GRID,5,6];d.car=list[mod(list.indexOf(d.car)+dir,list.length)];save();if(net?.room)net.send({t:'driver',...me()});return show(page,focus)}
 if(k==='laps'||k==='ai'){
  if(k==='ai'&&cfg.mode===0)list=list.slice(1);
  cfg[k]=list[mod(list.indexOf(cfg[k])+dir,list.length)];
 }else cfg[k]=mod(cfg[k]+dir,list.length);
 if(k==='sound')audio.set();
 if(paused&&race){
  race.cfg[k]=cfg[k];
  if(k==='camera')race.humans.forEach(c=>c.cam=cfg.camera===3?5:cfg.camera);
 }
 save();show(page,focus);
}
// ---- The whole screen for one car: turn it, come closer, sit in it
const VIEWS=[['car','Whole car'],['front','Front'],['side','Side'],['rear','Rear'],['top','Top'],['wheel','Wheel'],['cockpit','Cockpit']];
let viewAt='car',bare=false;
function viewer(){
 const d=drivers[editor],c=CARS[d.car],flat=renderer?.fallback;
 return '<section class="viewer'+(bare?' bare':'')+'"><div id="showcar" class="stage" aria-label="3D view of the '+c.name+'"></div>'+
 '<div class="vtop"><button class="nav" data-do="back">'+ic('prev')+' Garage</button><span></span>'+(flat?'':'<button class="nav" data-do="vspin" aria-pressed="'+spinning+'">'+ic('reset')+' Turn</button>')+'<button class="nav" data-do="vhide">'+ic('eye')+' Hide buttons</button></div>'+
 '<div class="vname"><button class="nav" data-do="vcar" data-num="-1" aria-label="Previous car">'+ic('prev')+'</button><div><h1>'+c.name+'</h1><p>'+c.about+'</p></div><button class="nav" data-do="vcar" data-num="1" aria-label="Next car">'+ic('next')+'</button></div>'+
 '<div class="vbar">'+(flat?'':'<div class="vviews">'+VIEWS.filter(([k])=>k!=='cockpit'||c.id!=='mclaren').map(([k,n])=>'<button class="nav'+(viewAt===k?' chosen':'')+'" data-do="vlook" data-key="'+k+'">'+n+'</button>').join('')+'</div>')+
 '<div class="swatches"><button class="nav swatch team '+(d.paint?'':'chosen')+'" data-do="team">Team</button>'+colours.map((v,i)=>'<button class="nav swatch '+(d.paint&&d.color===i?'chosen':'')+'" aria-label="Paint '+(i+1)+'" style="background:'+v+'" data-do="colour" data-num="'+i+'"></button>').join('')+'</div></div>'+
 '<p class="vtip">'+(flat?'Drag to turn':isTouchScreen()?'Drag to turn, pinch to zoom':'Drag to turn, scroll to zoom')+'</p></section>';
}
function lookFrom(k){viewAt=k;if(studio?.aim)studio.aim(k);if(k!=='car')spinning=false}
function garage(){
 const el=$('#showcar'),c=drivers[editor];
 if(!renderer)renderer=new Renderer();
 if(renderer.fallback){studio=new Showroom(el,c);studio.spin(angle)}
 else{const want=c.car;el.classList.add('busy');studio=null;modelsReady([want]).then(()=>{if($('#showcar')===el&&drivers[editor].car===want){el.classList.remove('busy');renderer.garage(el,drivers[editor],page==='view');studio=renderer;if(page==='view')studio.aim(viewAt,true)}})}
 dragging=false;if(page==='view'&&!renderer.fallback)return orbit(el);
 el.onpointerdown=e=>{drag=e.clientX;dragging=true;el.setPointerCapture(e.pointerId);spinning=false};
 el.onpointermove=e=>{if(dragging){angle+=(e.clientX-drag)*.015;drag=e.clientX}};
 el.onlostpointercapture=()=>{dragging=false};
}
// One finger or the mouse turns the car, two fingers or the wheel zoom.
function orbit(el){
 const at=new Map();let span=0,moved2=0;
 el.onpointerdown=e=>{at.set(e.pointerId,[e.clientX,e.clientY]);el.setPointerCapture(e.pointerId);dragging=true;moved2=0;span=0};
 el.onpointermove=e=>{
  const p=at.get(e.pointerId);if(!p||!studio?.turn)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;moved2+=Math.abs(dx)+Math.abs(dy);if(moved2>6)spinning=false;
  if(at.size===1)studio.turn(-dx*.0085,dy*.0065);
  else{const [a,b]=[...at.values()],s=Math.hypot(a[0]-b[0],a[1]-b[1]);if(span)studio.zoom(span/Math.max(20,s));span=s}
 };
 el.onlostpointercapture=el.onpointercancel=e=>{at.delete(e.pointerId);span=0;dragging=at.size>0;if(!at.size){if(bare&&moved2<7){bare=false;$('.viewer')?.classList.remove('bare')}const b=$('[data-do=vspin]');b?.setAttribute('aria-pressed',spinning)}};
 el.onwheel=e=>{e.preventDefault();studio?.zoom?.(Math.exp(Math.max(-60,Math.min(60,e.deltaY))*.0022))};
 el.ondblclick=()=>{lookFrom('car');show('view',focus)};
}
function leave(){
 if(page==='view'){if(bare){bare=false;$('.viewer')?.classList.remove('bare');return}return show('garage',editor)}
 if(page==='race')return pause();
 if(page==='pause')return resume();
 if(page==='report')return show('results');
 if(page==='watch')return show('results');
 if(page==='tracks')return show(trackFrom,0);
 if(page==='effects')return show('settings',2);
 if(page==='controls'||page==='settings'||page==='profile')return show(prev,prevFocus);
 if(page==='online'||page==='setup'&&cfg.mode===2){net?.close();wait=netError='';stages.forEach(clearTimeout);return show('multi')}
 if(page==='garage'&&garageFrom){const to=garageFrom;garageFrom='';return show(to,0)}
 if(page!=='home')home();
}
function home(){
 net?.close();endRace();show('home',homeFocus);
}
function openPanel(target){
 if(page===target)return leave();
 if(!['effects','controls','settings','profile'].includes(page)){prev=page;prevFocus=focus}
 if(target==='profile'&&race){toast('Driver profiles are available between races.');return}
 if(target==='profile')editor=cfg.slot;
 show(target,target==='controls'?tab:0);
}
const fullscreen=display.toggle;
function perform(btn,dir=1){
 if(!btn||busy)return;
 const a=btn.dataset.do,n=Number(btn.dataset.num);
 if(btn.id==='roomcode'&&isTouchScreen())return keypad();
 if(btn.tagName==='INPUT'){if(!menuPad)btn.focus();else select(focus+1);return}
 if(a==='choice'&&!['car','tyre','pitcall'].includes(btn.dataset.key)&&page==='online'&&!net?.room?.host)return;
 audio.unlock();
 if(a!=='select')audio.blip(770,.046);
 if(a==='mode'){
  if(n===4)show('cup');
  else if(n===2){cfg.mode=2;show('multi')}
  else if(n===3){editor=cfg.slot;garageFrom='';show('garage',editor)}
  else{cfg.mode=n;if(n===0&&!cfg.ai)cfg.ai=7;save();show('setup')}
 }else if(a==='tracks'||a==='circuits'){
  if(page==='online'&&!net?.room?.host)return;
  if(a==='circuits'){cfg.mode=0;if(!cfg.ai)cfg.ai=7}
  trackFrom=page==='online'?'online':'setup';filter='all';show('tracks',cfg.track);$$('.nav')[cfg.track]?.scrollIntoView({block:'center'});
 }
 else if(a==='filter'){filter=btn.dataset.key;show('tracks',0)}
 else if(a==='pick'){cfg.track=n;save();if(trackFrom==='online')net?.send({t:'options',...roomOptions()});show(trackFrom,0)}
 else if(a==='invite')sendInvite();
 else if(a==='qr')expandQR();
 else if(a==='resetcup'){
   if(seasons[cfg.slot]?.round===CALENDAR.length||confirm('Clear your saved championship and start over?')){seasons[cfg.slot]=null;save();show('cup')}
 }
 else if(a==='round'){
   const season=seasons[cfg.slot]||={...newSeason({...driver(0),paint:0},cfg.laps,cfg.laps>=3?cfg.pits:0,cfg.skill),guide:cfg.guide};
   if(season.round<CALENDAR.length){save();askPad(()=>startRace(season))}
 }
 else if(a==='standings'){endRace();show('cup')}
 else if(a==='split'){cfg.mode=2;show('setup')}

 else if(a==='select')perform($$('.nav')[focus]);
 else if(a==='back')leave();
 else if(a==='choice'){change(btn.dataset.key,dir);if(page==='online'&&!['car','tyre','pitcall'].includes(btn.dataset.key))net?.send({t:'options',...roomOptions()})}
 else if(a==='effects')show('effects',0);
 else if(a==='fx'){const k=btn.dataset.key;on[k].value=on[k].value?0:1;cfg.fx[k]=on[k].value;save();btn.setAttribute('aria-pressed',!!on[k].value);if(paused&&race)renderer.draw(0)}
 else if(a==='online'){netError='';openRooms=[];show('online');connect({t:'list',...me()},'');wait=''}
 else if(a==='quick'||a==='create'){
  net?.close();openRooms=[];netError='';cfg.mode=2;cfg.open=+(a==='quick');
  wait=a==='quick'?'Looking for a race…':'Opening your room…';
  show('online');connect({t:a,opts:roomOptions(),...me()},wait);
 }
 else if(a==='joinroom')connect({t:'join',code:btn.dataset.code,...me()},'Joining…');

 else if(a==='join'){const code=codeText=$('#roomcode').value.trim().toUpperCase();if(!/^[A-Z]{4}$/.test(code)){if(isTouchScreen())return keypad();toast('Enter the 4 letter room code');return}connect({t:'join',code,...me()},'Joining…')}
 else if(a==='netstart')net.send({t:'start'});
 else if(a==='netlobby')net.send({t:'lobby'});
 else if(a==='full')fullscreen();
 else if(a==='install')globalThis.apexApp?.open();
 else if(a==='nettest')netTest();
 else if(a==='sound'){cfg.sound=+!cfg.sound;save();audio.set();if(page==='settings')show(page,focus);else utilities()}
 else if(['profile','settings','controls'].includes(a))openPanel(a);
 else if(a==='edit'){editor=n;show(page,editor)}
 else if(a==='number'){drivers[editor].num=mod(drivers[editor].num+dir-1,99)+1;save();show(page,focus)}
 else if(a==='colour'){drivers[editor].color=n;drivers[editor].paint=1;save();show(page,focus)}
 else if(a==='team'){drivers[editor].paint=0;save();show(page,focus)}
 else if(a==='view3d'){viewAt='car';bare=false;show('view',0)}
 else if(a==='vlook'){lookFrom(btn.dataset.key);$$('.vviews button').forEach(b=>b.classList.toggle('chosen',b===btn));$('[data-do=vspin]')?.setAttribute('aria-pressed',spinning)}
 else if(a==='vspin'){spinning=!spinning;btn.setAttribute('aria-pressed',spinning)}
 else if(a==='vhide'){bare=true;$('.viewer').classList.add('bare')}
 else if(a==='vcar'){const list=[...GRID,5,6],d=drivers[editor];d.car=list[mod(list.indexOf(d.car)+n,list.length)];if(viewAt==='cockpit'&&CARS[d.car].id==='mclaren')viewAt='car';save();show(page,focus)}
 else if(a==='pickcar'){drivers[editor].car=n;save();show(page,focus)}
 else if(a==='code')keypad();
 else if(a==='use'){cfg.slot=editor;save();leave()}
 else if(a==='helpTab'){tab=n;show(page,n)}
 else if(a==='start'||a==='restart'){const go=()=>startRace(a==='restart'&&race?.cfg.field?seasons[cfg.slot]:null);askPad(go)}
 else if(a==='replay')openReplay();
 else if(a==='report')show('report');
 else if(a==='watch')watch();
 else if(a==='resume')resume();
 else if(a==='rescue'){resume();race?.reset(race.humans[0])}
 else if(a==='home')home();
}
ui.addEventListener('click',e=>{
 if(isTouchScreen()&&e.target.closest('label')?.querySelector('#roomcode')){e.preventDefault();if(!busy)keypad();return}
 const btn=e.target.closest('button');if(!btn)return;
 if(btn.classList.contains('nav'))select($$('.nav').indexOf(btn),false);
 perform(btn,e.target.closest('[data-minus]')?-1:1);
});
ui.addEventListener('pointermove',e=>{
 if(e.pointerType!=='mouse'||!e.movementX&&!e.movementY)return;
 const b=e.target.closest('.nav');if(b&&b.tagName!=='INPUT'&&document.activeElement?.tagName!=='INPUT')select($$('.nav').indexOf(b),false);
});
ui.addEventListener('focusin',e=>{if(e.target.classList.contains('nav'))select($$('.nav').indexOf(e.target),false)});
ui.addEventListener('input',e=>{
 if(e.target.id==='roomcode')codeText=e.target.value=e.target.value.toUpperCase().replace(/[^A-Z]/g,'');
 if(e.target.id==='playername'){
  const name=e.target.value.trim().slice(0,13);drivers[editor].name=name||'Driver 0'+(editor+1);
  $$('.tab')[editor].textContent=drivers[editor].name;$('#carname').textContent='#'+drivers[editor].num+'   '+drivers[editor].name;utilities();save();
 }
});
function moveMenu(dir,side=false){
 document.activeElement?.blur();
 let el=$$('.nav')[focus];
 if(side&&['choice','number','fx'].includes(el?.dataset.do))perform(el,dir);
 else if(side&&page==='controls'){tab=mod(tab+dir,tabs.length);show(page,tab)}
 else select(focus+dir);
}


let keys={},pads=[],oldPads={},mouse={on:false,x:0,buttons:0},lastFrame=performance.now(),accumulator=0,busy=false;
function clearInputs(){
 keys={};mouse.buttons=0;mouse.on=false;mouse.x=0;touch.clear();accumulator=0;
 $$('.drag-indicator').forEach(b=>b.remove());
 $$('#game .pressed').forEach(b=>b.classList.remove('pressed'));
}
window.addEventListener('orientationchange',()=>{clearInputs();mouseDisplay()});
function touchIndicator(pointer,p){
 const el=document.createElement('div');
 el.id='drag'+pointer;el.className='drag-indicator '+p.kind;
 el.style.cssText='left:'+p.x+'px;top:'+p.y+'px;--r:'+p.range+'px';el.innerHTML='<i></i>';
 game.appendChild(el);
}
const nextCam=cam=>{const list=renderer?.fallback?[0,1,2]:[0,1,5,2];return list[(list.indexOf(cam)+1)%list.length]};
function driverAction(id,a){
 const c=race?.humans[id];if(!c||page!=='race')return;
 if(a==='replay'){if(tape?.length>=.5){pause();openReplay()}else toast('The replay starts recording when the race starts');return}
 if(a==='cam'){c.cam=nextCam(c.cam);c.prompt={0:'Chase camera',1:'Cockpit camera',5:'Onboard camera',2:'Nose camera'}[c.cam];c.promptTime=1}
 else if(a==='reset')race.reset(c);
 else if(a==='box'){if(!c.pits)toast(race.trial?'No pit stops in a time trial':'Pit stops are off in this race');else race.callPit(c)}
 else if(a==='up'||a==='down')race.shift(c,a==='up'?1:-1);
 else if(a==='pause')pause();
 else if(a==='mouse'){mouse.on=!mouse.on;mouse.buttons=0;mouse.x=0;mouseDisplay();toast(mouse.on?'Mouse steering on':'Mouse steering off')}
}
function mouseDisplay(){$('[data-game="mouse"]')?.classList.toggle('on',mouse.on)}
window.addEventListener('keydown',e=>{
 if(display.dialog.open||e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.code;
 if(playback){
   if(k==='Tab'||(k==='Enter'||k==='Space')&&e.target.tagName==='BUTTON')return;
   e.preventDefault();
   if(!e.repeat||k.startsWith('Arrow')){if(k==='KeyF')fullscreen();else playback.key(k)}
   return;
 }
 if(e.target.tagName==='INPUT'){
   if(k==='Enter'&&e.target.id==='roomcode'){e.preventDefault();perform($('[data-do=join]'));return}
   if(k==='Enter'||k==='Escape'){e.target.blur();select(focus+1);e.preventDefault()}return;
 }
 if(menuPad){menuPad=false;footer()}
 if(k==='Tab'&&page!=='race')return;
 if(['Space','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Escape','Tab','Backspace'].includes(k))e.preventDefault();
 if(e.repeat)return;
 keys[k]=true;audio.unlock();
 if(k==='KeyF')return fullscreen();
 if(busy)return;
 if(k==='Escape'||k==='Backspace')return leave();
 if(page==='watch'){const w={ArrowLeft:-1,ArrowRight:1,KeyA:-1,KeyD:1}[k];if(w)nextRival(w);else if(k==='KeyC')watchCam();else if(k==='Enter')show('results');return}
 if(page==='race'){
   if(['KeyA','KeyD','KeyW','KeyS'].includes(k)||(!race.duo&&k.startsWith('Arrow'))){mouse.on=false;mouseDisplay()}
   const actions={KeyC:[0,'cam'],KeyV:[0,'look'],KeyR:[0,'reset'],KeyQ:[0,'down'],KeyE:[0,'up'],KeyL:[1,'cam'],KeyJ:[1,'down'],KeyK:[1,'up'],KeyO:[1,'reset'],KeyP:[0,'box'],KeyN:[1,'box']};
   if(actions[k])driverAction(...actions[k]);return;
 }
 if(k==='ArrowUp'||k==='KeyW')moveMenu(-1);
 if(k==='ArrowDown'||k==='KeyS')moveMenu(1);
 if(k==='ArrowLeft'||k==='KeyA')moveMenu(-1,true);
 if(k==='ArrowRight'||k==='KeyD')moveMenu(1,true);
 if(k==='Enter'||k==='Space'||k==='NumpadEnter'){
  const elem=document.activeElement;
  if(elem?.tagName==='BUTTON'&&!elem.classList.contains('nav')&&elem.matches(':focus-visible'))perform(elem);
  else perform($$('.nav')[focus]);
 }
 if(k==='KeyH')openPanel('controls');
 if(k==='KeyG')openPanel('settings');
});
window.addEventListener('keyup',e=>{keys[e.code]=false});
// Phones report a lost focus for harmless things (turning, the full screen hint), so only computers pause on it.
window.addEventListener('blur',()=>{if(isTouchScreen()&&!document.hidden)return;if(playback&&playback.play)playback.action('play');clearInputs();if(page==='race')pause()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&page==='race')pause()});
game.addEventListener('click',e=>{
 if(page==='race'&&e.target.closest('[data-game="full"]'))fullscreen();
});
game.addEventListener('touchmove',e=>{if(page==='race'&&e.cancelable)e.preventDefault()},{passive:false});
game.addEventListener('wheel',e=>{if(page==='race'){e.preventDefault();driverAction(0,e.deltaY<0?'up':'down')}},{passive:false});
game.addEventListener('pointerdown',e=>{
 if(page!=='race')return;
 const b=e.target.closest('button'),pid=e.pointerId;
 if(b){
   if(b.dataset.game==='full')return;
   e.preventDefault();
   const id=Number(b.dataset.p||0);
   if(b.dataset.hold){
     touch.start(pid,id,'key:'+b.dataset.hold,e.clientX,e.clientY,0,0);
     b.classList.add('pressed');if(b.hasPointerCapture(pid)||e.buttons)b.setPointerCapture(pid);
   }else driverAction(id,b.dataset.game);
   return;
 }
 e.preventDefault();
 const mode=touchMode();
 if((mode===1||mode===4||mode===5)&&(e.pointerType!=='mouse'||cfg.touch===1||cfg.touch>=4)){
   const w=game.clientWidth,h=game.clientHeight/race.players;
   const driver=race.duo&&e.clientY>=h?1:0;
   if(mode===5){touch.start(pid,driver,'key:'+(e.clientX<w/2?'left':'right'),e.clientX,e.clientY,w,h);game.classList.toggle(e.clientX<w/2?'tapL':'tapR',true);mouse.on=false;return}
   const left=cfg.swap?e.clientX>w*.45:e.clientX<w*.55;
   // With automatic gas the whole right side is one big brake pedal.
   if(!left&&cfg.auto){touch.start(pid,driver,'key:brake',e.clientX,e.clientY,w,h);game.querySelector('[data-hold="brake"][data-p="'+driver+'"]')?.classList.add('pressed');return}
   if(left&&mode===4)return;
   const kind=left?'steer':'pedals';
   if(!touch.start(pid,driver,kind,e.clientX,e.clientY,w,h))return;
   mouse.on=false;mouse.buttons=0;mouseDisplay();
   if(game.hasPointerCapture(pid)||e.buttons)game.setPointerCapture(pid);
   touchIndicator(pid,touch.contacts.get(pid));
   return;
 }
 if(e.pointerType==='mouse'){
   mouse.on=true;mouse.buttons=e.buttons;mouseMove(e);mouseDisplay();
 }
});
function mouseMove(e){
 if(page!=='race')return;
 const p=touch.move(e.pointerId,e.clientX,e.clientY);
 if(p){
   const bar=document.getElementById('drag'+e.pointerId);
   if(bar){
     const steer=p.kind==='steer';
     bar.firstChild.style.transform=(steer?'translateX(':'translateY(')+(steer?p.value:-p.value)*p.range+'px)';
     if(!steer)bar.style.color=p.value<0?'#ff454d':'#4dffbc';
   }
   return;
 }
 if(!mouse.on||e.pointerType!=='mouse')return;
 let x=clamp((e.clientX/game.clientWidth-.5)*3.15,-1,1);
 mouse.x=Math.abs(x)<.05?0:x;
 if(e.buttons||e.type==='pointermove')mouse.buttons=e.buttons;
}
window.addEventListener('pointermove',mouseMove);
for(const ev of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(ev,e=>{
 const p=touch.end(e.pointerId);
 document.getElementById('drag'+e.pointerId)?.remove();
 if(game.classList.contains('tapL')||game.classList.contains('tapR'))for(const [c,k] of [['tapL','left'],['tapR','right']])if(!touch.read(0)[k]&&!touch.read(1)[k])game.classList.remove(c);
 if(p?.kind.startsWith('key:')){
   const name=p.kind.slice(4);
   if(!touch.read(p.driver)[name])game.querySelector('[data-hold="'+name+'"][data-p="'+p.driver+'"]')?.classList.remove('pressed');
 }
 if(e.pointerType==='mouse')mouse.buttons=e.type==='pointercancel'?0:e.buttons;
});
function readGamepads(){
 if(busy||display.dialog.open)return;
 try{pads=Array.from(navigator.getGamepads?.()||[]).filter(Boolean)}catch{pads=[]}
 for(let i=0;i<pads.length;i++){
  let g=pads[i],btns=g.buttons.map(b=>b.pressed);
  let prev=oldPads[g.index]||[];
  btns[12]||=g.axes[1]<-.64;btns[13]||=g.axes[1]>.64;btns[14]||=g.axes[0]<-.64;btns[15]||=g.axes[0]>.64;
  let hit=k=>btns[k]&&!prev[k];
  if(btns.some((v,j)=>v&&!prev[j])){
   if(!menuPad){menuPad=true;footer()}
   if(playback){
    const act=[['exit',1],['camera',3],['driver',2],['play',0],['play',9],['speed',5],['back',14],['forward',15]].find(x=>hit(x[1]));
    if(act)playback.action(act[0]);
   }else if(page==='race'){
    const id=race.duo&&pads.length===1?1:i;
    if(hit(9))pause();
    else if(hit(3))driverAction(id,'cam');
    else if(hit(2))driverAction(id,'reset');
    else if(hit(4))driverAction(id,'down');
    else if(hit(5))driverAction(id,'up');
    else if(hit(8))driverAction(id,'box');
   }else if(hit(9)&&page==='setup')startRace();
   else if(hit(2)&&page==='home')openPanel('settings');
   else if(hit(0)||hit(9))perform($$('.nav')[focus]);
   else if(hit(1))leave();
   else if(hit(8))openPanel('controls');
   else if(hit(12)||hit(13))moveMenu(hit(12)?-1:1);
   else if(hit(14)||hit(15))moveMenu(hit(14)?-1:1,true);
  }
  oldPads[g.index]=btns;
 }
}
for(let name of ['gamepadconnected','gamepaddisconnected'])window.addEventListener(name,e=>{
 oldPads[e.gamepad.index]=[];toast(name==='gamepadconnected'?'Controller connected':'Controller disconnected');
 if(name==='gamepaddisconnected'&&page==='race')pause();readGamepads();footer();
});
let byThumb=false;
window.addEventListener('pointerdown',e=>{byThumb=e.pointerType==='touch'},true);window.addEventListener('keydown',()=>byThumb=false,true);
function input(id){
 const arrow=id||!race.duo,one=!id;
 const k=(a,b)=>+(!!(one&&keys[a]||arrow&&keys[b]));
 const g=race.duo&&pads.length===1?(id?pads[0]:null):pads[id];
 const analog=g?.axes[0]||0,button=j=>g?.buttons[j]?.value||0;
 const fingers=touch.read(id),held=a=>fingers[a]||0;
 let steer=(k('KeyD','ArrowRight')-k('KeyA','ArrowLeft'))+held('right')-held('left')+fingers.steer;
 const thumbs=touchMode()!==3,auto=thumbs&&(cfg.auto||touchMode()===5)&&race.count<=0;
 if(touchMode()===4&&!id&&!steer)steer=tilt.value;
 const sides=touchMode()===5&&held('left')&&held('right');
 const easy=thumbs&&!!cfg.easy&&byThumb&&Math.abs(analog)<=.12;
 if(Math.abs(analog)>.12)steer=Math.sign(analog)*(Math.abs(analog)-.12)/.88;
 else if(one&&mouse.on&&mouse.buttons&&!(k('KeyD','ArrowRight')||k('KeyA','ArrowLeft')))steer=mouse.x;
 return {steer:clamp(steer,-1,1),gas:Math.max(k('KeyW','ArrowUp'),+(one&&!!(mouse.buttons&1)),button(7),held('gas'),auto&&!held('brake')&&!sides?1:0),touch:thumbs,easy,
 brake:Math.max(k('KeyS','ArrowDown'),+(one&&!!(mouse.buttons&2)),button(6),held('brake'),sides?1:0),
 boost:!!((one?(keys.ShiftLeft||keys.ShiftRight||mouse.buttons&4):keys.Space)||button(0)||held('boost')),
 back:!!((id?keys.KeyM:keys.KeyV)||button(1)||held('back'))};
}
function raceButtons(){
 game.inert=false;
 const mode=touchMode(),showTouch=mode!==3;
 const btn=(a,txt,icon,hold=false,id=0)=>'<button data-p="'+id+'" data-'+(hold?'hold':'game')+'="'+a+'" aria-label="'+txt+'" title="'+txt+'">'+(icon?ic(icon):txt)+'</button>';
 game.classList.toggle('touchmode',showTouch);
 game.classList.toggle('duo',race.duo);
 game.classList.toggle('gesture',mode===1);game.classList.toggle('autogas',(!!cfg.auto||mode===5)&&showTouch);game.classList.toggle('lefty',!!cfg.swap&&showTouch);game.classList.toggle('sides',mode===5);
 for(const [i,n] of ['small','medium','large'].entries())game.classList.toggle('pad-'+n,cfg.padsize===i&&showTouch);
 const box=race.humans[0].pits;
 game.classList.toggle('manual',!!race.cfg.manual);
 const tools=(id)=>btn('cam',id?'P2 camera':'Camera','camera',false,id)+btn('back','Look back','eye',true,id)+btn('reset','Reset','reset',false,id);
 // Phones only get what a thumb needs while driving. Replay, look back, reset and full screen are in the pause menu or appear when they help.
 $('#tools').innerHTML=showTouch&&!race.duo?btn('pause','Pause','pause')+btn('cam','Camera','camera')+btn('reset','Reset','reset')+(box?btn('box','BOX'):''):
 btn('pause','Pause','pause')+tools(0)+(race.duo?'':btn('replay','Replay','film'))+btn('full','Fullscreen','expand')+
 (!showTouch?btn('mouse','Mouse steering','mouse'):'')+
 (race.duo&&!showTouch?btn('cam','P2 cam',null,false,1):'')+(box?btn('box','BOX'):'');
 $$('.touch, .tools2').forEach(b=>b.remove());
 if(showTouch){
  if(race.duo){
    let row=document.createElement('div');row.className='tools2';row.innerHTML=tools(1);game.append(row);
  }
  for(const [i,c] of race.humans.entries()){
   const hold=(a,txt,icon)=>btn(a,txt,icon,true,i);
   const pad=document.createElement('div');pad.className='touch'+(race.duo&&i===0?' upper':'');
   const wheel=mode===1?'<div class="steering-rail"><i></i><span>Slide to steer</span></div>':mode===4?'<div class="steering-rail tilting"><i></i><span>Tilt to steer</span></div>':mode===5?'':hold('left','Left','prev')+hold('right','Right','next');
   const shifter=race.cfg.manual?'<div class="shifter">'+btn('down','−',null,false,i)+btn('up','+',null,false,i)+'</div>':'';
   pad.innerHTML='<div>'+wheel+'</div>'+shifter+'<div>'+hold('boost','ERS')+(mode===5?'':hold('brake','Brake'))+(cfg.auto||mode===5?'':hold('gas','Gas'))+'</div>';
   game.append(pad);
  }
 }
 display.sync();
}
const loading=document.createElement('div');loading.id='loading';loading.hidden=true;document.body.append(loading);
function progress(track,p){
 if(!track){loading.classList.add('out');setTimeout(()=>{loading.hidden=true;loading.classList.remove('out')},260);return}
 if(loading.hidden){loading.hidden=false;loading.innerHTML=mapSVG(track,true)+'<h2 class="sport">'+track.name+'</h2>'+locationLabel(track)+'<div class="bar"><i></i></div><div class="grid2"></div><p>'+tips[Math.random()*tips.length|0]+'</p>'}
 loading.querySelector('.bar i').style.width=p*100+'%';
}
const tips=['Brake in a straight line, then turn.','The line on the road turns red where you should brake.','Follow another car closely to gain speed in its slipstream.','Braking recharges your ERS boost.','Tap the camera button for the cockpit view with a live steering wheel.'];
// Online: one line per driver, so everybody can see who is still loading.
let loadNames=[],loadSent=-1;
function loadList(){
 const box=loading.querySelector('.grid2');if(!box||!loadNames.length)return;
 box.innerHTML=loadNames.map((d,i)=>{const p=Math.round((loadState[i]||0)*100);return '<div class="'+(p>=100?'ok':'')+'"><span style="--col:'+colours[d.color]+'">'+escape(d.name)+'</span><i style="--v:'+p+'%"></i><b>'+(p>=100?'Ready':p+'%')+'</b></div>'}).join('');
 const late=loadNames.filter((d,i)=>!(loadState[i]>=1));loading.querySelector('p').textContent=late.length?'Waiting for '+late.map(d=>d.name).join(', ')+'. The lights start when everyone is ready.':'Everyone is ready.';
}
const report=p=>{const q=Math.floor(p*10)/10;if(loadNames.length&&q>loadSent){loadSent=q;net?.send({t:'load',p:q})}};
const breathe=()=>new Promise(r=>setTimeout(r,30));
// Builds the circuit and compiles its shaders behind a loading screen, so the race itself starts without a hitch.
async function enter(next){
 if(!renderer)renderer=new Renderer();
 const show2=p=>{progress(next.track,p);report(p*.98)};
 show2(.05);loadList();await breathe();
 renderer=await raceRenderer(renderer,[...new Set(next.cars.filter(c=>c.human&&(!isPhone()||next.humans.includes(c))).map(c=>c.car))],p=>show2(.05+p*.3),next.trial?0:next.cfg.guide);
 if(!renderer.r)await outside('3d',next.track);
 renderer.onlost=()=>{if(playback)playback.action('exit');if(page==='race')pause();toast('Graphics were reset by the device. Restoring…')};
 renderer.onrestored=()=>{if(race){renderer.cubes=renderer.post=null;renderer.prepare($('#scene'),race);renderer.draw(0);toast('Graphics restored')}};
 $('#art').hidden=true;game.hidden=false;game.classList.remove('paused');
 race=next;tape=new ReplayTape(race);show2(.4);await breathe();
 renderer.prepare($('#scene'),race);show2(.6);await breathe();
 if(renderer.warm)await renderer.warm(p=>show2(.6+p*.36));
 hud=new HUD($('#overlay'),race);raceButtons();progress(next.track,1);
 if(online){
  // Everybody loads first. Then the room gives the start time, and nobody arrives after the lights.
  if(net.at===null){const wait=new Promise(done=>goNow=done);report(1.03);loadState[loadNames.length?net.room?.you??0:0]=1;loadList();await Promise.race([wait,new Promise(r=>setTimeout(r,45000))]);goNow=null}
  if(!online||race!==next)return progress(null);
  if(net.at===null)net.at=net.clock.now()+4000;
 }
 paused=false;show('race');renderer.draw(0);hud.draw(0,true);lastFrame=performance.now();progress(null);
}
async function startRace(season=null){
 if(busy||online)return;
 busy=true;finishedAt=0;dropReplay();
 try{
  audio.unlock();audio.silence();clearInputs();
  if(!upright)display.landscape();
  if(touchMode()===4)tilt.start().then(ok=>setTimeout(()=>{if(!ok||!tilt.seen){cfg.touch=0;save();if(page==='race')raceButtons();toast('No tilt sensor here. Slide your thumb to steer.')}},2500));
  if(season){
   const {field,round,laps,pits,skill}=season;
   await enter(new Race({...cfg,field,round,laps,pits,skill,guide:season.guide,ai:10,mode:0,track:CALENDAR[round]},[season.driver]));
  }else await enter(new Race(cfg,[driver(0),driver(1)],saved().frames?saved():null));
 }catch(err){console.error(err);progress(null);home();toast('Could not start the circuit. Reload and try again.')}
 finally{busy=false}
}
async function startOnline(m){
 if(busy)return;
 busy=true;finishedAt=0;resultsKey='';dropReplay();
 try{
  audio.unlock();audio.silence();clearInputs();
  const next=new Race({...cfg,...m.opts,mode:0,humans:m.drivers.length},m.drivers);
  next.humans=[next.cars[m.you]];next.players=1;
  next.owned=new Set(next.cars.filter(c=>c.id===m.you||m.host&&!c.human).map(c=>c.id));
  online=true;loadNames=m.drivers;loadState=m.drivers.map(()=>0);loadSent=-1;await enter(next);
 }catch(err){console.error(err);progress(null);home();toast('Could not start the online race.')}
 finally{busy=false;loadNames=[]}
}
function analysis(c){
 const laps=c.times;
 if(!laps.length)return '';
 const best=[0,1,2].map(i=>Math.min(...laps.map(x=>x.split[i])));
 const fastest=laps.reduce((a,b)=>a.lap<=b.lap?a:b),peak=Math.max(...laps.map(x=>x.top));
 const graph=fastest.speeds.map((v,i)=>i+','+(40-v*37/Math.max(peak,1)).toFixed(2)).filter(Boolean).join(' ');
 const sec=n=>Number.isFinite(n)?n.toFixed(3):'—';
 return '<div class="lapreport"><h3>'+escape(c.name)+' <small>'+Math.round(peak)+' km/h peak</small></h3>'+
 '<div class="traceTitle">Fastest lap · speed by distance <b>'+fmt(fastest.lap)+'</b></div>'+
 '<svg class="trace" viewBox="0 0 120 40" preserveAspectRatio="none" role="img" aria-label="Speed by distance during fastest lap"><path d="M40 0V40 M80 0V40" stroke="#ffffff44" stroke-dasharray="2 2" stroke-width=".4"/><polygon points="0,40 '+graph+' 120,40" fill="#1fd6aa22"/><polyline points="'+graph+'" stroke="#40e8bf" stroke-width="2" vector-effect="non-scaling-stroke" fill="none"/></svg>'+
 '<table><thead><tr><th>Lap</th><th>S1</th><th>S2</th><th>S3</th><th>Time</th></tr></thead><tbody>'+
 laps.map((x,i)=>'<tr><td>'+(i+1)+'</td>'+x.split.map((v,j)=>'<td class="'+(v===best[j]?'purple':'')+'">'+sec(v)+'</td>').join('')+'<td class="'+(x===fastest?'mint':'')+'">'+fmt(x.lap)+'</td></tr>').join('')+
 '</tbody></table><p class="tip">Best sectors combined <b>'+fmt(best.reduce((a,b)=>a+b,0))+'</b></p></div>';
}
function replayLink(){
 return tape?.length>=.5?action('replay',(page==='results'?'Watch the replay':'Instant replay')+' <span class="value">'+Math.ceil(tape.length-.00001)+' s '+ic('next')+'</span>'):'';
}
function openReplay(){
 if(!tape||playback)return;
 const from=page,which=focus;
 game.classList.remove('paused');show('replay');clearInputs();
 playback=new ReplayPlayer(tape,race,renderer,()=>{
  playback=null;clearInputs();game.classList.add('paused');show(from,which);
  if(from==='pause')renderer.draw(0);
  lastFrame=performance.now();
 });
}
function pause(){
 if(!race||race.done||page!=='race')return;
 paused=true;audio.silence();clearInputs();game.classList.add('paused');game.inert=true;show('pause');
}
function resume(){
 if(!race)return home();
 paused=false;clearInputs();raceButtons();mouseDisplay();game.classList.remove('paused');show('race');lastFrame=performance.now();
}
// Adaptive difficulty: after a race against the AI, its pace moves towards the player's own.
let learned='';
function adapt(){
 learned='';if(online||race.duo||race.trial||race.cfg.skill!==4)return;
 const c=race.humans[0],ai=race.cars.filter(o=>!o.human&&o.finish).map(o=>o.finish);if(!c.finish||!ai.length)return;
 // One full step of level is worth about a quarter of a lap time.
 const gap=(Math.min(...ai)-c.finish)/c.finish,step=clamp(gap*4*(gap>0?.85:.6)+(gap>0?.02:0),-.16,.34),was=cfg.level;
 cfg.level=clamp(was+step,.1,1.25);const d=cfg.level-was;
 learned=d>.015?'The AI will be faster next time, to match your pace.':d<-.015?'The AI will be a little easier next time.':'The AI matches your pace.';
}
function finish(){
 if(race.classified)return;
 race.classified=true;
 // Let the remaining AI cars complete the race at full speed behind the scenes, so everyone gets a real finishing time.
 if(!online)for(let n=0;n<30000&&race.cars.some(c=>!c.finish);n++)race.step(.01,[]);
 audio.silence();audio.blip(880,.35);clearInputs();
 for(const [i,c] of race.humans.entries()){
  const index=(cfg.slot+i)%2;
  history[index]++;
  let key=index+'-'+race.track.id,record=records[key]||{};
  if(c.best<(record.time||Infinity))record.time=c.best;
  if(race.trial&&race.bestRun&&(!record.ghostTime||race.bestRun.time<record.ghostTime)){record.frames=race.bestRun.frames;record.ghostTime=race.bestRun.time}
  records[key]=record;
 }
 adapt();
 if(race.cfg.field)recordResult(seasons[cfg.slot],race.cfg.round,race.order);
 save();
 // Finished before the others online? Follow them until the last one is home.
 if(online&&!race.done&&rivals().some(c=>c.human))return watch();
 game.classList.add('paused');game.inert=true;show('results');
}
let stamp=0,buzzAt=0,wasHit=false,shown='';
// Kerbs and hits can be felt, and the reset and BOX buttons light up when they are useful.
function feel(now){
 const c=race.humans[0],off=Math.abs(c.d)>9.35&&!c.inpit&&!race.track.paved(c.s,c.d),slow=race.t>5&&c.v<9&&!c.inpit&&!c.finish,call=c.pits&&!c.finish&&!c.inpit?(c.call?2:race.t>8&&now-(feel.at||0)>400?(feel.at=now,feel.last=race.advice(c).stop?1:0):feel.last||0):0;
 const k=(slow&&(off||c.scrape||hud.items[0].stuck>30)?'help ':'')+['','boxsoon ','boxnow '][call];
 if(k!==shown){shown=k;for(const n of ['help','boxsoon','boxnow'])game.classList.toggle(n,k.includes(n))}
 if(!cfg.buzz||!byThumb||!navigator.vibrate)return;
 const hit=c.flash>0;if(hit&&!wasHit){navigator.vibrate(55);buzzAt=now+140}wasHit=hit;
 if(now>buzzAt&&c.v>14&&Math.abs(c.d)>8.05&&!c.inpit){navigator.vibrate(off?22:12);buzzAt=now+(off?95:120)}
}
function advance(dt,now,controls){
 const commands=[];
 race.humans.forEach((c,i)=>commands[c.id]=controls&&!race.done?input(i):{steer:0,gas:0,brake:0});
 race.lap2=true;
 if(online){
  // Everyone follows the same clock, so each frame simply runs up to "now".
  const at=net.raceTime();
  if(at<0){race.count=Math.min(3.4,-at);race.alpha=1;return}
  race.count=0;let n=Math.min(400,Math.floor((at-race.t)/.01));
  while(n-->0){race.step(.01,commands);if(!playback)tape?.capture(race)}
  race.alpha=clamp((at-race.t)/.01,0,1);net.publish(race,now);return;
 }
 accumulator+=dt;
 while(accumulator>=.01){race.step(.01,commands);tape?.capture(race);accumulator-=.01}
 race.alpha=race.count>0?1:accumulator/.01;
}
// Let the finish breathe for a moment, then show the results. Online, wait at most 30 seconds for the others.
function raceOver(now){
 const all=race.done,mine=race.humans.every(c=>c.finish);
 if(!mine)return false;
 finishedAt||=now;
 return now-finishedAt>2600;
}
// Browsers stop drawing hidden tabs. A small worker keeps an online race alive so your car and the AI never freeze for others.
let ticker=null;
document.addEventListener('visibilitychange',()=>{
 ticker?.terminate();ticker=null;if(!document.hidden||!online||!race)return;
 try{ticker=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),40)'],{type:'text/javascript'})));ticker.onmessage=()=>{if(online&&race&&!busy)advance(0,performance.now(),false)}}catch{}
});
let roomsAt=0;
function loop(now){
 const dt=clamp((now-lastFrame)/1000,0,.22);lastFrame=now;
 requestAnimationFrame(loop);
 if(busy)return;
 readGamepads();
 if(playback){if(online&&race)advance(dt,now,false);playback.tick(dt);return}
 if(page==='race'&&race){
   advance(dt,now,true);
   audio.update(race,dt);
   renderer.draw(dt);renderer.tune?.(dt);
   hud.draw(now,false,renderer,online?net:null);feel(now);
   if(raceOver(now))finish();
 }else if(page==='watch'&&race){
   advance(dt,now,false);
   const c=race.watch;
   if(race.done||!rivals().length){doneAt||=now;if(now-doneAt>3000){doneAt=0;show('results')}}
   else if(!c||c.gone||c.finish){doneAt||=now;if(now-doneAt>2200||!c||c.gone){doneAt=0;nextRival(1)}}
   if(page==='watch'){renderer.draw(dt);renderer.tune?.(dt);hud.draw(now,false,renderer,net);watchBar(now)}
 }else if(online&&race){
   advance(dt,now,false);
   if(!race.classified&&raceOver(now)){paused=false;finish()}
   else if(page==='results'){const k=race.cars.filter(c=>c.finish).length+':'+!!net.room?.host;if(k!==resultsKey){resultsKey=k;show('results',focus)}}
 }else if((page==='garage'||page==='profile'||page==='view')&&studio&&now>stamp+(renderer.fallback?52:15)){
   const past=Math.min(.1,(now-stamp)/1000);if(page==='view'&&studio.turn){if(spinning)studio.turn(past*.3,0);studio.show360(past)}
   else{if(spinning)angle+=past*.28;studio.spin(angle)}
   stamp=now;
 }else if(page==='online'&&now>roomsAt+2000){roomsAt=now;askRooms()}
}
// Turning a phone, or the address bar sliding away, changes the picture size. Draw again at once, also while paused, so the screen never stays black.
let redrawAt=0;
function redraw(){
 const go=()=>{if(race&&!busy&&!playback&&page!=='race')try{renderer.draw(0)}catch{}};
 clearTimeout(redrawAt);requestAnimationFrame(go);redrawAt=setTimeout(go,260);
}
for(const e of ['resize','orientationchange','pageshow'])window.addEventListener(e,redraw);
for(const e of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(e,redraw);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){lastFrame=performance.now();redraw()}});
// ---- Watching the others after your own finish
let doneAt=0;
const rivals=()=>!race||!online?[]:race.cars.filter(c=>!c.gone&&!c.finish&&c!==race.humans[0]).sort((a,b)=>b.human-a.human||a.rank-b.rank);
function watch(){
 if(!rivals().length)return show('results');
 race.watch=null;doneAt=0;clearInputs();$$('.touch,.tools2').forEach(b=>b.remove());game.classList.remove('paused');game.inert=true;nextRival(1);show('watch');lastFrame=performance.now();
}
function nextRival(dir){
 const list=rivals();if(!list.length)return;
 const at=list.indexOf(race.watch);race.watch=list[mod(at<0?0:at+dir,list.length)];
 renderer.views?.forEach(v=>v.fresh=true);doneAt=0;watchBar();
}
function watchCam(){if(race?.watch)race.watch.cam=nextCam(race.watch.cam)}
const bar=document.createElement('div');bar.id='watch';bar.hidden=true;document.body.append(bar);
bar.innerHTML='<div class="who"><button data-w="-1" aria-label="Previous driver">'+ic('prev')+'</button><span><small>Watching</small><b></b></span><button data-w="1" aria-label="Next driver">'+ic('next')+'</button></div><button data-w="cam">'+ic('camera')+' View</button><button data-w="end">Results</button>';
bar.onclick=e=>{const w=e.target.closest('[data-w]')?.dataset.w;if(!w)return;audio.blip(600,.04);if(w==='cam')watchCam();else if(w==='end')show('results');else nextRival(+w)};
function watchBar(){
 bar.hidden=page!=='watch';if(page!=='watch'){if(race&&page!=='replay')race.watch=null;return}
 const c=race.watch,t=c?'P'+c.rank+'  '+c.name:'';const b=bar.querySelector('b');if(c&&b.textContent!==t){b.textContent=t;b.style.color=colours[c.color]}
}
function dropReplay(){if(playback){playback.el.remove();playback=null;if(renderer)renderer.race=race}}

// ---- Every page has its own address, so the browser's back and forward buttons work and pages can be linked.
const slug=t=>t.name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),modePaths=['quick-race','time-trial','split-screen'];
function address(){
 return {home:'/',cup:'/championship',multi:'/multiplayer',setup:'/'+modePaths[cfg.mode],tracks:'/circuits',online:net?.room?'/online/'+net.room.code.toLowerCase():'/online',garage:'/garage',view:'/garage/3d',profile:'/drivers',settings:'/settings',effects:'/settings/effects',controls:'/controls',results:'/results',report:'/results/analysis',replay:'/replay'}[page]||'/race/'+slug(race?.track||tracks[cfg.track]);
}
const titles={cup:'Championship',multi:'Multiplayer',home:'Apex GP',setup:'Race setup',tracks:'Circuits',online:'Online race',garage:'Garage',view:'3D view',profile:'Drivers',settings:'Settings',effects:'Visual effects',controls:'Controls',results:'Results',report:'Lap analysis',replay:'Replay',race:'Race',pause:'Paused',watch:'Watching'};
function route(){
 const p=address();moved=1;
 if(page!=='home')document.title=titles[page]+' · Apex GP';else document.title='Apex GP';
 if(p===trail.at(-1))return;
 const k=trail.lastIndexOf(p);
 try{
  if(k>=0){const n=k-trail.length+1;trail.length=k+1;moved=-1;if(!popping)window.history.go(n)}
  else{trail.push(p);if(!popping)window.history.pushState(null,'','#'+p)}
 }catch{}
}
function visit(p){
 const [,a,b]=p.split('/');
 if(race&&!race.classified&&paused&&a==='race')return show('pause');
 if(race&&(a==='results'||a==='replay')&&race.classified)return show(b==='analysis'?'report':'results');
 if(race&&['settings','controls'].includes(a)&&page!=='race')return show(b==='effects'?'effects':a);
 if(race||net?.room&&a!=='online'){net?.close();endRace()}
 if(a==='championship')return show('cup');
 if(a==='multiplayer'){cfg.mode=2;return show('multi')}
 if(modePaths.includes(a)){cfg.mode=modePaths.indexOf(a);return show('setup')}
 if(a==='race'){const i=tracks.findIndex(t=>slug(t)===b);if(i>=0)cfg.track=i;cfg.mode=0;if(!cfg.ai)cfg.ai=7;return show('setup')}
 if(a==='circuits'){trackFrom='setup';filter='all';return show('tracks',cfg.track)}
 if(a==='online'&&!b&&net?.room){net.close();wait=''}
 if(a==='online'){if(/^[a-z]{4}$/.test(b||'')&&!net?.room)return joinRoom(b.toUpperCase());return perform({dataset:{do:'online'}})}
 if(a==='garage'||a==='drivers'){editor=cfg.slot;prev='home';prevFocus=0;return a==='garage'&&b==='3d'?show('view',0):show(a==='garage'?'garage':'profile',editor)}
 if(a==='settings'||a==='controls'){prev='home';prevFocus=0;return show(b==='effects'?'effects':a,a==='controls'?tab:0)}
 show('home',homeFocus);
}
window.addEventListener('popstate',()=>{
 const p=location.hash.slice(1);if(!p.startsWith('/')||p===trail.at(-1))return;
 // Going back during a race opens the race menu first, so a stray swipe never throws a race away.
 if(page==='race'||busy){try{window.history.pushState(null,'','#'+trail.at(-1))}catch{}if(!busy)pause();return}
 if(page==='online'&&p!=='/online'&&!net?.room){net?.close();stages.forEach(clearTimeout);wait=''}
 const k=trail.lastIndexOf(p);if(k>=0)trail.length=k+1;else trail.push(p);
 popping=true;try{if(playback){playback.action('exit');if(address()===p)return}visit(p)}finally{popping=false}
});

// ---- Landscape first on phones
const turn=document.createElement('div');turn.id='rotate';turn.hidden=true;document.body.append(turn);
turn.innerHTML='<div class="phone3"><i></i><svg viewBox="0 0 120 120" aria-hidden="true"><path d="M22 74A42 42 0 0 1 74 22M98 46A42 42 0 0 1 46 98" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="m66 12 11 9-12 8M54 108l-11-9 12-8" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></div><h2>Rotate your phone</h2><p>Apex GP is made for landscape.</p><button class="yes">Rotate for me</button><button class="no">Stay upright</button>';
turn.querySelector('.yes').onclick=async()=>{if(!await display.landscape()){turn.querySelector('.yes').hidden=true;turn.querySelector('p').textContent='Turn the phone sideways. If nothing happens, switch off the rotation lock of your phone.'}turnCheck()};
turn.querySelector('.no').onclick=()=>{upright=true;turnCheck()};
function turnCheck(){
 if(!turn)return;
 const need=isPhone()&&!upright&&innerHeight>innerWidth&&!document.querySelector('dialog[open]:not(.padask)');
 if(need&&turn.hidden){turn.querySelector('.yes').hidden=!display.canTurn();if(page==='race'&&!online)pause()}
 turn.hidden=!need;
}
for(const e of ['resize','orientationchange'])window.addEventListener(e,()=>{turnCheck();setTimeout(turnCheck,300)});

// ---- When the app this page was opened in cannot show 3D or full screen, say so and offer the real browser.
let told=false;
function outside(why,loadingTrack){
 if(why==='3d'&&told||!isTouchScreen()&&why!=='3d')return Promise.resolve();
 if(why==='3d')told=true;progress(null);
 return new Promise(done=>{
  const web=/^https?:$/.test(location.protocol)&&self===top,android=/Android/i.test(navigator.userAgent),d=document.createElement('dialog');d.className='outside';
  d.innerHTML='<h2>'+(why==='3d'?'3D is switched off here':'Full screen is not available here')+'</h2><p>'+(inApp()?'This game was opened inside another app. ':'')+(why==='3d'?'This window gives the game no access to the graphics chip, so only the flat view can run. ':'')+(web?'Open it in '+(android?'Chrome':'your browser')+' for the full game.':'Open the game file with '+(android?'Chrome':'your browser')+' instead of a file or chat app.')+'</p><div>'+(web&&android?'<a class="yes" href="intent://'+location.host+location.pathname+location.search+'#Intent;scheme='+location.protocol.slice(0,-1)+';package=com.android.chrome;end">Open in Chrome</a>':'')+(web?'<button class="copy">Copy link</button>':'')+'<button class="no">'+(why==='3d'?'Play the flat view':'Close')+'</button></div>';
  document.body.append(d);
  d.querySelector('.no').onclick=()=>d.close();
  if(web)d.querySelector('.copy').onclick=async e=>{try{await navigator.clipboard.writeText(location.origin+location.pathname);e.target.textContent='Copied'}catch{e.target.textContent=location.host+location.pathname}};
  d.onclose=()=>{d.remove();if(why==='3d')progress(loadingTrack||race?.track||tracks[cfg.track],.3);turnCheck();done()};
  if(d.showModal)d.showModal();else d.setAttribute('open','');
 });
}
// ---- Room code without the phone keyboard, which covers the whole page in landscape
function keypad(){
 const d=document.createElement('dialog');d.className='keypad';let v='';
 d.innerHTML='<h2>Room code</h2><div class="slots">'+'<b></b>'.repeat(4)+'</div><div class="keys">'+[...'ABCDEFGHJKLMNPQRSTUVWXYZ'].map(c=>'<button data-c="'+c+'">'+c+'</button>').join('')+'</div><div class="ends"><button data-c="x">Cancel</button><button data-c="d">Delete</button></div>';
 const draw=()=>d.querySelectorAll('.slots b').forEach((b,i)=>{b.textContent=v[i]||'';b.classList.toggle('at',i===v.length)});draw();
 const press=c=>{audio.blip(700,.03);
  if(c==='x')return d.close();if(c==='d')v=v.slice(0,-1);else if(v.length<4)v+=c;draw();
  if(v.length===4){codeText=v;setTimeout(()=>{d.close();if(page==='online')connect({t:'join',code:v,...me()},'Joining room '+v+'…')},180)}};
 d.onpointerdown=e=>{const c=e.target.closest('button')?.dataset.c;if(c){e.preventDefault();press(c)}};
 d.onkeydown=e=>{e.stopPropagation();const c=e.key==='Backspace'?'d':/^[a-z]$/i.test(e.key)?e.key.toUpperCase():'';if(c){e.preventDefault();press(c)}};
 d.onclose=()=>d.remove();document.body.append(d);d.showModal?d.showModal():d.setAttribute('open','');
}
// Typing a name in landscape: lift the field above the keyboard.
document.addEventListener('focusin',e=>{if(isPhone()&&e.target.id==='playername')e.target.closest('label').classList.add('typing')});
document.addEventListener('focusout',e=>e.target.closest?.('label')?.classList.remove('typing'));
// The first visit starts with a name. Everything else can wait.
function welcome(then){
 const d=document.createElement('dialog');d.className='welcome';
 d.innerHTML='<form><img src="'+$('#header img').src+'" alt=""><h2>Welcome to Apex GP</h2><label for="firstname">What is your name?</label><input id="firstname" maxlength="13" autocomplete="nickname" enterkeyhint="go" spellcheck="false" placeholder="Driver name"><p>Friends see it in online races. You can change it in the Garage.</p><div><button type="button" class="later">Skip</button><button class="go">Continue</button></div></form>';
 const box=d.querySelector('input'),end=()=>{cfg.named=1;save();d.close()};
 d.querySelector('form').onsubmit=e=>{e.preventDefault();const v=box.value.replace(/[<>&"\u0000-\u001f]/g,'').trim().slice(0,13);if(!v){box.focus();box.classList.add('need');return}driver(0).name=v;audio.blip(760,.06);end();show(page,focus)};
 d.querySelector('.later').onclick=end;d.oncancel=e=>{e.preventDefault();end()};d.onkeydown=e=>e.stopPropagation();
 d.onclose=()=>{d.remove();turnCheck();then?.()};document.body.append(d);d.showModal?d.showModal():d.setAttribute('open','');box.focus();turnCheck();
}
// Before the first race on a phone: pick the controls. Everything can be changed later in Settings.
function askPad(go){
 if(touchMode()===3||cfg.padAsk||!thumbDevice())return go();
 const d=document.createElement('dialog');d.className='padask';let pick=[2,5,1,4].includes(touchMode())?touchMode():2;
 const hand='<path d="M0 0a7 7 0 0 1 14 0v16h-14z" fill="#ffb98e"/>',phone='<rect x="3" y="6" width="114" height="60" rx="8" fill="#0d2a31" stroke="#fff" stroke-width="2.5"/><path d="M44 66 56 26h8l12 40z" fill="#ffffff1f"/>';
 const art={2:phone+'<path d="M22 40l-9 7 9 7zM36 40l9 7-9 7z" fill="#ff7a2e"/><g transform="translate(91 44)">'+hand+'</g>',5:phone+'<path d="M4 14a8 8 0 0 1 8-7h47v58H12a8 8 0 0 1-8-7z" fill="#f4600c66"/><path d="M34 26l-12 10 12 10zM86 26l12 10-12 10z" fill="#fff"/>',1:phone+'<rect x="12" y="38" width="42" height="14" rx="7" fill="#ffffff26"/><circle cx="40" cy="45" r="8" fill="#ff7a2e"/><path d="M20 45h9m-6-3-3 3 3 3" stroke="#fff" stroke-width="2" fill="none"/>',4:'<g transform="rotate(-14 60 36)">'+phone+'</g><path d="M20 12a46 46 0 0 1 24-9M100 62a46 46 0 0 1-24 9" stroke="#ff7a2e" stroke-width="3" fill="none"/>'};
 const names={2:['Arrows','Two big buttons'],5:['Tap sides','Touch left or right'],1:['Slide','Drag your thumb'],4:['Tilt','Turn the phone']};
 const draw=()=>{d.innerHTML='<h2>How do you want to steer?</h2><div class="pads">'+[2,5,1,4].map(k=>'<button data-k="'+k+'" aria-pressed="'+(k===pick)+'"><svg viewBox="0 0 120 74" aria-hidden="true">'+art[k]+'</svg><b>'+names[k][0]+'</b><small>'+names[k][1]+'</small></button>').join('')+'</div><div class="ticks"><button data-t="easy" aria-pressed="'+!!cfg.easy+'"><i></i>Easy steering</button><button data-t="auto" aria-pressed="'+!!(cfg.auto||pick===5)+'"><i></i>Automatic gas</button><button data-t="swap" aria-pressed="'+!!cfg.swap+'"><i></i>Swap sides</button></div><button class="go">Race</button><p>You can change this in Settings.</p>'};draw();
 d.onclick=e=>{const b=e.target.closest('button');if(!b)return;audio.unlock();audio.blip(700,.04);if(b.dataset.k){pick=+b.dataset.k;draw()}else if(b.dataset.t){cfg[b.dataset.t]=cfg[b.dataset.t]?0:1;draw()}else{cfg.touch=pick;cfg.padAsk=1;save();d.close();go()}};
 d.onkeydown=e=>{if(e.code!=='Escape')e.stopPropagation()};d.onclose=()=>{d.remove();turnCheck()};document.body.append(d);d.showModal?d.showModal():d.setAttribute('open','');turnCheck();
}
// A link or shortcut opened while the installed game is already running.
try{window.launchQueue?.setConsumer?.(p=>{if(!p.targetURL||race||performance.now()<4000)return;const h=new URL(p.targetURL).hash,c=/^#join-([a-z]{4})$/i.exec(h)?.[1];if(c)joinRoom(c.toUpperCase());else if(h.startsWith('#/'))visit(h.slice(1))})}catch{}
const joinRoom=code=>{cfg.mode=2;codeText=code;show('online');connect({t:'join',code,...me()},'Joining room '+code+'…')};
const first=location.hash.slice(1);
try{window.history.replaceState(null,'',location.pathname+location.search+'#/')}catch{}
show('home');requestAnimationFrame(loop);
document.getElementById('boot')?.remove();
const enterSite=()=>{if(invite)joinRoom(invite);else if(first.startsWith('/')&&first.length>1)visit(first)};
if(!cfg.named&&/^Driver 0\d$/.test(driver(0).name))welcome(enterSite);else enterSite();
window.addEventListener('hashchange',()=>{const c=/^#join-([a-z]{4})$/i.exec(location.hash)?.[1];if(c&&!race)joinRoom(c.toUpperCase())});
