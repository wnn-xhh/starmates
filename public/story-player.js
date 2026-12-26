// Each story has an opening, a discovery, a response and a held ending.
// The numbers are milliseconds from the beginning of the take. Speech
// changes just before a gesture, so readers can follow the performer.
const beats=[
 [1410,3340,5460],[1230,2920,5050],[1160,3010,5470],[930,2610,4930],[1420,3440,5400],
 [1510,3090,5070],[1240,3200,5290],[1350,3070,5620],[990,2440,4580],[1390,3140,5680],
 [1210,2820,5040],[1110,2740,4910],[1360,3150,5220],[1480,3450,5650],[1560,3560,5860],
 [1420,3310,5790],[1430,3490,5310],[1110,2850,4790],[1420,3450,5640],[1250,2860,5140],
 [990,2590,4480],[1310,3100,4970],[1430,3380,5620],[1350,3030,5230],[1430,3250,5090],
 [1040,2610,4600],[1250,2760,5100],[1020,2690,4780],[1200,3050,5190],[1020,2900,5010],
 [1010,2790,4800],[930,2360,4300],[900,2600,4700],[1140,2770,4930],[1340,2900,5180],
 [1630,3660,5720],[970,2500,4630],[1320,3190,5340],[900,2490,4440],[1150,2840,5160],
 [1510,3610,5820],[1330,3050,5200],[1510,3140,5410],[1520,3300,5570],[1290,2740,5110],
 [1380,3370,5420],[1710,3640,5810],[1600,3420,5680],[1460,3070,5420],[1570,3550,5650],
 [1220,3230,5070],[1340,2900,5050],[1690,3350,5610],[1080,2450,4520],[1540,3270,5610]
];
// Small effects trace the arc of the prop, keeping the drawings unwarped.
const motifs=[
 'steam','fish','stars','zap','ink','moon','stars','film','pulse','paper',
 'bubbles','stars','stars','paper','moon','ink','steam','rain','flower','bubbles',
 'pulse','fish','moon','bubbles','bubbles','heart','fish','cursor','flower','stars',
 'sleep','film','pulse','stars','flower','sleep','zap','paper','pulse','stars',
 'moon','flower','paper','leaf','ink','stars','moon','moon','stars','film',
 'pulse','stars','pulse','film','heart'
];
export const number=n=>String(n).padStart(2,'0');
// Hand-cut inserts. Order by the state of the prop, not the column
// in which the artist delivered it. In particular, keep gifts in the
// recipient's hands once handed over.
const cuts={
   5:[0,1,2,5,3,4,6,7,8,9,10,11],
   8:[0,1,2,3,4,5,8,6,7,9,10,11],
   9:[0,1,2,5,3,4,6,7,8,9,10,11],
  17:[2,0,1,3,4,5,6,7,8,9,10,11],
  24:[0,1,2,3,4,5,6,7,8,11,9,10],
  25:[0,1,2,3,4,5,6,7,8,11,9,10],
  26:[0,1,2,3,4,5,8,6,7,9,10,11],
  32:[0,1,2,3,4,6,7,5,8,9,10,11],
  41:[0,1,2,3,4,5,6,7,8,11,9,10],
  42:[0,1,2,3,4,5,11,6,7,8,9,10],
  51:[0,1,2,3,4,5,8,6,7,9,10,11]
};
export function storyTake(id){
  const [a,b,c]=beats[id-1];
  const quick=c<5000;
  const gap=quick?155:215;
  const times=[0,a-gap*2,a-gap,a,b-gap*2,b-gap,b,c-gap*2,c-gap,c,c+gap*2,c+gap*4];
  return {times,order:cuts[id],lines:[0,b-490,c-380],duration:c+2250,motif:motifs[id-1]};
}
const clamp=x=>Math.min(1,Math.max(0,x));
const tau=Math.PI*2;
function star(g,x,y,r){
  g.beginPath();g.moveTo(x,y-r);
  for(let i=1;i<=4;i++){
    const t=i*Math.PI/2;
    g.quadraticCurveTo(x,y,x+r*.74*Math.sin(t),y-r*Math.cos(t));
  }
  g.fill();
}
function accents(g,m,t,seed){
  if(t<=0||t>=1)return;
  g.save();
  const cx=208+((seed%5)-2)*6;
  const cy=128;
  const alpha=Math.sin(Math.PI*t);
  const tint=['#ffc044','#fb82b0','#8ebcff','#a18bee'][seed%4];
  g.lineWidth=1.8;g.lineCap='round';
  if(m==='cursor'){
    for(let j=0;j<2;j++){
      const x=205+(j?1:-1)*(28+50*t),y=110-75*t+10*Math.sin(t*tau+j*3);
      g.save();g.globalAlpha=alpha;g.translate(x,y);if(j)g.scale(-1,1);
      g.fillStyle=j?'#68d5ff':'#f890d9';g.strokeStyle='#fff';
      g.beginPath();g.moveTo(0,0);g.lineTo(4,18);g.lineTo(8,13);g.lineTo(13,20);g.lineTo(17,17);g.lineTo(11,10);g.lineTo(18,9);g.closePath();g.fill();g.stroke();g.restore();
    }
  }else for(let k=0;k<7;k++){
    const u=clamp(t*1.5-k*.081);
    const wave=Math.sin(Math.PI*u);
    const dir=k%2?1:-1;
    const x=cx+dir*(18+((k*39+17*seed)%71)*u)+Math.sin(u*6+k)*7;
    const y=m==='rain'?12+115*u:cy-12-83*u-(k%3)*17*wave;
    const r=(3+k%4)*wave;
    if(!r)continue;
    g.globalAlpha=wave*.85;
    g.fillStyle=k%2?tint:'#ffd36d';g.strokeStyle='white';
    if(m==='bubbles'||m==='rain'||m==='fish'){
      g.beginPath();g.arc(x,y,r,0,tau);
      g.fillStyle='#8bdfff88';g.fill();g.stroke();
      g.beginPath();g.arc(x-r*.25,y-r*.4,r*.22,0,tau);g.fillStyle='#fff';g.fill();
    }else if(m==='flower'||m==='leaf'||m==='paper'||m==='film'||m==='ink'){
      g.save();g.translate(x,25+u*150-20*wave);g.rotate(u*6+seed*k);
      g.fillStyle=m==='leaf'?'#87cb92':m==='ink'?'#8979ba':m==='flower'?'#ff9abd':g.fillStyle;
      if(m==='paper'||m==='film')g.fillRect(-r,-r*.45,r*2,r*.9);
      else{g.beginPath();g.ellipse(0,0,r,r*.54,0,0,tau);g.fill();}
      g.restore();
    }else if(m==='steam'||m==='sleep'){
      g.strokeStyle='#cf9b94';g.globalAlpha=.45*wave;g.beginPath();g.moveTo(x,y);g.bezierCurveTo(x+9,y-7,x-8,y-13,x,y-19);g.stroke();
    }else if(m==='heart'||m==='pulse'){
      g.fillStyle=k%2?'#ff86a1':'#d28af1';g.beginPath();g.moveTo(x,y+r);
      g.bezierCurveTo(x-r*2,y-r*.2,x-r*.5,y-1.4*r,x,y-.45*r);
      g.bezierCurveTo(x+r*.5,y-1.4*r,x+2*r,y-r*.2,x,y+r);g.fill();
    }else star(g,x,y,r);
  }
  g.restore();
}
export function paintStory(ctx,img,take,age,id,still=false){
  const {times,motif}=take;
  const slot=times.findLastIndex(x=>x<=age);
  const frame=take.order?.[slot]??slot;
  ctx.clearRect(0,0,416,240);
  ctx.drawImage(img,416*(frame%4),240*Math.floor(frame/4),416,240,0,0,416,240);
  if(still)return;
  for(const moment of [times[6],times[9]])accents(ctx,motif,(age-moment+75)/1480,id);
}
