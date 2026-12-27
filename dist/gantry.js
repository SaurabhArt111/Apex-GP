// The same printed face and signal housings are used by both renderers.
export function circuitBoard(track,primary=true){
 const canvas=document.createElement('canvas');canvas.width=2048;canvas.height=256;
 const c=canvas.getContext('2d');
 const pal=primary?['#fe4237','#db111c','#9e0a21']:['#344251','#161d2d','#060d16'];
 const grad=c.createLinearGradient(0,0,0,211);
 pal.forEach((v,i)=>grad.addColorStop(i/2,v));
 c.fillStyle='#191b26';c.fillRect(0,0,2048,216);c.fillStyle=grad;c.fillRect(0,7,2048,199);
 c.fillStyle='#ffffffa1';c.fillRect(0,4,2048,4);
 for(let q of [0,1]){
   c.save();c.translate(q?2048:0,0);c.scale(q?-1:1,1);
   c.transform(1,0,-.37,1,0,0);
   for(let j=0;j<14;j++){
    c.fillStyle='rgba(255,255,255,'+(.24-.016*j)+')';
    for(let y=0;y<4;y++)if((j+y)%2===0)c.fillRect(j*50,7+y*50,50,50);
   }
   c.fillStyle='#fff';c.fillRect(135,7,14,199);c.fillRect(161,7,14,199);
   c.restore();
 }
 c.fillStyle='#ffffff';c.textAlign='center';c.textBaseline='middle';
 c.font='italic 900 147px Exo, Arial';
 c.save();c.translate(1024,104);c.scale(1.22,1);c.fillText(primary?'APEX  GP':track.name.toUpperCase(),0,-6,935);c.restore();
 c.font='700 33px Barlow, Arial';
 for(let q of [347,1701]){
   c.fillText(primary?track.name.toUpperCase():'APEX GP',q,104,320);
 }
 for(let x=0;x<=2048;x+=128){
   c.fillStyle='#0e0d1533';c.fillRect(x,7,2,200);
   c.fillStyle='#fcf5d888';c.fillRect(x+2,7,1,200);
   for(let y of [15,195])c.fillRect(x+4,y,4,4);
 }
 c.fillStyle='#080a12';c.fillRect(0,211,2048,7);
 if(primary){
   c.fillStyle='#101118';c.fillRect(864,214,320,42);
   for(let k=0;k<5;k++){
    const x=886+k*64;
    c.fillStyle='#363740';c.fillRect(x-6,217,52,34);
    for(let j=0;j<2;j++){
      c.fillStyle='#281519';c.beginPath();c.arc(x+10+j*17,234,8,0,Math.PI*2);c.fill();
    }
   }
 }
 return canvas;
}

