const vessel=document.querySelector('#vessel');
const target=document.querySelector('#target');
const again=document.querySelector('#again');
const thought=document.querySelector('#thought');
const submit=document.querySelector('form button');
const tray=[...document.querySelectorAll('.tray [role=group] button')];
const fragments=document.querySelector('#shards');
const ctx=fragments.getContext('2d');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let selected=0, frame;

function setTag(){
  const label=document.querySelector('.tag b');
  label.textContent=thought.value.trim()||thought.placeholder;
  label.classList.toggle('long',label.textContent.length>18);
}
function select(index){
  cancelAnimationFrame(frame);
  fragments.width=0;
  selected=index;
  const object=tray[index].querySelector('img');
  vessel.src=object.src;
  document.querySelector('.counter b').textContent=String(index+1).padStart(2,'0');
  document.querySelector('.tray p').textContent=object.alt;
  tray.forEach((button,i)=>button.setAttribute('aria-pressed',index===i));
  submit.textContent=submit.dataset.break;
  target.hidden=false;
  again.hidden=true;
  setTag();
}

// Subdivide the actual transparent object into irregular triangular pieces.
// Each shard keeps its texture coordinates and follows its own ballistic path.
function shatter(){
  const size=vessel.clientWidth;
  const rect=target.getBoundingClientRect();
  const area=fragments.getBoundingClientRect();
  const scale=Math.min(devicePixelRatio,2);
  fragments.width=area.width*scale;
  fragments.height=area.height*scale;
  ctx.setTransform(scale,0,0,scale,0,0);
  const cx=rect.x+rect.width/2-area.x, cy=rect.y+rect.height/2-area.y;
  const angle=12*Math.PI/180;
  const parts=[];
  const count=selected===7?4:8;
  const point=(n)=>(n+(n===0||n===count?0:(Math.random()-.5)*.72))*size/count-size/2;
  const grid=Array.from({length:count+1},(_,j)=>Array.from({length:count+1},(_,i)=>[point(i),point(j)]));
  function triangle(a,b,d){
    const x=(a[0]+b[0]+d[0])/3, y=(a[1]+b[1]+d[1])/3;
    const path=new Path2D();
    path.moveTo(...a);path.lineTo(...b);path.lineTo(...d);path.closePath();
    parts.push({x,y,path,spin:Math.random()*10-5,
      vx:x*1.8+(Math.random()-.5)*size*.63,
      vy:y*.65-(.2+Math.random()*.7)*size});
  }
  for(let j=0;j<count;j++)for(let i=0;i<count;i++){
    const a=grid[j][i], b=grid[j][i+1], d=grid[j+1][i], e=grid[j+1][i+1];
    if(Math.random()>.5){triangle(a,b,d);triangle(b,d,e);}
    else{triangle(a,b,e);triangle(a,d,e);}
  }
  const start=performance.now();
  function fall(now){
    const t=Math.max(0,(now-start)/1000);
    ctx.clearRect(0,0,area.width,area.height);
    if(t>1)return;
    ctx.globalAlpha=Math.min(1,(1-t)*3);
    for(const {x,y,path,vx,vy,spin} of parts){
      ctx.save();
      ctx.translate(cx+vx*t,cy+vy*t+size*1.65*t*t);
      ctx.rotate(angle);
      ctx.translate(x,y);ctx.rotate(spin*t);ctx.translate(-x,-y);
      ctx.clip(path);
      ctx.drawImage(vessel,-size/2,-size/2,size,size);
      ctx.restore();
    }
    frame=requestAnimationFrame(fall);
  }
  fall(start);
}
function smash(){
  if(target.hidden){select(selected);return;}
  if(!vessel.complete||!vessel.naturalWidth)return;
  const fromTarget=document.activeElement===target;
  if(!reduced.matches)shatter();
  impact(selected===7 ? 'balloon' : selected<3 ? 'ceramic' : 'glass');
  target.hidden=true;
  again.hidden=false;
  submit.textContent=submit.dataset.reset;
  thought.value='';
  setTag();
  if(fromTarget)again.focus({preventScroll:true});
}
tray.forEach((button,i)=>button.addEventListener('click',()=>select(i)));
again.addEventListener('click',()=>{select((selected+1)%tray.length);target.focus({preventScroll:true});});
target.addEventListener('click',smash);
thought.addEventListener('input',()=>{if(target.hidden)select(selected);else setTag();});
document.querySelector('form').addEventListener('submit',event=>{event.preventDefault();smash();});

// A lighter version of Breakage's material model (montaneh/vasebreaker, sound.js).
const sound=document.querySelector('#sound');
let audio;
sound.addEventListener('click',()=>sound.setAttribute('aria-pressed',sound.getAttribute('aria-pressed')!=='true'));
function impact(material){
  if(sound.getAttribute('aria-pressed')!=='true'||!window.AudioContext)return;
  try {
    audio??=new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
  } catch {return;}
  const now=audio.currentTime;
  function strike(start,hz,end,duration,level){
    const tone=audio.createOscillator();
    const gain=audio.createGain();
    tone.frequency.setValueAtTime(hz,start);
    tone.frequency.exponentialRampToValueAtTime(end,start+duration);
    gain.gain.setValueAtTime(level,start);
    gain.gain.exponentialRampToValueAtTime(.0002,start+duration);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start+duration);
  }
  const balloon=material==='balloon', glass=material==='glass';
  strike(now,balloon?230:glass?220:165,glass?58:32,.16,balloon ? .24 : .15);
  const size=Math.floor(audio.sampleRate*(balloon ? .09 : glass ? .3 : .24));
  const noise=audio.createBuffer(1,size,audio.sampleRate);
  const data=noise.getChannelData(0);
  for(let i=0;i<size;i++)data[i]=.18*(Math.random()*2-1)*Math.exp(-7*i/size);
  const burst=audio.createBufferSource();
  burst.buffer=noise;
  const filter=audio.createBiquadFilter();
  filter.type=balloon?'bandpass':'highpass';
  filter.frequency.value=balloon?1650:glass?2100:880;
  burst.connect(filter).connect(audio.destination);
  burst.start(now);
  if(balloon)return;
  for(let i=0;i<(glass?18:12);i++){
    const hz=glass?2900+Math.random()*4800:1750+Math.random()*3600;
    strike(now+.01+i*.024+Math.random()*.04,hz,hz*.94,.12,.047*.88**i);
  }
}
