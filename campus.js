'use strict';
const $=id=>document.getElementById(id), view=$('view'), gl=view.getContext('webgl2',{antialias:true});
if(!gl){$('start').textContent='WebGL 2 required • Enable hardware acceleration';throw Error('WebGL2 unavailable')}
const program=gl.createProgram();
function shader(type,src){
 const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
 gl.attachShader(program,s);
}
shader(gl.VERTEX_SHADER,`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 rgb;
layout(location=2) in vec2 uv;
uniform vec3 eye;
uniform vec4 look;
uniform vec2 lens;
out vec3 color, world;
out vec2 tex;
void main(){
 vec3 d=pos-eye;
 float f=dot(d.xz,vec2(look.x,-look.y));
 float z=f*look.w+d.y*look.z;
 gl_Position=vec4(dot(d.xz,look.yx)*lens.x,(d.y*look.w-f*look.z)*lens.y,z*1.0003-.1,z);
 color=rgb; tex=uv; world=d;
}`);
shader(gl.FRAGMENT_SHADER,`
precision highp float;
in vec3 color,world;
in vec2 tex;
uniform sampler2D surface;
out vec4 result;
void main(){
 vec4 p=texture(surface,tex);
 if(p.a<.31)discard;
 vec3 dir=normalize(world);
 vec3 sky=mix(vec3(.91,.95,.98),vec3(.19,.55,.91),smoothstep(-.06,.72,dir.y));
 if(color.r<0.){
   vec2 v=dir.xz/max(.02,dir.y)*.055;
   float clouds=texture(surface,v).r*.72+texture(surface,v*3.).r*.28;
   sky=mix(sky,vec3(1.),smoothstep(.53,.77,clouds)*.72*smoothstep(.03,.23,dir.y));
   result=vec4(sky,1.);
 }else{
   result=vec4(mix(color*p.rgb,sky,1.-exp(-.000017*dot(world,world))),p.a);
 }
}`);
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(program);gl.enable(gl.DEPTH_TEST);
const uniform=n=>gl.getUniformLocation(program,n),eye=uniform('eye'),look=uniform('look'),lens=uniform('lens');
let seed=847;
const rnd=()=> (seed=seed*16807%2147483647)/2147483647;
const batches=[],white='#ffffff',navy='#10264b',gold='#ffcd54',trim='#dadbd2';
function material(w,h,paint){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 paint(c.getContext('2d'),w,h);
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
 const m={t,data:[]};batches.push(m);return m;
}
function fill(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
const plain=material(1,1,c=>fill(c,white,0,0,1,1));
const noise=material(64,64,c=>{for(let i=0;i<4096;i++)fill(c,'hsl(0 0% '+rnd()*100+'%)',i%64,i>>6,1,1)});
function grain(c,n,w,h){for(let i=0;i<n;i++)fill(c,rnd()<.5?'#fff2':'#0002',rnd()*w,rnd()*h,2,2)}
const brick=material(512,512,(c,w,h)=>{
 fill(c,'#b59883',0,0,w,h);
 for(let j=0;j<32;j++)for(let i=-1;i<13;i++)fill(c,'hsl('+(10+rnd()*9)+' 38% '+(39+rnd()*14)+'%)',(i+j%2*.5)*w/12,j*16,41,14.5);
 grain(c,44000,w,h);
});
const grit=material(256,256,(c,w,h)=>{fill(c,'#eeeeee',0,0,w,h);grain(c,29000,w,h)});
const glass=material(128,128,(c,w,h)=>{
 const g=c.createLinearGradient(0,0,0,h);['#3d5967','#8199a4','#425965','#263947'].forEach((v,i)=>g.addColorStop(i/3,v));fill(c,g,0,0,w,h);fill(c,'#11253277',0,0,w,10);
});
function quad(a,b,c,d,col,m=plain,u=1,v=1,k=1){
 const n=parseInt(col.slice(1),16), rgb=col==='sky'?[-1,0,0]:[n>>16,n>>8&255,n&255].map(x=>x*k/255);
 for(const [p,x,y] of [[a,0,0],[b,u,0],[c,u,v],[a,0,0],[c,u,v],[d,0,v]])m.data.push(...p,...rgb,x,y);
}
function flat(x,y,z,w,d,col,m=plain,u=1,v=1){
 const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2;
 quad([l,y,a],[r,y,a],[r,y,b],[l,y,b],col,m,u,v);
}
function face(x,y,z,w,h,col,m=plain,u=1,v=1,k=1){
 quad([x-w/2,y+h,z],[x+w/2,y+h,z],[x+w/2,y,z],[x-w/2,y,z],col,m,u,v,k);
}
const walls=[];
function box(x,y,z,w,h,d,col,m=plain,solid=false){
 const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2,t=y+h,s=m===brick?2.6:m===grit?3:0;
 if(solid)walls.push([l-.32,r+.32,a-.32,b+.32]);
 face(x,y,b,w,h,col,m,s?w/s:1,s?h/s:1);
 face(x,y,a,w,h,col,m,s?w/s:1,s?h/s:1,.76);
 for(const X of [l,r])quad([X,t,a],[X,t,b],[X,y,b],[X,y,a],col,m,s?d/s:1,s?h/s:1,X===l?.89:.68);
 flat(x,t,z,w,d,col,m,s?w/s:1,s?d/s:1);
 if(y>0)flat(x,y,z,w,d,'#55535a');
}
box(0,-140,0,360,285,360,'sky',noise);
flat(0,-.04,0,350,350,'#83a653',grit,90,90);
function paving(x,z,w,d,col='#ded4c2',y=0){flat(x,y,z,w,d,col,grit,w/3,d/3)}
function label(str,w,h,color,bg,font='900 100px Arial',outline=''){
 return material(w,h,c=>{
 if(bg)fill(c,bg,0,0,w,h);
 c.font=font;c.textAlign='center';c.textBaseline='middle';
 c.scale(.97*w/c.measureText(str).width,h/110);
 if(outline){c.lineJoin="round";c.strokeStyle=outline;c.lineWidth=9;c.strokeText(str,w/2/(.97*w/c.measureText(str).width),57)}
 c.fillStyle=color;c.fillText(str,c.measureText(str).width/.97/2,57);
 });
}
function sign(str,x,y,z,w,h,color,bg,font){
 const m=label(str,1024,128,color,bg,font);
 if(!bg)face(x+.035,y-.045,z-.012,w,h,'#342424',m);
 face(x,y,z,w,h,white,m);
}
// School wings and recessed entries
function wing(x,z,w,d,h){
 box(x,0,z-d/2,w,h,d,white,brick,true);
 box(x,h,z-d/2,w+.23,.19,d+.22,'#abb5ba');
 box(x,h+.17,z-d/2,w+.3,.065,d+.3,trim);
 box(x,0,z+.02,w,.18,.11,'#736861');
 paving(x,z+.42,w,.85,'#978a7c',.012);
}
function windows(x,y,z,n){
 box(x,y-.07,z+.07,n*1.45+.17,1.89,.14,trim);
 for(let i=0;i<n;i++){
 const a=x+(i-(n-1)/2)*1.45;
 face(a,y,z+.15,1.38,1.74,white,glass);
 box(a,y+.52,z+.16,1.41,.048,.05,trim);
 face(a,y+1.38,z+.16,1.38,.36,'#adb3ab');
 }
 box(x,y-.09,z+.14,n*1.45+.3,.11,.24,trim);
}
function doors(x,z,n){
 box(x,0,z+.09,n*1.08+.16,3.18,.2,'#adb5b5');
 for(let i=0;i<n;i++){
 const a=x+(i-(n-1)/2)*1.08;
 box(a,0,z+.21,1.02,2.34,.08,'#17446c');
 face(a,2.39,z+.22,1.02,.71,'#8e989b',glass);
 face(a,1,z+.26,.76,1.16,trim);face(a,1.05,z+.27,.67,1.06,'#97a6ab',glass);
 box(a+.33,.75,z+.3,.05,.42,.09,trim);box(a,.05,z+.26,.99,.16,.03,'#78888c');
 }
}
wing(-12,0,17,21,7.7);wing(0,-4,7,17,5.3);wing(19,-1.8,31,19.2,7.1);
wing(-31,-2,21,19,6.9);wing(0,-21,77,18,5.6);
for(const x of [-37,-30,-23.9,8,15,22,29])for(const y of [1,4.27])windows(x,y,x<0?-2:-1.8,4);
for(let x=-36;x<37;x+=6)for(let i=0;i<3;i++)face(x+i*1.4,1.3,-39.02,1.28,1.9,white,glass);
for(const x of [-41.52,34.52])for(let j=0;j<12;j++)for(let y of [1,4.2]){
 const z=-3-j*1.43;quad([x,y+1.7,z],[x,y+1.7,z-1.32],[x,y,z-1.32],[x,y,z],white,glass)
}
box(-12.5,0,.09,.19,7.73,.21,'#554b48');
sign('MARLBORO',-9.15,5.65,.105,5.8,.95,'#101c30',null,'bold 100px Georgia');
sign('HIGH SCHOOL',-8.63,4.62,.105,6.84,.95,'#101c30',null,'bold 100px Georgia');
sign('FREEHOLD  REGIONAL  HIGH  SCHOOL  DISTRICT',-8.1,4.06,.105,7.65,.43,gold);
doors(.2,-4,5);
box(0,3.2,-1.93,7.4,.4,4.84,'#43505a');box(0,3.57,-1.93,7.58,.12,5,trim);
paving(0,-1.6,7,4.7,'#948c85',.016);
for(const x of [-3.79,4.08]){
 box(x,3.68,x<0?.2:-1.61,.16,.52,.34,navy);
 box(x,4,x<0?.36:-1.45,.29,.32,.28,'#fff7d9');
}
const M=label('M',512,512,navy,null,'1000 100px Georgia',gold);
for(const x of [4.13,11.5,18.5,25.5]){
 box(x,.15,-1.62,.55,6.85,.4,white,brick);
}
for(let i=0;i<2;i++){
 const x=-3.2+i*.43;
 box(x,0,1,.4,.88,.68,'#145990',plain,true);box(x,.86,1,.44,.1,.73,'#3476a1');
}
box(13,0,2,.11,11,.11,trim,plain,true);box(13,0,2,.45,.38,.45,'#98999a');
face(14.25,9.15,2,2.5,1.45,navy);face(14.2,9.31,2.02,1.2,1.13,white,M);
// Athletic entrance
wing(49,-6,29,18,5.2);wing(57,-1,13,5,4.56);
windows(40,1,-6,5);windows(54,1,-1,3);windows(60,1,-1,3);
doors(47,-6,4);
box(47,3.19,-4.98,7,.54,2.5,'#403738');
sign('MUSTANGS   MAIN ATHLETIC ENTRANCE',47,3.22,-3.7,6.84,.45,gold);
for(const x of [43.8,50.2])box(x,0,-4.4,.54,3.2,1.2,white,brick,true);
paving(9,3,116,14);paving(0,10,19,9);
paving(0,17,168,14,'#666d73',-.016);
paving(0,35,150,22,'#747a80',-.016);
for(let x=-75;x<=75;x+=3)flat(x,0,30,.09,6,'#fff0b3');
for(let x=-78;x<79;x+=6)flat(x,-.004,17,3,.105,'#ffce52');
for(let x=-47;x<66;x+=2.5)flat(x,.006,6,.017,7.96,'#9b9793');
for(let z=3;z<10;z+=2.4)flat(9,.008,z,116,.016,'#9b9793');
for(let x of [-27,33])box(x,0,9.92,46,.1,.18,'#f6cb60');
for(let i=-4;i<=4;i++)flat(i*1.01,.01,19,.58,9,'#efe9da');
paving(47,3.5,6,4,'#604735',.02);
box(47,0,5,1.9,.22,.79,trim,plain,true);box(47,.21,5,1.66,1.52,.51,'#c7c6bf');
face(47,.26,5.27,1.55,1.47,white,M);
// Layered foliage and ground shade
const shade=material(128,128,c=>{const g=c.createRadialGradient(64,64,1,64,64,64);g.addColorStop(0,'#172017bb');g.addColorStop(1,'#17201700');fill(c,g,0,0,128,128)});
function shadow(x,z,w,d){flat(x,.037,z,w,d,white,shade)}
function foliage(hue){
 return material(512,512,c=>{
 for(let i=0;i<12500;i++){
 let a=rnd()*6.283,r=Math.sqrt(rnd())*226*(1+.05*Math.sin(11*a)),x=256+r*Math.cos(a),y=254+r*Math.sin(a);
 c.fillStyle='hsl('+(hue+rnd()*21)+' 52% '+(45-y*.052-x*.022+rnd()*17+6*Math.sin(x*.05+y*.03))+'%)';
 c.beginPath();c.arc(x,y,3+rnd()*11,0,6.29);c.fill();
 }
 });
}
const greens=[foliage(74),foliage(92),foliage(65)];
function bush(x,y,z,w,h,m){
 face(x,y,z,w,h,white,m);
 quad([x,y+h,z-w/2],[x,y+h,z+w/2],[x,y,z+w/2],[x,y,z-w/2],white,m);
}
function tree(x,z,h){
 box(x,0,z,.05*h,h*.68,.05*h,'#644737',grit,true);shadow(x+1,z-1,h*1.2,h*.73);
 for(let i=0;i<7;i++)bush(x+Math.sin(i)*h*.21,h*(.36+rnd()*.24),z+Math.cos(i)*h*.2,h*.57,h*.53,greens[i%2]);
}
for(const [x,z,w] of [[-12,1.5,16],[15,.3,20],[30,.4,7],[40,-3,6],[57,1,11],[47,3,5]]){
 paving(x,z,w,3,'#533e30',.024);
 for(let i=0;i<w*2;i++){
 const a=x-w/2+.33+i*.48,b=z+rnd()*2-1;
 shadow(a,b,2,1.6);bush(a,-.12,b,1.6,.84+rnd()*(b<z?1.24:.42),greens[i%3]);
 }
}
for(const [x,z] of [[-18,2],[10,1],[25,3],[56,3],[-30,3],[-16,25],[23,25],[-47,6],[68,5]])tree(x,z,9+rnd()*4);
for(let i=-95;i<99;i+=5)for(const [x,z] of [[i,-140],[i,56],[-102,i],[101,i]])bush(x,-1,z,14,9+rnd()*10,greens[Math.floor(rnd()*3)]);
// Stadium surface drawn in yards, 120 by 53 1/3
const field=material(3072,1366,(c,w,h)=>{
 c.scale(w/120,h/(160/3));const H=160/3;
 fill(c,navy,0,0,120,H);
 for(let x=10;x<110;x+=5)fill(c,x%10?'#387d44':'#33743d',x,0,5,H);
 for(let x=10;x<=110;x++){
 if(x%5===0)fill(c,white,x-.065,0,.13,H);
 for(let y of [1,17.7,H-18.4,H-1.7])fill(c,white,x-.045,y,.09,.7);
 if(x%10===0&&x>10&&x<110){
 c.font='bold 2.8px Arial';c.fillStyle=white;c.textAlign='center';
 for(let s of [-1,1]){c.save();c.translate(x,H/2+s*17);c.scale(s,s);c.fillText(50-Math.abs(x-60),0,1);c.restore()}
 }
 }
 c.lineWidth=.32;c.strokeStyle=white;c.strokeRect(0,0,120,H);
 for(let s of [-1,1]){
 c.save();c.translate(60+s*55,H/2);c.rotate(s*Math.PI/2);c.fillStyle=gold;c.font='900 7px Arial';c.fillText(s<0?'MARLBORO':'MUSTANGS',0,2.5);c.restore()
 }
 c.font='bold 16px Georgia';c.lineJoin="round";c.lineWidth=1.3;c.strokeText('M',60,32);c.lineWidth=.72;c.strokeStyle=gold;c.strokeText('M',60,32);c.fillStyle=navy;c.fillText('M',60,32);
});
flat(0,.01,-91,109.73,48.77,white,field);
function track(inner,outer,y,color){
 function point(i,r){let a=i*Math.PI/60;return [(i<=60?52:-52)+Math.sin(a)*r,y,-91+Math.cos(a)*r]}
 for(const sign of [-1,1])flat(0,y,-91+sign*(outer+inner)/2,104,outer-inner,color);
 for(let i=0;i<120;i++){
 const j=i+1;
 const p=(n,r)=>{let v=point(n,r);if(i===60&&n===60)v[0]=-52;return v};quad(p(i,outer),p(j,outer),p(j,inner),p(i,inner),color);
 }
}
track(29,38,-.01,'#42434a');
for(let i=0;i<=8;i++)track(29+i*1.125,29.046+i*1.125,0,'#e8e6d9');
for(const s of [-1,1]){
 const x=s*54.86;
 box(x,0,-91,.15,3,.15,gold,plain,true);box(x,3,-91,.12,.13,7.2,gold);
 for(const z of [-94.55,-87.45])box(x,3,z,.12,6,.12,gold);
 for(let i=0;i<9;i++){
 box(0,0,-91+s*(39+i*.79),34,.42+i*.43,.79,i%2?'#94a8bf':'#526f99',plain,true);
 }
 for(const a of [-44,44]){
 const z=-91+s*40;
 box(a,0,z,.23,16,.23,'#9da3a8',plain,true);
 box(a,15,z,4,1.6,.28,navy);
 for(let j=-2;j<=2;j++)for(let y of [15.13,15.87])box(a+.76*j,y,z,.58,.58,.4,trim);
 }
}
box(67,2,-91,10,4,.5,navy);sign('MUSTANGS',67,4.5,-90.7,8,1.1,gold);
for(let x of [64,70])box(x,0,-91,.22,2,.22,'#545457',plain,true);
// Upload static geometry once per material
for(const b of batches){
 b.vao=gl.createVertexArray();gl.bindVertexArray(b.vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(b.data),gl.STATIC_DRAW);
 b.count=b.data.length/8;b.data=null;
 for(let i=0;i<3;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===2?2:3,gl.FLOAT,false,32,i*12)}
}
const drawOrder=[...batches.filter(b=>b!==shade),shade];
const stops=[['Main entrance',-2,15,-.19,.109],['Athletic entrance',46,10,.08,.06],['Football field',0,-61,0,-.09],['Stadium overview',0,-42,0,-.79]];
let X,Z,yaw,pitch,altitude,keys={},joyX=0,joyY=0,running=false,phase=0;
function jump(i){
 [,X,Z,yaw,pitch]=stops[i];altitude=i===3?54:1.68;$('menu').hidden=true;
}
jump(0);
stops.forEach(([name],i)=>{
 const b=document.createElement('button');b.textContent=(i+1)+'   '+name;b.onclick=()=>{jump(i);b.blur()};$('menu').append(b);
});
$('toggle').onclick=()=>{$('menu').hidden=!$('menu').hidden};
const locked=()=>document.pointerLockElement===view;
function capture(){
 $('menu').hidden=true;
 try{view.requestPointerLock()?.catch(()=>{$('start').textContent='Drag to look • WASD to walk'})}catch{}
}
$('start').onclick=capture;
document.onpointerlockchange=()=>{document.body.classList.toggle('walking',locked());if(!locked())keys={}};
function rotate(dx,dy){yaw+=dx*.003;pitch=Math.max(-1.45,Math.min(1.45,pitch-dy*.003))}
document.onmousemove=e=>{if(locked())rotate(e.movementX,e.movementY)};
let drag=null,px,py;
view.onpointerdown=e=>{if(locked())return;view.setPointerCapture(e.pointerId);drag=e.pointerId;px=e.clientX;py=e.clientY};
view.onpointermove=e=>{if(!locked()&&drag===e.pointerId){rotate(e.clientX-px,e.clientY-py);px=e.clientX;py=e.clientY}};
view.onpointerup=e=>{drag=null;if(innerWidth>650&&!locked()&&e.pointerType==='mouse')capture()};
view.onpointercancel=()=>drag=null;
const pad=$('pad');
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)};
pad.onpointermove=e=>{
 if(!pad.hasPointerCapture(e.pointerId))return;
 const r=pad.getBoundingClientRect(),x=e.clientX-r.left-56,y=e.clientY-r.top-56,d=Math.max(36,Math.hypot(x,y));
 joyX=x/d;joyY=-y/d;$('stick').style.transform='translate('+joyX*34+'px,'+(-joyY*34)+'px)';
};
pad.onlostpointercapture=()=>{joyX=joyY=0;$('stick').style.transform=''};
$('run').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);running=true};
$('run').onlostpointercapture=()=>running=false;
window.onkeydown=e=>{keys[e.code]=true;if(/^[1-4]$/.test(e.key))jump(+e.key-1)};
window.onkeyup=e=>keys[e.code]=false;
window.onblur=()=>{keys={};joyX=joyY=0;running=false};
function free(x,z){return Math.abs(x)<96&&z>-137&&z<51&&!walls.some(([l,r,a,b])=>x>l&&x<r&&z>a&&z<b)}
let last=performance.now();
function frame(now){
 const dt=Math.min(.05,(now-last)*.001);last=now;
 const key=k=>keys[k]?1:0;
 yaw+=(key('ArrowRight')-key('ArrowLeft'))*dt*2;
 const f=key('KeyW')-key('KeyS')+key('ArrowUp')-key('ArrowDown')+joyY,r=key('KeyD')-key('KeyA')+joyX;
 const sn=Math.sin(yaw),cs=Math.cos(yaw),speed=(running||keys.ShiftLeft||keys.ShiftRight?8:3.65)*dt/Math.max(1,Math.hypot(f,r));
 if(f||r){
 if(altitude>2)jump(2);
 else{
 const x=X+(sn*f+cs*r)*speed,z=Z+(-cs*f+sn*r)*speed;
 if(free(x,Z))X=x;if(free(X,z))Z=z;phase+=speed*2.7;
 }
 }
 const name=altitude>2?'Stadium overview':Z<-50?'Football field':X>35&&Z>-10?'Athletic entrance':Z>22?'Parking lot':Z>=-4&&Math.abs(X)<20?'Main entrance':'Campus walk';
 if($('place').textContent!==name)$('place').textContent=name;
 const ratio=Math.min(1.5,devicePixelRatio),w=Math.round(view.clientWidth*ratio),h=Math.round(view.clientHeight*ratio);
 if(view.width!==w||view.height!==h){view.width=w;view.height=h;gl.viewport(0,0,w,h)}
 gl.uniform3f(eye,X,altitude+.026*Math.sin(phase),Z);
 gl.uniform4f(look,sn,cs,Math.sin(pitch),Math.cos(pitch));gl.uniform2f(lens,1.48*h/w,1.48);
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 for(const b of drawOrder){if(b===shade){gl.enable(gl.BLEND);gl.depthMask(false)}gl.bindTexture(gl.TEXTURE_2D,b.t);gl.bindVertexArray(b.vao);gl.drawArrays(gl.TRIANGLES,0,b.count)}gl.depthMask(true);gl.disable(gl.BLEND);
 requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
