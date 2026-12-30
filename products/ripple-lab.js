// Adapted from montaneh/ripple-lab, src/visuals.js. The preview needs only two wavefronts.
function waterSurface(off) {
    let gl,
      draw = null;
    try {
      gl = off.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
      });
      if (!gl) throw Error('No WebGL');
      function shader(type, code) {
        let s = gl.createShader(type);
        gl.shaderSource(s, code);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
        return s;
      }
      let program = gl.createProgram();
      gl.attachShader(
        program,
        shader(gl.VERTEX_SHADER, 'attribute vec2 v;void main(){gl_Position=vec4(v,0.,1.);}'),
      );
      gl.attachShader(
        program,
        shader(
          gl.FRAGMENT_SHADER,
          `
 precision highp float;
 uniform vec4 waves[2];
 uniform float anim;
 uniform int number;
 uniform vec2 size;
 uniform vec2 metric;
 float sq(float k){return k*k;}
 float curve(vec2 q){
    return sin(q.x*1.36+q.y*.7+.62*sin(q.y*1.4))*.42+
      sin(q.y*1.67+q.x*.74+sin(q.x*2.))*.41+cos(q.x*1.83-q.y*1.9)*.19;
 }
 void main(){
   vec2 pt=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y),p=pt/size;
   pt=p*metric;
   float time=anim*.17;
   float shimmer=0.;vec2 slope=vec2(0.);float elevation=0.;
   for(int i=0;i<2;i++){
     if(i>=number) break;
     vec4 w=waves[i];vec2 q=pt-w.xy;
     float d=length(q),front=w.z-d;
     if(front< -10.||front>157.)continue;
     float amp=w.w*smoothstep(-10.,4.,front)*exp(-.015*max(front,0.));
     float phase=.201*front+.00083*sq(max(front,0.));
     float strength=amp*(cos(phase)+.28*cos(phase*1.95));
     slope+=strength*q/max(d,1.);
     shimmer+=amp*(.48+.52*sin(phase));
     elevation+=amp*sin(phase);
   }
   vec2 uv=p+vec2(.023,.015)*slope;
   float light=clamp(.98-uv.y*.98+uv.x*.18,0.,1.);
   vec3 ink=mix(vec3(.008,.062,.099),vec3(.012,.328,.366),light);
   float pocket=length((uv-vec2(.74,.24))*vec2(.92,1.27));
   ink+=vec3(.045,.33,.254)*exp(-pocket*3.);
   vec2 q=uv*vec2(10.1,7.6);float aa=curve(q*.75+vec2(time,-time*.4));
   float bb=curve(q*1.45+1.58*aa+vec2(-time*.4,time));
   float cc=curve(q*2.25+bb+vec2(time,0.));
   float caustics=pow(max(0.,1.-abs(aa+.33*bb+.11*cc)),5.);
   ink+=vec3(.09,.26,.216)*(.41*aa+.27*bb+.27*caustics+.099*cc)*(.65+.5*light);
   ink+=vec3(.65,.79,.65)*pow(max(0.,1.-pocket),7.)*.33;
   vec2 n=slope*1.47+vec2(.12*aa,.14*bb);
   vec3 N=normalize(vec3(n,1.0));vec3 L=normalize(vec3(.5,-.65,1.));float shine=max(0.,dot(N,L));
   float glint=pow(shine,21.)+pow(shine,70.);
   ink*=clamp(1.+elevation*.3+.29*dot(n,vec2(-.2,-.77)),.49,1.51);
   ink+=glint*vec3(.94,.97,.79)*.88+vec3(.22,.65,.61)*shimmer*.42;
   ink+=vec3(.24,.52,.44)*pow(clamp(length(slope)*.86,0.,1.),4.);
   float edge=smoothstep(.33,.77,length((p-.5)*vec2(.9,1.1)));
   ink=mix(ink,vec3(.003,.052,.08),edge*.73);
   gl_FragColor=vec4(ink,1.);
 }`,
        ),
      );
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      let pos = gl.getAttribLocation(program, 'v');
      gl.enableVertexAttribArray(pos);
      gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
      const slots = gl.getUniformLocation(program, 'waves[0]'),
        count = gl.getUniformLocation(program, 'number'),
        phase = gl.getUniformLocation(program, 'anim'),
        data = new Float32Array(8);
      const size = gl.getUniformLocation(program, 'size'),
        metric = gl.getUniformLocation(program, 'metric');
      draw = (waves, t, w, h) => {
        gl.viewport(0, 0, off.width, off.height);
        gl.uniform2f(size, off.width, off.height);
        gl.uniform2f(metric, w, h);
        if (gl.isContextLost()) return false;
        let j = 0;
        for (let [x, y, r, a] of waves) {
          data[j++] = x;
          data[j++] = y;
          data[j++] = r;
          data[j++] = a;
        }
        gl.uniform1f(phase, t);
        gl.uniform1i(count, waves.length);
        gl.uniform4fv(slots, data);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        return true;
      };
    } catch (err) {
      draw = null;
    }
    return draw;
  }
