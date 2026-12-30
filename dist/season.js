// A compact offline championship. Saved per local driver, independent of ordinary race settings.
import {CARS,GRID} from './cars.js';
export const CALENDAR=[3,9,13,17,25];
export const POINTS=[25,18,15,12,10,8,6,4,2,1,0];
export function newSeason(driver,laps,pits,skill,plan){
 const car=GRID.includes(driver.car)?driver.car:GRID[0];
 const field=[car,...GRID.filter(n=>n!==car)];
 return {driver:{...driver,car},laps,pits,plan,skill,field,round:0,history:[],rows:field.map((car,id)=>({
   id,car,team:CARS[car].team,points:0,places:Array(GRID.length).fill(0)
 }))};
}
export function table(season){
 return [...season.rows].sort((a,b)=>{
   if(a.points!==b.points)return b.points-a.points;
   for(let k=0;k<GRID.length;k++)if(a.places[k]!==b.places[k])return b.places[k]-a.places[k];
   return a.id-b.id;
 });
}
export function recordResult(season,round,order){
 if(!season||round!==season.round||round>=CALENDAR.length||order.length!==GRID.length||
    new Set(order.map(c=>c.id)).size!==GRID.length||order.some(c=>!season.rows[c.id]))return false;
 season.history.push(order.map(c=>c.id));
 order.forEach((c,i)=>{const row=season.rows[c.id];row.points+=c.finish?POINTS[i]:0;row.places[i]++});
 season.round++;
 return true;
}
export function schedule(laps,plan){
 return Math.max(2,Math.min(laps-1,Math.floor(laps/2)+(plan||0)));
}
