export const palette = ['#386df4','#32b8a8','#9a86ed','#f0ad5a','#669cb5','#d47ca0','#a3ad64'];
export function short(n, digits=1) {
  if (n == null) return '—';
  for (const [v,u] of [[1e9,'B'],[1e6,'M'],[1e3,'K']]) {
    if (Math.abs(n)>=v) return (n/v).toLocaleString('en-US',{maximumFractionDigits:digits})+u;
  }
  return n.toLocaleString('en-US',{maximumFractionDigits:digits});
}
export function escapeText(value){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
export function sum(r){return r.input+r.read+r.write+r.output;}
function smooth(points) {
  return points.reduce((p,[x,y],i) => {
    if (!i) return 'M '+x+' '+y;
    const [a,b]=points[i-1], mid=(a+x)/2;
    return p+' C '+mid+' '+b+' '+mid+' '+y+' '+x+' '+y;
  },'');
}
export function trend(bins, mode, width=720) {
  const w=Math.max(200,width),h=205,left=w<450?36:51,right=18,top=14,bottom=176;
  const series = mode==='tokens' ? [
    {key:'inputTotal',label:'输入 Token',color:palette[0]}, {key:'output',label:'输出 Token',color:palette[1]}
  ] : [{key:'requests',label:'请求数',color:palette[0]}];
  const hi=Math.max(1,...bins.flatMap(b=>series.map(s=>b[s.key])));
  const mag=10**Math.floor(Math.log10(hi));
  const scale=[1,1.2,1.6,2,2.4,3.2,4,5,6,8,10].map(v=>v*mag).find(v=>v>=hi);
  const max=mode==='requests'?Math.max(4,Math.ceil(scale/4)*4):scale;
  const x=i=>left+i*(w-left-right)/Math.max(1,bins.length-1);
  const y=n=>bottom-n/max*(bottom-top);
  let grid='',lines='',labels='',targets='';
  for(let i=0;i<=4;i++) {
    const n=max*i/4;
    grid+='<line x1="'+left+'" x2="'+(w-right)+'" y1="'+y(n)+'" y2="'+y(n)+'" stroke="#e0e6ee" stroke-dasharray="3 5"/><text x="'+(left-9)+'" y="'+(y(n)+4)+'" text-anchor="end">'+short(n)+'</text>';
  }
  const spacing = (w-left-right)/(bins.length-1);
  bins.forEach((b,i)=>{
    if(bins.length<=8 || i%Math.ceil(bins.length/7)===0 || i===bins.length-1) {
      if(!(bins.length>8 && i<bins.length-1 && bins.length-1-i<2)) labels+='<text x="'+x(i)+'" y="199" text-anchor="middle">'+b.label+'</text>';
    }
    targets+='<rect data-bin="'+i+'" x="'+Math.max(left-spacing/2,x(i)-spacing/2)+'" y="'+top+'" width="'+spacing+'" height="'+(bottom-top)+'" fill="transparent"/>';
  });
  series.forEach((s,j)=>{
    const points=bins.map((b,i)=>[x(i),y(b[s.key])]);
    const curve=smooth(points);
    lines+='<path d="'+curve+' L '+x(bins.length-1)+' '+bottom+' L '+left+' '+bottom+' Z" fill="url(#fill'+j+')"/><path d="'+curve+'" fill="none" stroke="'+s.color+'" stroke-width="2.8" stroke-linejoin="round"/>';
    if(bins.length<=8) lines+=points.map(([a,b])=>'<circle cx="'+a+'" cy="'+b+'" r="3.4" fill="white" stroke="'+s.color+'" stroke-width="2"/>').join('');
  });
  const defs=series.map((s,i)=>'<linearGradient id="fill'+i+'" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+s.color+'" stop-opacity=".18"/><stop offset="1" stop-color="'+s.color+'" stop-opacity=".01"/></linearGradient>').join('');
  return '<div class="chart-legend">'+series.map(s=>'<span><b style="--color:'+s.color+'"></b>'+s.label+'</span>').join('')+'</div><div class="plot" tabindex="0" role="group" aria-label="趋势图，使用左右方向键查看各时段用量"><svg viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" aria-hidden="true"><defs>'+defs+'</defs>'+grid+lines+labels+targets+'</svg><div class="tip" hidden></div></div>';
}
export function donut(models) {
  const total=models.reduce((s,m)=>s+sum(m),0), radius=57, circumference=2*Math.PI*radius;
  let offset=0;
  const rings=models.map((m,i)=>{
    const len=total?sum(m)/total*circumference:0, gap=models.length>1?Math.min(len*.15,3):0;
    const result='<circle cx="72" cy="72" r="'+radius+'" fill="none" stroke="'+palette[i%palette.length]+'" stroke-width="19" stroke-dasharray="'+Math.max(0,len-gap)+' '+(circumference-Math.max(0,len-gap))+'" stroke-dashoffset="'+(-offset)+'" transform="rotate(-90 72 72)"><title>'+escapeText(m.model)+' · '+short(sum(m))+'</title></circle>';
    offset+=len; return result;
  }).join('');
  return '<div class="donut"><svg viewBox="0 0 144 144" role="img" aria-label="各模型 Token 占比"><circle cx="72" cy="72" r="57" stroke="#eef1f6" stroke-width="19" fill="none"/>'+rings+'</svg><div><strong>'+models.length+'</strong><small>活跃模型</small></div></div>';
}

// Draw a stack of translucent processor tiles in an isometric projection.
export function paintChip(canvas) {
  if(!canvas) return;
  const ctx=canvas.getContext('2d'), ratio=Math.min(devicePixelRatio||1,2);
  canvas.width=270*ratio; canvas.height=220*ratio; ctx.scale(ratio,ratio);
  const project=(x,y,z)=>[141+(x-y)*.91,145+(x+y)*.43-z];
  function polygon(points,fill,stroke,width=1) {
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
  }
  function plane(z,s,fill,edge) {
    const r=6,coords=[[-s+r,-s],[s-r,-s],[s,-s+r],[s,s-r],[s-r,s],[-s+r,s],[-s,s-r],[-s,-s+r]];
    polygon(coords.map(([a,b])=>project(a,b,z)),fill,edge);
  }
  function line(points,color,width=1){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.stroke();}
  for(let i=-180;i<180;i+=23){
    line([project(-145,i,-18),project(145,i,-18)],'rgba(83,137,215,.12)');
    line([project(i,-145,-18),project(i,145,-18)],'rgba(83,137,215,.12)');
  }
  for(const [x,y] of [[-88,60],[90,-20],[70,55],[-54,-80],[36,107]]) {
    const [a,b]=project(x,y,-18);ctx.fillStyle='#5788dd';ctx.fillRect(a-1,b-1,2,2);
  }
  for(const [z,s,top,side,edge] of [[0,53,'#193875','#132951','#3c68af'],[21,52,'#2b57a3','#1d3872','#6e97e4'],[43,51,'#4279c7','#284682','#90bafa'],[67,49,'#78a9f3','#446fba','#aeceff']]) {
    const grad=ctx.createLinearGradient(65,85-z,211,164-z);grad.addColorStop(0,top);grad.addColorStop(1,side);
    for(let t=z-8;t<z;t++)plane(t,s,side,t===z-8?edge:null);
    plane(z,s,grad,edge);plane(z+.2,s-4,null,'rgba(175,208,255,.28)');
    if(z===67){
      for(const k of [-18,-8,2,12,22]) for(const side of [-1,1]) {
        line([project(k,side*17,z+1),project(k,side*26,z+1),project(k+3,side*29,z+1)],'#a8c9fc',1.1);
        line([project(side*17,k,z+1),project(side*27,k,z+1)],'#a8c9fc',1.1);
      }
      plane(z+1,17,'#5287d4','#c9e0ff');plane(z+2,10,null,'#c5ddff');
    }
  }
}