const pool = document.querySelector('#pool');
const light = document.querySelector('#light');
const c = light.getContext('2d');
const water = waterSurface(pool);
const field = document.querySelector('#playfield');
const speed = document.querySelector('#speed');
const info = document.querySelector('#readout');
const mute = document.querySelector('#mute');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const tau = 2 * Math.PI;
let width, height, radius, middle, frame, waiting, finish, secondTap, audio, master;
let muted = false;

function drop(x, third = false) {
  if (muted) return;
  try {
    if (!audio) {
      audio = new AudioContext();
      master = audio.createGain();
      master.connect(audio.destination);
    }
    if (audio.state !== 'running') audio.resume().catch(()=>{info.textContent=info.dataset.silent;});
    const t = audio.currentTime;
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    const pitch = third ? 940 : 360 + 440*x/width;
    oscillator.frequency.setValueAtTime(pitch * .58,t);
    oscillator.frequency.exponentialRampToValueAtTime(pitch,t+.034);
    envelope.gain.setValueAtTime(0,t);
    envelope.gain.linearRampToValueAtTime(.11,t+.008);
    envelope.gain.exponentialRampToValueAtTime(.0001,t+(third ? 1.5 : .72));
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(t);
    oscillator.stop(t+1.6);
  } catch { info.textContent = info.dataset.silent; }
}

