const paths={
 split:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 4v16m-7-6 2-4 2 4m6 0 2-4 2 4"/>',
 enter:'<path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M7 12h10m-4-4 4 4-4 4"/>',

 race:'<path d="M4 21 7 4c5-4 9 4 15 0l-1.9 11c-6 4-10-4-15 0" /><path fill="currentColor" stroke="none" d="m7 4 3-.55-.66 3.65-3 .56zM9.34 7.1l3 .87-.67 3.66-3-.87zm3.67-2.8 3 .96-.67 3.67-3-.96zm2.33 4.63 3 .36-.67 3.65-3-.35zm3.67-3.3L22 4l-.66 3.66-3 1.63zM5.67 11.33l3-.57L8 14.42l-3 .58zm6 .3 3 .96-.66 3.66-3-.96zm6 1.31 3-1.62-.67 3.67-3 1.62z"/>',
 timer:'<circle cx="12" cy="14" r="8.4"/><path d="M12 14l3.5-4M10 2h4M12 2v3.5M19 8l2-2"/>',
 users:'<circle cx="9" cy="8" r="4"/><path d="M2 21v-2c0-3.3 3-5 7-5s7 1.7 7 5v2M16 4.4c3.9.3 4.3 6.3.3 7M18 14.4c2.4 1 4 2.2 4 5.2V21"/>',
 garage:'<path d="M2 21V7l10-4.6L22 7v14M6 21V10h12v11M6 14h12M6 18h12"/>',
 helmet:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M3.1 18.9c-1.3-2-1.7-4-1.6-6.1C1.9 6.8 6.5 3 12.1 3c4.8 0 8 2.7 9.4 6.2H11.4c-1.1 0-1.7 1-1.1 2l1.8 3.1c.4.8 1.2 1 2 1H22v3.5L11.1 21zm9-8.2h9.8l.4 3.1h-8.5zM7.4 9.4a1.6 1.6 0 1 0 .1 3.2 1.6 1.6 0 1 0-.1-3.2"/>',
 sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8.7a5 5 0 0 1 0 6.6M19 5.5a9.5 9.5 0 0 1 0 13"/>',
 mute:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6"/>',
 expand:'<path d="M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6"/>',
 settings:'<path d="m10 2-.5 2.3-2.3 1.3L5 5l-2 3.4 1.6 1.7v3.8L3 15.6 5 19l2.2-.6 2.3 1.3L10 22h4l.5-2.3 2.3-1.3 2.2.6 2-3.4-1.6-1.7v-3.8L21 8.4 19 5l-2.2.6-2.3-1.3L14 2z"/><circle cx="12" cy="12" r="3.4"/>',
 pad:'<path d="M8 5h8c3 0 4.4 2 5.1 5L23 17a2.9 2.9 0 0 1-4.8 2l-3.1-3H9l-3.2 3A2.9 2.9 0 0 1 1 17l1.9-7C3.6 7 5 5 8 5ZM6 10.7h4M8 8.7v4M15 11.6h.1M18 9.4h.1"/>',
 down:'<path d="m6 9 6 6 6-6" stroke-width="2.6"/>',up:'<path d="m6 15 6-6 6 6" stroke-width="2.6"/>',prev:'<path d="m15 5-7 7 7 7"/>',next:'<path d="m9 5 7 7-7 7"/>',
 camera:'<path d="M3 7h5l2-3h4l2 3h5v13H3z"/><circle cx="12" cy="13" r="4"/>',
 pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
 play:'<path d="M6 4v16l13-8z" fill="currentColor"/>',
 film:'<path d="M11 6v12l-8-6zM20 6v12l-8-6z" fill="currentColor"/>',
 reset:'<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>',
 mouse:'<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
 flag:'<path d="M4 21V4c5-5 10 4 16 0v10c-6 4-11-5-16 0"/>',
 eye:'<path d="M1 12c6-10 16-10 22 0-6 10-16 10-22 0Z"/><circle cx="12" cy="12" r="3.5"/>',
 record:'<path d="M7 3h10v4c0 4-2 7-5 7s-5-3-5-7ZM7 5H3q0 6 5 6m9-6h4q0 6-5 6m-4 3v6m-5 1h10"/>'
};
export const ic=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+paths[name]+'</svg>';
// Drawn from the control points, so a whole grid of circuits costs nothing to show.
export const mapSVG=(t,big=false)=>{
 const P=t.points,xs=P.map(p=>p[0]),zs=P.map(p=>p[1]),x0=Math.min(...xs),z0=Math.min(...zs),w=Math.max(...xs)-x0,h=Math.max(...zs)-z0,k=Math.min(214/w,130/h),ox=(214-w*k)/2,oy=(130-h*k)/2;
 const Q=P.map(([x,z])=>[ox+(x-x0)*k,oy+(z-z0)*k]),f=v=>v.toFixed(1),n=Q.length;
 let d='M'+f(Q[0][0])+' '+f(Q[0][1]);
 for(let i=0;i<n;i++){const a=Q[(i+n-1)%n],b=Q[i],c=Q[(i+1)%n],e=Q[(i+2)%n];d+='C'+[b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(e[0]-b[0])/6,c[1]-(e[1]-b[1])/6,c[0],c[1]].map(f).join(' ')}
 return '<svg viewBox="-12 -13 238 156" class="track-icon" aria-hidden="true"><path d="'+d+'Z" fill="none" stroke="white" stroke-linejoin="round" stroke-width="'+(big?3.5:6)+'"/><circle cx="'+f(Q[0][0])+'" cy="'+f(Q[0][1])+'" r="'+(big?5:9)+'" fill="#ff2536" stroke="#241313" stroke-width="2"/></svg>';
};
