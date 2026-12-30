// The cars a player can choose. The figures are multipliers on the same physics, balanced so that every car can win:
// power = acceleration, top = top speed, grip = corner speed, brake = stopping, ers = battery refill.
// `color` is the marker used for this car's AI drivers on the map (index into colours).
export const CARS=[
 {id:'ferrari',name:'Ferrari SF-26',team:'Ferrari',year:2026,color:0,about:'Even in every area',power:1.012,top:1,grip:1.006,brake:1.01,ers:1},
 {id:'mercedes',name:'Mercedes W17',team:'Mercedes',year:2026,color:4,about:'Fast on long straights, quick battery',power:1,top:1.02,grip:1,brake:1,ers:1.12},
 {id:'redbull',name:'Red Bull RB22',team:'Red Bull',year:2026,color:2,about:'Best in fast corners',power:.985,top:1,grip:1.022,brake:1.01,ers:.92},
 {id:'audi',name:'Audi R26',team:'Audi',year:2026,color:7,about:'Strong out of slow corners',power:1.035,top:.988,grip:.996,brake:1.04,ers:1},
 {id:'cadillac',name:'Cadillac MAC-26',team:'Cadillac',year:2026,color:5,about:'Highest top speed',power:1.005,top:1.035,grip:.988,brake:.99,ers:1},
 {id:'mclaren',name:'McLaren MP4-X',team:'McLaren concept',year:2016,color:6,about:'Closed cockpit concept with the most power',power:1.05,top:1.012,grip:.984,brake:.98,ers:1.06},
 {id:'hispania',name:'Hispania F110',team:'Hispania',year:2010,color:1,about:'Light and nimble, slow on straights',power:.99,top:.985,grip:1.026,brake:1.05,ers:.88}
];
const span={power:[.97,1.055],top:[.975,1.04],grip:[.975,1.03],brake:[.97,1.055],ers:[.85,1.14]};
export const RATINGS=[['top','Top speed'],['power','Acceleration'],['grip','Cornering'],['brake','Braking'],['ers','ERS refill']];
// 1 to 10, for the bars in the garage.
export const rating=(car,k)=>Math.round(1+9*Math.max(0,Math.min(1,(car[k]-span[k][0])/(span[k][1]-span[k][0]))));