function disc(x,y,r,color) {
  c.beginPath();
  c.arc(x,y,r,0,tau);
  c.fillStyle=color;
  c.fill();
}
function glint([x,y], size) {
  c.save();
  c.globalCompositeOperation='lighter';
  const gradient=c.createRadialGradient(x,y,0,x,y,size);
  gradient.addColorStop(0,'#ffdaa1eb');
  gradient.addColorStop(.15,'#ffa2458a');
  gradient.addColorStop(1,'#ff691500');
  disc(x,y,size,gradient);
  for(let i=0;i<105;i++) {
    const angle=i*2.4, r=size*(i/105)**1.57;
    disc(x+Math.cos(angle)*r*.53,y+Math.sin(angle)*r,.4+((i*7)%11)*.08,'#ffc057bd');
  }
  c.restore();
}
function draw(points, front, alpha, sparkle, seconds=0) {
  c.clearRect(0,0,width,height);
  // Normalize distances so that the small display has as many ripples as the desktop.
  const s=158/radius;
  const waves=points.map(([x,y])=>[x*s,y*s,front*s,alpha]);
  const rendered=water?.(waves,seconds,width*s,height*s);
  pool.hidden=!rendered;
  for(let i=0;i<Math.min(width*.62,900);i++) {
    const x=width*((i*.618034)%1), y=height*(Math.abs(Math.sin(i*37.7)*11)%1);
    disc(x,y,.35+(i%9)*.08,i%9===0?'#ffe3ac98':'#caffff55');
  }
  for(const [x,y] of points){
    if(!rendered){
      for(let i=0;i<7;i++){
        const r=front-i*radius*.145;
        if(r<=0)break;
        c.beginPath();c.arc(x,y,r,0,tau);
        c.lineWidth=2.5;
        c.strokeStyle=`rgba(165,255,241,${alpha*(.68-i*.08)})`;
        c.stroke();
      }
    }
    disc(x,y,12,'#bfffff31');disc(x,y,4,'#ccfff8');
  }
  if(sparkle) glint(sparkle,Math.min(radius*.5,100));
}
function positions(){
  return [[width/2-radius*.76,middle+radius*.1],[width/2+radius*.76,middle-radius*.1]];
}
function reset(){
  cancelAnimationFrame(frame);
  clearTimeout(finish);
  clearTimeout(secondTap);
  info.textContent=info.dataset.start;
  waiting=null;
  draw(positions(),radius,1,[width/2,middle]);
}
function resize(){
  const scale=Math.min(devicePixelRatio,2,2400/light.clientWidth);
  width=light.clientWidth;
  height=light.clientHeight;
  light.width=width*scale; light.height=height*scale;
  c.setTransform(scale,0,0,scale,0,0);
  pool.width=Math.round(Math.min(1600,width*scale));
  pool.height=Math.round(pool.width*height/width);
  const intro=document.querySelector('.intro');
  const top=intro.offsetTop+intro.offsetHeight;
  const space=info.offsetTop+info.parentElement.offsetTop-top;
  middle=top+space/2;
  radius=Math.max(60,Math.min(space*.407,width*.23));
  reset();
}
function tap(point, first) {
  cancelAnimationFrame(frame);
  clearTimeout(finish);
  clearTimeout(secondTap);
  const points=first?[first,point]:[point];
  const distance=first?Math.hypot(point[0]-first[0],point[1]-first[1]):0;
  const hitTime=first?Math.max(75,Math.min(2200,300*distance/radius/speed.value)):Infinity;
  const duration=first?hitTime+570:450;
  waiting=first?null:point;
  info.textContent=first?info.dataset.pair:info.dataset.next;
  drop(point[0]);

  const start=performance.now();
  let hit=null;
  function tick(now) {
    const elapsed=Math.max(0,now-start);
    if(elapsed>=hitTime && !hit) {
      hit=[(first[0]+point[0])/2,(first[1]+point[1])/2];
      info.textContent=info.dataset.meet+'  +'+Math.round(hitTime)+' ms';
      drop(hit[0],true);
    }
    // Use the same travel time for the front and the audible collision.
    const front=first
      ? Math.min(1,elapsed/hitTime)*distance/2 + Math.max(0,elapsed-hitTime)*radius*.00065
      : Math.min(1,elapsed/duration)*radius;
    if (!reduced.matches) {
      draw(points,front,Math.max(.35,1-elapsed/duration*.53),hit,elapsed/1000);
      if(elapsed<duration)frame=requestAnimationFrame(tick);
    } else if(hit)draw(points,distance/2,1,hit);
    else if(first)frame=requestAnimationFrame(tick);
  }
  if(reduced.matches)draw(points,radius*.45,1,null);
  frame=requestAnimationFrame(tick);
  finish=setTimeout(reset,first?hitTime+3100:9000);
}
field.addEventListener('click',event=>{
  const bounds=light.getBoundingClientRect();
  const point=event.detail?[event.clientX-bounds.left,event.clientY-bounds.top]:positions()[waiting?1:0];
  tap(point, waiting);
});
document.querySelector('#pair').addEventListener('click',()=>{
  const [left,right]=positions();
  tap(left);
  secondTap=setTimeout(()=>tap(right,left),175);
});
mute.addEventListener('click',()=>{
  muted=!muted;
  mute.setAttribute('aria-pressed',muted);
  if(master)master.gain.setTargetAtTime(muted?0:1,audio.currentTime,.008);
});
speed.addEventListener('input',()=>{document.querySelector('output').value=Number(speed.value).toFixed(1)+'×';});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){reset();audio?.suspend();}
});
new ResizeObserver(resize).observe(field);
resize();
