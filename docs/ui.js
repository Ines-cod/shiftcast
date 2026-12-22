'use strict';
const $ = id => document.getElementById(id);
const show = (id, value) => $(id).textContent = value;
const clock = h => String(h).padStart(2,'0')+':00';
const sum = arr => arr.reduce((a,b)=>a+b,0);
let model, values, lows, highs, cap;
function forecast(reset=true){
  const [z,d,w]=['zone','day','weather'].map(id=>$(id).selectedIndex);
  const b=model.coefficients;
  const offset=(d?b[95+d]:0)+(w?b[101+w]:0);
  values=Array.from({length:24},(_,h)=>{
    const mean=Math.exp(b[z*24+h]+offset+(d>=5?b[104+h]:0));
    return Math.round(1000*mean)/1000;
  });
  cap=+$('capacity').value;
  lows=values.map(v=>Math.max(0,Math.ceil(v-model.q*Math.sqrt(v))));
  highs=values.map(v=>Math.floor(v+model.q*Math.sqrt(v)));
  const max=Math.max(...values), peak=values.indexOf(max);
  if(reset) $('hour').value=peak;
  show('limit',cap);
  show('total',Math.round(sum(values)).toLocaleString('en-US'));
  show('peak',clock(peak));
  show('peaktext',Math.round(max)+' requests');
  const hours=values.filter(v=>v>cap).length;
  show('gap',Math.round(sum(values.map(v=>Math.max(v-cap,0)))));
  show('gaptext','requests across '+hours+(hours===1?' hour':' hours'));
  draw();
}
function draw(){
  if(!values||$('planner').hidden)return;
  const chart=$('plot'), w=chart.clientWidth, h=w<550?220:244, top=Math.ceil(Math.max(...highs,cap)/40)*40;
  const x=i=>34+i*(w-53)/23, y=v=>h-28-v*(h-43)/top;
  const pts=arr=>arr.map((v,i)=>x(i)+','+y(v));
  chart.setAttribute('viewBox','0 0 '+w+' '+h);
  let svg='';
  for(let n=0;n<=4;n++){
    let v=top*n/4;
    svg+='<path stroke="#dce6e1" d="M34 '+y(v)+' H'+(w-16)+'"/><text x="25" y="'+(y(v)+4)+'" text-anchor="end">'+v+'</text>';
  }
  for(let i=0;i<24;i+=w<550?6:3)svg+='<text x="'+x(i)+'" y="'+(h-6)+'" text-anchor="middle">'+clock(i)+'</text>';
  svg+='<polygon points="'+pts(highs).concat(pts(lows).reverse()).join(' ')+'" fill="#ccebe3"/>';
  svg+='<polyline points="'+pts(values).join(' ')+'" fill="none" stroke="#007966" stroke-width="3" stroke-linejoin="round"/>';
  svg+='<path stroke="#bc531e" stroke-width="2" stroke-dasharray="6 5" d="M34 '+y(cap)+' H'+x(23)+'"/>';
  let i=+$('hour').value;
  svg+='<path stroke="#28564f" stroke-dasharray="3 3" d="M'+x(i)+' 12 V'+(h-28)+'"/><circle cx="'+x(i)+'" cy="'+y(values[i])+'" r="6" fill="#103831" stroke="white" stroke-width="2"/>';
  chart.innerHTML='<g font-size="11" fill="#45635a">'+svg+'</g>';
  show('readout',clock(i)+' · '+Math.round(values[i])+' requests expected · Range '+lows[i]+'–'+highs[i]+' · '+Math.round(Math.abs(values[i]-cap))+(values[i]>cap?' above capacity':' spare slots'));
}
function replay(){
  const delta=+$('shift').value, rows=model.replay;
  const err=rows.map(([p,y])=>Math.round(y*(1+delta/100))-p);
  const mae=sum(err.map(Math.abs))/rows.length;
  show('shiftLabel',(delta>0?'+':'')+delta+'%');
  show('mae',mae.toFixed(2));
  show('bias',(sum(err)/rows.length).toFixed(2));
  show('cov',(100*err.filter((e,i)=>Math.abs(e)<=model.q*Math.sqrt(rows[i][0])).length/rows.length).toFixed(1)+'%');
  show('status',mae>model.stats.mae*1.5?'Alert · Review demand assumptions before relying on these forecasts.':'Within the demo error threshold.');
}
function monitor(){
  const s=model.stats;
  show('sample','Mean absolute error in requests per zone-hour. Lower is better. Tested on '+s.test.toLocaleString('en-US')+' observations from the final four weeks.');
  $('bars').innerHTML=[['Historical average',s.baseline],['Poisson model',s.mae]].map(([name,v],i)=>'<div class="row">'+name+'<strong>'+v.toFixed(2)+'</strong></div><div class="bar '+(i?'':'alt')+'" style="width:'+100*v/Math.max(s.baseline,s.mae)+'%"></div>').join('');
  show('coverage',s.coverage+'% of observations fell within the model’s target 90% range. The baseline averages each zone, weekday and hour across training weeks.');
  replay();
}
function switchView(active){
  $('planner').hidden=active;
  $('monitor').hidden=!active;
  $('tab1').setAttribute('aria-pressed',!active);
  $('tab2').setAttribute('aria-pressed',active);
  if(!active)draw();
}
function download(){
  const rows=values.map((v,i)=>[$('zone').value,$('day').value,$('weather').value,clock(i),v,lows[i],highs[i],cap,true].join(','));
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([['zone,day,weather,hour,expected,low,high,capacity,synthetic',...rows].join('\n')],{type:'text/csv'}));
  a.download='shiftcast-synthetic.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
async function init(){
  model=window.SHIFTCAST_DATA||await (await fetch('./model.json?v=1.1')).json();
  for(const [id,items,index] of [['zone',model.zones,0],['day',model.days,4],['weather',model.weather,1]]){
    items.forEach(item=>$(id).add(new Option(item,item)));
    $(id).selectedIndex=index;
    $(id).onchange=()=>forecast();
  }
  $('capacity').oninput=()=>forecast(false);
  $('hour').oninput=draw;
  $('plot').onclick=e=>{
    $('hour').value=Math.round((e.clientX-e.currentTarget.getBoundingClientRect().left-34)*23/(e.currentTarget.clientWidth-53));
    draw();
  };
  $('shift').oninput=replay;
  $('tab1').onclick=()=>switchView(false);
  $('tab2').onclick=()=>switchView(true);
  $('download').onclick=download;
  window.addEventListener('resize',draw);
  $('loading').hidden=true;$('ready').hidden=false;
  forecast();monitor();
}
init().catch(()=>{ $('loading').hidden=false;show('loading','Model unavailable. Serve docs over HTTP or open the standalone download.'); });
