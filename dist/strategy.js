// Tyres, damage and the decision to stop. Used by the AI teams and by the engineer who advises the player.
// Nothing here depends on a fixed lap: every lap the cost of staying out is compared with the cost of a stop.
export const TYRES=[
 {id:'S',name:'Soft',ink:'#ff3b3b',grip:1.03,life:.5,least:1.7},
 {id:'M',name:'Medium',ink:'#ffd23d',grip:1,life:.74,least:2.5},
 {id:'H',name:'Hard',ink:'#f4f6f8',grip:.974,life:1.3,least:4.5},
];
// How many laps a set lasts. Short races use tyres that wear faster, so tactics matter there too.
export const lifeOf=(comp,laps)=>Math.max(TYRES[comp].least,TYRES[comp].life*laps);
// Grip lost at a given wear: little at first, then a cliff once about 70 percent is gone.
export const fade=wear=>.035*Math.min(wear,1.6)+.13*Math.max(0,(Math.min(wear,1.6)-.7)/.3)**1.5;
export const PIT_COST=13.5,REPAIR=2.6;
const GRIP=34; // seconds per lap for each whole unit of lost grip
// Time lost over the next n laps on this set, starting from this wear.
function stint(comp,wear,n,laps,damage=0){
 const life=lifeOf(comp,laps);let t=0;
 for(let i=0;i<n;i++)t+=GRIP*(fade(wear+(i+.5)/life)-(TYRES[comp].grip-1)+.07*damage);
 return t;
}
// left: full laps that remain after the coming pit entry. Returns what to do, which tyre to take and why.
export function advise(c,left,laps,{traffic=0,busy=false}={}){
 if(left<1)return {stop:false,comp:2,why:''};
 const wear=1-c.tyre,comp=c.comp??1,best=n=>[0,1,2].map(k=>[stint(k,0,n,laps),k]).sort((a,b)=>a[0]-b[0])[0];
 const [fresh,pick]=best(left),cost=PIT_COST+(c.damage>.25?REPAIR:0)+(busy?4:0)-(traffic>18&&c.tyre<.65?3.5:0);
 const stay=stint(comp,wear,left,laps,c.damage||0),now=cost+fresh;
 // Waiting one more lap can be cheaper than stopping at once.
 const later=left>1?stint(comp,wear,1,laps,c.damage||0)+PIT_COST+(c.damage>.25?REPAIR:0)+best(left-1)[0]:1e9;
 const stop=now<stay-.4&&now<=later+.35||c.tyre<.04&&now<stay;
 return {stop,comp:pick,gain:stay-now,why:c.damage>.45?'Car damaged':c.tyre<.12?'Tyres are finished':traffic>18&&c.tyre<.65?'Undercut the car ahead':'Worn tyres'};
}
