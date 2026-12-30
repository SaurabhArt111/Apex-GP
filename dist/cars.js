// The cars a player can choose. The figures are multipliers on the same physics, balanced so that every car can win:
// power = acceleration, top = top speed, grip = corner speed, brake = stopping, ers = battery refill.
// `color` is the marker used for this car's AI drivers on the map (index into colours).
export const CARS=[
 {id:'ferrari',crew:'#e3141f',name:'Ferrari SF-26',team:'Ferrari',year:2026,color:0,about:'Even in every area',power:1.012,top:1,grip:1.006,brake:1.01,ers:1},
 {id:'mercedes',crew:'#8fb5b0',name:'Mercedes W17',team:'Mercedes',year:2026,color:4,about:'Fast on long straights, quick battery',power:1,top:1.02,grip:1,brake:1,ers:1.12},
 {id:'redbull',crew:'#2d4fc4',name:'Red Bull RB22',team:'Red Bull',year:2026,color:2,about:'Best in fast corners',power:.985,top:1,grip:1.022,brake:1.01,ers:.92},
 {id:'audi',crew:'#d8202c',name:'Audi R26',team:'Audi',year:2026,color:7,about:'Strong out of slow corners',power:1.035,top:.988,grip:.996,brake:1.04,ers:1},
 {id:'cadillac',crew:'#e6e8ea',name:'Cadillac MAC-26',team:'Cadillac',year:2026,color:5,about:'Highest top speed',power:1.005,top:1.035,grip:.988,brake:.99,ers:1},
 {id:'mclaren',crew:'#ff7a1a',name:'McLaren MP4-X',team:'McLaren concept',year:2016,color:6,about:'Closed cockpit concept with the most power',power:1.05,top:1.012,grip:.984,brake:.98,ers:1.06},
 {id:'hispania',crew:'#c8323a',name:'Hispania F110',team:'Hispania',year:2010,color:1,about:'Light and nimble, slow on straights',power:.99,top:.985,grip:1.026,brake:1.05,ers:.88},
 // Preview liveries using existing open-wheel geometry. Never overwrite the v7 profile IDs.
 {id:'mcl40',base:'mercedes',name:'McLaren MCL40',team:'McLaren',year:2026,color:2,body:'#ff7900',accent:'#101620',about:'Fast turn-in and strong acceleration',power:1.022,top:.997,grip:1.01,brake:1,ers:.96},
 {id:'amr26',base:'cadillac',name:'Aston Martin AMR26',team:'Aston Martin',year:2026,color:4,body:'#008371',accent:'#cbfa34',about:'Stable braking and quick recovery',power:1.002,top:1.008,grip:1.002,brake:1.045,ers:1.1},
 {id:'fw48',base:'redbull',name:'Williams FW48',team:'Williams',year:2026,color:1,body:'#1646cc',accent:'#27edff',about:'Fast on long straights',power:.995,top:1.03,grip:.996,brake:1.015,ers:.98},
 {id:'a526',base:'ferrari',name:'Alpine A526',team:'Alpine',year:2026,color:6,body:'#008de8',accent:'#ff83be',about:'Quick ERS and late braking',power:1.006,top:1,grip:1.002,brake:1.035,ers:1.14},
 {id:'vf26',base:'audi',name:'Haas VF-26',team:'Haas',year:2026,color:5,body:'#e8e9e9',accent:'#ea1431',about:'Strong brakes and corner exits',power:1.03,top:.99,grip:1,brake:1.05,ers:.94},
 {id:'vcarb03',base:'redbull',name:'Racing Bulls VCARB 03',team:'Racing Bulls',year:2026,color:3,body:'#f2f7ff',accent:'#2748ef',about:'Grippy through sweeping bends',power:.994,top:.999,grip:1.019,brake:1.02,ers:.97}
];
export const GRID=CARS.map((_,i)=>i).filter(i=>CARS[i].year===2026);
export const meshId=i=>CARS[i].base||CARS[i].id;
export const teamInk=c=>c.paint===1?null:CARS[c.car]?.body;

const span={power:[.97,1.055],top:[.975,1.04],grip:[.975,1.03],brake:[.97,1.055],ers:[.85,1.14]};
export const RATINGS=[['top','Top speed'],['power','Acceleration'],['grip','Cornering'],['brake','Braking'],['ers','ERS refill']];
// 1 to 10, for the bars in the garage.
export const rating=(car,k)=>Math.round(1+9*Math.max(0,Math.min(1,(car[k]-span[k][0])/(span[k][1]-span[k][0]))));
