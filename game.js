
/* Small isolated mask layers replace unsupported native path clipping. */
const maskContexts=new WeakMap(),maskPools=new Map();
function maskContext(raw){
 if(!raw||maskContexts.has(raw))return maskContexts.get(raw)||raw;
 const identity=()=>[1,0,0,1,0,0];
 const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 const attrs=['fillStyle','strokeStyle','globalAlpha','globalCompositeOperation','lineWidth','lineCap','lineJoin','miterLimit','font','textAlign','textBaseline','imageSmoothingEnabled','imageSmoothingQuality','shadowColor','shadowBlur','shadowOffsetX','shadowOffsetY','direction','filter'];
 const pathMethods=new Set(['moveTo','lineTo','rect','roundRect','arc','arcTo','ellipse','quadraticCurveTo','bezierCurveTo','closePath']);
 let ctx=raw,matrix=identity(),path=[],frames=[],masks=[];const methodCache=new Map();
 function getLayer(w,h){const key=w+'x'+h;let pool=maskPools.get(key);if(!pool)maskPools.set(key,pool=[]);let can=pool.pop()||document.createElement('canvas');if(can.width!==w)can.width=w;if(can.height!==h)can.height=h;const g=can.getContext('2d');g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.shadowColor='transparent';g.shadowBlur=0;g.clearRect(0,0,w,h);g.beginPath();return can}
 function releaseLayer(can){const key=can.width+'x'+can.height;if(!maskPools.has(key))maskPools.set(key,[]);const p=maskPools.get(key);if(p.length<2)p.push(can);else releaseCanvas(can)}
 function copyState(src,dst){for(const k of attrs){try{if(src[k]!==undefined)dst[k]=src[k]}catch{}}try{if(src.getLineDash&&dst.setLineDash)dst.setLineDash(src.getLineDash())}catch{}}
 function buildPath(dst,commands){dst.beginPath();for(const [name,args,m] of commands){dst.setTransform(...m);dst[name](...args)}}
 function masked(){
  if(!frames.length)throw Error('unbalanced mask scope');
  const w=raw.canvas.width,h=raw.canvas.height,canvas=getLayer(w,h),layer=canvas.getContext('2d'),mask=getLayer(w,h),mc=mask.getContext('2d');
  buildPath(mc,path);mc.setTransform(1,0,0,1,0,0);mc.fillStyle='#fff';mc.fill();
  copyState(ctx,layer);layer.setTransform(...matrix);buildPath(layer,path);layer.setTransform(...matrix);
  masks.push({parent:ctx,canvas,mask,depth:frames.length});ctx=layer;
 }
 function flush(){
  const m=masks.pop();ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='destination-in';ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.drawImage(m.mask,0,0);ctx.restore();
  ctx=m.parent;ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.drawImage(m.canvas,0,0);ctx.restore();releaseLayer(m.canvas);releaseLayer(m.mask);
 }
 const proxy=new Proxy(raw,{get(_,name){
  if(name==='maskedPath')return masked;
  if(name==='save')return ()=>{frames.push(matrix.slice());ctx.save()};
  if(name==='restore')return ()=>{if(masks.length&&masks[masks.length-1].depth===frames.length)flush();ctx.restore();if(frames.length)matrix=frames.pop()};
  if(name==='beginPath')return ()=>{path=[];ctx.beginPath()};
  if(pathMethods.has(name))return (...args)=>{path.push([name,args,matrix.slice()]);return ctx[name](...args)};
  if(name==='setTransform')return (...args)=>{const a=args.length===1?args[0]:null;matrix=a?[a.a,a.b,a.c,a.d,a.e,a.f]:args.slice(0,6);return ctx.setTransform(...args)};
  if(name==='resetTransform')return ()=>{matrix=identity();return ctx.setTransform(...matrix)};
  if(name==='transform')return (...args)=>{matrix=mul(matrix,args);return ctx.transform(...args)};
  if(name==='translate')return (a,b)=>{matrix=mul(matrix,[1,0,0,1,a,b]);ctx.translate(a,b)};
  if(name==='scale')return (a,b)=>{matrix=mul(matrix,[a,0,0,b,0,0]);ctx.scale(a,b)};
  if(name==='rotate')return a=>{const c=Math.cos(a),s=Math.sin(a);matrix=mul(matrix,[c,s,-s,c,0,0]);ctx.rotate(a)};
  const value=ctx[name];if(typeof value!=='function')return value;let fn=methodCache.get(name);if(!fn){fn=(...args)=>ctx[name](...args);methodCache.set(name,fn)}return fn
 },set(_,name,val){ctx[name]=val;return true}});
 maskContexts.set(raw,proxy);maskContexts.set(proxy,proxy);return proxy
}

// World coordinates and surface materials
const $=s=>document.getElementById(s),cv=$('scene'),W=640,H=360;
let c=maskContext(cv.getContext('2d',{alpha:false})),t=0,cam=0,dir=1,room='street',x=232;
const indoors=()=>false, dark='#0a1526',gold='#ffcf8b',ink='#100f20',wine='#331c27';
const box=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h))};
const rnd=i=>{let v=Math.sin(i*732.41+432.1)*3567;return v-Math.floor(v)};
function poly(a,col){c.fillStyle=col;c.beginPath();for(let j=0;j<a.length;j+=2)c.lineTo(a[j],a[j+1]);c.closePath();c.fill()}
function txt(s,x,y,size=9,col='#e5eff0',family='serif',weight='bold'){c.font=weight+' '+size+'px '+family;c.textAlign='center';c.fillStyle=col;c.fillText(s,Math.round(x),y)}
function wash(x,y,w,h,...cols){let g=c.createLinearGradient(x,y,x,y+h);cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),col));box(x,y,w,h,g)}
const hostFast=typeof dy!=='undefined',glowTiles=new Map(),renderTiles=new Map();
function releaseCanvas(b){if(!b)return;try{b.width=1;b.height=1}catch{}}
function dropFirst(map,unwrap=v=>v){const key=map.keys().next().value;releaseCanvas(unwrap(map.get(key)));map.delete(key)}
function glow(x,y,r,col){if(hostFast&&Number.isInteger(r)&&r>0&&r<=96&&typeof col==='string'&&col[0]==='#'){const key=r+'|'+col;let b=glowTiles.get(key);if(!b){b=document.createElement('canvas');b.width=b.height=r*2;const g=b.getContext('2d');const f=g.createRadialGradient(r,r,0,r,r,r);f.addColorStop(0,col);f.addColorStop(1,'transparent');g.fillStyle=f;g.fillRect(0,0,r*2,r*2);if(glowTiles.size>=24)dropFirst(glowTiles);glowTiles.set(key,b)}c.drawImage(b,Math.floor(x-r),Math.floor(y-r));return}let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'transparent');box(x-r,y-r,2*r,2*r,g)}
function renderTile(id,stamp,w,h,paint,ox=0,oy=0){let entry=renderTiles.get(id);if(!entry){const b=document.createElement('canvas');b.width=w;b.height=h;entry={b,g:maskContext(b.getContext('2d')),stamp:null};renderTiles.set(id,entry)}if(entry.stamp!==stamp){const out=c;c=entry.g;c.save();try{c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';c.clearRect(0,0,w,h);c.translate(-ox,-oy);paint();entry.stamp=stamp}finally{c.restore();c=out}}c.drawImage(entry.b,ox,oy)}
function disc(x,y,r,col){for(let k=-r;k<=r;k++){const a=Math.round(Math.sqrt(r*r-k*k));box(x-a,y+k,a*2+1,1,col)}}
function rim(x,y,r,col,w=1){for(let i=0;i<r*8;i++){let a=i*Math.PI*.25/r;box(Math.round(x+Math.cos(a)*r),Math.round(y+Math.sin(a)*r),w,w,col)}}
function line(x,y,b,v,col,w=1){let n=Math.max(Math.abs(b-x),Math.abs(v-y),1);for(let i=0;i<=n;i++)box(Math.round(x+(b-x)*i/n),Math.round(y+(v-y)*i/n),w,w,col)}
function chain(x,y,x2,y2,dip,col){for(let i=0;i<x2-x;i++){let k=i/(x2-x);box(x+i,y*(1-k)+y2*k+dip*k*(1-k)*4,1,1,col)}}
function surround(x,y,w,h,col,s=1){box(x,y,w,s,col);box(x,y+h-s,w,s,col);box(x,y,s,h,col);box(x+w-s,y,s,h,col)}
function wood(x,y,w,h,base){box(x,y,w,h,base);for(let i=0;i<w*h/53;i++){let z=rnd(i*24+x)*w;box(x+z,y+rnd(i+345)*h,Math.min(w-z,2+rnd(i)*15),1,i%4?'#02000e32':'#ffb1771c')}}
function brick(x,y,w,h,base){box(x,y,w,h,base);c.save();c.beginPath();c.rect(x,y,w,h);c.maskedPath();for(let j=0;j<h/7;j++)for(let i=-1;i<w/17;i++){let u=x+i*17+(j%2)*8,v=y+j*7;box(u,v,16,6,['#00010f36','#ffd6a70b','#d8674210','#00010f65'][Math.floor(rnd(i*37+j)*4)]);box(u+3,v,6,1,'#ffc47e09')}c.restore()}
function grain(x,y,w,h,n){for(let i=0;i<n;i++)box(x+rnd(i*35)*w,y+rnd(4213+i)*h,1+(i%4===0),1,i%2?'#ffd19311':'#07112226')}
const layers={};
function backdrop(id,w,fn){if(!layers[id]){let canvas=document.createElement('canvas');canvas.width=w;canvas.height=H;let out=c;c=maskContext(canvas.getContext('2d'));c.imageSmoothingEnabled=false;fn();c=out;layers[id]=canvas}c.drawImage(layers[id],0,0)}
function bottles(x,y,n,s=1){for(let j=0;j<n;j++){
 let u=x+j*8*s,h=7+Math.floor(rnd(x*j+y)*9),b=['#97492a','#265251','#9f6338','#78424a','#406452','#57302b'][Math.floor(rnd(x*j+y+7)*6)];
 box(u-1,y-h*s-1,7*s,h*s+1,'#211827');box(u+1,y-(h+5)*s,3*s,6*s,b);box(u+1,y-(h+6)*s,3*s,2*s,j%3?'#d3a15b':'#982c2c');box(u,y-h*s,5*s,h*s,b);box(u+1,y-h*s,1,h*s-1,'#ffd69462');box(u,y-h*s*.7,5*s,Math.ceil(h*s*.43),j%4?'#d8a56e':'#391b25');box(u+2,y-h*s*.55,2,1,'#884734');box(u+3,y-h*s,1,2,'#ffe0a8')}}
function hanging(x,y,r=10){box(x-1,0,2,y-3,'#151321');box(x-3,y-9,6,5,'#5b3630');box(x-2,y-10,4,2,'#cf8b46');poly([x-4,y-6,x+4,y-6,x+r,y,x-r,y],'#351e24');box(x-r,y,r*2+1,2,'#e6a055');box(x-r+2,y+2,2*r-3,1,'#fffacd');disc(x,y+2,3,'#fff1b8');glow(x,y+3,42,'#ffad4c91');glow(x,y+4,14,'#fffaa682');poly([x-r,y+3,x+r+1,y+3,x+49,y+106,x-49,y+106],'#ffbc5f0c')}
function ivy(x,y,l,dk='#0b1f29',hi='#376168'){for(let i=0;i<l;i++){let a=x+Math.sin(i*.21)*2+(rnd(i+x)-.5)*8,b=y+i;box(a,b,2+i%3,2+(i%4),i%4?dk:hi);if(i%3)box(a,b,1,1,'#ffd58c47')}}
function plant(x,y,h){box(x-9,y-h*.3,18,h*.3,'#201c28');box(x-11,y-h*.32,22,3,'#806348');box(x-7,y-h*.29,3,h*.22,'#583c34');
for(let j=0;j<18;j++){let a=x+rnd(j+64)*h*.8-h*.4,b=y-h*(.55+.45*rnd(x+j));line(x,y-h*.32,a,b,'#18323a');poly([x,y-h*.32,a-4,b+6,a,b,a+4,b+3],['#10252a','#25413a','#335649','#1c3034'][j%4]);line((x+a)/2,(y-h*.32+b)/2,a,b,j%2?'#a8a160':'#435958')}}
function skyline(x,y,w){
 wash(x,0,w,y,'#030d24','#122849','#215175','#57869b');glow(x+w*.75,y-35,131,'#5dbeff55');
 for(let j=0;j<70;j++)box(x+rnd(j*4)*w,rnd(j*29)*y,1,1,'#ccf1ff55');
 for(let j=0;j<78;j++){let k=x+rnd(j*3)*w,b=y-106+rnd(60+j)*62;box(k,b,15+rnd(j)*68,1+j%5,'#94c7d90c')}
 for(let k=0;k<3;k++)for(let j=0;j<w/19;j++){
 let a=x+j*19+k*5,h=9+Math.floor(rnd(j+k*67)*[70,54,32][k]),b=y-h,p=['#1f405b','#142f46','#0e2037'][k];box(a,b,18,h,p);box(a+4,b-3,7,3,p);
 if(j%4===1){box(a+8,b-15,1,15,p);box(a+8,b-15,1,1,'#ff7354')}
 for(let i=0;i<4;i++)for(let m=0;m<h/6-1;m++){let r=rnd(i+j*10+m*279+k*31);if(r<.65)continue;box(a+2+i*4,b+3+m*6,2,2,r>.88?'#ffd69b':r>.8?'#78b8d2':'#416884')}
 }
 for(let i=0;i<w/5;i++){let a=x+i*5,b=y-3+rnd(i)*4;box(a,b,2,1,i%4?'#6cbbdb':'#f9c481');glow(a,b,7,i%4?'#77dcff41':'#ff89485e')}
}
function streetlamp(x,y){
 box(x-4,y+5,8,249-y,'#0c1525');box(x-2,y+15,1,224-y,'#526376');box(x-7,226,14,28,'#111725');box(x-9,246,18,7,'#121728');box(x-6,y+12,12,2,'#90683e');box(x-7,y-12,14,23,'#111722');box(x-5,y-11,10,19,'#ffbf56');box(x-3,y-10,5,17,'#fffaaf');box(x-1,y-10,1,18,'#ab6c38');poly([x-10,y-12,x,y-22,x+10,y-12],ink);box(x,y-24,1,4,gold);glow(x,y,55,'#ff9a4667');glow(x,y,18,'#ffe489a2')}
function road(n){wash(0,251,n,109,'#25324a','#15223c','#090f20');
 for(let j=0;j<6;j++){let y=[252,263,278,296,321,349][j];box(0,y,n,1,'#06091cbb');box(0,y+1,n,1,'#93b6cf27');for(let i=0;i<n/53;i++)line(i*53+(j%2)*30,y,i*53+(j%2)*30-6,y+[11,15,18,25,28,11][j],'#06091d77')}
 for(let i=0;i<n*1.5;i++)box(rnd(i*431)*n,251+rnd(i+51)*109,2+rnd(31+i)*11,1,i%4?'#0c0b1e63':'#9fdaff2d')}
function reflect(x,y,w,h,col){for(let i=0;i<h*2.2;i++){let k=rnd(i*342+x),v=y+h*k,a=x+w*(rnd(i+543)-.5)*(.7+.7*k)+Math.sin(i)*2;c.globalAlpha=(1-k*.8)*(.12+rnd(i+x)*.39);box(a-rnd(i)*10,v,1+rnd(i*5)*w*.51,1+(i%8===1),col)}c.globalAlpha=1}
function neonGlass(x,y){
 disc(x,y,29,'#0c1021');rim(x,y,29,'#794048');rim(x,y,26,'#eb6453');rim(x,y,25,'#ffb181');glow(x,y,49,'#ff3a353b');
 for(let [w,col] of [[3,'#f24851'],[1,'#fff2cc']]){
 for(let [a,b,k,z] of [[-15,-9,15,-9],[15,-9,0,5],[-15,-9,0,5],[0,5,0,15],[-7,15,7,15],[4,-3,12,-17]])line(x+a-w*.4,y+b-w*.4,x+k-w*.4,y+z-w*.4,col,w)}
 box(x-8,y-6,17,2,'#ff8d69');disc(x+7,y-12,3,'#f06b48');box(x+6,y-13,2,2,'#fff09c');glow(x,y,28,'#ff624e66')
}
function facade(){
 skyline(0,210,640);wash(0,210,640,44,'#244159','#0c162b');
 for(let j=0;j<100;j++){let x=rnd(j+96)*348;box(x,213+rnd(4+j)*30,4,1,j%3?'#325578':'#81adc4');if(j%4===0)reflect(x,211,4,21,j%8?'#66c5d8':'#fdb96f')}
 box(0,225,346,3,ink);box(0,226,340,1,'#667084');box(0,238,346,2,ink);for(let i=0;i<346;i+=15)box(i,225,2,26,ink);
 for(let j=0;j<10;j++)chain(-3,6+j*3,402,-49+j*3,20+j*2,j%3?'#070f1e':'#132437');
 // Private night bar, amber bay window, heavy brick, a hanging cocktail light
 brick(334,0,306,252,'#372432');box(329,0,12,250,'#0e1626');box(333,0,3,250,'#42435a');box(343,0,4,250,'#19172c');
 for(let j=0;j<4;j++){let a=365+j*77;box(a-6,-2,63,62,ink);surround(a-4,-5,59,60,'#57403e',2);wash(a,0,51,51,'#272337',j%2?'#513438':'#bc6741');for(let i=0;i<8;i++)box(a,i*4,51,2,'#0f1926ad');box(a+23,0,4,51,ink);box(a-7,55,65,3,'#71463e')}
 box(325,59,315,8,ink);box(326,60,314,2,'#633e40');box(357,73,247,48,ink);surround(360,76,241,41,'#aa7650');surround(363,79,235,35,'#724233');
 c.save();glow(425,107,26,'#ff5d3d45');c.shadowColor='#ff5d3d';txt('夜 航',425,107,27,'#ffe89c','"Noto Serif CJK SC",serif');txt('B A R',536,106,24,'#ffaf80','Georgia,serif');c.restore();
 box(481,88,1,16,'#ca6a49');glow(484,99,117,'#ff632c2b');
 for(let j=0;j<14;j++){let a=359+j*18;box(a,72,2,2,'#ffc778');glow(a,72,6,'#f8904a66')}
 box(349,136,265,116,ink);wash(355,143,254,103,'#8f412c','#f4a043','#57212a');
 for(let i=0;i<3;i++){let a=356+[0,78,164][i],w=[73,80,86][i];box(a,143,w,101,'#291722');wash(a+3,145,w-6,94,'#713122','#ee9b44','#622f27');glow(a+w/2,196,49,'#ffa749a3');
 for(let j=0;j<3;j++){let b=182+j*21;box(a+4,b,w-8,3,'#462123');for(let k=0;k<10;k++){let u=a+6+k*6,p=4+rnd(k*i+j*58)*7;box(u,b-p,5,p,k%3?'#6e382c':'#613333');box(u+1,b-p-3,2,5,'#652d28');box(u+1,b-6,3,3,'#ffb45c')}}
 if(i!==1){box(a,212,w,37,'#291826');box(a,210,w,3,'#51242a');box(a+3,209,w-5,1,'#ef8251');box(a+37,141,3,70,wine);box(a+3,163,w-6,2,wine);for(let k=0;k<7;k++)box(a+4,146+k*3,w-8,1,'#512329ba');box(a+6,194,4,15,'#301b2b');box(a+5,186,6,11,'#442233');disc(a+8,182,5,'#ffe198');glow(a+8,182,18,'#ffab4299');surround(a+5,217,w-10,26,'#56313a',2)}
 else{for(let off of [0,39]){box(a+1+off,141,39,108,'#3e2024');surround(a+3+off,143,35,104,'#995031');wash(a+6+off,146,29,70,'#ffc861','#f4963c','#ac4525');for(let k=0;k<5;k++)box(a+6+off+k*6,146,1,70,'#a0452044');box(a+6+off,167,29,3,wine);surround(a+6+off,221,28,20,'#774231');box(a+off+(off?4:30),197,3,15,gold)}box(a,248,80,4,'#f5a55a');box(a-4,251,88,3,'#643635')}
 }
 for(let i=0;i<19;i++){let u=340+i*15;poly([u+5,121,u+20,121,u+15,139,u,139],i%2?'#bf653d':'#672136');box(u,139,15,5,i%2?'#974631':'#421729');box(u+1,144,13,2,i%2?'#773229':'#351622');box(u,139,15,1,i%2?'#ffa75a':'#ae4c35')}
 box(302,55,48,4,ink);box(300,54,50,1,'#967363');box(307,56,2,24,ink);box(326,56,2,24,ink);neonGlass(313,94);
 for(let j=0;j<28;j++){ivy(343+j*11,-7,12+Math.round(35*rnd(j)));if(j<9)ivy(609+j*4,59,10+Math.round(83*rnd(j)))}
 plant(341,253,66);plant(613,257,84);plant(636,256,50);
 road(640);reflect(473,253,57,123,'#ff9954');reflect(475,253,19,70,'#ffdc76');reflect(319,255,31,89,'#ff6666');reflect(386,254,39,58,'#ffba67');reflect(558,254,31,75,'#ff9047');reflect(200,254,49,78,'#6a9dd3');
 streetlamp(86,148);reflect(88,253,18,96,'#ffbd60');glow(472,204,100,'#ff993624');glow(392,193,66,'#ffa13730');
 // Chalkboard and hanging open sign
 poly([386,261,393,218,419,218,427,261,422,261,414,225,395,225,390,261],'#9f603e');box(390,217,28,40,'#ad7448');box(392,220,24,34,'#15242a');txt('JAZZ',404,232,7,'#ffd094');txt('♫',404,247,12,'#edd592');line(526,174,543,163,ink);line(560,174,543,163,ink);box(522,174,43,17,'#371722');surround(523,175,41,15,'#ee6751');txt('OPEN',543,186,10,'#ffd4a1','monospace');
 grain(0,0,640,360,6700);
}
function rainLayer(n,amount=1){
 c.save();c.globalAlpha=amount;
 for(let i=0;i<n;i++){let y=(rnd(i)*365+t*(105+138*rnd(i+2)))%365,u=(rnd(i+31)*771-y*.13-cam*.12+800)%730;box(u,y,1,2+4*rnd(i+88),i%4?'#c5eafa27':'#daeafa3d')}
 for(let j=0;j<n*.17;j++){let u=rnd(j+183)*645,v=256+91*rnd(52+j),k=(t*(1.38+rnd(j))+j*.33)%1;if(k>.62)continue;box(u-5*k,v,1+10*k,1,'#a2d2e533');box(u,v-1,1,1,'#ffdbaa66')}
 c.restore()
}
function street(){
 backdrop('street',640,facade);
 let a=350-((t*13+65)%420),b=124+a*.12;
 poly([a-12,b+1,a+8,b-3,a+13,b-10,a+14,b-10,a+13,b-1,a-9,b+4],'#86a5b8');line(a-1,b+1,a+4,b+6,'#7791a4',2);box(a-12,b+2,2,1,gold);if(t%1.8<.2)glow(a+12,b-8,6,'#ff766a');
 glow(312,94,42,'rgba(255,112,78,'+(.14+.1*Math.cos(t*2))+')');glow(468,207,68,'#ffb43526');
 for(let j=0;j<25;j++)box((j*71)%616,262+rnd(j)*75,2+Math.sin(t*2+j)*1.5,1,'#acc6ed58')
}

// Back bar, lounge and listening booth
function framePrint(x,y,w,h,style){
 box(x+2,y+3,w,h,'#0e0716a0');box(x,y,w,h,ink);surround(x+1,y+1,w-2,h-2,'#ad734a');box(x+4,y+4,w-8,h-8,'#ceb080');c.save();c.beginPath();c.rect(x+6,y+6,w-12,h-12);c.maskedPath();
 if(style===1){wash(x,y,w,h,'#451a39','#973946','#ff8e4b');disc(x+w*.54,y+h*.53,Math.floor(w*.3),'#ffcc70');for(let j=0;j<12;j++){let a=x+6+j*6,b=y+h-7-rnd(j)*h*.35;box(a,b,6,h,ink);box(a+2,b+4,2,3,gold)}}
 else {box(x,y,w,h,'#163240');disc(x+w*.5,y+h*.46,Math.floor(w*.39),'#130f17');for(let j=3;j<w*.41;j+=3)rim(x+w*.5,y+h*.46,j,'#373043');disc(x+w*.5,y+h*.46,Math.floor(w*.14),'#ee6a3a');box(x+w*.5,y+h*.46,1,1,gold);box(x+3,y+h*.85,w,1,'#daa76e')}
 c.restore()
}
function pane(x,y,w,h){
 box(x-6,y-8,w+12,h+16,ink);surround(x-4,y-5,w+8,h+9,'#935432',2);
 c.save();c.beginPath();c.rect(x,y,w,h);c.maskedPath();
 c.save();c.translate(0,y-82);skyline(x,172,w);c.restore();wash(x,y,w,h,'#28132f91','#4019323b','#0a1425aa');for(let i=0;i<w;i+=13){box(x+i,y+rnd(i+x)*h,1,2+rnd(i)*10,'#cde9fa42')}
 for(let j=0;j<9;j++)box(x,y+j*4,w,2,'#271928e3');
 poly([x,y+10,x+24,y+10,x+82,y+h,x+47,y+h],'#80c5d217');
 box(x,y+41,w,4,ink);box(x,y+42,w,1,'#7c4337');for(let a=x+36;a<x+w;a+=40){box(a,y,4,h,ink);box(a+3,y,1,h,'#74554e')}
 for(let f of [0,1]){c.save();c.translate(x+w*f,y);c.scale(1-f*2,1);poly([0,0,32,0,9,80,21,h,0,h],'#531c33');for(let i=1;i<5;i++)line(i*6,0,i*2,79,i%2?'#83273d':'#2a1626',3);box(0,79,13,3,'#be874d');c.restore()}
 c.restore();wood(x-9,y+h+2,w+18,8,'#4a2530');box(x-10,y+h+2,w+20,2,'#c97e44')
}
function doorFrame(x,n){
 box(x-41,90,82,168,ink);surround(x-39,91,78,165,'#6d3f35',3);box(x-32,101,64,153,'#703627');
 for(let k=0;k<8;k++)box(x-32+8*k,102,6,152,'#48212c');wash(x-24,112,48,80,'#1d304d','#346482','#f6a154');surround(x-26,110,52,85,'#aa603d',2);
 for(let j=0;j<4;j++)box(x-24+j*13,112,2,80,'#211627');for(let j=0;j<5;j++)box(x-24,112+j*16,48,2,'#2d1e27');box(x+20,200,3,16,'#e39f58');surround(x-24,218,48,28,'#965437');
 box(x-23,98,46,12,ink);txt(n,x,107,8,gold,'sans-serif');box(x-36,253,72,4,'#df794a');glow(x,183,50,'#ff985b29')
}
function lowlamp(x,y){
 box(x-7,y-3,14,3,'#a26236');box(x-2,y-18,4,15,'#633722');poly([x-8,y-31,x+8,y-31,x+13,y-15,x-13,y-15],'#ffac55');box(x-12,y-16,25,2,'#ffeba4');glow(x,y-14,33,'#ffad46aa');glow(x,y-18,12,'#ffe3a3a8')}
function table(x,y,w){box(x-w/2,y,w,7,'#281a22');box(x-w/2,y,w,2,'#ba7045');box(x-5,y+7,10,249-y,'#181322');box(x-2,y+10,2,244-y,'#97623c');box(x-16,249,32,3,'#1d1525');box(x-14,249,26,1,'#774337');lowlamp(x,y)}
function stool(x){for(let j of [-1,1]){line(x+5*j,225,x+10*j,254,'#160f1d',3);line(x+6*j,227,x+10*j,254,'#9f6340')}box(x-7,242,17,2,'#b97744');box(x-11,220,25,7,'#291827');box(x-10,220,23,4,'#85342f');box(x-8,219,18,2,'#d76e39')}
function backbar(){
 let n=1216;brick(0,0,n,270,'#442630');
 for(let x=0;x<n;x+=30){box(x,199,29,59,'#301726');surround(x+2,202,25,51,'#60312d',2)}box(0,196,n,3,'#9f5535');box(0,253,n,7,'#211726');
 wash(0,0,n,137,'#0d0e1bbd','#34132149','#23092200');
 for(let j=0;j<9;j++){let a=11+j*152;wood(a,0,12,259,'#281422');box(a+1,13,1,234,'#9d6844');box(a-3,47,18,4,'#ac5c38');box(a-2,187,16,4,'#773d33');box(a-2,193,16,60,'#301724')}
 pane(507,86,197,116);pane(888,86,150,116);
 doorFrame(74,'夜 航');doorFrame(1147,'后 门');
 framePrint(117,101,38,59,0);framePrint(1062,95,33,50,1);framePrint(1067,152,28,34,0);
 // Lit bottles and carved mirrored shelves
 box(178,61,284,147,ink);for(let j=0;j<3;j++){let a=186+j*91;wash(a,69,86,137,'#421e29','#ae5128','#451e24');surround(a-3,67,91,146,'#a36639',2);
 for(let k=0;k<4;k++){let b=97+k*30;wash(a,b-27,86,27,'#28131b','#ad4327','#fda544');bottles(a+3,b,10);wood(a-3,b,92,5,'#653222');box(a-3,b,92,1,'#f7a34f');box(a,b+5,86,1,'#ffc157');glow(a+39,b,47,'#ff98362c')}}
 // Brass wing motif
 box(174,16,294,42,'#120f20');surround(178,20,286,35,'#9c6039');surround(181,23,280,29,'#422136');
 c.save();c.shadowColor='#f96633';glow(321,44,22,'#f9663335');txt('N I G H T   F L I G H T',321,44,14,'#ffc87c','Georgia,serif');c.restore();
 for(let s of [-1,1])for(let j=0;j<3;j++)line(321+88*s,33+j*4,321+(126-j*7)*s,33+j*4,'#e58343',2);
 // Record cabinet in the listening corner
 wood(748,74,110,174,'#442531');surround(748,74,110,174,'#a96541',2);framePrint(764,87,77,77,0);
 box(758,174,89,28,ink);for(let i=0;i<26;i++){let a=759+i*3;line(a,200,a+2,176+rnd(i)*5,['#cd6d45','#e0b875','#822637','#5f8b88','#b48766'][i%5],2)}
 wood(756,209,92,36,'#301a26');surround(758,211,88,32,'#874437',2);for(let i=0;i<10;i++)box(765+i*8,214,2,24,'#ac673d');
 // Ceiling beams, pipes and warm pendants
 for(let y of [4,10]){box(0,y,n,5,'#160c19');box(0,y+1,n,1,'#845440')}
 for(let j=0;j<8;j++){let u=j*152+16;for(let k=0;k<4;k++)ivy(u-6+k*6,0,9+Math.round((j===2?10:43)*rnd(k+j)),'#192a2d','#445343')}
 for(let u of [65,205,438,606,803,961,1144])hanging(u, u===205||u===438?76:52+Math.floor(rnd(u)*28),u===606||u===961?22:13);
 for(let a of [471,854]){chain(a,34,a+254,34,34,'#0c0d18');for(let i=0;i<13;i++){let k=i/12,u=a+254*k,b=36+136*k*(1-k);disc(u,b,1,'#ffe6a3');glow(u,b,12,i%3?'#ff923679':'#f5915a8b')}}
 wash(0,255,n,105,'#703c33','#3e202b','#150f22');
 for(let y=256;y<360;y+=9){box(0,y,n,1,'#140f2099');box(0,y+1,n,1,'#f6a05a26');for(let j=0;j<14;j++)box(j*96+(y%5)*18,y,1,9,'#230e19')}
 for(let j=0;j<2200;j++)box(rnd(j*477)*n,256+rnd(j)*104,3+rnd(j+17)*26,1,j%3?'#190e202f':'#ec94452c');
 for(let a of [75,200,323,424,605,804,961,1148]){glow(a,218,120,'#ff974e30');reflect(a,255,32,80,a===75||a===1148?'#a3919a':'#fba346')}
 plant(145,259,62);plant(472,256,75);plant(732,255,58);plant(1084,257,73);
 table(608,215,46);table(934,217,46);
 grain(0,0,n,360,11500)
}
function barFront(){
 wood(171,206,292,51,'#552330');box(171,206,292,5,'#211323');box(171,209,292,1,'#f4a83e');
 for(let a=178;a<454;a+=55){surround(a,214,51,35,'#a65e38',2);surround(a+4,218,43,27,'#341725',2);box(a+7,221,37,2,'#c479423d')}
 wood(165,199,304,8,'#9a4932');box(165,198,304,2,'#ffc25e');box(165,203,304,2,'#49202b');box(168,251,296,6,'#2b1723');box(167,248,299,2,'#d58941');
 for(let u of [195,244,390,439])stool(u);
 lowlamp(185,198);bottles(417,198,4);for(let a of [252,262,272]){surround(a,189,7,9,'#efca9c');box(a+1,192,5,5,'#d77837');box(a+2,190,2,3,'#ffebb3')}
 box(215,173,24,25,'#9b5c31');box(217,175,20,21,'#1a2329');txt('酒单',227,187,8,'#edcd97');box(222,190,10,1,gold);
}
function bar(){
 c.save();c.translate(-Math.round(cam),0);backdrop('bar',1216,backbar);
 for(let j=0;j<90;j++){let u=507+rnd(j)*185,v=129+(rnd(j)*76+t*(2+j%8))%66;if(j%2===0)u=903+rnd(j)*118;box(u,v,1,2+j%4,'#bddef45e')}
 const cast=(id,p,y,d)=>castDraw(c,id,p,y,d,t,0,0,speaking===id);
 cast('barkeeper',318,243,x<313?-1:1);
 backdrop('barfront',480,barFront);
 cast('drunk',563,253,1);cast('friend',654,253,-1);
 if(speaking==='drunk'&&songLine){
  for(let j=0;j<3;j++){let n=(t*.42+j/3)%1;c.save();c.globalAlpha=.94*Math.sin(n*Math.PI);txt(j%2?'♪':'♫',577+25*n,176-40*n,10+j,gold);c.restore()}
 }
 if(flags.drink){surround(298,187,9,11,'#ffd58f');box(300,193,5,5,'#a6603c');box(300,189,3,5,'#ffe7ac88');glow(301,194,14,'#ffc6585a')}
 for(let j=0;j<53;j++){let u=rnd(j+31)*1216+Math.cos(t*.28+j)*13,v=205-(rnd(j)*136+t*(2+rnd(j)*4))%136;box(u,v,1,1,j%3?'#ffdda734':'#f2c68577')}
 if(flags.echo&&t-soundAt<1.2){let a=(t-soundAt);c.save();c.globalAlpha=Math.max(0,1-a/1.2);for(let j=0;j<3;j++){let u=820+j*25+Math.cos(j+a*3)*8,b=174-j*8-a*34;glow(u,b,16,'#ffc75173');txt(j%2?'♫':'♪',u,b,15,'#ffdb92')}c.restore()}
 drawGuide();c.restore()
}
function vignetteArt(){let g=c.createRadialGradient(320,177,127,320,168,367);g.addColorStop(0,'#0a0a1900');g.addColorStop(.74,'#04071b17');g.addColorStop(1,'#02051687');box(0,0,640,360,g);wash(0,301,640,59,'#06071800','#04071b8f')}
function vignette(){if(hostFast)renderTile('vignette',0,640,360,vignetteArt);else vignetteArt()}

;
// Original 雨中雨 2.8.0 model, both actor layers and animation.
const actors=[[36,40,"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"],[37,77,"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"],[38,33,"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAL+fjxC+pYczvaWKVb2ni3e3ooeZoox3u0o2KN1WRj/pMCkpagAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPjjwSXx1ae337mH/9myfP/XsHr/2LN7/9Kvd//MqnT/xaR0/9q9k/9rU0P/Qy4r1D0nJzsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/rsQ3dxI6Oz613/9Ssd/+9k2D/vpNi/8KWZ//Almb/u5Fg/7qSXv+0jVT/toxV/8WXc//IoHr/oIBj/1E4KapbQEAcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADhxplnxK1v6ta7f//IpW7/x6Fs/9Gsdv/QrXf/17N//9azf//Trnr/0651/9Ovbv/Vr2z/0Kp3/7+abv/HpHr/sZVr/2xeQ/ZwXkp/v5+fCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD23LE717qJ1M+wev/au4X/xaVy/82se//YtoT/1rSA/9W1ff/iwov/27mC/82rdP/OqXT/wJxk/8SfZ//DnGj/xJ1p/8mjbv/LqHP/1LmH/56Gav9jSzzht6KNVQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD35sUf3r+UrNW0hP/OrXz/1LSA/8inc//kyZf/+dqn/+/Pm//NrXf/xKRs/86sc//PrXT/2bR8/8ija//IoWr/xJ1m/82nb//Vrnf/x6Bq/7eTXf/Jp3j/zLF9/8GqiP9UPzX/wrWUxCokKisAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADm5swK8OC0hMmxfffLq3f/0q9+/9u3if/NqXv/xaN0//PTpP/gv4//y6p4/9K0f//BoWv/z6x3/9a0fv/Ys3//17J+/9Stef/Rqnb/x6Bs/7CIVv/Cmmr/yaB0/8uieP+9l23/y66C/9G6kP9mVz//Ihsj/yckKZVmVVUPAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA9+nLXeTOn+XJrHX/yah1/8KfaP/Nqnf/2bWJ/7uXbf/vzqP/6cia/8+tgP/Us4X/xaZ2/9i3h//jvo7/3LaF/8yndf/En2z/yaJv/8ykc//bsoP/165//9CoeP/HnWz/z6J1/8+lfP++mnH/up5v/8yxiP9cTkP/GRUh/0hGUKAAAAAAAAAAAAAAAAAAAAAAAAAAAOHeucLNsX7/0rF6/9Kuev/KpHH/yaRv/8ilcf+3k2T/zKh7/+3JnP/Ho3f/0Kx//8Sidf/szaH/zat+/8CYav/fsH7/1rJ3/9Cvcv/gvoH/37uC/9Wofv/MoXf/zKZ2/82ndP/esoT/27GG/9Gwgv/Bp3j/s5Rm/8Whd/+jiHD/KyAd5QAAAAAAAAAAAAAAAAAAAAAAAAAA5uC51smpdP/bt4H/27aC/8Kdav/BnGn/wJ1p/7WSYf/typn/1LCB/9u4if/Rrn//27mL/9u8jf/PsH3/5cSN/+fEjv/Ws4z/4L2Y/6B9V/+4l3L/sJp1/7mierDVuY2s1rOC/8mgcP/Jom//3LqC/9/AhP/cu4X/yqB1/8qeev/IpIT/dmlpJwAAAAAAAAAAAAAAAAAAAADYz6qr2rmG/9KqeP/IoW7/wp1q/72XZP/Enmv/yqR0/9Wvf//Ho3T/wp9w/9Sxgv/MqXf/4MKK/+PJl//BqYD/sp1//y4jIP8rICP/KB4h4yIYHIAmHCYbAAAAAAAAAACxnYkNs5F0YcOfebzPqHb/z6Vs/8mhbP/UsoD/vJtz/7SQdv9ENTVpAAAAAAAAAAAAAAAAAAAAAM7IpYLQsX//yaJw/82mc//YtIH/yaZy/8mkcf/tzZz/1K5+/9y4i//Kp3f/58GT/+bCkP/pzZT/uqV+/0QyJ/8oGCL/NSw4szw2QEwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJWAahiNeVlwdGZOy1VIP/9nTkL/vpiA/3FiXawAAAAAAAAAAAAAAAAAAAAArKOKWfHVov/ft4T/47qK/8umdf+9mmj/x6Fw/8ehcP/pw5P/t5Nk/9y3hP/0z6H/6MWV/459bv81JiblLh4qgDkvQhsAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMiMyJFA5Pqmli3f/q5R+7wAAAAAAAAAAAAAAAAAAAABQUEAw/OW0/8+ndv/OpXX/uZdl/7yaaP+3kWH/5b+O/9KtfP/Hom3/68ma/9W3hv+KblP1MCMjUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVTVAGKySfv+Ja1v/gmlkMwAAAAAAAAAAAAAAAAAAAADizJ3/yKBx/8ebbv+7mmb/xKFv/9exgf/mwJD/1K17/9m1fP/pzJX/tqJ4/zopKacAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlnxmqJ54av+mh3h1AAAAAAAAAAAAAAAAAAAAANO+ltzbtIb/vJFl/9e1gf+siFf/3LaF/8uldP/OqHb/37mB/7KaW/9XSjH/KiAtTwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB7Ykw8xp+F/+G/nbgAAAAAAAAAAAAAAAAAAAAAZ09Csu3In/+uhVn/07F+/7qXZf/Pqnn/0Kp5/8qjc//YroL/i3Na/yohH/IAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACui23V3ruV/wAAAAAAAAAAAAAAAAAAAAB7Zl2J3LmQ/9yzh/+4lmP/zqp5/8iicv/owpH/w55u/7KRb/8wIRP/MyswoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJR1ZmblxZb/oJh7PgAAAAAAAAAAAAAAAJmEeV/qx5//8cec/7aSXv/BnGr/4LqJ/9exgP/Lp3r/loFr/zAqJv84MTtJAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAZk1NCsmrgfHSupOCAAAAAAAAAAAAAAAAjoB2NvDPpv/juY3/vJhl/7iWYf/py5n/2LWC/8Cecv85LiL/JiQo7gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAArZJyj+XDm8UAAAAAAAAAAAAAAABAQEAM7NCf/8yca/+5kmL/y6tw/+jIl//buoX/tJRw/ycjJP8yMjqZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACDZkkj2Ld//6KLdAsAAAAAAAAAAAAAAADCrojjyqFv/7WOYv/myI3/4byK/76ebP9uVj3/IBwj/zYuOkIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADiv5C4u6qSSwAAAAAAAAAAAAAAAIR7ZbndwZP/sIli/+vOmf/Yqnr/tpJo/z4yK/8dHSfuAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALmSdE3Hu5qOAAAAAAAAAAAAAAAAXlxTkNrGm/+sh2D/4bmI/8iTZv+lg2D/NzI2/xwdKJMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPLjvbYAAAAAAAAAAAAAAAAvLy1m4cie/9Wye//Vrnz/uZVr/2ZdU/8mJi3/Gh4rOwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA37+deId4eBEAAAAAAAAAAENDQz354Lb/3buC/8qic/+yj27/Ix4d/x8fK+gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADJroYTpZKGUgAAAAAAAAAAXl5eE/bbsf/LqnH/x592/6eDav8uJy//HR0xjAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACtl3k7AAAAAAAAAAAAAAAA1r6Yrb6daP+3jmr/l3Ne/x8XJP8iHTY0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAANe8lBMAAAAAAAAAAAAAAACQhW8Xt5dw866FZP+EX0r/HBQi4gAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADasItnqX5b/4tnUP8dFSGFAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAC3jmrHk29Y/yEcJy4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMmojSaNa1XXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJl/dx4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"],[15,37,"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"],[26,34,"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"],[38,36,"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"],[49,115,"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nnxuYYtkV/9EMzj/PzA2/0k3Qv9ALzj/QDE7/0EyO/9AMTv/QDI7/z8yO/8/Mjv/QDM8/0AzPP9AMzz/QDM8/0E1O/9BNTv/QTU7/0E1O/9BNTv/QTU7/zcrMf8/Mjn/QzQ7/0M0O/9DNDv/QzQ7/0M0O/9DNDv/QzM9/0MzPf9AND//LCQv/ykmM/8oJy//PjM4/0Q4PP9EODz/RDg8/0Y4Pf9GOD3/RDQ5/0M0Ov9FNTj/cVJT/4pmbSMAAAAAAAAAAK2GepKHZFr/PzM6/0MyNv9NPEX/QjE7/0AxO/9AMTv/QDI7/0AyO/8/Mjv/PzI7/0AzPP9AMzz/QDM8/0AzPP9BNTv/QTU7/0E1O/9BNTv/QTU7/0E1O/83KzH/PzI5/0M0O/9DNDv/QzQ7/0M0O/9DNDv/QzQ7/0MzPf9DMz3/PzM+/ysjL/8pJjP/KCcv/zwxNv9EODz/Qzc7/0M3O/9GOD3/Rjg9/0IzOP9CNDn/RjU5/3FUV/+Sam1GAAAAAAAAAACuhnrChWll/z40O/9BNDT/SzxF/0I0Pv9AMjz/QDI8/z8yO/8/Mjv/PzI7/z8yO/9AMzz/QDM8/0AzPP9AMzz/QTU7/0E1O/9BNTv/QTU7/0E1O/9BNTv/Oy41/z8yOf9DNDv/QzQ7/0M0O/9DNDv/QzQ7/0M0O/9DNDz/QzM9/0A0Pv8rIzD/Kicz/ykoL/87MDX/RDg8/0M3O/9DNzv/Rjg9/0Y4Pf9ENjv/PzE1/0Y1Ov90V1n/km1raQAAAAAAAAAAroR89VpDRP8+Njn/QTU1/0E1PP9ANT3/PzQ8/z80PP8/Mjv/PzI7/z8yO/8/Mjv/QDM8/0AzPP9AMzz/QDM8/0E1O/9BNTv/QTU7/0E1O/9BNTv/QTQ7/z4xOP8/Mjn/QTM6/0M0O/9DNDv/QzQ7/0M0O/9DNDv/QzQ7/0M0O/9AND7/KyMw/yonMv8qKC//OS40/0M3O/9DNzv/Qzc7/0Y4Pf9GOD3/Rjg9/zwuM/9FNTv/eFpZ/5VwbIsAAAAAim1tI6qAef9TPD7/QDU5/0E1N/8/NTz/PzU9/z81Pf8+NDz/QDM8/z8yO/8/Mjv/PzI7/0AzPP9AMzz/QDM8/0AzPP9BNTv/QTU7/0E1O/9BNTv/QTU7/0E1O/89MDf/QDM6/0I0O/9DNDv/QzQ7/0M0O/9DNDv/QzQ7/0M0O/9DNDv/QDQ+/ysjMP8sKDP/LCkw/zovNf9ENz3/RDg8/0Q4PP9GOD3/Rjg+/0Y5P/85LTL/QTg8/3VYV/+jfniuAAAAAIZkYVSpf3n/VD5C/z80Of9ANDf/PzU8/z81Pf8/NT3/PjQ8/0AzPP8/Mjv/PzI7/z8yO/9AMzz/QDM8/0AzPP9AMzz/QTU7/0E1O/9BNTv/QTU7/0E1O/9BNTv/Oy41/0E0O/9DNDv/QzQ7/0M0O/9DNDv/QzQ7/0M0O/9DNDv/QzQ7/0EzPv8tIzD/Lig0/y4pMP86Lzb/RTg//0Y5Pv9GOT7/RTg9/0U4P/9GOUD/Niwy/z87PP9xV1b/pX540QAAAACjf3eFclRS/0Y0OP8/NDr/QDQ4/z8zO/8/NDz/PzQ9/z80Pf9AMzz/QDM8/0AzPP9AMzz/QDM8/0AzPP9AMzz/QDM8/0E1O/9BNTv/QTU7/0E1O/9BNTv/QDQ6/zwvNv9BNDv/QjQ7/0I0O/9DNDv/QzQ7/0M0O/9DNDv/QjU7/0I1O/9BMz7/LSMv/zAnM/8vKDD/OS42/0U6Qf9GOUD/Rjo+/0Y5P/9GOUD/RTg//zcrMf9ANjb/Szk1/6B6cvcAAAAAqoqEtWJTVf9CNDj/PzQ6/0A0OP8/Mjr/QDM8/0AyPv9AMz7/QDM8/0AzPP9AMzz/QDM8/0AzPP9AMzz/QDM8/0AzPP9BNTv/QTU7/0E1O/9BNTv/QTU7/0AzOv89MDf/QTQ7/0EzOv9BMzr/QzQ7/0M0O/9DNDv/QzQ7/0E1O/9BNTv/QTQ9/y4jLv8xKDP/MCgx/zgtN/9FO0P/RzpB/0c7P/9GOUD/RjlA/0M3Pf85KzH/RTA0/0MyMP+cdXD/RjpGFoNvbuZqXV//QjQ4/z8zOv8/Mjj/PjE6/z8yO/8/MT3/QDI+/0AzPP9AMzz/QDM8/0AzPP9AMzz/QDM8/0AzPP9AMzz/QTU7/0E1O/9BNTv/QTU7/0E1O/9AMzr/PTA3/0E0O/9BMzr/QTM6/0M0O/9DNDv/QzQ7/0M0O/9BNTv/QTU7/0E2Pv8vJC//Mykz/zEoMv83LDb/RDlC/0c6Qf9HOz//RTlA/0Y5Qf9ANT3/OCs0/0MuN/9KMjj/lHJw/z8xPzkzJjMUSjtDRT4zN3NDNj6hQTU7zz4yO/8+Mjv/PjI9/z4yPf8/NDz/PzQ8/z80PP9AMzz/QTM8/0EzO/9BMzv/QTM7/0I1O/9CNTr/QjU6/0I1Ov9BNTr/PzM5/z0xN/9BNDv/QjQ7/0I0O/9DNDv/QzQ7/0M0O/9DNDv/QTU7/0E1O/9DN0D/MCYv/zMrNP8xKjP/NSs2/0I3Qf9FOkL/RTpA/0M5P/9FOEH/PzU//zctN/83MTv/NiYw/zgpJ/8hHCpcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARjpALD4zPFo7MzuGPDI7tj4zO+Q+NDz/QDM8/0EzO/9BMzr/QjM5/0IyOf9BMzj/QTM4/0IzOP9CNDn/QTU5/z0xNv89MTf/QDM6/0M0O/9DNDv/RDU8/0Q1PP9ENTz/QzQ7/0I0PP9BNDz/QjY//zAnLv8xKzP/Ligx/zIpNP9DOEP/RTtD/0Y6Qf9JNz3/RzhB/zs0Pf8nJi7/Fhsl4x0dJ8IbHiShGCAtPwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAARDNED0A0PEA/NTpuQDQ7nD81Oco+Mzn1PjM6/z4zOv8/Mjr/PzQ7/0A1O/86LjP/PjI3/0EyOP9ENDz/RDQ8/0U1PP9FNTz/RTU7/0Q0PP9CMzv/QDM7/zgwNv8pISf/LSQr/y4kLP8tISvnMCMsxjYoMKY4Ji6FQikwZGJPVkQzLDMjAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADw2PCY9N0BUOzM9gj00PbA9MzveOCwz/zwuM/9AMTX/RTQ8/0c0Pf9HNT7/SDY+/0Y2O+xGNj3MQzQ6qz0yN4o1KzBqTUJGSYBscyiOcY4JAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEZGRgs9KzA7OCcsbj0pL3E+JzFORzE2L047Ow0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=="],[35,51,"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"],[17,38,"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"],[18,33,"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"],[19,48,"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"],[15,11,"AAAAAAAAAAAAAAAA/+PGCeLMtZ/Su6zHqJaNVQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACPg3wpv6CK1p9/cP+bgXb/k3pt/6+XhuCpjoFxyKSkDgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABQOF1puWlX25sOw/9i3pf+hh3j/v6OS/8yrmv+ohnf/pYmA5p+NiTgAAAAAAAAAAAAAAAAAAAAAUVFRFsGrnf/ixLL/u5eA/556Zv+qi3r/1Lem/7CSgf+6mYj/qY+H/4BobP9CKztkAAAAAAAAAAAAAAAAvLClRN+7m/+zjnb/s459/5l3aP/StKP/spWE/7qci/+3lob/lXt0/4Ntaf90YGL/bWFmmwAAAAAAAAAAppeSc8mmjv+xlIH/oIh4/4ZrXf++opL/rZGD/7aaif+1lon/lHly/4dwZ/+Ne2//aVdO/5yJgcdSR0cZOzk/oa+elv+4m4z/o4p//3xmXf9uV0z/bVlQ/6eQhf+ukYb/lnpy/4huYP+bg27/jHBe/5x/cv+Sg4NGFyYx0GhmZP/Fppn/pIaB/4Ruav97bGf/MSYm/4x8d/+fhX//i21m/4lwYv+dg27/o4V0/5V5cdcAAAAAFiUxwjQ5PP9zYl7/m4KA/3lkZf8rIiT/HBkh/350drifhoK4lHZw/5J9dP+VhHz/VUQ//1A+QGMAAAAAAAAAABkkLVsjHiXjMiIj/3ZlZv8pJCycHh4qKgAAAAAAAAAAnoCAKpWEgZxcWFn/EhAX7QAAAAAAAAAAAAAAAAAAAAAzMzMKPS0wYJeAixYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXFyMWFBQgQAAAAAAAAAAA"],[26,31,"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKB9br5NPj3MOS0wmTcqL2Y3KC0zgFVVBgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACpgHBQRzUw/zMqMP8vJy7/LSUt/ywlLf8sJS35LyMszD8rMplkUFVmPC03M1VVVQYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAJZza9ktKTD/Miw2/zMrNf80KTP/Myk1/zIoNv8zJzX/Mygx/zQqMP80KzL/Niw2/zQsOM0vJzKYMDAwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACWbmVoYElL/zExOv8xLDb/Miw1/zErM/8yKjP/MSkz/zEoNP8wKTf/MSo2/zIrNv80LTb/Myw4/zIrN/8vJzOIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgGBgCJ93ceg2Jy3/LSs1/zAqNf8xKjX/MSo1/zEqNf8wKzP/MCs0/y8rN/8vKzf/MCw3/zEtNf8yLDX/Miw1/zMsNvcwMDggAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB3V1l4b05M/zYnLf8uKjT/Lio0/y8rNf8vKzX/Lys1/zAtNf8wLTX/MCw3/zAsN/8wLDf/MC01/zAtNf8wLTX/Miw1/zIsNagAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQywsF6F8e/FHMDf/MyUs/y4pMv8uJzX/Lyk2/zEqNf8yKzf/MCw3/zEtOP8wLDf/MCw3/zEtOP8xLTj/MCw3/zAsN/8yLDX/Miw1/zAsNToAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAqHh6QbERA/zIhLf8yJy//Liky/y4nNf8vKTb/MSo1/zIrN/8yLTj/My85/zEtOP8xLTj/MS04/zEtOP8wLDf/MCw3/zErM/8xKzP/MCwxwAAAAAAAAAAAAAAAAAAAAAAAAAAAVT4+IUM2N/eAX1n/MiUr/ykqOf8tKjj/MCk0/zEoNP8yKjT/Mys2/zIrN/8zLTj/My04/zMtOP8zLTj/My04/zIrN/8xKjX/Lysz/y4qMv8uKjL/IyAqSAAAAAAAAAAAAAAAAAAAAAB7XlWoOCco/4RsaP80Jy//LSk6/y4qNv8wKDj/MSc4/zIpN/8zKjn/Mis5/zMsOv8zLTj/My04/zMtOP8zLTj/Mis3/zEqNf8vKzP/Lioy/y0pMf8fHifTVVVVAwAAAAAAAAAAPjMzLWlMP/91YFz/PTEw/zcnNf81KDf/MSsw/zEpMP8xJzD/Lycw/zIqM/8zKzb/NSw4/zMtOP8zLTj/My04/zMtOP8zLTj/Mis3/y8rNf8uKjT/KCQv/xkXI/8ZGSVoAAAAAAAAAACGaWG4Z01G/5N2bP8pIiX/NCU0/zYnNf8xLCz/Kych/0A2MP9uZWH/U0lH/zQoL/82KzT/NC02/zMtOP8zLTj/My04/zMsOP8yKzf/MCw3/y8rNv8nIy7/HBon/xkaJekkJDcOMCAwEHpUW/+RbGP/f2Ve/ygfJ/8oHSz/Jxsq/yslMf8pJi3/bl1W/45xYf+Ealz/ZlNb/zQmMf81Ljn/My85/zMvOf8zLTj/Mis5/zMsOf8wLDf/MS04/yMeK/8iICz/Hh4q/xwgKICAZmwoVzxH/5Zub/+CamL/OjE7/ykiMP8rJDL/JB4r/yciKf9lUEn/cFFC/2RKQf9RQUz/MCUy/zUuOf8zLzn/NC45/zUvOv82Lz3/ODE//zIuOP8yLjn/IBwp/yEfK/8fHyz/HCAoQJNwcEBbPkT/kW1y/0QzMP8+NkH/NS47/zgxP/8xKjb/TUFD/2tTSv9XOy//Sjs5/ywpL/8rKjP/NDE7/zIuOf8zLDj/Mi44/zYyPv81MD3/NzI//ycjMP8iHSz/JCIw/x0dK/0gIEAIbVBQYJFkZf+AYl//Ni0z/zIsOf81Lzz/Ni89/zIqNv9SRET/Y0lA/1pBOP9EOTr/EBMY/xUZIf8cHCX/Ih4o/zErNv8uKzX/LSk1/y8rN/8gHCn/Hhon/yUgL/8lIzL/Hx8r0AAAAABRPjt4lG5r/003Nv8yLzT/MCw4/zAsOf8yLTr/MSw4/1dLT/9wXFf/ZlFP/y4mKv8dHiX/Jigw/yQjLP8dGST/HBgi/x0ZJP8fGyb/IBwn/yYhLv8pJTL/KCMw/yYkMP8gHiqQAAAAAEAyMJCFamT/Oys2/y8sMv8vKzb/MCw5/zAsOf8xLTn/RT9F/1RESf9DNDn/LCUs/yknMP8tLDX/LCs0/ywoMv8nJi//Kycx/ysnMf8rJzL/My87/ycjMP8pJTL/JyUy/yMgLVAAAAAANy0usHFeYP8uJzn/Lisy/y4qNf8vKzf/Lys3/y8tN/8nJC3/Myg2/y4iMP8oJS7/Liw0/y8tN/8vKzX/Lys1/y4qNP8uKjT/Lio0/y0pM/8vKjf/JB8s/ysmM/8pJzP/ICAqGAAAAABOREfINyg1/yopOv8qKjX/LCo2/y8rN/8vKzf/MC44/y8tN/8yKz3/Myw9/y8uOP8vLTT/MCw3/y8rNf8vKzX/Lio0/y4qNP8uKjT/LSkz/yciL/8kIC3/LSg1/yckMOAAAAAAAAAAAG1daeAqHin/KCU0/yQjM/8qJzb/Lik2/y4qNv8tLDX/Ly05/zArO/8wKzv/MCw4/zAsN/8yKzf/MSo1/zEqNf8xKjX/Mis2/y8pNP8uKDP/Ix8s/ykkMf8rJjP/ISAtoAAAAAAAAAAAJycywCEdK/8nITL/KiM2/ygiMf8mIy//KScz/y0oNf8vKjf/MCw4/zIrOP8yKzf/MCw2/zIrNv8vKzX/Lys1/y8rNf8vKzX/MSo2/y4nMv8kIC3/Kyc0/ycjMP8fHCtkAAAAAAAAAAAAAAAAGh0xTiIdMtMlHTH/JyEx/yckMv8pJzX/IyEt/yYkMP8wLDj/Mis4/zAqN/8uKTb/Lik2/zEqN/8wKjX/Lyk0/zIrN/8uKjT/JyMu/yUhLv8qJjP/JiEu/yAgKjAAAAAAAAAAAAAAAAAAAAAAgICAAiEhMlYhIS/ZHx8t/yEhLv8rKTX/LSs3/ygkMP8pIzD/KyUy/y4pNv8uKTb/Lys3/zAsNv8xLTj/LCgy/y0pM/8mIi3/JSEu/yomM/8nIzDsgICAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAQeIC9nICAv5SEhL/8lIzH/KScz/yYjL/8nJDD/JyIv/ykkMf8sKDT/Lyo3/y4qNv8vKzX/JyYv/yQjLP8sKDL/LSkz/yckLrAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcHDkJHBwoeB8dLO8hHyz/IB4q/yIgLP8kIC3/JyIv/yUjMP8nJTH/JCIu/yMiLP8fHij/IyEr/ygkLv8oJC7/JiQveAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAICAwEBwaJYkbGiX2Hx0p/yIfLv8iHy7/IyEv/yMhLf8jIS3/IiEq/yEiLf8hISz/IR8p/yIgKv8kJCxAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB8fMxkdGyeYHx0p/yEfLP8iHy7/ICAs/yAhLP8hIiv/HR0p/x4eKf8gHij/IB4ozCAgQAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAqIzIkIR4qoh8dKv0hHyv/IR8r/yAhLP8gISz/Hx8r7B4eJWaAgIACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKiQ3KiglMrMgHir/Hh4q/SAfKpYoKDYTAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACoqMzwnJzE0AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="],[43,25,"AAAAAAAAAABkUE6Pa1VS8j8xOOU3LTLYNCgwyzswN749MTixPjM7pD0zOpY9NDyJQDU8fEA1PG9BNDliPzM8VUA1PEhBND07RDM+LUA4QCBDQ0MTQEBABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAbVhXsIFpY/93ZGT/dmVn/2VVV/8+LzH/UUJE/0M2Of86LzT/MSgq/y4mKf8zLTH/OTQ5/zkzOv86NDz/OjM8/zsyPP89Mzz/OzA3/zgqMP8+LzP5RDQ67EY1Pd9INT7SSDU+xEg4P7dGNjyqRDQ6nUAzOZA6MzeDMicrdnJmaGl+bXNbeWlsTlZHS0FxXWI0dmJpJ3ZiYhqJdnYN////AQAAAAAAAAAAAAAAAL+qqdCEZ17/gGZi/35nZP94YmL/ZlFQ/3toZv98amn/dWVn/2pbXP9PQ0b/QTU5/0o/Q/9IPUH/SDtA/0o8Qv9NP0X/Sz5F/0EzOf8/MTb/Nicq/zooLf88JzD/Pyoy/0ItNf9BLTT/QC40/0IwNP9PP0H/VkZI/25cX/98aWr/fGlq/3ZiZP9mUFL/fWVm/4Jqav+Famr/hWxq/4d4fIgAAAAAAAAAAAAAAADav7jwiWld/39iWf+AZmD/dmFc/2xXUf99aWP/e2Vi/3xmZv92YGL/X0tR/2tWWf96ZGX/e2Rm/3xlZf98ZWX/fGRm/3tmaf9YREr/eWdq/3djZv97Z2r/f2pw/35pb/9+aG//f2tv/3hkaP9rWVv/eGVm/3VeX/98YmP/fWRl/3xnZP97ZmX/aFBP/31kYf+FaWP/lHZz/410cP+jko2YAAAAAAAAAABwYGAQ68u7/6iIev+4mY7/hWtj/3llX/9yXVX/inRq/4NsZv98ZGT/e2Nl/19LT/9zW13/gmhm/4Foaf+DaGf/gmZl/39kY/9+Y2b/WUFE/3lhZP98ZWb/hW1t/4ZxcP+GcXD/hnFw/4Zwcf96ZGX/b1tc/3xmZv99Y2H/gGRh/4dqZ/+WfXn/jXZ0/2hQUP99YV7/ooJ8/6GBe/+bgHr/zLyssAAAAAAAAAAAenBwMOvLuv+tjH3/1LKo/45zbf98ZWH/hG5k/6eOgf+jiH//hWpm/39lZP9fSE3/e2Nl/4hsbP+Oc3T/knZ2/4tubf9/Y2L/fWJm/1xCRv96YmT/fWVk/4RtaP+GcGj/inNs/5iBfP+Kc3D/emRh/25aVv98ZWL/fGNe/5Z6dP+liIH/pYqD/5Z8eP9qUlL/gGRh/6OBe/+ggXj/ooZ+/8m4qMgAAAAAAAAAALapplDSsZ//qol5/9Szpv+Sd2//eGFc/410af+ojH3/qYp+/4xtZv+FaWX/YEpM/4Vtbf+ni4j/qY6N/6uOi/+cf3z/f2Ni/39lZf9eRUb/e2Fi/492cv+ZgXf/nYR5/6OIff+rk4r/noZ//31oZP9vW1f/fGRg/3xjXf+egXr/qYqB/6eKgP+cg3z/bVVT/4xwbf+ohn7/o4N7/62RiP/Kt6bYAAAAAAAAAAC7pJlwyKaU/6WFdf/Ss6P/k3Zs/3ZaVv+fgXr/qot9/62Ngf+UdGv/h2tm/2ZQTv+ehYH/qIqF/6eLhf+miYT/ooaA/4luav+AZmP/XkZE/3tiXv+ihn3/qIt+/6eKff+pjID/p4uA/6eMhf94YmH/b1hX/3xjYP98Y1z/oIN3/6iKfP+ni37/oId//3BYU/+Xe3b/rIqC/6qKf/+9oJT/zLWk6AAAAAAAAAAA7cy4kMSijv+oinn/0LGf/5d4bv91VFD/ro2I/6uKgv+ykYn/o4N8/4pvaf9sVE//rJGM/6yOhf+mioL/poqC/6WJgf+UeXP/eWBc/15HQv+LcGr/o4R5/6WGef+oiX3/qIl+/6mKf/+lioP/dWBg/29YVv98Y1//gmdg/6WIfP+pi33/qIt//6SJgf9uVk//nYJ6/6qLgP+tjYL/yaqc/8ytnfgAAAAAAAAAAObEr7C4lYL/pYp4/8yunP+ae3D/dVVP/7GQi/+ujof/tJSN/6yOh/+Mc23/a1NN/62QiP+rjYL/pop+/6WJf/+hhXz/mX52/3deWP9fSEL/jnNq/6SFev+piX3/p4d8/6eHff+mhn3/pIiB/3VfX/92Xlz/gmdh/4VpZP+nioD/qoyA/6iMgf+ojYX/a1NL/6CFfv+pin//ro+B/8qsmv+/oYz/n5+fCAAAAADatqHIrYl2/6qPff/DppT/oIF4/35fWP/AoZr/sJKL/7GTi/+wk4z/inFr/29WT/+nioP/pod8/6SHe/+jhn3/oIR7/5h9df9yWVP/Z1BJ/6GGfP+lhnv/poZ7/6eHfP+nhn3/pYV8/6SHgP91Xl7/f2Zk/4twav+McG3/p4qA/6uNgv+pjIL/qo6H/3ZeVv+jiH//p4qA/62OfP/DpIz/uJqB/5ePhyAAAAAA06+a4KeDb/+wlYP/up6N/5+Cef+Rc2z/xaed/7GTiv+vkIf/qo2F/4lwaf9/ZF7/pYV8/6ODd/+ghXn/oYV8/5+De/+af3b/dlxY/2RNRf+jiHv/pod8/6eHff+oiH3/p4d9/6aFfP+liID/dl5e/4hubf+Rc27/kHVv/6iLgf+qjoL/qY2D/6qQhv+CamH/pImB/6iLgf+qiXr/vJyD/7OVev+WiYA4QEBABL+bh/uhfWr/uJ2M/7qfj/+cgHj/pIiA/8Gkmf+xk4n/r5GH/6mMgv+Odm3/iW5m/6SDe/+hhHf/oIV5/6GFfP+ihX3/oIR//3lfW/98Zl3/ooh7/6eIfP+oiH7/qIh+/6iIfv+nhn3/p4eB/3deX/+Td3f/lnhz/5R6dP+pjob/qY2C/6iNg/+qkIf/hmxj/6aLgv+oi4P/qoh8/7SSf/+0l4D/nI6HSEhAQCDLqZT/mHRh/5d8bP+YfW//gGVd/7yhmP+7npL/sZOI/6+Sh/+qj4X/iXFo/4puZ/+jgXn/ooV5/6GHev+ih33/pYmA/6qOif+AZmL/hWxk/6mNfv+oiHv/qYh//6mJf/+oiH7/p4d9/6eHgf97YWD/mHx6/56Ae/+Yfnj/qY6G/6mNg/+pjYT/q5CH/4htZP+eg3v/qI2F/6qKgP+xkoX/tpyK/2tgYFh0bGhA6cax/8Wgj/+kh3n/oYh6/5N5cP+UenD/uZyQ/6+Rhf+nioD/j3Rq/3hgV/+Lb2f/o4F5/6OGef+hiHv/o4l+/6mNhP+mi4X/fmVh/4ZtZf+minv/qYh7/6uIgP+qiYD/qIh+/6eHff+oiIL/f2Vi/5N3dP+YenX/n4R+/6mOhP+pjYP/qYyD/6qOhf9+Ylv/e2Fb/45ybf+XenL/pYl//6GKe/8nICBoxbevYOfFr/+xi3z/ooV4/56Fd/+Ve3H/rZOG/6+Shv+pi4D/oIF3/4dsYf99ZVr/kHRr/6KDef+jhnv/ool9/6WKf/+rj4b/m396/39lYf+Ib2f/qox+/6uHe/+qhn7/qId+/6iIf/+mhn3/qIqD/31mYf+Fa2b/iGpl/5yCfP+ojYP/qIuB/6aJf/+miX//fWJa/4ZrZ/+Lbmj/jm9m/72ilf+9o5T/LSYoeL2pmYDiv6r/rIl6/6CEd/+ehXX/j3Zo/7KWif+pin//qYh+/6SFe/+Pcmf/d15S/5Z7cf+jhnz/pIh9/6SJfv+mioD/qY2F/490b/9+ZWH/jnNr/6aIev+riHz/rIiB/6eFff+mhX3/n394/5h9df9xXFT/gGli/4drZf+TeXD/oIN5/6KEef+khXr/p4h9/3xeV/+BZmP/k3Ru/6qJff/cwK7/u52L/2BXVZDax7ag4L2p/6uHe/+egXf/mYBx/4NqXP+7npL/pIJ5/6iEfP+mhHv/j3No/4BmWv+rkYX/ooZ7/6WJfv+min//p4uC/6mMhP+Mb2j/g2dj/5J2bv+dfnD/o392/6aBev+nhX3/p4d+/5h5cf+XfHT/bFlQ/4JrY/+Ncmn/jXVq/6OGfP+lhXv/p4Z7/6mHff+BYl3/gmdm/5p6dP+rin3/4cOx/72eif9pYFqoz7urwNa0oP+lgHX/l3px/5N6bP+Dalz/yayg/6OBeP+ognv/poR8/5BzaP99ZFj/sJaK/6WLf/+mjID/pouB/6eLgv+qjIT/mXx1/4ptaP+YenP/qoh+/6aCeP+qhX//p4Z+/6aGfv+lh3//ood//3FdVP+Mdmz/l31z/4dtYv+jhHr/pYV6/6eHe/+ph37/hmdm/39lZv+bfHb/qId6/97Arv+xkn3/e3BruKujneDCrJ//nH5v/5V3a/+WeG//jG5l/8yvpP+hgXf/pYR6/6SGfv+ReHD/d2BY/7CYjf+ojoL/p4yB/6eLgf+niYH/p4iA/5Bya/+EZmH/nn94/6qKf/+rioD/qYeA/6eHf/+mh3//pYeA/6GFf/90X1f/kXhw/5p7cv+HaV7/pIN4/6WEef+mhnr/qYmB/4Rqa/+Aamr/moB3/6KGev/RtaX/pYRw/6SWk8gfKDOMWVhYtH5waNZ9a2f3dmJk/2hPTP+/n5f/poN1/6aGdf+kh3v/oomC/4VtZP+zmI3/qo2C/6iMgf+oiX//p4h//6aHf/+Ob2n/iWpk/59/ef+oiH7/qYmA/6mIgf+nh4D/p4iA/6aIgf+ihoD/fF9a/5d3cf+jfXf/l3Jo/6SBdv+lg3j/poR4/6iIff+Ga2z/hnNx/5yEeP+jh3v/0q+e/6WEc/+fk5LcAAAAAAAAAAAAAAAA////AR8fKRlBND07up+fXaeHfoCniXuiqY6GxJaBfuZ8ZV3+tpiM/6iLf/+pi4D/qIl+/6eGff+mhX3/impj/5Fxa/+ggHn/o4N6/6aGfv+mh3//p4iA/6eJgP+nioP/pouF/4FlYP+cenT/p4F4/6N+c/+kgXX/pIJ2/6WCdf+mg3b/im5s/417ev+dioD/pol9/82unf+PeHD/Wlhf6AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAcVVxCbKUjiupi4FNqIqBb6aIgJCmhYC0p4eB1otrZPeYeHL/ooF6/6WDfP+lhX7/pIZ//6WIf/+miYH/poyE/6CNhP95aV//lH91/6eMgP+hgnX/pYN2/6WDdf+kgXP/pYJ4/3FaXP80KzH/RT9B/15UVf9iWVnjKikxvBghLowAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///8BXD09GaCCeTuqhIFdp4OAgKWHg6KniYPEqomF5qqNiP6Rgn//LCgq/y8qKf9DOTb/YVJP/457ev+PeXb0jnh2znppa6c0LDaAGh0pWBokLzEcOTkJAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABxVXEJKiQvKx4hLk0gIjBvHiMxbSEhMEUiIjMeAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=="]].map(([w,h,encoded])=>{
 const m=document.createElement('canvas');m.width=w;m.height=h;
 const ctx=maskContext(m.getContext('2d')),image=ctx.createImageData(w,h),pixels=atob(encoded);
 for(let i=0;i<pixels.length;i++)image.data[i]=pixels.charCodeAt(i);
 ctx.putImageData(image,0,0);
 return m
});
let stride=0,motion=0,sprint=0,partnerX=378,partnerStep=0,partnerPace=0,bagOffset=-21;
function stick(x1,y1,x2,y2,w,color){
 const d=Math.max(1,Math.ceil(Math.hypot(x2-x1,y2-y1)));
 for(let i=0;i<=d;i++)box(Math.round(x1+(x2-x1)*i/d-w/2),Math.round(y1+(y2-y1)*i/d-w/2),w,w,color)
}
function limb(x,y,xx,yy,r,r2,col){
 const dx=xx-x,dy=yy-y,l=Math.hypot(dx,dy)||1,nx=dy/l,ny=-dx/l;
 poly([x-r*nx,y+r*ny,x+r*nx,y-r*ny,xx+r2*nx,yy-r2*ny,xx-r2*nx,yy+r2*ny],col)
}
function dot(x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
function dress(i,x,y,w,h){c.drawImage(actors[i],x,y,w,h)}
const stepAngle=(dist,fast=0)=>dist*Math.PI/(26+fast*10);
// Use the wrist as the single anchor for the suitcase grip. The wheels
// stay on the floor while a change of direction pulls the case behind him.
function barCarry(px,face,scale,hip,shoulder,lean,lift,pace,run){
 const trail=bagOffset*(1+pace*(.11+run*.17));
 const bagX=Math.round(px+trail);
 const sin=Math.sin(lean),cos=Math.cos(lean);
 const sx=-2*cos-(shoulder+37+lift)*sin;
 const sy=hip-2*sin+(shoulder+37+lift)*cos;
 const dx=face*trail*.475/scale-sx,dy=-41.2/scale-sy;
 const aim=Math.atan2(-dx,dy);
 const reach=Math.min(26.68,Math.max(4,Math.hypot(dx,dy)));
 const bend=Math.acos((13*13+reach*reach-13.8*13.8)/(26*reach));
 const upper=aim+bend,fore=aim-Math.asin(13*Math.sin(bend)/13.8);
 const gripX=px+face*scale*(sx-reach*Math.sin(aim));
 const gripY=270+scale*(sy+reach*Math.cos(aim));
 c.save();
 c.fillStyle='#07061470';c.beginPath();c.ellipse(bagX+1,270,10,1.65,0,0,7);c.fill();
 stick(bagX,243,gripX,gripY,2,'#b2b5b9');
 stick(gripX-3,gripY,gripX+3,gripY,3,'#282836');
 box(bagX-7,241,16,26,'#0a0f1b');box(bagX-5,243,12,22,'#70483e');
 box(bagX-1,244,2,21,'#c0895a');
 box(bagX-5,267,3,3,dark);box(bagX+4,267,3,3,dark);
 c.restore();
 return {upper:upper-lean,fore:fore-lean}
}
// Solve the two sleeve joints in the moving torso's coordinate system. This
// keeps a hand on the umbrella shaft when the actor leans or takes a step.
function handPose(hand,u,side,scale,hip,baseHip,shoulder,tilt,lift){
 const dx=(hand[0]-u)*side/scale,dy=(hand[1]-270)/scale-hip;
 const co=Math.cos(tilt),sn=Math.sin(tilt);
 const ax=dx*co+dy*sn+2,ay=dy*co-dx*sn+baseHip-lift-shoulder;
 const reach=clamp(Math.hypot(ax,ay),2,26.79),aim=Math.atan2(-ax,ay);
 const bend=Math.acos(clamp((169+reach*reach-13.8*13.8)/(26*reach),-1,1));
 return {upper:aim+bend,fore:aim-Math.asin(13*Math.sin(bend)/13.8)}
}
const dreamActorTiles=new Map();
function person(u,g,phase,s=1,scale=1,a=0,run=0,grounded=true,jump=0,gesture=null){
 if(!hostFast||g||scale!==1.075||grounded||gesture||!Number.isFinite(phase))return personArt(u,g,phase,s,scale,a,run,grounded,jump,gesture);
 const q=(x,n)=>Math.round(Math.max(0,Math.min(1,x||0))*n)/n;const motion=q(a,4),pace=q(run,2),hop=q(jump,4),step=Math.round(((phase%(2*Math.PI)+2*Math.PI)%(2*Math.PI))*16/(2*Math.PI))%16,face=s<0?-1:1;
 const idle=motion===0?Math.floor(t*4)%16:0,key=[face,motion,pace,hop,step,idle].join('|');let b=dreamActorTiles.get(key);
 if(!b){b=document.createElement('canvas');b.width=128;b.height=150;const out=c;c=maskContext(b.getContext('2d'));c.save();try{c.translate(64,-150);personArt(0,0,step*(2*Math.PI/16),face,scale,motion,pace,false,hop,null)}finally{c.restore();c=out}if(dreamActorTiles.size>=32)dropFirst(dreamActorTiles);dreamActorTiles.set(key,b)}else{dreamActorTiles.delete(key);dreamActorTiles.set(key,b)}c.drawImage(b,u-64,150)
}
function personArt(u,g,phase,s=1,scale=1,a=0,run=0,grounded=true,jump=0,gesture=null){
 if(!Number.isFinite(u))return;
 const base=g?5:0,ink='#161521',fabric=g?'#4c3739':'#43343e',trim=g?'#a57762':'#79606a';
 const slow=Math.sin(t*2.2+g),swing=Math.sin(phase)*a,
 bounce=-(.94+run*1.05)*Math.cos(phase*2)*a,hip=(g?-34:-37)+bounce,
 lift=slow*.46*(1-a),neck=g?-66:-70,shoulder=neck+6;
 const primary=scale===1.08, outfit=primary&&!g&&typeof afterHours!=='undefined'&&chapterNow===4?flags.suit||0:0;
 const carry=primary&&!g&&!(typeof chapterNow!=='undefined'&&chapterNow>=3&&flags.taken)&&!indoors()&&!['plane','river'].includes(room);
 const inBar=carry&&room==='bar',talking=!$('talk').hidden;
 const reply=inBar&&talking&&typeof speaking!=='undefined'&&speaking==='me';
 const nod=reply ? .058*Math.max(0,Math.sin(t*4.7+.35*Math.sin(t*3)))**3 : 0;
 const gaze=inBar
  ?(.013*Math.sin(t*2.31)+nod)*(1-a)+.036*Math.cos(phase*2)*a
  :(talking ? .038 : .012)*Math.sin(t*3.6)+.036*Math.cos(phase*2)*a;
 const lean=a*(.055+.15*run)+(gesture?.lean||0);
 const grip=gesture?.hand?handPose(gesture.hand,u,s,scale,hip,g?-34:-37,shoulder,lean,lift):
   carry&&(inBar||inMuseum()||room==='gate'||chapterNow>=3)?barCarry(u,s,scale,hip,shoulder,lean,lift,a,run):null;
 c.save();c.imageSmoothingEnabled=true;c.translate(u,270);c.scale(s*scale,scale);
 if(grounded){c.fillStyle='#05091680';c.beginPath();c.ellipse(0,0,15+a*4,2.3,0,0,7);c.fill()}
 function leg(j){
 // The stance foot travels back at ground speed, with a smooth return under the hip.
 let p=phase+(j===1?0:Math.PI),v=(p/(2*Math.PI)+.75)%1,stance=.50-.10*run,k=(v-stance)/(1-stance);
 let len=(26+run*10)*stance,air=v<stance?0:Math.sin(Math.PI*k)**2;
 let dx=v<stance?len*(1-2*v/stance):-len*Math.cos(Math.PI*k)-air*(5+run*8);
 let ax=dx*a+j*(1-a)*3,ay=-3.5-air*(6+run*8)*a,tx=j*1.6,ty=hip;
 if(jump){ax+=(j>0?13-ax:-12-ax)*jump;ay-=jump*(j>0?13:5)}
 let d=Math.hypot(ax-tx,ay-ty),h=Math.sqrt(Math.max(0,(g?16:17.35)**2-d*d/4))*(.24+.76*a);
 let kx=(ax+tx)/2+h*(ay-ty)/d,ky=(ay+ty)/2-h*(ax-tx)/d;
 if(g)kx=Math.min(5,kx);let col=j<0?'#2a212f':g?'#a27e72':'#53414b',shade=j<0?'#1b1726':g?'#684f51':'#392c3c';
 for(let [w,cl] of [[1,ink],[0,col]]){
 if(!g){limb(tx,ty,kx,ky,4+w,3.7+w,cl);dot(kx,ky,3.65+w,cl)}
 limb(kx,ky,ax,ay,3.65+w,3+w,cl)}
 limb(kx-2,ky,ax-2,ay,1.4,1,shade);
 limb(kx+2.6,ky+.4,ax+2.55,ay-2,.48,.44,trim);
 limb(kx-2,ky-2,kx+2,ky,1,.4,shade);
 c.save();c.translate(ax,ay);c.rotate(air*(.27+run*.56)*a);
 if(g){box(-3.6,-7,7,8,ink);box(-2,-6,5,6,'#42313a');box(-2,-5,4,1,'#906759')}
 else{box(-3,-3,7,3,shade);box(-3,-4,6,1,'#77606a')}
 poly([-4,-2,3,-2,7,0,8,3,-4,3],ink);
 poly([-3,-1,3,-1,7,1,6,2,-3,2],j>0?'#553e3c':'#2d2330');
 box(3,0,3,1,'#a47962');box(-3,2,10,1,'#13111d');c.restore()
 }
 function arm(far){
 let sign=far?-1:1,sw=swing*sign,hold=carry&&far&&!grip;
 const palm=far?0:gesture?.palm||0;
 const upper=jump?(far?-.7:1.07):grip&&!far?grip.upper:(hold?.61:sw*(.54+.29*run)+.14+.25*run)-lean-.64*palm;
 const fore=grip&&!far?grip.fore:hold?-.13:upper-.37-.89*run*a-.11*Math.cos(phase)*a-1.52*palm;
 c.save();c.translate(far?2:-2,shoulder);c.rotate(upper);
 limb(0,-1,0,14,4.4,3.7,ink);dot(0,0,4.4,ink);dot(0,14,3.6,ink);
 dot(0,0,3.9,fabric);dress(base+3,-4.1,-3.6,8.3,18.4);
 if(outfit){const sleeve=['','#876852','#d1c6b5','#572d42'][outfit];limb(0,0,0,13,3.7,3.1,sleeve);line(-2,0,-2,12,'#20162365');line(2,0,2,11,'#fde2bb40');if(outfit===2)box(-3,7,6,2,'#27202a')}
 c.translate(0,13);c.rotate(fore-upper);
 dot(0,0,3.7,fabric);limb(0,0,0,12,3.55,3.05,ink);
 dot(.1,13.8,1.95,'#965e53');box(-1.3,12,3,3,'#e1aa86');box(1,13,1,2,'#ffc69b');
 c.save();c.rotate(.36);dress(base+4,-4.5,-2.5,10,15);c.restore();
 if(outfit){limb(0,0,0,10,3.3,2.9,['','#876852','#d2c7b6','#572d42'][outfit]);line(-2,1,-2,10,'#2c20264f');box(-3,10,6,2,outfit===1?'#8b7351':'#d8cbbb')}
 limb(-3,10,2.6,10,.55,.5,trim);box(-2,9,1,1,'#e4af79');
 c.restore()
 }
 function body(){
 leg(-1);leg(1);
 c.save();c.translate(0,hip);c.rotate(lean);c.translate(0,-(g?-34:-37)+lift);
 arm(true);
 if(g){
 let flutter=2*Math.sin(phase*2-.6)*a;
 c.save();c.translate(-a*3,-21);c.rotate(-lean*.6+.03*slow+.06*swing);
 let w=22+a*7+4*run;
 poly([-9,-19,8,-19,w*.48,5,-w*.5,5],'#906a5e');dress(13,-w*.50,-7,w,15+flutter*.25);
 c.restore()
 }
 c.save();c.translate(0,neck);c.rotate(.032*slow+.05*swing+.06*a);
 dress(base+1,g?-13:-9,0,g?23:18,g?48:36);c.restore();
 if(!g){poly([-7,-53,7,-53,7,-35,-9-run,-35],fabric);limb(6,-54,7,-35,.8,.6,trim);box(5,-44,1,1,'#d0a06b')}
 if(outfit){
  const coat=['','#695042','#23242b','#392333'][outfit],edge=['','#c79e65','#bbb4a4','#c7a671'][outfit];
  if(outfit===3){
   poly([-7,-42,5,-41,-6,-22,-10-4*a,-26],coat);line(-8,-39,-10-4*a,-26,edge)
  }
  poly([-8,-66,5,-67,8,-60,8,-37,-8,-36],coat);
  poly([-5,-67,7,-66,6,-49,0,-56],outfit===1?'#bba073':'#eee2c8');
  poly([-7,-67,-2,-67,6,-50,-3,-57,-2,-59],outfit===3?'#784558':'#403838');
  line(-5,-65,6,-50,edge);
  for(let j=0;j<3;j++)box(5,-48+j*4,1,1,edge);
  if(outfit===1){line(-6,-66,6,-45,'#382c24',3);line(-6,-66,6,-45,'#956844');}
  if(outfit===2){box(-7,-41,16,3,'#b6aa99');poly([2,-42,9,-41,10,-28,1,-29],'#d4cbb4');box(7,-41,1,12,'#96867c')}
  if(outfit===3){line(7,-52,1,-47,'#b47644');line(0,-47,-5,-49,'#b47644');box(-4,-56,2,2,'#ca966e')}
 }
 if(g){
 c.save();c.translate(-3,neck+4);c.rotate(.24+.06*slow+.12*swing);
 limb(0,0,0,26,1.1,1.1,'#2c2131');limb(.7,0,.7,25,.35,.35,'#dfab76');
 dress(12,-6,20,13,14);c.restore()
 }
 arm(false);
 // Seat the collar over the sleeve and anchor the head to the neck.
 box(-3,neck-3,7,7,'#ac7362');
 c.save();c.translate(0,neck);c.rotate(-lean*.6+gaze+(gesture?.look||0));
 if(g){
 c.save();c.translate(-7,-5);c.rotate(.09+slow*.065+a*(.27+run*.36+Math.sin(phase*2-.87)*.15));
 dress(10,-4,-1,9,20);c.restore();
 }
 dress(base,g?-9:-8.5,g?-16:-17,g?18.7:18,g?19:20);
 if(g){dress(11,-12,-8,7,5);dot(-1.7,-3,.72,'#ffe2bb')}
 else{dot(-1.6,-3.9,.75,'#e8d7cf');box(6.2,-7,1.4,1,'#d9a68c')}
 if(outfit===1){
   poly([-10,-10,-10,-15,-7,-18,0,-19,6,-17,9,-12,12,-10,8,-8,-8,-8],'#271921');
   poly([-9,-12,-8,-16,-4,-18,2,-18,7,-15,8,-12,1,-11,-8,-10],'#926440');line(-6,-16,1,-18,'#cf9e60');line(1,-17,4,-12,'#69422f');line(-6,-10,10,-11,'#bd8556');line(4,-9,11,-10,'#62422e')
  }
  if(outfit===3){
   poly([-8,-11,-10,-24,5,-25,7,-13,12,-12,11,-10,-11,-8,-12,-10],'#10131c');
   box(-7,-22,11,10,'#25202b');box(-6,-22,2,9,'#3f3740');line(-8,-23,4,-24,'#534454');
   line(-7,-13,6,-14,'#965461',2);line(-11,-10,10,-12,'#937461')
  }
 c.restore();
 if(g){dress(7,-6,neck-.6,17,22);limb(-5,neck+2,6,neck+3,1.6,1.7,'#d7b391');limb(-5,neck+1,6,neck+2,.55,.55,'#ffddb5')}
 else if(outfit){
  const a=outfit===3?'#ede0c3':outfit===2?'#d3cfc5':'#59705b';
  poly([-8,neck-1,4,neck,7,neck+2,1,neck+7,-6,neck+4],a);
  if(outfit===1){poly([-6,neck+2,-9,neck+14,-4,neck+9,-1,neck+2],'#344e42');line(-7,neck+1,3,neck+4,'#8c9969')}
  else{box(1,neck+3,6,3,'#1d1824');box(4,neck+4,1,1,'#f3c889')}
 }
 else{
 c.save();c.translate(-1,neck+3);c.rotate(.04*slow+.07*swing);
 dress(2,-10,-3,20,15);c.restore()
 }
 c.restore()
 }
 body();
 if(primary&&grounded){c.scale(1,-.47);c.globalAlpha*=inMuseum()?.062:.115;body()}
 c.restore()
}

function drawHero(px){if(room!=='bar'&&room!=='gate'&&!inMuseum()&&chapterNow<3){let u=px+bagOffset;stick(u,243,px+bagOffset*.42,229,2,'#b2b5b9');stick(px+bagOffset*.56,229,px+bagOffset*.28,229,3,'#282836');box(u-7,241,16,26,'#0a0f1b');box(u-5,243,12,22,'#70483e');box(u-1,244,2,21,'#c0895a');box(u-5,267,3,3,dark);box(u+4,267,3,3,dark)}
 person(px,0,stride,dir,1.08,motion,sprint);
}

;
// Small texture atlases decoded synchronously before the first dialogue.
const barArt=(()=>{
 function decode(w,h,pixels){
  const v=document.createElement('canvas');v.width=w;v.height=h;
  const ctx=maskContext(v.getContext('2d')),rgba=ctx.createImageData(w,h),s=atob(pixels);
  for(let i=0;i<s.length;i++)rgba.data[i]=s.charCodeAt(i);
  ctx.putImageData(rgba,0,0);return v
 }
 return [decode(176,47,"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAEAAAABAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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"),
 decode(352,96,"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAEAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAABAAAAAQAAAAEAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAIAAAACAAAAAgAAAAIAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAYAAAAKAAAACVVVVAwAAAAEAAAAAAAAAAQAAAAEAAAABAAAAAQAAAAFVVVUDgIAAAoAAAAKAAAACqgAAA1UAAAOAAAACgAAAAgAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAEAAAABAAAAAQAAAAEAAAABAAAAAQAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAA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AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAA/wAAAVWqVQOAQIAEqqpVA4CAgAL/gIAC/4CAAv+AgAJVVVUDgICAAoCAgAL/AAAB/wAAAf8AAAGAgIACgICAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP8AAAH/AAAB/wAAAf8AAAGAgIACgICAAqpVVQOqqlUDqqpVA6qqVQOqqlUDqqpVA7+AgAS/gIAEqlVVA6pVVQOqVVUDqlVVA6pVVQOAgIACgICAAv8AAAH/AAAB/wAAAf8AAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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"),
 decode(88,46,"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAXhPUPWlcmn2mGhn9mdKTjQAAAAAAAAAAAAAAAB2Tk/vZUJLOgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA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")]
})();

;
/* Cast of the night bar. Side profiles and portraits share the same cast sheet. Feet are always at y=0. */
(()=>{
'use strict';
const palettes={
  xue:      ['#484450','#252435','#9e9b96','#ffdc9c','#f3b78f','#fff0c1','#c67460','#261525','#563042'],
  barkeeper:['#31504a','#192d37','#61766a','#dabc7e','#df976e','#ffcd98','#aa5452','#291d2d','#6a4040'],
  drunk:    ['#9d493d','#5d2b37','#e18155','#ffc56c','#f09b77','#ffc89a','#b94d4a','#692d28','#c16437'],
  friend:   ['#384564','#20273e','#767f95','#8acacc','#bb795f','#eaa879','#874046','#191929','#42536a']
};
const ink='#171523',cream='#fff1d7',shadow='#371e34',sin=Math.sin,cos=Math.cos;
const gestures=Object.create(null);
function puppet(c,role,t,w,a,talking,portrait) {
 const [coat,dark,light,trim,skin,bright,blush,hair,hairLight]=palettes[role];
 const xue=role==='xue',bar=role==='barkeeper',lush=role==='drunk',pal=role==='friend';
 const b=(x,y,s,h,col)=>{c.fillStyle=col;c.fillRect(x,y,s,h)};
 const p=(col,...pts)=>{c.fillStyle=col;c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fill()};
 const dot=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()};
 function stroke(x,y,u,v,r,s,col){
   const d=Math.hypot(u-x,v-y)||1,n=(y-v)/d,m=(u-x)/d;
   p(col,x-r*n,y-r*m,x+r*n,y+r*m,u+s*n,v+s*m,u-s*n,v-s*m)
 }
 const phase=t+(xue?.5:bar?1.5:pal?2.4:.1);
 const breath=sin(phase*2.25),bob=sin(phase*1.65),swing=sin(w)*a;
 const speaking=(!portrait&&talking)?1:0;
 const blink=!portrait&&(phase%3.58<.12);
 const rise=portrait?0:breath*(1-a)*.4-Math.cos(2*w)*a*.84;
 const neckY=(xue?-70:bar?-71:pal?-72:-67)+rise;
 function head(){
  const col=bar?0:lush?1:pal?2:3;
  c.save();
  c.imageSmoothingEnabled=true;
  if(portrait){
   c.drawImage(barArt[1],col*88,0,88,96,-11,-19,22,24);
   c.restore();return
  }
  const angle=bar?.038*bob:pal?-.038+.031*breath: xue?-.056+.02*breath:.057*bob;
  c.rotate(angle+react*.027*sin(phase*5.85));
  c.drawImage(barArt[0],col*44,0,44,47,-11,-19,22,23.5);
  if(blink&&!pal&&!lush){
   const y=xue?-7.26:-7.84;
   stroke(4.61,y,6.55,y,.68,.42,xue?'#e4ad85':'#d99070');
   stroke(4.4,y+.35,6.7,y+.29,.16,.23,'#593742')
  }
  if(xue){dot(-.5,-4.14,.71,'#ce8756');dot(-.57,-4.3,.44,'#ffe8a1')}
  const mouth=react*(.5+.37*sin(phase*13)+.13*cos(phase*7.8));
  if(mouth>.18){
   if(lush){
    const lip=.5+1.15*mouth+.4*song;
    p('#6a3236',4.32,-3.24,6.88,-2.86,6.49,-2.74+lip*.85,5.61,-2.9+lip,4.75,-3.02+lip*.6);
    stroke(4.48,-3.18,6.67,-2.88,.23,.27,'#f2d7b6')
   }else{
    const mx=pal?6.2:xue?6.36:6.28, my=bar?-3.11:xue?-2.78:-2.79;
    stroke(mx-1.2,my,mx+.59,my+.07,.13,.22+mouth*.39,xue?'#98344d':'#71383a')
   }
  }
  c.restore()
 }
 // Gesture intensity lags a change of speaker. A long gap means a new scene.
 const ease=z=>{z=Math.max(0,Math.min(1,z));return z*z*(3-2*z)};
 const pulse=(z,start,inTime,hold,outTime)=>ease((z-start)/inTime)-ease((z-start-inTime-hold)/outTime);
 const singing=!!(speaking&&lush&&typeof songLine!=='undefined'&&songLine);
 let react=speaking,song=+singing;
 if(!portrait){
  const last=gestures[role],dt=last?t-last.t:-1;
  if(dt>=0&&dt<.5){
   react=last.react+(react-last.react)*(1-Math.exp(-dt*8));
   song=last.song+(song-last.song)*(1-Math.exp(-dt*5))
  }
  gestures[role]={t,react,song};
 }
 const sip=pal&&!portrait?pulse(phase%9.4,4.55,.93,.76,1.02)*(1-react):0;
 const toast=lush&&!portrait?pulse(phase%7.3,1.82,.79,.7,1.24):0;
 const shift=portrait?0:pal?-.021+.043*sip:bar?.048-.055*react: lush?.043+.067*bob-.065*song:.042*a-.016*(1-a);
 const cloth=bar?'#34463f':pal?'#333f57':lush?'#824137':'#47404c';
 const fold=bar?'#203032':pal?'#23293c':lush?'#502935':'#292536';
 const edge=bar?'#778173':pal?'#63738c':lush?'#b56446':'#7a6d72';
 function leg(j){
  // One complete step is 26 world pixels. Keep the stance shoe fixed in world space.
  const v=((w/(2*Math.PI)+(j===1?.75:.25))%1+1)%1;
  const air=v<.5?0:sin((v-.5)*Math.PI*2)**2;
  const u=v<.5?13-52*v:-13*cos((v-.5)*Math.PI*2)-air*4;
  const rest=pal?(j<0?5.7:-3.4):lush?(j<0?-6.7:6):j*(xue?3.4:5);
  const ax=rest*(1-a)+u*a,ay=-3-air*6.5*a;
  const hx=(pal?-j:j)*1.8,hy=-37+rise;
  const dx=ax-hx,dy=ay-hy,d=Math.hypot(dx,dy)||1;
  const bent=(1-a)*(lush?(j>0?3.8:1):pal?(j>0?.55:2.1):1.15)
    +a*Math.sqrt(Math.max(0,17.5*17.5-d*d/4));
  const kx=(ax+hx)*.5+dy*bent/d,ky=(ay+hy)*.5-dx*bent/d;
  const base=j<0?'#272131':(lush?'#50404a':xue?'#463c4d':'#343245');
  const shade=j<0?'#191726':(lush?'#332632':'#262234');
  const rim=j<0?'#514250':(xue?'#817077':pal?'#665e73':'#946f67');
  const width=pal?.37:bar?.5:0;
  for(const r of [.92,0]){
   const k=r?ink:base;
   stroke(hx,hy,kx,ky,4.8+width+r,3.48+width+r,k);
   dot(kx,ky,3.48+width+r,k);stroke(kx,ky,ax,ay,3.48+width+r,3.11+width+r,k)
  }
  stroke(hx-2.8,hy,kx-2.3,ky,1.46,1.12,shade);
  stroke(kx-2.3,ky,ax-1.9,ay,1.19,1,shade);
  stroke(kx+2.91,ky+.7,ax+2.61,ay-3,.5,.32,rim);
  stroke(hx+3.48,hy+2,kx+2.84,ky-.7,.43,.33,rim);
  stroke(kx-2.8,ky-1,kx+2.4,ky+.54,.78,.25,shade);
  stroke(ax-3.2,ay-3.5,ax+2,ay-1.7,.8,.25,shade);
  c.save();c.translate(ax,ay);c.rotate(air*(.33-.27*cos(w)*j)*a);
  p(ink,-4,-1.7,2,-2.35,4,-1,7.6,.2,8,2.6,3,3,-4,3);
  p(j<0?'#392833':xue?'#463444':'#62403c',-3,-1.7,2,-1.6,7,.7,6.3,1.5,-3,1.5);
  b(-3,-3,6,1.65,shade);b(-3,-3.1,5.5,.66,rim);
  b(3,-.18,2.5,.66,j>0?'#bd8a6d':'#855f5c');
  if(xue){b(-4,1.25,2.4,1.75,ink);b(1,-1.46,1.94,.7,'#c8986f')}
  c.restore()
 }
 function jacket(){
  const hem=xue?37:bar?36:pal?42:34;
  const side=bar?11.6:pal?10.2:10;
  const slit=xue?-11.6-1.62*a:pal?-12.4:-10;
  p(ink,-side,9,-7,4,-3,1,2,.5,7.4,3.6,side,10,side-.44,20,10.2,hem-.25,4,hem+1,-1,hem-1,slit-1,hem,-side,21);
  p(cloth,1-side,9,-6,4,-2,2,1,1,7,4,side-1,10,side-1.6,20,9.2,hem-1,3,hem-.15,-3,hem-2,slit,hem-.75,1-side,22);
  p(fold,1-side,9,-4,5,-3,16,-6,25,-2,hem-2,slit,hem-.75,1-side,22);
  p(edge,-side,9,-6,3,-1,2,-6,5,1-side,13);
  p(fold,4,15,side-.9,9,side-1.6,21,9.25,hem-1,6.2,hem-1);
  stroke(8.5,21,9.3,hem-2,.72,.43,edge);
  stroke(-8.5,hem-1,1,hem-1.6,.43,.35,edge);
  p(bar?'#dfc4a0':lush?'#d2a275':pal?'#718094':'#e4d4be',-5,3,0,1,7,4,6,xue?18:15);
  p('#945e52',-3.1,-4,4,-4,5,3.6,2,6,-3,3);
  p(skin,-2.6,-2,4.5,-2.5,4.54,4.2,3,5.6,-1,3.5);
  p('#fff1d6',-5,3,-3,1,3,6,1.8,9);
  p('#ffebc8',5,5,6,3,8,5,7,9);
  if(xue){
   // High collar and silk-faced lapels, matched to the dialogue photo.
   p('#777078',-5,2,-8,7,-4,9,-6,9.7,4,21,0,11);
   p('#8b7e7f',5.1,20,7,5.3,9.2,7,8,10,9,10.4);
   stroke(-6.1,4.3,4.5,20.8,.45,.22,'#c3ac97');
   stroke(4.6,21,8.2,10,.33,.29,'#d0b493');
   b(3,6,1,4,'#a84542');b(2.9,6,1.2,1,'#ec9c6e');
   stroke(4.4,21,4.6,35,.62,.36,fold);
   p(fold,-8,26,-1,25,-1,27,-7,28);stroke(-8,26,-1,25,.57,.35,edge);
   p('#352c3a',-6,30,0,27,-3,34,0,35,-9,35);
   for(const h of [22,27,32]){dot(5,h,.81,'#2c1e2e');b(4.74,h-.45,.79,.86,'#d8ad73')}
  }else if(bar){
   p('#863236',-.7,5.7,3.8,7,8,5.4,8,10,4,8.2,0,10);
   stroke(0,6.4,4,7.5,.39,.33,'#db8b65');dot(4,7.7,1.19,'#bb5a42');
   p('#e0ceac',-1,12,1,13,2.2,12,3,15,-1,15);
   b(-3,15,6,1.58,'#607569');b(-3,15,4,.67,'#e2ba87');
   p(fold,6,18,7,8,9,9,8,20);
   b(-10,31,19,2,ink);b(3,31,3,2,trim);
   for(const h of [17,22,27])dot(5,h,.7,'#cc9f67');
  }else if(lush){
   // Short suede flight jacket. The knit waistband sits just above the hips.
   p('#b97f56',1,5,7,5,7,31,3,31);
   p('#d39a62',2,10,5,14,6,28,4,22);
   p('#663135',-7,3,-2,2,3,8,-2,7,-6,11);
   p('#c4714d',-6,3,1,5,2.5,8,-2,6,-6,9);
   p('#c67d56',5,9,6,4,9,5,8,9);
   stroke(2.8,9,3.7,31,.61,.42,'#e2ad77');stroke(6,9,6.8,31,.62,.5,'#562837');
   p('#692e31',-9,30,9,30,9.2,33,1,34,-10,33);
   b(-9,30,17,.9,'#b26048');
   stroke(-3.7,21,-6,27,.91,.86,'#392333');stroke(-2.7,21,-5,27,.47,.47,edge);
  }else{
   p('#495770',-7,5,-9,10,-4,11,-6,13,4,23,0,10);
   p('#1a393e',-9,3,-4,1,3,4,8,2.6,10,6,7,12,-1,10,-7,9);
   p('#3c7674',-7,3,3,6,8,4,9,7,5,9,-6,6);
   stroke(-6,4,4,6,.57,.42,'#7eb4a3');
   p('#315964',1,8,5,9,3.6,24,-1.5,23);stroke(2,10,.4,22,.67,.5,'#508382');
   b(-1,21,4.8,.87,'#63918c');
   p('#202337',-9,28,-2,27,-2,29,-9,30);stroke(-9,28,-2,27,.47,.41,edge);
   for(const h of [25,30,35])dot(5,h,.75,'#838387')
  }
 }
 // Wrist targets drive both segments of the arm. The glass and the fingers
 // use the same local transform, even while turning or drinking.
 function sleeve(far,hx,hy){
  const sx=far?5:-4.9,sy=8.5;
  const dx=hx-sx,dy=hy-sy,d=Math.hypot(dx,dy)||1;
  const r=far?12.9:13.7;
  const bend=Math.sqrt(Math.max(0,r*r-d*d*.25));
  const elbow=far?.64:1;
  const ex=far&&bar?15.5+.27*(hx-12):(sx+hx)*.5-bend*dy/d*elbow;
  const ey=far&&bar?20.5+.34*(hy-12):(sy+hy)*.5+bend*dx/d*elbow;
  const upper=bar?(far?'#ad8a75':'#dfc7af'):far?fold:cloth;
  const lit=bar?'#f8e8c6':far?cloth:edge;
  const sh=bar?'#aa8076':far?ink:fold;
  const fore=bar?(far?'#b87356':'#d49472'):upper;
  for(let i of [.84,0]){
   const col=i?ink:upper;
   stroke(sx,sy,ex,ey,4+i,3.6+i,col);
   dot(sx,sy,4+i,col);dot(ex,ey,3.6+i,col);
   stroke(ex,ey,hx,hy,3.4+i,2.48+i,i?ink:fore)
  }
  stroke(sx-2.5,sy+.4,ex-2.37,ey,.97,.92,sh);
  stroke(sx-3.5,sy-1,ex-3.5,ey-.6,.51,.4,lit);
  stroke(sx-3,sy-2.2,sx+1.2,sy-3.6,.54,.33,lit);
  const ux=hx-ex,uy=hy-ey,L=Math.hypot(ux,uy)||1,nx=-uy/L,ny=ux/L;
  stroke(ex+nx*2.42,ey+ny*2.42,hx+nx*1.67,hy+ny*1.67,1.02,.75,bar?'#955747':sh);
  stroke(ex-nx*2.57,ey-ny*2.57,hx-nx*2.09,hy-ny*2.09,.53,.32,bar?'#f1b782':lit);
  stroke(ex-2,ey-.5,ex+1.39,ey-2.14,.86,.31,sh);
  const band=(from,to,col,width)=>stroke(ex+ux*from,ey+uy*from,ex+ux*to,ey+uy*to,width,width-.22,col);
  if(bar){
   band(-.03,.25,'#ad8979',3.97);band(.01,.18,'#e7c9a4',3.91);band(.04,.1,'#ffefc4',3.78)
  }else{
   band(.82,.99,lush?'#562734':sh,2.96);
   band(.87,.942,lush?edge:pal?'#819aa2':'#cfc3b4',2.86);
   dot(ex+.72*ux,ey+.72*uy,.65,far?cloth:'#d4a976')
  }
  dot(hx,hy,2.38,'#9f574b');dot(hx+.44,hy-.41,1.95,far?'#c5886b':skin)
 }
 function glass(hx,hy,angle,empty=false){
  c.save();c.translate(hx,hy);c.rotate(angle);
  p('#39273b',-4.22,-6.2,4.27,-6.2,3.25,3.8,-3.36,3.8);
  p('#a3c5c688',-3.78,-5.8,3.83,-5.8,2.9,3,-2.84,3);
  if(!empty){
   const level=-1.9,slant=Math.tan(angle)*2.91;
   p('#a24927',-3.21,level+slant,3.2,level-slant,2.5,2.32,-2.6,2.32);
   stroke(-3.14,level+slant,3.14,level-slant,.62,.48,'#ffbe60');
   b(1,1,1,1,'#fda54d');
  }
  b(-4,-6.39,8,1.15,'#fff0d4');b(2,-5,1,6.6,'#f4ebd9a6');
  b(-3,2.7,6,.8,'#acd3d2');b(-2.67,2.6,3,.7,'#ffefd4');
  stroke(-4,-1.9,-1.6,-2.6,1,.8,bright);
  for(let i=0;i<3;i++)stroke(-4.5,-.8+i*1.05,-i*.54,-.42+i*1.05,.78,.48,i===1?'#b5725a':skin);
  c.restore()
 }
 function arms(far){
  if(xue){
   if(far)return sleeve(true,7+10.6*swing,33-2.67*a-1.1*Math.abs(swing));
   const gesture=pulse(phase%8,1.2,1.26,.58,1.27);
   const idleX=12.2-2.18*gesture+1.28*react, idleY=14-9.3*gesture+1.35*breath-.8*react;
   const arm=.38+.51*sin(w-.18),hx=idleX*(1-a)+(-3.5-12*sin(w-.17))*a;
   const hy=idleY*(1-a)+(33.4-4.7*arm*arm)*a;
   sleeve(false,hx,hy);
   c.save();c.translate(hx,hy);c.rotate(1.09*a-.17*gesture*(1-a));
   stroke(0,.7,1.86,-2.59,1.1,.68,skin);stroke(.2,-.6,3.26,-3.31,.96,.61,bright);
   stroke(1.6,-1.8,11,-3.86,.63,.55,'#eadbc3');b(10,-4.55,1.46,1.46,'#ff7542');c.restore();
   const theta=1.09*a-.17*gesture*(1-a),sx=hx+11*cos(theta)+3.86*sin(theta),sy=hy+11*sin(theta)-3.86*cos(theta);
   for(let i=0;i<13&&!portrait;i++){
    const z=(phase*8+i*1.85)%24;
    b(sx+sin(.32*z-phase*2)*(1+z*.087)-a*z*.39,sy-z-2,.76+z*.058,1.67,'rgba(225,220,229,'+(.25-z*.01)*(1-.77*a)+')')
   }
  }else if(bar){
   const cycle=phase%6.7,wipe=(1-react)*pulse(cycle,.04,.7,3.73,.68),inspect=pulse(cycle,4.47,.71,.53,.89)*(1-react);
   const arc=sin(cycle*6)*wipe,hx=14.2+1.8*inspect+.67*breath,hy=13.6-7.37*inspect+1.57*react+.68*bob;
   if(far)return sleeve(true,hx-.55,hy+3.22);
   glass(hx,hy,.26+.24*arc-.38*inspect,true);
   const x=hx-4.57-3.61*inspect-1.28*react+1.75*arc,y=hy+1.2+10*inspect+4.87*react+2.64*cos(cycle*6)*wipe;
   p('#92786e',x-3,y-4,x+3.64,y-5,x+4,y+5,x+2,y+12,x-4,y+8);
   p('#f0ddc4',x-2,y-4,x+3.5,y-4,x+2,y+10,x-1,y+4);
   stroke(x+2,y+2,x+.32,y+7,.64,.35,'#b1aaaa');
   sleeve(false,x,y);stroke(x,y-1,x+2,y-2,1,.78,'#efaf7c')
  }else if(lush){
   if(far){
    const lift=toast*(1-song)+song;
    const cx=20.2-3.4*lift+1.14*breath,cy=13-12*lift-2.36*react+1.84*bob;
    sleeve(true,cx-3.2,cy+.7);glass(cx,cy,.067*bob-.12*lift);return
   }
   const draw=react*(.59+.41*cos(phase*3.48)),hx=3.3+8*draw-3.1*song,hy=22-7.44*draw-3.65*song+.86*bob;
   sleeve(false,hx,hy);
   stroke(hx,hy,hx+3.55,hy-.65-2*draw,1.18,.63,skin);
   stroke(hx+.44,hy+.61,hx+2.44,hy+.7-draw,.73,.66,'#e2a17d');
  }else if(pal){
   if(far)return sleeve(true,3.4,32.24+.41*breath);
   const cx=14+3.5*sin(sip*Math.PI)-1.25*sip,cy=19.74-19.71*sip+.47*bob*(1-sip)-3*react;
   sleeve(false,cx-3.66,cy+1.13);glass(cx,cy,-.61*ease((sip-.56)/.44))
  }
 }
 if(!portrait){
   c.fillStyle='#09081766';c.beginPath();c.ellipse(0,-.8,13+a*4,2,0,0,7);c.fill();
   leg(-1);leg(1);
   c.translate(0,neckY+34);c.rotate(shift);c.translate(0,-34);
   arms(true)
 }
 jacket();
 if(!portrait)arms(false);
 else{
  // Broader shoulders in the 3/4 bust.
  const sh=bar?'#e0bfa7':coat;
  p(ink,-4,4,-13,7,-17,10,-19,19,-6,19);
  p(sh,-5,5,-13,8,-16,11,-17,18,-6,18);
  stroke(-15,9,-8,6,.68,.45,bar?cream:light);
  p(ink,7,5,14,8,17,13,17,18,10,18);
  p(bar?'#b79486':dark,8,6,13,9,16,13,16,18,10,18)
 }
 c.save();if(!portrait)c.rotate(-.13*sip-.17*song-.06*toast+.03*react*breath);head();c.restore()
}
const idleCastTiles=new Map();window.releaseIdleCastTiles=()=>{for(const v of idleCastTiles.values())releaseCanvas(v.b);idleCastTiles.clear()};
window.castDraw=(ctx,role,x,footY,dir,t,walkPhase=0,moveAmount=0,talking=false)=>{
 if(!palettes[role])return;
 if(hostFast&&moveAmount<.01){const key=[role,dir<0?-1:1,!!talking].join('|'),slot=Math.floor(t*12);let item=idleCastTiles.get(key);if(!item){const b=document.createElement('canvas');b.width=128;b.height=150;item={b,g:maskContext(b.getContext('2d')),slot:-1};if(idleCastTiles.size>=16)dropFirst(idleCastTiles,v=>v.b);idleCastTiles.set(key,item)}if(item.slot!==slot){const p=item.g;p.save();p.setTransform(1,0,0,1,0,0);p.clearRect(0,0,128,150);p.translate(64,115);p.scale(dir<0?-1:1,1);puppet(p,role,t,walkPhase,0,talking,false);p.restore();item.slot=slot}ctx.drawImage(item.b,x-64,footY-115);return}
 ctx.save();ctx.translate(x,footY);ctx.scale(dir<0?-1:1,1);puppet(ctx,role,t,walkPhase,Math.max(0,Math.min(1,moveAmount)),talking,false);ctx.restore()
};
window.castPortrait=(ctx,role)=>{
 if(!palettes[role])return;
 ctx.save();
 ctx.beginPath();ctx.rect(0,0,96,96);ctx.maskedPath();
 const bg=ctx.createLinearGradient(0,0,70,96);
 const pal=palettes[role];bg.addColorStop(0,'#231e31');bg.addColorStop(.55,pal[1]);bg.addColorStop(1,'#3a2434');
 ctx.fillStyle=bg;ctx.fillRect(0,0,96,96);
 const lamp=ctx.createRadialGradient(40,42,1,40,42,57);
 lamp.addColorStop(0,pal[2]);lamp.addColorStop(1,'#f39b5500');
 ctx.fillStyle=lamp;ctx.fillRect(0,0,96,96);
 for(let i=0;i<9;i++){
   ctx.fillStyle=i%2?'#f6bd7b47':'#ffe9c326';ctx.fillRect(i*11,8+Math.cos(i*7)*19,2,2)
 }
 ctx.translate(46,60);ctx.scale(2.65,2.65);puppet(ctx,role,1,0,0,false,true);ctx.restore()
};
})();

;
// The three rooms share a cold, rainy night and one native 640 x 360 pixel grid.
const plates={},plateSources={hall:'collection.jpeg',gate:'rain-house.jpeg',salon:'study.jpeg'};
function loadPlate(id){if(!plates[id]){const image=plates[id]=new Image();image.src=plateSources[id]}return plates[id]}
if(!hostFast)for(const id of Object.keys(plateSources))loadPlate(id);
function scenePlate(id,width,build){
 const img=loadPlate(id);
 if(!(img.complete&&img.naturalWidth)){box(0,0,width,360,'#101b21');return false}
 backdrop('plate-'+id,width,()=>{
  c.save();c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';build(img);c.restore()
 });
 return true;
}
function gateScene(time,lit){
 if(!scenePlate('gate',640,img=>{
   // Align the centre seam of the paired doors with the entry point.
   c.drawImage(img,17,0,1638,745,-7,-27,640,284);
   c.drawImage(img,17,745,1638,196,-7,257,640,103);
   c.drawImage(img,1655,0,17,745,633,-27,7,284);
   c.drawImage(img,1655,745,17,196,633,257,7,103);
 }))return;
 // The name becomes legible as the two failing lamps come to life.
 const warm=Math.min(1,lit+(lit>.1&&lit<.73?.18*Math.sin(time*28):0));
 c.save();c.globalAlpha=.26+.74*warm;
 c.font='bold 13px "Songti SC","Noto Serif CJK SC",serif';c.textAlign='center';
 for (let [n,ch] of [...'21克博物馆'].entries()){
  const u=[284,293,306,322,338,354][n];c.fillStyle='#0b1010';c.fillText(ch,u+1,111);
  c.fillStyle='#d9d9bb';c.fillText(ch,u,110);
 }
 c.restore();
 for(const u of [263,377]){
  glow(u,155,31,'rgba(255,162,78,'+(.06+.19*warm)+')');
  for(let j=0;j<16;j++){
   let v=262+rnd(j+u)*54,off=Math.sin(time*2+j)*1.7;
   box(u-5+off+rnd(j)*10,v,3+rnd(j)*5,1,'rgba(255,180,103,'+warm*(.07+.04*Math.cos(time*4+j))+')')
  }
 }
}

;
// Narrow quay between the bar and the gallery. The port slips past behind the rail.
(()=>{
'use strict';
const bronze='#b88151',navy='#0a1426',bay='#274253',amber='#ffa955';
const strings=[[8,0,306,43,40,19],[307,43,579,12,52,22],[307,43,579,12,23,26],[579,12,768,64,43,17],[768,64,990,15,19,25]];
function pier(){
 skyline(0,186,970);
 glow(360,134,136,'#9ebefe27');
 // Harbour gantries, distant breakwater and mooring lights
 for(let [x,h] of [[195,61],[245,41],[375,53],[512,45]]){
  const y=183-h;
  box(x-6,y-9,2,h+9,bay);box(x+5,y-9,2,h+9,bay);
  line(x-9,y,x+27,y-13,bay,3);line(x+15,y-9,x+27,y-9,bay);
  line(x-6,y-9,x+26,y-13,bay);line(x-6,y,x+5,y+14,bay,2);
  line(x+5,y,x-6,y+14,bay,2);box(x+24,y-12,1,15,bay);box(x+23,y+2,3,3,bay);
  box(x+26,y-14,2,1,'#fa926e');glow(x+26,y-14,6,'#ffa98c78')
 }
 for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++)if(i*i+j*j<145&&(i-6)**2+(j+4)**2>125)box(338+i,22+j,1,1,'#d8e7e3');glow(335,26,37,'#e4e6ba48');
 for(let i=0;i<27;i++){let u=130+360*rnd(i+84),v=65+rnd(i+71)*52;box(u,v,33+rnd(i+72)*74,2,'#b7d9e210')}
 wash(0,186,970,68,'#1e465e','#113049','#101e35');
 for(let i=0;i<83;i++){
  let x=i*8;
  if(i%3)reflect(x,187,4,35+rnd(51+i)*30,i%4?'#66abdb':'#eda96f');
  for(let k=0;k<8;k++)box(x+3*rnd(i*9+k),186+rnd(i*24+k)*67,4+rnd(k)*8,1,'#06122872')
 }
}
function pane(x,y,w,h,lit,wood){
 box(x-4,y-4,w+8,h+8,navy);
 surround(x-2,y-2,w+4,h+4,wood,2);
 wash(x,y,w,h,...(lit?['#804138','#e59047','#ffbf65','#944831']:['#132037','#233d54','#2b4558']));
 if(lit)glow(x+w/2,y+h*.55,1.7*w,'#f8963232');
 for(let j=0;j<4;j++)box(x,y+2+j*3,w,2,lit?'#531d247d':'#0d192780');
 box(x+w/2-1,y,3,h,ink);box(x,y+Math.round(h*.34),w,3,ink);
 poly([x,y+h-4,x+w*.7,y,x+w,y,x+w*.3,y+h],lit?'#feecad1e':'#86bfe618');
 box(x-6,y+h+4,w+12,4,ink);box(x-5,y+h+4,w+10,1,wood);
}
function cornice(x,y,w,col){
 box(x-6,y,w+12,9,ink);box(x-5,y+1,w+10,2,col);box(x-3,y+5,w+6,1,col);
 for(let i=x;i<x+w;i+=9){box(i,y+7,5,5,ink);box(i+1,y+7,2,3,col)}
}
function drain(x,y,h){
 box(x-2,y,8,h,navy);box(x,y,4,h,'#2f3641');box(x,y,1,h,'#7b6762');
 for(let i=0;i<h-8;i+=54){box(x-2,y+i,8,5,ink);box(x-2,y+i,8,2,'#665958');box(x-2,y+i,1,1,bronze)}
}
function blossom(x,y,n){
 for(let i=0;i<n;i++){
  const u=x+rnd(6+i)*33-16,v=y+rnd(x*i)*13-6;
  box(u-1,v-1,4,3,i%3?'#2b4440':'#42704d');
  if(i%2===1){box(u,v-1,2+i%2,2,i%4===1?'#e3766c':'#eea043');box(u,v-1,1,1,'#f8dca0')}
 }
}
function awning(x,y,n,u,v){
 box(x-6,y+17,12*n,12,'#180e1ecc');
 for(let j=0;j<n;j++){
  const q=x+j*12;
  poly([q,y,q+12,y,q+6,y+18,q-6,y+18],j%2?u:v);
  line(q+3,y,q-3,y+17,'#ffd79120');
  box(q-6,y+18,12,5,j%2?u:v);box(q-5,y+23,10,1,j%2?u:v);
  box(q-6,y+18,12,1,'#ffcc8d9c');box(q-6,y+19,12,5,'#150b2457')
 }
}
function bar(){
 brick(0,0,149,254,'#392636');
 cornice(-4,62,150,'#62404a');
 for(let u of [6,57,108])pane(u,-8,34,53,u===57,'#795045');
 for(let i=-4;i<141;i+=5){box(i,32,2,23,ink);box(i,33,1,20,'#775449')}
 box(0,31,141,3,ink);box(0,31,141,1,'#8a6851');
 drain(126,68,184);
 // Copper casing and amber transom above the rear door
 box(29,107,89,145,ink);box(31,109,85,141,'#72393a');surround(33,110,81,139,'#af704b',2);
 box(36,113,75,136,'#251b29');pane(42,118,63,17,true,'#713c2c');
 box(39,139,69,110,'#502935');pane(46,146,55,64,true,'#875039');
 for(let i=0;i<6;i++){let u=48+i*9;box(u,195+rnd(i)*5,6,10,'#613028');box(u+1,189+rnd(i)*5,3,10,'#613028')}
 surround(44,220,58,22,'#966044',2);surround(48,224,50,14,'#271c28');
 box(101,194,5,18,ink);box(102,195,3,14,bronze);box(103,196,1,11,gold);
 box(28,248,90,3,'#e39754');box(24,251,97,4,'#4b3541');box(32,252,79,1,'#b47450');
 glow(73,181,100,'#ff8d3f42');awning(24,91,9,'#b05a3b','#75273b');
 for(let i=0;i<26;i++)ivy(8+i*5,1,12+rnd(17+i)*31);
 plant(11,255,51);plant(128,256,35);plant(140,255,53)
}
function florist(){
 const teal='#457070';
 brick(150,48,156,206,'#264248');
 // Stepped mansard, roof tiles and old copper chimney
 box(166,10,22,50,navy);box(164,8,26,6,bay);
 poly([143,58,159,23,292,23,310,58],navy);box(157,19,138,6,'#193047');
 for(let j=0;j<5;j++)for(let i=0;i<13+j*.6;i++){
  const u=159-3*j+10*i,v=25+j*6;
  box(u,v,9,5,rnd(j*7+i)>.66?'#27394a':'#19263b');box(u,v+4,7,1,'#58809446')
 }
 cornice(149,55,159,teal);
 for(let i=0;i<3;i++){
  const a=166+i*48;
  pane(a,72,29,43,i===0,teal);
  box(a-2,110,33,9,'#1e292d');box(a-3,112,35,2,'#a75c43');blossom(a+14,107,26)
 }
 cornice(149,120,155,'#5e755f');
 box(155,147,143,104,'#142631');surround(157,148,139,101,teal,2);
 pane(164,155,79,67,true,teal);pane(256,155,32,79,false,teal);
 // Flower shop
 for(let j=0;j<2;j++)for(let i=0;i<5;i++){
  const x=172+i*15,y=211-j*21;
  box(x-5,y,10,9,'#754038');box(x-6,y,12,2,'#bd7850');
  for(let k=0;k<6;k++){
   const u=x-7+2*k,v=y-8+rnd(x+k)*7;
   line(x,y,u,v,'#314b3c');box(u-1,v,3,3,k%2?'#b94851':'#e37f44');box(u-1,v,1,1,'#ffd595')
  }
  box(x-8,y+9,16,2,ink)
 }
 box(257,210,30,20,'#173537');box(260,193,2,10,bronze);
 surround(166,231,73,15,teal);awning(149,129,14,'#316761','#9d9a68');
 for(let i=0;i<10;i++)ivy(294+i*2,49,17+rnd(i+8)*62);
 for(let [u,h] of [[158,50],[194,29],[229,46],[309,45]]){
  plant(u,255,h);blossom(u,255-h*.82,16)
 }
 // Unlabeled double-sided brass clock
 box(300,87,48,4,navy);line(304,110,330,89,navy,3);
 box(338,87,3,25,navy);disc(339,121,18,navy);rim(339,121,16,bronze);
 disc(339,121,13,'#eab971');disc(339,121,11,'#f3d496');
 for(let i=0;i<12;i++)box(339+Math.cos(i*Math.PI/6)*10,121+Math.sin(i*Math.PI/6)*10,2,2,ink);
 line(339,121,337,114,ink,2);line(339,121,346,116,ink);disc(339,121,2,navy);glow(339,121,32,'#efb86546')
}
function shutterShop(){
 brick(548,12,159,240,'#392737');
 cornice(547,10,165,'#804649');cornice(549,105,160,'#69414c');
 for(let u of [568,616,664])pane(u,34,26,59,u===616,'#844842');
 box(561,127,134,124,navy);
 for(let i=0;i<24;i++){box(568,133+5*i,119,4,i%3?'#323145':'#29283e');box(568,133+5*i,118,1,'#5c4952')}
 for(let x of [554,687]){
  box(x,124,15,126,ink);box(x+3,123,8,125,'#502d38');box(x+7,132,1,116,'#ba7350');
  drain(x+2,128,120);
 }
 awning(541,115,15,'#93364a','#542235');
 for(let i=0;i<9;i++)ivy(548+i*3,25,rnd(i+4)*75);
 // Narrow closed shutters behind a mossy garden wall
 brick(708,76,76,179,'#263344');cornice(706,70,80,'#425264');
 pane(720,92,42,54,false,'#395462');drain(701,11,240);
 for(let i=0;i<18;i++)ivy(710+i*4,67,13+rnd(i*7)*67);
 for(let k=0;k<10;k++)plant(705+k*8,252,26+rnd(k*47)*59);
 plant(553,254,57);plant(568,254,28);
 // Old bicycle leaning against the shutter
 for(let x of [604,655]){
  rim(x,234,16,navy,2);rim(x,234,14,'#606274');
  for(let j=0;j<12;j++)line(x,234,x+Math.cos(j*.524)*14,234+Math.sin(j*.524)*14,'#6e6b744c');
  disc(x,234,2,bronze)
 }
 for(let [a,b,u,v] of [[604,234,618,214],[618,214,647,211],[604,234,626,233],[626,233,615,207],[646,212,626,233],[641,200,655,234]])line(a,b,u,v,'#b67247',2);
 box(607,206,14,4,ink);box(635,199,12,3,ink);box(650,207,14,11,'#614238');box(649,207,16,2,bronze);
 rim(627,233,4,navy);line(624,229,631,237,ink,2);box(629,237,6,2,ink)
}
function gateway(){
 // A line of lamps deep in the passage, framed by wrought ironwork
 brick(773,0,200,254,'#243049');brick(780,0,190,254,'#202739');
 for(const i of [0,5,7,11,16,17,22]){
  const r=99-i;
  disc(886,145,r,[0,7,17].includes(i)?navy:i===16?bronze:'#344257');
  box(886-r,145,r*2,107,[0,7,17].includes(i)?navy:i===16?bronze:'#344257')
 }
 c.save();c.beginPath();c.arc(886,145,76,Math.PI,2*Math.PI);c.lineTo(962,252);c.lineTo(810,252);c.maskedPath();
 wash(810,68,157,185,'#111526','#392635','#bb623b','#f5944a');
 for(let j=0;j<7;j++){
  const r=65-j*7;
  for(let side of [-1,1]){
   const u=886+side*r,v=133+j*10;
   box(u-5,v-9,10,130,'#2d172953');box(u-3,v+2,6,113,'#1b162581');
   box(u-4,v,8,14,'#472030');box(u-3,v+1,6,11,'#ffbf5f');box(u-1,v+1,2,11,'#fff597');glow(u,v+4,21,'#ff8a3973');
   line(u,244,886,216,'#d68a526c',1)
  }
 }
 poly([806,252,875,214,897,214,966,252],'#c38b5d');
 for(let j=0;j<9;j++)box(806,214+j*j*.55,160,1,'#6a38365c');
 glow(886,213,76,'#fff3abb0');glow(886,215,41,'#ffca68c6');glow(886,216,20,'#fff8ceaa');
 for(let i=0;i<17;i++){
  let x=814+i*9;
  box(x,60,2,68,ink);rim(x+4,122,4,ink);box(x,127,162-i*9,3,ink)
 }
 for(let j=0;j<3;j++)for(let side of [-1,1]){
  let x=886+side*(75-j*9);
  box(x,127,3,125,ink);box(x,127,1,117,bronze);rim(x+side*4,154,4,ink);rim(x+side*4,209,4,ink)
 }
 c.restore();
 box(797,126,175,7,ink);box(808,128,162,1,bronze);
 for(let j=0;j<18;j++)ivy(775+j*12,0,8+rnd(j*71)*55);
 for(let j=0;j<8;j++)ivy(777+j*3,97,25+rnd(j)*47);
 for(let x of [800,965]){
  box(x-5,129,10,122,navy);box(x-2,134,5,111,'#495260');box(x-8,232,16,20,navy);
  box(x-9,232,18,2,bronze);box(x-6,234,12,10,'#303042')
 }
}
function land(){
 // Water edge
 box(300,217,280,3,navy);box(303,216,268,1,'#795e56');box(300,232,280,2,navy);
 for(let i=0;i<19;i++){
  let x=306+i*15;
  box(x,216,3,37,navy);box(x+1,219,1,31,'#40465b');if(i%3===0){box(x-1,213,5,41,navy);disc(x+1,212,3,'#815d46')}
 }
 for(let j=0;j<6;j++)chain(304+j*45,211,349+j*45,211,7,navy);
 box(301,248,269,6,navy);
 road(966);
 bar();florist();shutterShop();gateway();
 for(const x of [359,517,761])streetlamp(x,x===761?121:139);
 streetlamp(19,150);
 for(const [x,w,h,tint] of [[76,48,95,amber],[212,49,72,'#ee9564'],[439,60,116,'#5394bd'],[611,88,61,'#e74c62'],[881,62,120,amber],[883,21,75,'#ffe983']])reflect(x,257,w,h,tint);
 for(const x of [19,359,517,761]){reflect(x,254,17,114,amber);reflect(x,255,6,79,gold)}
 for(const [x,y,x2,y2] of strings){
  chain(x,y,x2,y2,8,navy);chain(x,y+4,x2,y2+4,4,navy)
 }
 for(const [x,y,x2,y2,dip,dx] of strings){
  chain(x,y,x2,y2,dip,navy);
  for(let u=x+11;u<x2-3;u+=dx){let k=(u-x)/(x2-x),v=Math.round(y*(1-k)+y2*k+dip*4*k*(1-k));
   box(u-1,v,3,5,ink);box(u-1,v+4,3,2,bronze);disc(u,v+7,2,'#fcbd65');glow(u,v+7,17,'#ff985331')
  }
 }
 grain(0,0,966,360,10300);
 wash(0,300,966,60,'#0e122200','#080f20a6')
}
window.laneScene=(ctx,t,cam)=>{
 ctx.save();ctx.imageSmoothingEnabled=false;
 const shift=Math.round(cam*.48);ctx.translate(-shift,0);
 backdrop('lanePort',966,pier);
 for(let j=0;j<118;j++){
  const x=rnd(j*31+51)*482+75,y=188+rnd(j*3)*60;
  box(x+Math.sin(t+j)*3,y,3+2*Math.sin(j*.74+t),1,j%9?'#69b5cf3d':'#ffdc9c4c')
 }
 let u=130+(t*6+72)%470,v=Math.round(195+Math.sin(t*1.6));
 poly([u,v,u+54,v,u+46,v+6,u+5,v+6],ink);box(u+7,v-6,34,6,'#284158');
 box(u+27,v-13,10,7,navy);box(u+26,v-14,12,2,'#947868');box(u+30,v-26,1,13,navy);
 for(let j=0;j<6;j++)box(u+10+j*5,v-5,3,2,gold);
 box(u+29,v-11,7,3,amber);glow(u+33,v-8,16,'#ffc05269');
 ctx.translate(shift-Math.round(cam),0);
 backdrop('laneLand',966,land);
 for(const [x,y,x2,y2,dip,dx] of strings){
  for(let u=x+11;u<x2-3;u+=dx){
   if(u-cam>665||u-cam< -25)continue;
   let k=(u-x)/(x2-x),v=Math.round(y*(1-k)+y2*k+dip*4*k*(1-k))+7;
   ctx.globalAlpha=.72+.28*Math.sin(u*.032+t*1.35);
   glow(u,v,19,'#ff9e4e91');glow(u,v,7,'#ffda86b2');box(u-1,v-1,3,3,'#fff8ad')
  }
 }
 ctx.globalAlpha=1;
 for(let x of [19,359,517,761,884]){let y=x===19?150:x===761?121:x===884?205:139;
  glow(x,y,58,'rgba(255,171,73,'+(.17+.042*Math.sin(t*2.1+x))+')')
 }
 ctx.restore()
}
})();

;
// Keep architectural detail behind the actor planes. Windows are live, even in close-up.
function wetPane(u,v,w,h,count,seed){
 for(let j=0;j<count;j++){
  const i=seed+j,phase=(t*(.06+.42*rnd(i+64))+rnd(i+45))%1;
  const a=u+Math.floor(w*rnd(i+40));
  const b=v+Math.floor((h-5)*(j%3?phase:phase*phase));
  box(a,b,1,2+3*rnd(i),j%3?'#ccf3fa17':'#d4f1f823');
  if(j%3===0)box(a,b+4,1,1,'#cff9ff66')
 }
}
function driftingDust(u,v,w,h,seed,count){
 for(let j=0;j<count;j++){
  const i=j+seed,p=(rnd(i+52)+t*(.007+.018*rnd(i+452)))%1;
  let a=u+w*rnd(i*22)+4*Math.sin(t*.48+i)+2*Math.cos(8*p+i),b=v+p*h;
  if(a<cam-45||a>cam+685)continue;
  const bright=.08+.36*Math.sin(Math.PI*p)*(.5+.5*Math.sin(t*1.32+i));
  box(a,b,1,1,'rgba(228,235,215,'+bright+')')
 }
}
function sideDoor(){
 // Painted timber, old pebbled glass and a worn porcelain sign.
 const u=1216;
 box(u-49,81,98,158,'#080c0f');wood(u-47,83,94,155,'#2b2521');
 surround(u-46,84,92,155,'#635344');surround(u-44,85,88,155,'#141517',2);
 for(let d of [-1,1]){
  box(u+43*d,86,2,153,'#4e4236');box(u+40*d,90,1,144,'#161b1c');
  box(u+39*d,90,1,144,'#706459')
 }
 for(let y of [80,84,88]){box(u-50,y,100,4,'#141416');box(u-49,y,98,1,'#635a49');box(u-48,y+1,96,1,'#383029')}
 wood(u-37,93,75,145,'#1e2927');
 for(let j=0;j<18;j++)box(u-35+4*j,93,1,142,'#0b16172f');
 for(let dy of [101,182]){
  let h=dy===101?72:46;
  surround(u-31,dy,62,h,'#0a1215',2);surround(u-29,dy+2,58,h-4,'#4e5143');
  if(dy===101){
   wash(u-27,dy+4,54,h-8,'#293d40','#56615a','#2d3c3c');
   grain(u-27,dy+4,53,h-8,1600);
   for(let i=-25;i<27;i+=3)box(u+i,dy+4,1,h-8,'#17282b41');
   for(let d of [-1,1])box(u+15*d,dy+4,2,h-8,'#172320');
   box(u-27,dy+18,54,2,'#172320');box(u-27,dy+52,54,2,'#172320')
  }else{wood(u-27,dy+4,54,h-8,'#15211f');surround(u-23,dy+8,46,h-16,'#323936')}
 }
 box(u-21,128,42,17,'#0c1516');surround(u-20,129,40,15,'#938772');
 txt('会客室',u,140,10,'#d9d9bf','"Songti SC","Noto Serif CJK SC",serif','500');
 box(u-35,171,6,13,'#171613');disc(u-32,175,3,'#836b4a');box(u-33,173,3,1,'#c6ad80');
 box(u-32,179,1,3,'#948462');box(u-42,237,84,3,'#080f11');box(u-40,237,80,1,'#6e6b60');
 box(u-50,240,100,2,'#131818');
}
function hallScene(ctx,time,viewX){
 const x0=Math.round(viewX);
 c.save();c.translate(-x0,0);
 if(scenePlate('hall',1280,img=>{
  // Give the round iron window its own bay, aligned with the instrument.
  for(const [a,b,p,q] of [[0,1550,0,910],[1550,2034,910,1158],[2034,2172,1158,1280]]){
   c.drawImage(img,a,0,b-a,552,p,-12,q-p,250);
   c.drawImage(img,a,552,b-a,172,p,238,q-p,122)
  }
  c.imageSmoothingEnabled=false;sideDoor();
  wash(0,222,1280,112,'#01070900','#080e100b','#02060750');
  // Soft falloff between the windows.
  for(let u of [134,350,566,782]){
   glow(u,183,87,'#0610144f');
   c.save();c.translate(u,259);c.scale(1,.21);
   glow(0,0,73,'#b9cdc013');c.restore()
  }
 })){
  for(let j=0;j<3;j++)wetPane(454+j*132,42,91,132,36,83*j);
  if(x0>246){
   c.save();c.beginPath();c.ellipse(1034,107,102,91,0,0,Math.PI*2);c.maskedPath();
   wetPane(931,15,204,184,116,210);c.restore()
  }
  for(let u of [38,852]){
   glow(u,59,58,'rgba(252,166,88,'+(.10+.018*Math.sin(time*1.84+u)+.008*Math.sin(time*5.81+u))+')')
  }
  driftingDust(10,30,426,180,77,52);driftingDust(476,50,683,166,191,108);
  if(flags.invite){
   const r=curve((time-doorLitAt)/.82);
   glow(1215,165,83,'rgba(255,194,106,'+(.12*r)+')');
   box(1179,237,74,1,'rgba(254,222,163,'+(.86*r)+')');
   box(1179,98,1,139,'rgba(255,198,122,'+(.6*r)+')');
   poly([1179,238,1251,238,1272,287,1148,287],'rgba(244,192,127,'+.073*r+')')
  }
 }
 c.restore()
}

;
// 40 × 56 game texture. Same 2:1 sampling as the traveller's facial layer.
const curatorProfile=(()=>{
 const m=document.createElement('canvas');m.width=40;m.height=56;
 const ctx=maskContext(m.getContext('2d')),im=ctx.createImageData(40,56),pixels=atob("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");
 for(let i=0;i<pixels.length;i++)im.data[i]=pixels.charCodeAt(i);
 ctx.putImageData(im,0,0);return m
})();

;
// The curator. Coordinates for standing poses are measured from his shoes.
// For the piano duet the instrument and player share gallery coordinates.
(()=>{
'use strict';
let c;
const ink='#0c0e1c',black='#19192a',blue='#36374b',silk='#67637a',warm='#ad7761',gold='#e4ad62',cream='#fff1d8';
const {sin,cos,PI}=Math,clamp=v=>Math.max(0,Math.min(1,v));
const rect=(x,y,w,h,k)=>{c.fillStyle=k;c.fillRect(Math.round(x),Math.round(y),w,h)};
function poly(k,...q){
 c.fillStyle=k;c.beginPath();c.moveTo(q[0],q[1]);
 for(let i=2;i<q.length;i+=2)c.lineTo(q[i],q[i+1]);
 c.closePath();c.fill()
}
function shade(x,y,a,b,...cols){
 const g=c.createLinearGradient(x,y,a,b);
 cols.forEach((k,i)=>g.addColorStop(i/(cols.length-1),k));
 return g
}
function ellipse(x,y,a,b,k){
 c.beginPath();c.ellipse(x,y,a,b,0,0,2*PI);c.fillStyle=k;c.fill()
}
const dot=(x,y,r,k)=>ellipse(x,y,r,r,k);
function limb(x,y,u,v,r,s,k){
 const d=Math.hypot(x-u,y-v)||1,n=(y-v)/d,m=(u-x)/d;
 poly(k,x-r*n,y-r*m,x+r*n,y+r*m,u+s*n,v+s*m,u-s*n,v-s*m)
}
function line(x,y,u,v,col,w=1){
 const n=Math.max(Math.ceil(Math.max(Math.abs(u-x),Math.abs(v-y))),1);
 for(let i=0;i<=n;i++)rect(x+(u-x)*i/n,y+(v-y)*i/n,w,w,col)
}
function glow(x,y,r,col){
 let g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,col);g.addColorStop(1,col[0]==='#'?col.slice(0,7)+'00':'#ffc96c00');rect(x-r,y-r,2*r,2*r,g)
}
function coupe(x,y,t){
 c.save();c.translate(x,y);
 glow(0,-10,22,'#57f8e24d');
 rect(-4,-1,9,1,gold);rect(-2,-2,5,1,cream);rect(-1,-9,2,7,'#a36d45');rect(0,-8,1,7,'#ffe7a6');
 poly('#94e5e4b8',-7,-16,7,-16,5,-10,1,-7,-1,-7,-5,-10);
 poly('#0c625f',-6,-14,6,-14,4,-10,0,-7,-4,-10);
 poly('#1cbcae',-6,-14,5,-14,3,-10,0,-9,-3,-10);
 rect(-6,-14,12,1,'#81fee0');rect(-7,-17,14,1,gold);
 rect(-6,-16,5,1,cream);rect(4,-16,2,1,cream);
 rect(-4,-14,1,4,'#f2ffdf');rect(2,-13,1,2,'#ffffd9');
 // The little cloud mentioned by the host drifts inside the liquid.
 const dx=.65*sin(t*2.5);
 dot(dx-.3,-11.6,1.3,'#e1ffea');dot(dx+1.3,-11,.94,'#d1ffec');dot(dx-2,-11,.85,'#c0ecdf');
 rect(-1,-8,3,1,gold);
 const a0=c.globalAlpha;for(let j=0;j<4;j++){
  const f=(t*.42+j*.25)%1;
  c.globalAlpha*=sin(PI*f)*.85;
  rect((j-1.5)*2.4+sin(f*5+j)*1.4,-14-11*f,1,1,j%2?'#ffffb1':'#8bf7f5');
  c.globalAlpha=a0
 }
 c.restore()
}
window.hostGlass=(ctx,x,y,t=0)=>{c=ctx;coupe(x,y,t)};
// Anchor at the base of the neck. The head can nod without moving the collar.
function head(x,y,tilt,t,speaking){
 c.save();c.translate(x,y);c.rotate(tilt);c.imageSmoothingEnabled=true;
 c.beginPath();c.moveTo(-11,-20);c.lineTo(11,-20);c.lineTo(11,4);
 c.lineTo(3.5,2);c.lineTo(-4.7,-.85);c.lineTo(-5.25,-1.7);c.lineTo(-11,-1);c.maskedPath();
 c.drawImage(curatorProfile,-9.5,-18.7,20,28);
 // Breathing, a blink and a small movement of the lip
 if(t%4.7<.135){limb(4.25,-8.5,6.1,-8.45,.73,.58,'#bd8876');limb(4,-8,6.16,-8.1,.27,.21,'#503039')}
 if(speaking&&sin(t*15.3)>.05)limb(6.1,-4.4,7.77,-4.27,.38,.51,'#804b45');
 c.restore()
}
function coat(x,y,theta,standing){
 c.save();c.translate(x,y);c.rotate(theta);c.imageSmoothingEnabled=true;
 const back='#191726',seam='#8b6c70';
 if(standing){
  poly('#12131d',-8,23,6,28,6,42,-2,40,-9,47,-9,33);
  poly('#282333',-8,26,1,32,-7.85,44);
  limb(-8.75,33,-8.75,45,.45,.33,'#624c59')
 }
 // A fitted satin jacket, warmer shadows on the hem and outside seam.
 poly('#131321',-9,7,-5,2,2,1,9,5,10,11,8,21,9,36,1,37,-10,36,-9,20);
 poly(shade(-10,11,9,9,'#211e2e','#353040','#292433','#353141'),-8.9,7,-3,1.8,3,3,8,6,9,11,7.3,21,8,35,1,36,-9,35,-8,19);
 poly(back,-8,10,-5,7,1,23,-2,35,-8.5,34,-7.5,23);
 poly('#4b4050',-7,6,-1,4,5.5,14,4,11,6,22,-3,10,-1,10);
 poly('#292330',7,6,9,10,6.5,21,6,13);
 limb(8,12,7.8,23,.48,.38,seam);
 limb(7.8,23,8.6,34,.46,.5,'#786069');
 limb(-9,35,7,35.6,.4,.6,'#201b2a');
 // Nape and jabot are sampled from the same layer as the profile.
 poly('#a77564',-3,-2,3,-2,3.5,3,-3,1);
 c.save();c.beginPath();c.moveTo(-9,9.3);c.lineTo(-9,5.6);c.lineTo(-3.5,-1.52);c.lineTo(4.5,1);c.lineTo(9,5);c.lineTo(9,9.3);c.maskedPath();
 c.drawImage(curatorProfile,-9.5,-18.7,20,28);c.restore();
 poly('#9a8990',1.3,6.7,5.9,8,6,15,4.4,13);
 poly('#e3ccc0',2.9,6,5.3,7,5.5,12.5);
 limb(2.2,6.4,5.2,8.3,.4,.56,'#f2e3d0');dot(3.4,6.1,.58,'#f9da97');
 limb(6.2,11,3.9,5,.4,.28,'#302432');
 for(let k=0;k<3;k++)dot(5.4,21+k*4,.56,k===0?'#cc9967':'#6d5c64');
 limb(-5,27,1,26,.8,.56,'#211e2b');limb(-5,26.4,1,25.45,.4,.35,'#504150');
 c.restore()
}
function sleeve(sx,sy,ex,ey,wx,wy,near){
 const a=near?'#302b3b':'#242132',b=near?'#514354':'#393044';
 for(let i=1;i>=0;i--){
  const k=i?'#151421':a;
  limb(sx,sy,ex,ey,3.86+i*.78,3.44+i*.78,k);dot(sx,sy,3.93+i*.78,k);dot(ex,ey,3.44+i*.78,k);
  limb(ex,ey,wx,wy,3.4+i*.8,2.5+i*.7,k)
 }
 const dx=wx-ex,dy=wy-ey;
 limb(sx-2.8,sy,ex-2.9,ey,.9,.6,b);
 limb(sx-3.4,sy,ex-3.4,ey-3,.52,.27,near?'#947374':b);
 limb(ex,ey-2.3,wx,wy-1.9,.55,.34,b);
 limb(ex-2,ey+.3,ex+1.7,ey-1,.65,.19,'#231e2b');
 limb(ex+.81*dx,ey+.81*dy,ex+.94*dx,ey+.94*dy,2.93,2.74,'#bda9a5');
 limb(ex+.87*dx,ey+.87*dy,ex+.934*dx,ey+.934*dy,2.79,2.85,'#e5d9cd');
 dot(ex+.67*dx,ey+.67*dy,.55,'#ce9a62')
}
function handAt(x,y,theta,fingers=0){
 c.save();c.translate(x,y);c.rotate(theta);
 poly('#724646',-1,-1,1,-2.1,3.75,-1.5,4.5,1.4,2,2.1,-1,1.6);
 poly('#c88e76',-.7,-1,0,-1.7,3.45,-1.5,4.2,.83,1,.94,-.6,1);
 for(let i=0;i<3;i++)limb(1.5+i*1.18,-.9,2+i*1.51,.5+fingers*(i===1?2.7:1.85),.73,.63,i===0?'#b87768':'#e0a883');
 c.restore()
}
function pants(x,y,kx,ky,fx,fy,near,tilt){
 const cloth=near?'#37313f':'#211d2c';
 for(let i=1;i>=0;i--){
  limb(x,y,kx,ky,5+i,3.9+i,i?ink:cloth);
  dot(kx,ky,3.98+i,i?ink:cloth);limb(kx,ky,fx,fy,3.9+i,3.1+i,i?ink:cloth)
 }
 limb(x-3,y,kx-3,ky,.92,.86,'#191a2b');limb(kx-2,ky,fx-2,fy,1.22,.71,'#181926');
 limb(kx+3,ky,fx+2.5,fy-2,.55,.44,near?'#77636a':blue);
 limb(kx-2,ky+1,kx+2,ky-1,.55,.25,blue);
 c.save();c.translate(fx,fy);c.rotate(tilt);
 rect(-3,-3,6,2,'#252438');rect(0,-2,3,2,'#8d828e');
 poly(ink,-4,-1,3,-2,9,1,8,3,-4,3);
 poly('#41313a',-3,-1,3,-1,7,1,-3,1);rect(4,0,2,1,warm);
 c.restore()
}
window.hostDraw=(ctx,x,y,dir=1,t=0,phase=0,amount=0,talking=false,offer=-1,release=0)=>{
 c=ctx;c.save();c.translate(x,y);c.scale(dir<0?-1:1,1);
 const a=clamp(amount),hand=clamp(offer)*(1-release),move=sin(phase)*a;
 const idle=.37*sin(t*2.6)*(1-a),sway=idle-.93*cos(phase*2)*a;
 const shoulder=2.7*a+7.8*hand,neck=-75+sway+hand*1.6;
 const nod=(talking?.061*sin(6*t):0)+.034*sin(t*2.3);
 ellipse(0,-1,16+a*4,2.2,'#04071c6b');
 for(const i of [-1,1]){
  const v=((phase/(PI*2)+(i===1?.75:.25))%1+1)%1,air=v<.5?0:sin(v*PI*2)**2;
  const step=v<.5?13-52*v:-13*cos((v-.5)*PI*2)-air*5;
  const ankle=i*3.7*(1-a)+step*a,ay=-3.5-air*6*a;
  pants(i*2,-40+sway,(ankle+i*2)/2+air*7*a+1,-20+sway*.45-air*3*a,ankle,ay,i>0,.27*air*a)
 }
 const fx=7.1+12*move,fy=neck+33-3*a;
 sleeve(shoulder+4,neck+8,shoulder+5+6*move,neck+21,fx,fy,false);
 handAt(fx,fy,1.34);
 coat(shoulder,neck,shoulder*.027,true);
 if(offer<0){
  const w=sin(t*3.6),k=talking&&!a?.8+.17*w:0;
  const hx=-2+15*k-15*move,hy=neck+34-k*(18+w*3)-a*3;
  sleeve(shoulder-4.1,neck+7,-5-6*move,neck+22,hx,hy,true);
  handAt(hx,hy,1.4-k*1.74)
 }else{
  const gx=18+22*hand,gy=-46+6*hand+sway*.45*(1-hand)-2.5*sin(hand*PI);
  const hx=gx-5-15*release,hy=gy-5+10*release;
  sleeve(shoulder-4.1+4*hand,neck+7,gx*.5-9+8*hand,neck+22+2*hand,hx,hy,true);
  handAt(hx,hy,.15+release*1.25);
  // Keep the glass's highlights unmirrored when placing it facing left.
  if(!release){c.save();c.translate(gx,gy);c.scale(dir<0?-1:1,1);coupe(0,0,t);c.restore()}
  limb(hx+1,hy,hx+5,hy+.5,.92,.64,'#e4aa88')
 }
 head(shoulder+.15,neck,nod-.04+.13*hand+.098*a,t,talking);
 c.restore()
};
const brass='#806858',glint='#bcab8b';
function leg(x,y,h){
 const z=y+h;
 rect(x-7,y,14,5,ink);rect(x-6,y+1,12,1,silk);
 poly(ink,x-5,y+4,x+5,y+4,x+3,z-5,x-3,z-5);
 poly(shade(x-4,y,x+4,y,'#181728','#615568','#282334','#121224'),x-4,y+5,x+4,y+5,x+2,z-5,x-2,z-5);
 rect(x-4,y+6,8,2,brass);rect(x-4,y+6,5,1,glint);
 rect(x-3,z-8,6,3,brass);rect(x-3,z-8,3,1,glint);
 dot(x,z-3,3,ink);dot(x,z-3,1.9,brass);rect(x-1,z-4,2,1,glint)
}
function instrument(t,playing,accent,hands){
 ellipse(1036,253,124,4,'#0805175e');ellipse(908,254,42,2.8,'#08051778');
 leg(987,204,43);leg(1118,205,50);leg(960,208,47);
 // Lyre and three pedals
 limb(1016,213,981,245,1.4,1.8,ink);limb(1016,213,981,245,.47,.46,warm);
 for(let i=0;i<2;i++){
  limb(973+i*17,212,973+i*14,244,2.5,1.8,ink);
  limb(973+i*17,212,973+i*14,243,.5,.4,silk)
 }
 for(let i=0;i<3;i++){
  rect(978+i*3,216,1,25,brass);
  limb(980+i*4,245,961+i*3,249-i+hands[0].contact*.55,1,1.5,gold);rect(961+i*3,248-i+hands[0].contact*.55,4,1,cream)
 }
 rect(970,241,22,5,ink);rect(970,242,22,1,brass);
 // Curved open lid and bronze rim, foreshortened towards the tail
 const top=[965,171,983,126,1007,127,1027,130,1048,135,1062,142,1071,149,1085,154,1116,159,1128,164,1136,171,1137,182,970,184];
 poly(ink,...top);
 poly(shade(1028,129,1017,182,'#4e5356','#24282c','#18191e','#312925'),
  968,171,984,129,1008,130,1026,133,1046,138,1061,145,1070,152,1085,157,1117,162,1130,169,1134,181,968,183);
 poly('#81586238',987,129,997,130,1018,174,1007,174);
 poly('#cb8a5525',1002,131,1013,133,1038,175,1029,176);
 poly('#dbaf6e18',1043,139,1051,141,1082,176,1077,176);
 for(let i=0;i<22;i+=2){
  line(top[i],top[i+1],top[i+2],top[i+3],i<8?'#938576':'#5f5149');
  line(top[i],top[i+1]+2,top[i+2],top[i+3]+2,'#79606a')
 }
 line(982,130,968,171,'#51434d',2);line(985,130,971,171,glint);
 // Amber soundboard, harp strings and prop under the lid
 poly('#5d3932',965,175,1020,175,1048,178,1081,176,1127,177,1138,184,1123,192,963,195);
 for(let i=0;i<9;i++)line(974,179+i,1071+i*6,176+i,i%2?'#935138':'#bb8550');
 for(let k=0;k<6;k++)line(993+k*16,176,999+k*16,187,'#492931',2);
 limb(1007,130,1024,186,2,2.5,ink);line(1007,131,1024,186,brass);
 rect(1004,129,7,2,brass);
 // Side of the ebony case
 poly(ink,960,185,1042,185,1054,187,1092,187,1106,185,1138,180,1138,201,1133,209,1124,214,1096,216,978,216,944,214,944,206);
 poly(shade(1008,184,1008,215,'#464043','#16181a','#232629','#0c1115'),
  961,188,1042,188,1054,190,1092,190,1105,188,1136,183,1136,201,1130,208,1118,212,1098,213,971,213,946,211);
 rect(965,185,82,2,'#685159');rect(964,187,83,1,'#9e927f');rect(970,212,133,1,'#764e3e');
 line(1046,187,1055,189,brass);rect(1055,189,36,1,brass);
 line(1091,189,1137,182,brass);line(1103,212,1126,210,brass);
 line(1126,210,1136,203,brass);line(1136,184,1136,203,silk);
 for(let j=0;j<5;j++){
  const x=994+j*31;
  poly(j%2?'#f5bbe218':'#ceb3ad13',x,191,x+4+j,191,x,210,x-4-j,210);
  rect(x-4,194,1,10,'#c7b2df12')
 }

 // Warm ivory keyboard. The two octaves touched by his hands are staggered in depth.
 poly(ink,943,208,958,192,980,192,966,212,943,212);
 for(let i=0;i<16;i++){
  const u=943+i,v=208-i;
  const hit=(hands[0].pressKey&&hands[0].key===i)||(hands[1].pressKey&&hands[1].key===i);
  const y=v+(hit?1:0);
  rect(u,y,17,1,hit?gold:i%2?'#ba9776':'#ffe0aa');
  rect(u,y+1,1,2,i%2?'#b7977f':'#ffe9be')
 }
 for(let i=0;i<16;i++)if(i%7!==2&&i%7!==6)rect(951+i,207-i,10,1,ink);
 rect(944,210,18,3,ink);rect(944,210,18,1,'#745053');
 poly(ink,960,210,976,189,981,189,979,212,960,214);
 line(961,210,976,190,brass);
 rect(963,210,6,1,gold);
 // Score, off-white paper, and a thread of ribbon
 poly(ink,965,191,972,167,1003,166,994,190);
 for(let j=0;j<2;j++){
  const u=970+j*12;
  poly(j?'#c8a57f':'#f2d6a2',u,168-j,u+11,167+j,u+7,184+j,u-5,185-j);
  for(let n=0;n<4;n++){
   const l=u-3*n*.31;
   rect(l,171+n*3,8,1,'#885e4dbd');rect(l+1+(n*4+j)%6,170+n*3,2,1,ink)
  }
 }
 limb(983,166,978,189,.75,1,'#9a3549');
 line(967,186,994,185,'#8e6651');
 // Velvet stool
 for(let x of [902,922]){rect(x-2,229,5,26,ink);rect(x-1,233,1,17,blue);rect(x-2,250,5,2,brass)}
 rect(897,225,31,8,ink);rect(898,224,29,5,'#542633');rect(898,225,29,1,'#a75b4c');rect(896,230,33,1,brass);
 for(let j=0;j<5;j++)rect(899+j*6,228,1,1,gold);
 if(accent>.03)glow(953,202,18,'rgba(255,201,108,'+(.08*accent)+')');
}
// A single sample drives the player, keyboard and floor reflection.
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const mix=(a,b,x)=>a+(b-a)*x;
const restNotes=[[41,48,57,60,57,48,38,45,53,57,53,45],[69,62,72,67,0,0,65,64,0,62,0,0]];
const state={at:-1,turn:0,voice:0,phrase:-1,keys:[11,3],pedal:0};
function guideNotes(t){
 // Cover, muted sound and older WebViews with no AudioContext.
 const j=Math.floor(t/.358), notes=[];
 for(let i=j-5;i<=j+1;i++)for(let side=0;side<2;side++){
  let p=restNotes[side][(i%12+12)%12];
  if(p)notes.push({at:i*.358+side*.024,p,side,force:i%3===0?.88:.63})
 }
 return {now:t,notes}
}
function phrase(frame,side,dt,reset){
 const {now,notes}=frame;
 let last=null,next=null;
 for(const n of notes){
  if(n.side!==side)continue;
  if(n.at>now){next=n;break}
  last=n
 }
 const k=n=>side?Math.round(6-5*clamp((n.p-60)/22)):Math.round(14-5*clamp((n.p-32)/30));
 const key=last?k(last):(side?3:11),from=last?now-last.at:5,until=next?next.at-now:2;
 const advance=next?smooth(1-until/.104):0;
 const goal=mix(key,next?k(next):key,advance);
 const before=reset?goal:state.keys[side];
 const pos=state.keys[side]=before+Math.max(-dt*27,Math.min(dt*27,goal-before));
 const press=(last?1-smooth((from-.115)/.115):0)*smooth(until/.105);
 const force=last?last.force:.56;
 // The first joint follows the finger, the wrist follows the first joint.
 const rebound=Math.sin(Math.PI*clamp((from-.06)/.36))*force;
 const lift=1.08*rebound+.44*Math.sin(advance*PI)+.31*smooth((from-.34)/.52);
 return {key,pos,press,lift,force,hit:force*Math.exp(-Math.max(0,from)*7),digit:key%3}
}
function pose(t,playing,talking,accent){
 const elapsed=t-state.at,reset=state.at<0||elapsed<0||elapsed>1;
 const dt=reset?.06:Math.min(.085,elapsed);
 state.at=t;
 if(reset){state.turn=+!playing;state.voice=+!!talking}
 if(talking&&state.voice<.075)state.phrase=t;
 state.voice+=(+!!talking-state.voice)*(1-Math.exp(-dt*8.4));
 state.turn=clamp(state.turn+dt*(playing?-1.39:1.29));
 const q=state.turn, turn=smooth(q),gaze=smooth((q-.10)/.69);
 const frame=window.soundtrack?.pianoFrame?.()||guideNotes(t);
 const hands=[phrase(frame,0,dt,reset),phrase(frame,1,dt,reset)];
 const bass=hands[0].hit,melody=hands[1].hit;
 const pulse=(.22*melody+.42*bass+.16*accent)*(1-turn);
 const f=t-state.phrase,voice=state.voice;
 const ask=voice*(smooth(f/.31)-smooth((f-.54)/.53));
 const rock=sin(t*1.48-.24)*.57+.24*cos(t*2.85)+.08*(hands[1].pos-3);
 const nx=mix(923.8+rock,916.1-.24*sin(t*1.9),turn);
 const ny=mix(187.6,186.2,turn)+.30*sin(t*2.28)+pulse-.66*sin(PI*turn);
 state.pedal+=((playing?clamp(.43+bass):0)-state.pedal)*(1-Math.exp(-dt*6));
 for(let side=0;side<2;side++){
  const h=hands[side],far=side===0;
  const away=smooth((q-(far?.29:.10))/(far?.71:.76));
  // Keep the fingertips on the ivory during a held note, then clear the rim.
  const contact=h.press*(1-smooth(away*6));
  const px=943+h.pos, surface=208-h.pos;
  const wx=px-(far?2.6:1.85);
  const wy=surface-3.65+.87*contact-h.lift;
  const restX=far?934.9:928.2-10.1*ask;
  const restY=far?215.6:216.7-10.55*ask;
  const arc=sin(away*PI);
  h.wx=mix(wx,restX,away)-.68*arc;
  h.wy=mix(wy,restY,away)-arc*(far?5.1:6.2);
  h.contact=contact;h.away=away;
  h.pressKey=contact>.28&&Math.abs(h.pos-h.key)<1.15;
  h.surface=surface+.84*contact;h.ask=far?0:ask;
 }
 return {t,nx,ny,turn,gaze,hands,voice,ask,pulse,pedal:state.pedal,playing,talking}
}
function fingers(h,far){
 const {wx:x,wy:y,away,contact,surface,ask}=h;
 c.save();c.translate(x,y);
 // Forearm roll exposes the palm slightly as he replies.
 c.rotate(.16*away-.85*ask);
 const light=far?'#d3a58b':'#f3c298',skin=far?'#b88170':'#d89977';
 poly('#643f42',-1.3,-1.8,2.1,-2.24,4.5,-1.15,4.7,.7,2.5,1.8,-.9,1.63);
 poly(skin,-1.2,-1.29,1.52,-1.94,3.9,-.99,4.5,.42,1.5,1.33,-1,1.2);
 limb(-.55,-1.4,2.12,-1.74,.54,.4,light);
 for(let i=2;i>=0;i--){
  const chosen=h.digit===i;
  const a=1.43+i*1.09, peak=a+1.2;
  const curl=chosen?contact:.14*contact;
  const height=mix(1.82+.29*(1-Math.abs(i-1)),surface-y,clamp(curl*1.55));
  const tip=mix(height,1.61-.39*ask,away);
  const knuckle=-1.03+.43*i+.65*curl;
  limb(a,-.74,peak,knuckle,.89,.69,i===2?skin:light);
  limb(peak,knuckle,peak+.78,tip,.66,.54,i===1?light:skin);
  dot(peak+.76,tip-.09,.44,light)
 }
 if(!far)limb(.6,.51,2.8,1.65-.3*ask,.82,.6,'#e6aa84');
 c.restore()
}
function playArm(s,far){
 const {nx,ny,turn}=s,h=s.hands[far?0:1];
 const sx=nx+(far?3.06:-5.9)+turn*(far?1.2:-.38),sy=ny+(far?6.65:7.46);
 const dx=h.wx-sx,dy=h.wy-sy,d=Math.max(.01,Math.hypot(dx,dy));
 const upper=far?16.2:16.75,lower=far?15:15.5;
 const run=(d*d+upper*upper-lower*lower)/(2*d);
 // The bent elbow is the lower of the two solutions in screen space.
 const bend=Math.sqrt(Math.max(10.2,upper*upper-run*run));
 const ex=sx+(dx*run-dy*bend)/d,ey=sy+(dy*run+dx*bend)/d-(far?1.1:0);
 sleeve(sx,sy,ex,ey,h.wx,h.wy,!far);
 fingers(h,far)
}
function seatedHead(s){
 const {t,nx,ny,gaze,voice,ask,pulse,turn,talking}=s;
 const theta=mix(.20+.027*sin(t*2.08)+pulse*.14,.005+.026*sin(2.36*t)+.085*ask,gaze)-.039*sin(gaze*PI);
 const y=ny-.17-.44*sin(PI*gaze)+voice*.089*sin(t*6.1);
 c.save();c.translate(nx+.35-1.01*gaze,y);
 if(gaze>.64)c.scale(-1,1);
 if(gaze<.14||gaze>.86)head(0,0,theta,t,talking&&turn>.4);
 else{
  c.rotate(theta);
  c.imageSmoothingEnabled=true;
  const front=gaze>.36&&gaze<.64;
  c.drawImage(barArt[2],front?44:0,0,44,46,-11,-19,22,23)
 }
 c.restore()
}
function perform(ctx,s){
 c=ctx;c.save();
 const {t,nx,ny,turn,hands,pedal,playing}=s;
 const strike=Math.max(hands[0].contact*hands[0].force,hands[1].contact*hands[1].force);
 instrument(t,playing,strike,hands);
 // Both thighs stay on the velvet seat. Only the toe bears down on the pedal.
 pants(916,219,934,222,933,251,false,0);
 pants(917,220,939.2,222.9,953.7,250.5+.21*pedal,true,-.34+.15*pedal);
 playArm(s,true);
 coat(nx,ny,Math.atan2(nx-915.45,221-ny),false);
 if(turn>.02){
  // The jacket stays anchored to his lap as the shoulders turn.
  c.save();c.translate(nx,ny);c.globalAlpha*=turn;
  poly('#e0cabb',-3,1,3.6,1,5.8,5,1,13,-3.4,5);
  poly('#f9eddb',-2.7,3,4.1,4,.7,7);
  poly('#453849',-5.5,3,-1.8,5,1.3,13,1.7,19,-4.8,10,-3.6,8,-6,7);
  limb(-5.4,3,1,14,.58,.18,'#85646a');dot(.4,6.2,.74,gold);
  c.restore()
 }
 seatedHead(s);
 playArm(s,false);
 c.restore()
}
// Reuse exactly the same sampled pose for the reflection and the stage.
window.unplayedPiano=(ctx,time)=>{c=ctx;ctx.save();instrument(time,false,0,[{contact:0},{contact:0}]);ctx.restore()};
window.pianoScene=(ctx,t=0,playing=true,talking=false,accent=0)=>{
 const s=pose(t,playing,talking,accent);
 ctx.save();ctx.beginPath();ctx.rect(888,256,256,64);ctx.maskedPath();
 ctx.translate(0,255*1.46);ctx.scale(1,-.46);ctx.globalAlpha*=.078;
 perform(ctx,s);ctx.restore();
 perform(ctx,s)
};
})();

;
// 第二章 · 馆长的招待
const ch2Rooms=['hall','salon'];
const inMuseum=()=>ch2Rooms.includes(room);
const fade01=v=>Math.min(1,Math.max(0,v));
function curve(v){v=fade01(v);return v*v*(3-2*v)}
const blend=(a,b,s)=>a+(b-a)*s;
let filmStart=0,accentAt=-100,view='first',doorLitAt=-10,casesAt=[-12,-12,-12,-12],keyTimes=[-12,-12,-12,-12];
let soundMarks=0,answerAt=-10,chapterNow=1;
const planks=[825,789,753,717];
function mTitle(second){
 resetGallery();view=second?'second':'first';chapterNow=second?2:1;
 $('eyebrow').textContent=second?'第二章':'第一章';
 $('titlename').textContent=second?'馆长的招待':'酒吧里的所见所闻';
 $('switch').textContent=second?'返回第一章':'直达第二章';
 $('switch').setAttribute('aria-label',$('switch').textContent);
 let v=saved();$('restart').hidden=!v;$('caption').textContent=v?'继续游戏':'开始游戏';
 $('cover').classList.toggle('part2',second);
 if(second){room='hall';cam=640;x=860;dir=1;bagOffset=-21}
}
function beginMuseum(resume=true){
 audio.wake();chapterMusic.unlock();chapterNow=2;view='second';let v=resume?saved():null;
 flags=v?.flags||{};paused=false;speaking='';walked=true;light=0;story=[];endSay=null;
 if(v){place(v.room,v.x,v);return}
 const old=saved(1);
 if(old?.flags?.bye){
  for(let k of ['drink','sang','tale','listened','echo'])if(old.flags[k])flags[k]=old.flags[k]
 }
 place('hall',62);announce()
}
function announce(){audio.cue('bell')}
function museumRestore(load){
 chapterNow=2;view='second';filmStart=t;answerAt=t-12;doorLitAt=t-10;accentAt=t-20;soundMarks=0;
 resetGallery();casesAt.fill(-12);keyTimes.fill(-12);
 if(room==='hall'&&flags.test&&!flags.duet&&flags.count===4)flags.count=0;
 if(room==='salon'&&flags.sat){
  x=269;dir=1;
  if(load?.part){flags.sipped=load.part.sipped;flags.sipped?afterSip(load.part.line):invitation(load.part.line)}
  else if(flags.sipped)afterSip();else if(!flags.ready)invitation();
 }
 if(room==='hall'&&flags.duet&&!flags.invite)afterMusic();
}
function taskTwo(){
 if(room==='salon')return flags.sat?'接过门尼递来的杯子':'在桌边的椅子上坐下';
 if(!flags.test)return '沿着琴声往右走';
 if(!flags.duet)return '向左走过四块铜砖　'+(flags.count||0)+' / 4';
 return '去钢琴右边的会客室'
}
function meetHost(){
 dir=1;
 if(flags.duet){say([['menni','右边那扇门。箱子也带上。'],['me','当然，我俩一起来的。']]);return}
 if(flags.test){walkTo(694,'duet');return}
 flags.playing=false;
 let intro=[['stranger','劳驾，能让它再来一遍吗？','miss'],['me','谁？'],['stranger','您身后那位。'],['me','……我的行李箱？'],['me','刚才隔壁学它的，就是您吧？'],['stranger','被听出来了？我叫门尼，唱歌的。'],['me','那这儿的馆长呢？'],['menni','也是我。白天开馆，晚上找调。']];
 if(flags.sang)intro.push(['me','隔壁那首「纷飞的大雪」，也是您写的？'],['menni','嗯。他今天还抢拍吗？','recall'],['me','一共就唱了两句。'],['menni','够他抢两回了。']);
 else if(flags.tale)intro.push(['me','酒吧里有个人说，您把他的故事写成歌了。'],['menni','他还说过自己戒酒了呢。']);
 intro.push(['menni','来，往左走几步，碾过那四块铜砖。'],['me','这轮子可不太听话。'],['menni','听话的我有八十八个。','reply']);
 say(intro,()=>{flags.test=true;flags.count=0;dir=-1})
}
function duet(){
 freeze();flags.duet=true;answerAt=t;accentAt=t;mode='answer';audio.cue('answer');ui();save()
}
function afterMusic(){
 dir=1;
 say([['menni','前三下我都猜对了。最后怎么慢了半拍？'],['me','以前两个人走，她总落后半步。'],['me','走几步，我就得等一等。'],['menni','……那这半拍，咱们就空着。'],['me','这儿到底收藏什么？'],['menni','有时候，是刚刚那半拍。'],['menni','进来坐坐吧。钢琴右边那扇门。']],()=>{flags.invite=true;doorLitAt=t})
}
function salonDoor(){
 if(!flags.test){walkTo(862,'host');return}
 if(!flags.duet){walkTo(694,'duet');return}
 if(!flags.invite){afterMusic();return}
 transition('salon',105)
}
function sitDown(){
 if(flags.sat){drinkScene();return}
 dir=1;audio.cue('stamp');beginFilm('settle')
}
function invitation(line){
 let rows=[['menni','这杯我请。'],['me','这是……什么？']];
 if(flags.drink===4)rows.push(['menni','隔壁卖完的那杯。'],['me','「早日放下」？'],['menni','我调的。味道跟他那儿不太一样。']);
 else if(flags.drink===5)rows.push(['menni','你刚才点白开水，应该不喝酒吧。'],['menni','放心，没放酒。']);
 else rows.push(['menni','我自己调的。喝完能睡个好觉。']);
 rows.push(['me','杯底怎么还有一小片云？'],['menni','小心点。晃厉害了，它会下雨。']);
 say(line==null?rows:rows.slice(-line-1),()=>{flags.sat=true;flags.ready=true;x=269;dir=1})
}
function drinkScene(){beginFilm('sip')}
function afterSip(line){
 const rows=[['me','……还真下起来了。','rainbox'],['me','等会儿。这儿怎么会有登机广播？','bell'],['menni','别赶了。'],['menni','祝你做个好梦。']];say(line==null?rows:rows.slice(-line-1),()=>beginFilm('blackout'))
}
function beginFilm(id){if(id==='blackout')dreamFoyer.prepare();freeze();filmStart=t;soundMarks=0;mode=id;ui()}
function onceAt(a,at,bit,name){
 if(a>=at&&!(soundMarks&(1<<bit))){soundMarks|=1<<bit;audio.cue(name)}
}
// Keep the inspection anchored to the cabinet as the camera comes to rest.
let inspection=-1,closingAt=-50,closingScale=0,hostFocus=0;
function resetGallery(){inspection=-1;closingAt=-50;closingScale=hostFocus=0}
function caseZoom(){
 if(inspection<0)return 0;
 return closingAt<0?curve((t-casesAt[inspection])/.46):closingScale*(1-curve((t-closingAt)/.33))
}
function galleryCamera(){
 const f=caseZoom(),h=hostFocus*(1-f),k=1+.97*f+.27*h;
 const u=inspection<0?0:exhibits[inspection].u,offset=Math.round(cam);
 const dx=clamp(f*(370-(u-offset)*1.97)-h*(917-offset)*.27,640-(1280-offset)*k,offset*k);
 return {k,dx:Math.round(dx),dy:Math.round(-235*f-57*h)}
}
function openExhibit(i){
 const words=['你曾是一个报童…','木棍磕了一下，怎么会有琴弦的声音？','绣到一半，针还没拔下来。','……'];
 inspection=i;closingAt=-1;casesAt[i]=t;
 flags[exhibits[i].id]=true;
 say([['relic',words[i],exhibits[i].id]],()=>{
  closingScale=caseZoom();closingAt=t;
 })
}
function museumPoints(){
 if(room==='hall'){
 let a=[...exhibits.map(({id,u,name},i)=>[id,u,u-69,name?'细看《'+name+'》':'看看空柜',()=>openExhibit(i),50,124]),
 ['host',914,862,flags.test?'和门尼说话':'跟弹琴的人打招呼',meetHost,63,138],
 ['salonDoor',1217,1207,'推开侧门',salonDoor,48,68]];
 if(flags.test&&!flags.duet){a=a.filter(p=>p[0]!=='emptycase');a.push(['duet',710,694,'拖着箱子往左走',()=>{},89,210])}
 return a
 }
 if(room==='salon'){
 return flags.sat?[['cup',306,269,'喝一口',drinkScene,70,168]]:
 [['chair',269,269,'在椅子上坐下',sitDown,58,143],['host2',469,411,'和门尼说话',()=>say([['menni','坐吧。箱子放手边就行。']]),43,145]]
 }
 return []
}
function museumAct(spot){
 if(room==='hall'&&flags.test&&!flags.duet){walkTo(694,'duet');return}

 if(room==='salon'&&flags.sat){drinkScene();return}
 if(!spot)return;
 if(spot[0]==='host'&&Math.abs(x-862)>5||spot[0]==='chair'&&Math.abs(x-269)>3||spot[0]==='host2'&&Math.abs(x-411)>4||
 exhibits.some(e=>e.id===spot[0])&&Math.abs(spot[2]-x)>2){walkTo(spot[2],spot[0]);return}
 dir=x>spot[1]?-1:1;spot[4]()
}
function museumClick(u,v){
 if(room==='salon'&&flags.sat){museumAct();return}
 if(room==='hall'&&flags.test&&!flags.duet){walkTo(694,'duet');return}
 if(room==='hall'&&(caseZoom()>0||hostFocus>0)){
  const {dx,dy,k}=galleryCamera();
  u=cam+(u-cam-dx)/k;v=(v-dy)/k
 }
 const list=museumPoints();
 // The floor below the displays is always walkable.
 let p=list.find(([id,a,,,f,r,h])=>{
  if(exhibits.some(e=>e.id===id))return Math.abs(a-u)<=r&&v>=121&&v<=252;
  return Math.abs(a-u)<=r&&v<265&&v>h-47
 });
 if(!p&&room==='hall'&&u>874&&u<1154&&v>84&&v<254)p=list.find(s=>s[0]==='host');
 if(!p&&room==='salon'&&u>274&&u<365&&v<265&&v>135)p=list[0];
 if(p){walkTo(p[2],p[0]);return}
 walkTo(u)
}
function twoUpdate(dt){
 let a=t-filmStart;
 const close=room==='hall'&&mode==='talk'&&inspection<0&&x>805;
 hostFocus+=((close?1:0)-hostFocus)*(1-Math.exp(-dt*7));
 if(hostFocus<.001)hostFocus=0;
 if(closingAt>=0&&t-closingAt>.35)inspection=-1;
 if(room==='hall'&&mode==='play'&&flags.test&&!flags.duet){
 let i=flags.count||0;
 if(i<4&&x+18<=planks[i]+5){keyTimes[i]=accentAt=t;audio.cue('key'+i);flags.count=i+1;ui();if(i===3)duet()}
 }
 if(mode==='answer'&&t-answerAt>2.75)afterMusic();
 if(mode==='settle'){
 onceAt(a,.48,0,'tick');onceAt(a,2.75,2,'glass');
 if(a>3.05){flags.sat=true;flags.ready=false;invitation()}
 }
 if(mode==='sip'){onceAt(a,.46,0,'glass');onceAt(a,1.46,1,'sip');onceAt(a,2.65,2,'glass');if(a>3.03){flags.sipped=true;afterSip()}}
 if(mode==='blackout'){
  onceAt(a,.67,0,'tick');
  if(a>=1.42)finish()
 }
}

;
// Keep the existing save keys. The fourth label has been left in its holder, blank.
const exhibits = [
 {id:'nightcase',name:'假贵族',u:134},
 {id:'ringcase',name:'巴拉莱卡',u:350},
 {id:'wingcase',name:'红绣花',u:566},
 {id:'emptycase',name:'',u:782}
];

const exhibit = (()=>{
 const soot='#0b1014', walnut='#452e2a', patina='#58716c', nickel='#9dada0';
 const cache = new Map();
 // Paint the stationary parts once, in the game's native pixel grid.
 function stamp(key,paint){
  if(!cache.has(key)){
   const sheet=document.createElement('canvas');
   sheet.width=112;sheet.height=126;
   const dest=c;
   try{
    c=maskContext(sheet.getContext('2d'));c.imageSmoothingEnabled=false;c.translate(56,-132);
    paint();
    cache.set(key,sheet);
   }finally{c=dest}
  }
  c.drawImage(cache.get(key),-56,132)
 }
 function oval(a,b,r,s,col){
  for(let j=-s;j<=s;j++){
   const d=Math.round(r*Math.sqrt(1-(j/(s+.17))**2));
   box(a-d,b+j,2*d+1,1,col)
  }
 }
 function back(){
  // Shadow under the feet, then the recess and the velvet bed.
  oval(0,250,52,4,'#050a1152');oval(0,249,46,3,'#06091190');
  for(let s of [-1,1])oval(s*35,250,10,1,'#060911bc');
  box(-41,145,83,74,'#101b20e0');
  wash(-39,147,79,70,'#2232348a','#21373996','#081520ca');
  for(let s of [-1,1]){
   box(s*35-1,149,3,64,'#080d14a8');
   box(s*35,149,1,64,'#647f7869');
   line(35*s,209,40*s,215,'#72807799')
  }
  poly([-34,209,34,209,40,216,-40,216],'#41413a');
  oval(0,213,34,2,'#8274604d');box(-38,216,77,2,'#151719');
  // Concealed strip of light along the inside of the cornice.
  poly([-11,149,11,149,37,215,-37,215],'#ffeeae09');
  glow(0,157,47,'#ffeec027');glow(0,150,22,'#fff0b933');
  box(-10,149,21,1,'#f6e7c7');box(-15,150,31,1,'#e3dbc054');
  for(let n=0;n<65;n++)box(-37+rnd(n+6)*74,153+57*rnd(n+813),1,1,n%3?'#cfead512':'#02091829')
 }
 function frame(i){
  // Chamfered wooden crown. The only bright edges are worn metal and glass.
  box(-37,138,75,6,soot);box(-36,138,73,1,'#8b7861');
  box(-36,139,73,2,walnut);box(-39,141,79,4,'#231e20');
  box(-39,141,79,1,'#756054');box(-42,143,85,6,soot);
  box(-42,143,85,1,patina);box(-41,144,83,2,'#382926');
  box(-40,144,61,1,'#605047');box(-39,147,79,1,'#746657');
  for(let s of [-1,1]){
   const p=s*40;
   box(p-2,148,5,69,'#0b1518');
   box(p-1,149,3,66,'#293835');box(p-1,150,1,64,patina);
   box(p+1,151,1,62,'#1c292b');
   for(let y of [146,210]){
    box(p-3,y,7,7,'#152326');box(p-2,y+1,5,5,'#354341');
    box(p-2,y+1,5,1,'#808c79');box(p-1,y+3,1,1,nickel);
    box(p-3,y+6,7,1,patina)
   }
   box(s*37,151,1,63,'#add5ca4c');
   box(s*36,s<0?152:188,1,24,'#dff8de4b');
   // Turned feet, corners, and recessed walnut panel.
   const h=s*35;
   box(h-4,243,9,7,soot);box(h-3,243,7,6,'#332320');
   box(h-5,247,11,2,'#1e181b');box(h-4,247,8,1,'#624c3f');
   box(h-3,248,1,2,'#554438');
  }
  poly([-36,150,-22,150,-36,177],'#d9fbef13');
  poly([-19,150,-16,150,-36,188,-36,183],'#d9fbef0d');
  poly([36,186,36,215,18,215],'#d9fbef0a');
  for(let j=0;j<21;j++){
   const p=Math.floor(rnd(312*i+j)*67)-33;
   box(p,151+rnd(j*61)*63,1+j%2,1,'#c8dbcf25')
  }
  wood(-41,219,83,25,'#392824');surround(-41,219,83,25,soot,2);
  for(let s of [-1,1]){
   let p=s*37;
   box(p-2,221,5,19,'#241e1e');box(p-2,221,1,19,'#695145');
   box(p-1,221,2,19,'#51372e');box(p-3,238,7,2,'#584238');
  }
  for(let y of [216,240]){
   let w=y===216?46:43;
   box(-w,y,2*w+1,6,soot);box(-w+1,y+1,2*w-1,3,'#503930');
   box(-w+1,y+1,2*w-1,1,y===216?'#907863':'#6c594b');
   box(-w+3,y+3,2*w-5,1,'#271a1a');
   box(-w+4,y+4,2*w-7,1,'#5b4439');
   for(let n=0;n<13;n++)box(-w+3+rnd(y+n)*2*(w-4),y+1,1+n%3,1,'#211f1e61')
  }
  // Enamel title slip, held with two small slotted screws.
  box(-33,222,67,18,soot);surround(-32,222,65,17,'#6e7567');
  wash(-31,223,63,15,'#1d2b29','#101a1d');
  for(let s of [-1,1]){
   box(s*29-1,229,3,3,'#4b5a52');box(s*29-1,229,2,1,'#b9b7a1');
   box(s*29,230,1,1,'#11181c')
  }
  if(exhibits[i].name)txt(exhibits[i].name,0,236,12,'#e7ddc3','"PingFang SC","Noto Sans CJK SC",sans-serif','500')
 }
 function cap(){
  oval(-1,213,30,2,'#060b11a6');
  // Folded broadsheets. The bold strokes are the masthead, not readable type.
  for(let j=0;j<4;j++){
   const a=[-27,-24,-26,-25][j],y=211-j*3;
   box(a-1,y-1,52,4,'#312423');box(a,y,50,2,'#ab9073');
   box(a+2,y,47,1,'#d1b99a');box(a+5,y+1,23,1,'#6b5442');
   for(let n=0;n<11;n++)box(a+3+rnd(j*45+n)*43,y,1+n%3,1,'#775c4799')
  }
  poly([-26,199,-17,195,21,194,26,210,-2,214,-26,206],'#423331');
  poly([-25,199,-17,195,21,195,25,209,-2,213,-25,205],'#d2bb95');
  for(let j=0;j<5;j++){
   let p=j<2?-23+10*j:-2+(j-2)*9;
   for(let row=0;row<5;row++){
    let v=202+2*row+Math.round(p*(p<0?.34:-.13));
    if(v<199||v>211)continue;
    let len=j===3&&row===4?4:7;
    line(p,v,p+len,v+(p<0&&j<2?2:-1),row===1?'#514031':'#8a7357');
    box(p+2+Math.round(rnd(41*row+j)*4),v+(j<2?1:-1),1,1,'#d2bb95')
   }
  }
  box(8,202,6,4,'#65503c');box(9,203,3,2,'#9d886e');
  line(-2,203,-2,211,'#a28a68');line(-1,204,-1,211,'#efdbb8');
  // The short peak is visible on the right of the low eight-panel crown.
  oval(0,200,22,3,'#33221e9c');
  poly([-19,191,17,186,29,194,28,197,19,198,3,202,-13,201,-19,198],soot);
  poly([-17,192,19,189,28,194,27,196,16,196,3,200,-12,200,-17,197],'#573426');
  line(-13,199,6,198,'#946042');line(5,197,24,193,'#d1995c');line(22,193,27,195,'#a66d43');
  poly([-25,191,-24,185,-20,180,-14,175,-4,171,2,171,11,174,18,179,23,184,24,189,21,193,14,194,1,198,-12,199,-22,197],soot);
  poly([-24,190,-22,184,-14,176,-4,172,2,172,12,176,22,185,23,189,21,192,0,197,-13,198,-21,196],'#73432d');
  poly([-23,187,-15,178,-4,173,2,173,11,176,19,182,22,187,9,185,-1,191,-19,194],'#ae6d43');
  poly([-20,185,-14,178,-3,173,3,173,11,177,13,181,0,180,-7,186,-15,185],'#d1925b');
  poly([-23,190,-15,194,2,193,17,190,5,195,-14,197,-21,195],'#533023');
  for(let j=0;j<76;j++){
   let v=175+rnd(21+j)*17,w=7+Math.min(12,v-175);
   let p=-2+(2*rnd(95+j)-1)*w;
   box(p,v,1+j%2,1,j%3?'#58312655':'#ffe6b552')
  }
  for(let seam of [[-5,173,-14,182,-20,194],[-3,173,-7,185,-6,196],[-2,173,7,180,13,192],[1,173,13,179,21,187]]){
   const [a,b,d,e,f,g]=seam;
   line(a,b,d,e,'#80442a');line(d,e,f,g,'#673425');
   line(a+1,b+1,d+1,e,'#ffd09682');line(d+1,e,f+1,g-2,'#dba57096');
  }
  line(-19,181,-13,176,'#df9d6a');line(-13,176,-5,173,'#f1ba7e');
  box(-6,170,6,3,'#492d21');box(-5,170,4,1,'#efb882');box(-5,171,4,1,'#9f6840')
 }
 function turnCorner(age){
  let lift=Math.round(7*Math.sin(Math.PI*Math.min(1,age/1.6))**2);
  if(!lift)return;
  poly([12,211,25,208,25+lift,208-lift],'#735c49');
  poly([12,210,24,202,25+lift,208-lift],'#e7d4af');
  line(13,210,25+lift,207-lift,'#fff2ce');
  line(18,207,23,205-Math.round(lift/2),'#8e795d')
 }
 function rack(){
  oval(0,213,29,2,'#050a0ebf');
  for(let [p,y] of [[-14,199],[13,177]]){
   box(p-2,y,5,212-y,'#12171a');box(p-1,y,2,212-y,'#524038');
   box(p-1,y,1,212-y,'#997355');
   box(p-3,209,7,3,'#362b25');box(p-2,209,5,1,'#ad9073');
  }
  box(-25,211,51,4,soot);box(-24,212,49,2,'#49382e');box(-24,211,49,1,'#a48968')
 }
 function club(){
  const shaft=[-25,208,-23,204,-15,198,-9,191,1,179,11,166,15,163,20,162,25,164,28,168,27,173,23,178,7,188,-7,197,-15,203,-21,210];
  poly(shaft,'#1a1618');poly([-24,208,-15,199,0,182,11,168,16,164,21,163,26,166,27,171,24,176,6,187,-10,198,-21,209],'#713b2b');
  poly([-16,201,-5,187,10,169,16,164,20,163,24,165,25,169,22,174,-10,197],'#ad6040');
  poly([-7,191,10,170,17,164,20,164,22,166,10,173],'#db8c56');
  line(5,176,15,165,'#e6a66d');line(15,165,20,164,'#efba7a');
  line(5,184,21,171,'#753829');line(16,170,22,166,'#c67646');
  line(-5,190,9,175,'#945033');line(5,181,14,173,'#cc7854');
  line(14,180,24,173,'#592e26');line(14,172,18,169,'#ffcd7a8f');
  box(16,174,2,2,'#743822');box(23,170,2,2,'#915137');box(11,171,2,1,'#f2bb7c');
  line(-11,197,-3,189,'#b57944');
  // Fraying tape at the grip and a dark end cap.
  for(let j=0;j<5;j++){
   let p=-22+2*j,y=203-2*j;
   line(p,y,p+4,y+4,j%2?'#514037':'#6c5546',2);
   line(p,y,p+2,y+2,j%2?'#ae9172':'#93775f')
  }
  line(-25,204,-21,209,soot,3);line(-24,204,-20,209,'#925636',2);
  line(-24,204,-22,206,'#d0965e')
 }
 function silk(){
  oval(-3,213,27,2,'#060b11bf');
  for(let s of [-1,1]){
   line(s*9,195,s*17,212,'#160f13',4);
   line(s*10,196,s*17,212,'#925735',2);
   box(s*17-3,211,8,3,'#2f201b');box(s*17-2,211,6,1,'#bc7e54')
  }
  c.save();c.translate(-2,185);
  box(-5,-26,10,5,'#362c27');box(-6,-25,12,2,'#836044');box(-6,-26,2,4,'#b28c58');
  for(let [r,col] of [[24,'#161316'],[23,'#854b2b'],[22,'#dba76e'],[21,'#6c3b2a'],[20,'#cfb691'],[18,'#e2cbab']])disc(0,0,r,col);
  for(let j=-17;j<18;j+=2){
   let w=Math.round(Math.sqrt(331-j*j));
   box(j,-w,1,w*2,'#fffbdd40');box(-w,j,2*w,1,'#b8a38447')
  }
  line(0,3,-6,18,'#365038',2);line(0,4,10,14,'#4b5f3d');
  for(let s of [-1,1]){
   poly([0,8,9*s,5,17*s,4,14*s,11,8*s,13], '#294835');
   line(3*s,9,15*s,6,'#688254',2);line(6*s,10,12*s,9,'#496643');
  }
  // Stitched petals overlap from back to front around the knot.
  for(let n=0;n<8;n++){
   let a=Math.PI*n/4,u=Math.round(Math.cos(a)*8),v=Math.round(Math.sin(a)*8)-3;
   disc(u,v,6,'#72202b');disc(u,v-1,5,'#af1d31');
   line(u-3,v-4,u,v-5,'#fb8164');line(u-3,v-3,u+3,v-4,'#de413c',2);
   line(u-3,v+1,u+3,v-1,'#da2f36');line(u-3,v+3,u,v+2,'#8c1628');
  }
  disc(0,-3,8,'#88192a');disc(0,-4,6,'#e13836');
  line(-5,-6,1,-9,'#ff8770');line(-5,-3,3,-7,'#b3182b',2);
  line(-4,-1,4,-5,'#8e1023');line(0,1,5,-2,'#f6654e');
  for(let [u,v] of [[0,-5],[3,-3],[-2,-3],[1,-2],[0,-4]])box(u,v,1,2,'#ffd8a6');
  c.restore()
 }
 function thread(age){
  const wave=Math.round(3*Math.sin(age*8)*Math.min(1,age*3)*Math.exp(-age*.55));
  const path=[[8,188],[20,193],[29,191+wave],[33+wave,194],[33,201+wave],[29-wave,206],[18,210+wave],[13,213],[25,214],[28,211],[21,211],[16,214],[32,215]];
  for(let j=1;j<path.length;j++){
   const [a,b]=path[j-1],[u,v]=path[j];
   line(a,b+1,u,v+1,'#5d1527');line(a,b,u,v,j%3?'#cb273e':'#ef4d4b')
  }
  line(11,194,18,185,'#666553');line(12,193,18,185,'#fff0d6');
 }
 function breath(age){
  const pulse=Math.sin(Math.PI*Math.min(1,age/4.8))**2;
  if(!pulse)return;
  c.save();c.globalAlpha=.7*pulse;
  glow(3,186,28,'#c1e7d57f');glow(-6,181,18,'#caedde51');
  for(let j=0;j<84;j++){
   const p=Math.cos(j)*rnd(j+3)*22,v=Math.sin(j)*rnd(j+8)*17;
   box(p,184+v,1,1,j%4?'#e1eee537':'#0c243932')
  }
  for(let j=0;j<6;j++){
   let p=rnd(j+121)*32-18,v=184+rnd(j+32)*10+Math.round(Math.max(0,age-2)*j);
   box(p,v,1,2,'#182a2e93');box(p,v,1,1,'#d2e4d7c0')
  }
  c.restore()
 }
 return function exhibit(u,i){
  const active=inspection===i&&closingAt<0;
  const age=active?Math.max(0,t-casesAt[i]):0;
  const near=Math.max(0,1-Math.abs(x-u)/120);
  c.save();c.translate(u,0);
  stamp('back',back);
  if(near||active){
   c.save();c.globalAlpha=active?1:near;
   glow(0,178,51,'#fff6d81f');glow(0,150,22,'#ffefd736');c.restore()
  }
  if(i===0){stamp('cap',cap);turnCorner(age)}
  if(i===1){
   stamp('rack',rack);
   const hop=Math.round(2*Math.sin(age*12)*Math.exp(-age*1.7));
   c.save();c.translate(0,-Math.abs(hop));stamp('club',club);c.restore();
   for(let [p,y] of [[-14,200],[13,179]]){
    box(p-2,y,5,3,'#352a27');box(p-2,y,1,2,'#b9986e');box(p-2,y+2,5,1,'#704e39')
   }
  }
  if(i===3&&room==='afterhall'&&flags.outcome==='stay')storyStage.bag(0,215,1.35);
  if(i===2){stamp('silk',silk);thread(age)}
  for(let j=0;j<10;j++){
   let y=152+(t*(1+j%3)+rnd(i*11+j+3)*58)%60;
   let p=-34+66*rnd(j+i*17+4)+Math.sin(t*.71+j)*2;
   box(p,y,1,1,j%3?'#e6ebe13a':'#faf3d85e')
  }
  stamp('frame'+i,()=>frame(i));
  if(i===3&&room==='afterhall'&&flags.outcome==='stay')txt('雨中雨',0,236,12,'#f3e3c9','"PingFang SC","Noto Sans CJK SC",sans-serif','500');
  if(i===3&&active)breath(age);
  c.restore()
 }
})();

;
function gallery(){
 const shot=galleryCamera();
 c.save();c.translate(shot.dx,shot.dy);c.scale(shot.k,shot.k);
 hallScene(c,t,cam);c.save();c.translate(-Math.round(cam),0);
 exhibits.forEach(({u},i)=>{
  if(u<cam-70||u>cam+710)return;
  exhibit(u,i)
 });
 // The wheel plays the four tarnished copper inlays, from right to left.
 const trial=flags.test&&!flags.duet;
 for(let i=0;i<4;i++){
  const u=planks[i],now=t-keyTimes[i],beat=trial&&i===flags.count;
  const struck=now>=0&&now<1.75;
  box(u-16,264,33,10,'#0b1012');
  box(u-15,265,31,8,struck?'#a58f69':trial?'#8f634d':'#493b34');
  box(u-14,266,29,5,struck?'#c5bb93':trial?'#895744':'#392e29');
  box(u-15,265,31,1,struck?'#fff7d6':trial?'#d3b188':'#816655');
  for(const j of [-12,12])box(u+j,268,2,2,'#231d17');
  if(beat){
   const v=249+Math.round(1.5*Math.sin(t*4));
   glow(u,266,22,'#fbd59457');poly([u-4,v,u+4,v,u,v+5],'#eee4c6')
  }
  if(struck){
   c.save();c.globalAlpha=1-now/1.75;
   glow(u,269,26,'#dfc89c64');c.restore()
  }
 }
 const playing=mode==='cover'||mode==='answer'||(!flags.invite&&!(mode==='talk'&&flags.playing===false&&x>644));
 const accent=mode==='answer'?.6+.4*Math.sin(t*8):fade01(1-(t-accentAt)*3);
 if(cam>210){
  glow(917,181,73,'#a3cbcd15');
  pianoScene(c,t,playing,speaking==='menni'||speaking==='stranger',accent)
 }
 c.restore();
 drawHero(x-Math.round(cam));
 c.restore();
}
function study(){
 if(!scenePlate('salon',640,img=>{
  c.drawImage(img,0,0,1672,704,0,-18,640,259);
  c.drawImage(img,0,704,1672,237,0,241,640,119);
  c.save();c.scale(1,.2);glow(318,1320,132,'#c4a37320');c.restore();
  wash(0,266,640,94,'#040a0c00','#0205085b')
 }))return;
 wetPane(154,30,63,154,43,25);
 glow(320,56,72,'rgba(251,180,104,'+(.117+.015*Math.sin(t*1.93))+')');
 glow(566,128,38,'#f9bd7226');
 driftingDust(145,55,250,173,57,59);
 c.save();c.translate(293,265);c.scale(1,.14);glow(0,0,87,'#040607d9');c.restore();
}
function chairArt(){
 for(let u of [249,278]){
  box(u,232,5,31,'#211616');box(u+1,240,1,22,'#77503c');box(u,259,5,2,'#725e49')
 }
 // Low scale platform with a tarnished metal lip.
 box(235,261,61,8,'#0c1113');box(236,261,59,2,'#827866');box(237,265,57,2,'#383a33');
 for(let u of [240,288])box(u,265,2,1,'#928575');
 poly([240,181,252,185,264,239,244,242],'#130f13');
 poly([243,182,252,184,261,237,248,237],'#542a29');
 line(244,182,248,240,'#896451',2);disc(245,181,3,'#644733');box(244,179,2,1,'#b2a486');
 for(let j=0;j<7;j++)box(250+j,189+j*7,1,2,'#a78462')
 box(247,235,38,8,'#482424');box(249,234,34,3,'#773c34');box(248,242,37,2,'#805940');
 // A chipped, enamel-faced weighing instrument next to the chair.
 box(222,192,5,69,'#181d1a');box(223,193,1,68,'#757260');line(225,253,239,263,'#675849',2);
 box(219,189,12,21,'#252623');box(221,190,6,21,'#4a4d42');box(222,191,1,17,'#a29277');
 for(const [r,col] of [[26,'#111415'],[25,'#61574b'],[23,'#252f2d'],[21,'#101516'],[20,'#acaa90'],[18,'#c6c5a8']])disc(225,168,r,col);
 box(221,139,9,4,'#4a5248');box(222,138,7,2,'#938667');
 for(let j=0;j<26;j++)box(213+22*rnd(j),157+20*rnd(j+91),1,1,'#6857382d')
}
function dialMarks(){
 for(let i=0;i<=20;i++){
  const a=3.35+.135*i,z=i%5?15:13;
  line(225+Math.cos(a)*17,168+Math.sin(a)*17,225+Math.cos(a)*z,168+Math.sin(a)*z,'#342d2c')
 }
}
function dial(p){
 let a=4.71-1.23*p;line(225,167,225+Math.cos(a)*15,168+Math.sin(a)*15,'#913532',1);disc(225,167,2,'#2f3935');
 txt((p>.021?'−'+Math.round(21*p):'0')+' g',225,178,9,'#2b322d','monospace','bold');
}
function smallCase(s){
 let u=blend(248,213,s);box(u-7,241,16,26,'#0a0f1b');box(u-5,243,12,22,'#70483e');box(u-1,244,2,21,'#c0895a');box(u-5,267,3,3,dark);box(u+4,267,3,3,dark);
 line(u,242,blend(260,214,s),blend(229,237,s),'#aeaaa7',2);box(blend(256,211,s),blend(229,236,s),7,2,'#171527')
}
function teaTable(){
 for(let i of [300,333]){box(i,232,4,34,ink);box(i,239,1,22,'#886653');box(i-1,263,6,3,'#51392f')}
 wood(293,229,50,8,'#4d342c');box(293,229,50,2,'#b39b7d');box(295,236,46,1,'#8d6951');box(301,252,34,2,'#543930');
 box(316,234,4,2,'#927960')
}
function emptyGlass(u,v){
 box(u-4,v-1,9,1,gold);box(u,v-9,1,8,'#baa892');poly([u-7,v-17,u+7,v-17,u+4,v-10,u,v-7,u-5,v-11],'#a6e1e855');box(u-7,v-17,14,1,gold);box(u-5,v-16,2,4,'#ffeeca');
 box(u-3,v-12,6,1,'#82f2dd')
}
// The seated pose keeps the original head, scarf, jacket, sleeves and footwear.
function seated(s,lift,tip,reach,sleep,done,glass,glassX=300){
 const px=blend(269,263,s),py=blend(231,232,s),lean=(1-s)*.15+reach*(.17+.16*(1-lift))+sleep*.55+.02*Math.sin(t*2.3);
 const rise=Math.sin(t*2)*.42,neckX=px+Math.sin(lean)*35,neckY=py-35*Math.cos(lean)+rise;
 c.save();c.imageSmoothingEnabled=true;
 for(let j of [-1,1]){
  let a=px+j*2,b=py,kx=blend(a,px+17+j*2,s),ky=blend(248,py+2,s),ax=blend(a,px+21+j*4,s),ay=blend(266,259,s);
  let col=j<0?'#2a2130':'#55424b';
  for(let p of [1,0]){let f=p?ink:col;limb(a,b,kx,ky,5+p,4+p,f);dot(kx,ky,4+p,f);limb(kx,ky,ax,ay,4+p,3+p,f)}
  limb(kx,ky,ax-2,ay,2,1,'#392b3c');line(kx+3,ky,ax+3,ay,'#765d66');
  poly([ax-4,ay-3,ax+3,ay-3,ax+8,ay+1,ax+8,ay+3,ax-4,ay+3],ink);
  box(ax-3,ay-1,9,2,'#58413a');box(ax+4,ay,2,1,'#bf8a62')
 }
 c.save();c.translate(px,py);c.rotate(lean);dress(1,-10,-35+rise,20,39);box(-8,-11,17,14,'#493746');line(8,-14,8,2,'#99705f');c.restore();
 function sleeve(a,b,d,e,i){
  const l=Math.hypot(d-a,e-b);c.save();c.translate(a,b);c.rotate(Math.atan2(e-b,d-a)-Math.PI/2+(i===4?.25:0));
  limb(0,-1,0,l,4.6,3.8,ink);dot(0,0,4.6,ink);dot(0,l,3.4,'#473740');dress(i,-4.4,-3.8,9.4,l+5);c.restore()
 }
 let cx=blend(glassX,285,lift)+tip*4,cy=229-lift*20-tip*7;
 const sx=neckX-4,sy=neckY+8,hx=blend(px+12*s+15*sleep,cx-2-tip*4,reach),hy=blend(231+sleep,cy-5,reach);
 let dx=hx-sx,dy=hy-sy,dist=Math.hypot(dx,dy)||1;
 let flex=Math.sqrt(Math.max(0,16.9**2-dist**2*.25));
 const ex=(sx+hx)/2-flex*dy/dist,ey=(sy+hy)/2+flex*dx/dist;
 sleeve(sx,sy,ex,ey,3);sleeve(ex,ey,hx,hy,4);
 c.save();c.translate(neckX,neckY);c.rotate(lean*.55+sleep*.32-tip*.54+.018*Math.sin(t*2.7));box(-4,-3,7,7,'#ab735e');dress(0,-9.2,-18.3,19.45,21.6);
 if(sleep>.37)line(5,-6,7,-6,'#614340');c.restore();
 c.save();c.translate(neckX-1,neckY+3);c.rotate(lean*.72);dress(2,-11,-3,21.6,16.2);c.restore();
 if(glass){c.save();c.translate(cx,cy);c.rotate(-tip*.78);if(done)emptyGlass(0,0);else hostGlass(c,0,0,t);c.restore()}
 dot(hx,hy,2.4,'#de9f73');box(hx,hy-1,2,2,'#f4c18d');c.restore()
}

function listeningRoom(){
 const a=t-filmStart,settling=mode==='settle',sip=mode==='sip',faint=mode==='blackout';
 if(mode==='end'||(faint&&a>.9)){box(0,0,640,360,'#04080a');return}
 const sat=flags.sat||settling;
 const sit=settling?curve(a/.75):sat?1:0;
 const sleep=faint?.12+.88*curve(a/.81):flags.sipped?.12:0;
 const focus=settling?curve(a/2.5):sat?1:0;
 const zoom=1+.71*focus,tx=blend(320,301,focus),ty=blend(180,213,focus);
 c.save();c.translate(320,180);c.scale(zoom,zoom);c.translate(-tx,-ty);
 if(hostFast){renderTile('salon-ambient',Math.floor(t*12),640,360,study);renderTile('salon-furniture',0,180,155,()=>{chairArt();dialMarks();teaTable()},190,118)}else{study();chairArt();dialMarks();teaTable()}dial(faint?curve((a-.33)/.46):0);
 // The foot of the coupe stays at x=304 throughout the hand-off.
 let mx=469,offer=sat?-1:0,pace=0,glass=!!flags.sat,gx=304,release=0;
 if(settling){
  let w=fade01((a-.48)/1.52);
  mx=blend(469,344,w);pace=curve(w*9)*curve((1-w)*9);
  offer=curve((a-2.02)/.65);release=curve((a-2.67)/.38);
  glass=release>0
 }else if(sat)mx=344;
 const actors=()=>{hostDraw(c,mx,269,-1,t,(469-mx)*Math.PI/26,pace,speaking==='menni',offer,release);
 if(sat){
  let l=sip?curve((a-.58)/.67)*(1-curve((a-2.05)/.51)):0;
  let z=sip?curve((a-1.16)/.42)*(1-curve((a-1.9)/.35)):0;
  let h=sip?curve(a/.55)*(1-curve((a-2.54)/.43)):0;
  smallCase(sit);seated(sit,l,z,h,sleep,flags.sipped||sip&&a>1.67,glass,gx)
 }else drawHero(x)};
 if(hostFast&&sat&&!settling&&!sip&&!faint)renderTile('salon-actors',Math.floor(t*12)+'|'+speaking+'|'+!!flags.sipped,190,155,actors,185,115);else actors();

 // The rain starts on the lip of the empty glass.
 if(flags.sipped&&!faint){
  for(let i=0;i<14;i++){
   const q=(t*(.48+.17*rnd(i))+rnd(i+11))%1;
   box(gx-6+12*rnd(i+42),181+q*31,1,2,'#c5eef08c')
  }
  glow(gx,213,18,'#a8edf024')
 }
 c.restore();
}
function paintMuseum(){
 if(room==='hall')gallery();else listeningRoom();
 vignette();
 if(mode==='play'&&!paused){
  if(!(room==='hall'&&(caseZoom()>.01||hostFocus>.04))&&!(room==='salon'&&flags.sat)&&!(room==='hall'&&flags.test&&!flags.duet))markers();
  hint()
 }
}


;
/* Original miniature for brushes, upright bass and electric piano.
   The acoustic piano in the next room answers the wheels of the suitcase. */
(() => {
  'use strict';
  let ac, bus, roomFX, trio, rain, keys, tick, nextBeat, beat = 0, scene = 'street';
  let silent = false, asleep = false, step = 0, echo = 0, lastEcho = -1, lastReply = -3;
  const waves = {}, rate = 24000, quarter = 60 / 86;
  let seed = 57201;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  const rand = () => random() * 2 - 1;
  const hz = key => 440 * Math.pow(2, (key - 69) / 12);
  // In the mobile host, play pre-rendered assets through its supported native Audio route.
  function nativeFileClock(){
   const active=new Set(),pending=new Set(),slots=[],epoch=Date.now(),ctx={state:'running',destination:{gain:{value:1}},get currentTime(){return (Date.now()-epoch)/1000;}};
   const gainParam=()=>({value:1,cancelScheduledValues(){},setTargetAtTime(v){this.value=v},setValueAtTime(v){this.value=v},exponentialRampToValueAtTime(v,at){const current=this;setTimeout(()=>current.value=v,Math.max(0,(at-ctx.currentTime)*1000))}});
   ctx.createGain=()=>({gain:gainParam(),parent:null,connect(target){this.parent=target}});
   const level=node=>{let v=1;for(let i=0;node&&i<8;i++,node=node.parent){v*=node.gain?.value??1}return Math.max(0,Math.min(1,v))};
   function crossfadeRain(url,getLevel){
    let front=null,back=null,spare=null,started=0,nextStarted=0,pausedAt=0,backReady=false,retryAt=0;
    const create=v=>{const a=spare||new Audio();if(!spare)a.src=url;spare=null;a.loop=true;a.volume=v;try{a.currentTime=0}catch{}return a};
    const play=(a,ready,fail)=>{try{Promise.resolve(a.play()).then(ready,fail)}catch(e){fail?.(e)}};
    const stop=a=>{if(a)try{a.volume=0;a.pause()}catch{}};
    return {start(){front=create(getLevel());started=Date.now();play(front,()=>{},()=>{})},
    sync(){if(!front||pausedAt)return;const now=Date.now(),age=(now-started)/1000,vol=getLevel();if(age>=5.15&&!back&&now>=retryAt){back=create(0);nextStarted=now;backReady=false;const a=back;play(a,()=>{if(back===a)backReady=true},()=>{if(back===a){stop(a);spare=a;back=null;retryAt=Date.now()+1000}})}
     if(back&&backReady){const f=Math.min(1,Math.max(0,(age-5.5)/1.2));front.volume=vol*Math.cos(f*Math.PI/2);back.volume=vol*Math.sin(f*Math.PI/2);if(f>=1){stop(front);spare=front;front=back;back=null;started=nextStarted;front.volume=vol}}
     else front.volume=vol},
    pause(){if(!pausedAt){pausedAt=Date.now();if(front)front.pause();if(back)back.pause()}},
    resume(){if(pausedAt){const skip=Date.now()-pausedAt;started+=skip;nextStarted+=skip;pausedAt=0;if(front)play(front,()=>{},()=>{});if(back)play(back,()=>{backReady=true},()=>{stop(back);spare=back;back=null})}},
    stop(){stop(front);stop(back);stop(spare);front=back=spare=null;pausedAt=0}};
   }
   const acquire=owner=>{let slot=slots.find(o=>!o.owner);if(!slot&&slots.length<8){slot={media:new Audio(),url:'',owner:null};slots.push(slot)}if(!slot){const victim=slots.find(o=>o.owner&&!o.owner.loop);if(!victim)return null;victim.owner.stop();slot=victim}slot.owner=owner;return slot};
   ctx.createBufferSource=()=>{let slot=null,rainLoop=null,stopped=false,startTimer=null,stopTimer=null,lifeTimer=null;const src={
    buffer:null,loop:false,loopEnd:0,playbackRate:{value:1},parent:null,connect(target){this.parent=target},
    start(at=ctx.currentTime){pending.add(src);startTimer=setTimeout(()=>{
     pending.delete(src);if(stopped||ctx.state!=='running'||!src.buffer?.src)return;
     if(src.loop&&src.buffer.src==='sfx/rain.mp3'){try{rainLoop=crossfadeRain(src.buffer.src,()=>level(src.parent));active.add(src);rainLoop.start()}catch(e){src.stop()}return}
     try{slot=acquire(src);if(!slot)return;const media=slot.media;if(slot.url!==src.buffer.src){media.src=slot.url=src.buffer.src}try{media.currentTime=0}catch{}media.loop=src.loop;media.volume=level(src.parent);try{media.playbackRate=src.playbackRate.value}catch{}
      active.add(src);if(!src.loop)lifeTimer=setTimeout(()=>src.stop(),Math.max(250,(src.buffer.duration||4)*1000/Math.max(.25,src.playbackRate.value)+250));Promise.resolve(media.play()).catch(()=>src.stop());
     }catch(e){src.stop();console.warn('native sample',String(e))}
    },Math.max(0,(at-ctx.currentTime)*1000))},
    stop(at){if(Number.isFinite(at)&&at>ctx.currentTime){clearTimeout(stopTimer);stopTimer=setTimeout(()=>src.stop(),(at-ctx.currentTime)*1000);return}if(stopped)return;stopped=true;pending.delete(src);clearTimeout(startTimer);clearTimeout(stopTimer);clearTimeout(lifeTimer);if(rainLoop){rainLoop.stop();rainLoop=null}if(slot&&slot.owner===src){try{slot.media.volume=0;slot.media.pause()}catch{}slot.owner=null}slot=null;active.delete(src)},
    sync(){if(rainLoop){try{rainLoop.sync()}catch{}}else if(slot?.owner===src){try{const v=level(src.parent);if(Math.abs(slot.media.volume-v)>.003)slot.media.volume=v}catch{}}},
    pause(){if(rainLoop){try{rainLoop.pause()}catch{}}else if(slot?.owner===src)try{slot.media.pause()}catch{}},resume(){if(rainLoop){try{rainLoop.resume()}catch{}}else if(slot?.owner===src&&src.loop)try{Promise.resolve(slot.media.play()).catch(()=>{})}catch{}}
   };return src};
   ctx.stopTransient=()=>{for(const a of [...pending,...active])if(!a.loop)a.stop()};
   ctx.poolStats=()=>({players:slots.length,active:active.size,pending:pending.size,owned:slots.filter(o=>o.owner).length});
   ctx.resume=()=>{ctx.state='running';for(const a of active)a.resume();return Promise.resolve()};
   ctx.suspend=()=>{ctx.state='suspended';ctx.stopTransient();for(const a of active)if(a.loop)a.pause();return Promise.resolve()};
   setInterval(()=>{for(const a of active)a.sync()},80);
   return ctx
  }
  let preloadOk=false,preloadTask=null;
  const bankInfo={"bass":{"root":38,"duration":2.3,"src":"sfx/bass.mp3"},"felt":{"root":62,"duration":3.8,"src":"sfx/felt.mp3"},"lead":{"root":73,"duration":3.3,"src":"sfx/lead.mp3"},"ivory60":{"root":60,"duration":4.1,"src":"sfx/ivory60.mp3"},"ivory74":{"root":74,"duration":4.1,"src":"sfx/ivory74.mp3"},"glass":{"root":89,"duration":1.2,"src":"sfx/glass.mp3"},"bell":{"root":79,"duration":2,"src":"sfx/bell.mp3"},"wood":{"root":42,"duration":0.5,"src":"sfx/wood.mp3"},"rain":{"root":60,"duration":7,"src":"sfx/rain.mp3"},"brush":{"root":60,"duration":0.42,"src":"sfx/brush.mp3"},"swish":{"root":60,"duration":0.72,"src":"sfx/swish.mp3"},"hat":{"root":60,"duration":0.21,"src":"sfx/hat.mp3"},"heel":{"root":60,"duration":0.1700453514739229,"src":"sfx/heel.mp3"},"wheel":{"root":60,"duration":0.09600907029478457,"src":"sfx/wheel.mp3"},"door":{"root":60,"duration":0.63,"src":"sfx/door.mp3"},"latch":{"root":73,"duration":2.54,"src":"sfx/latch.mp3"},"nylon":{"root":57,"duration":2.38,"src":"sfx/nylon.mp3"},"transport":{"root":60,"duration":4,"src":"sfx/transport.mp3"},"warning":{"root":60,"duration":2.87,"src":"sfx/warning.mp3"}};
  function preloadBank(){if(preloadTask)return preloadTask;if(typeof dy!=='undefined'){for(const [id,info] of Object.entries(bankInfo))waves[id]={root:info.root,sample:info};preloadOk=true;preloadTask=Promise.resolve();const bed=ac.createBufferSource();bed.buffer=waves.rain.sample;bed.loop=true;bed.connect(rain);bed.start();nextBeat=ac.currentTime+.05;room(scene);activate();return preloadTask}preloadTask=Promise.all(Object.entries(bankInfo).map(async ([id,info])=>{
    try{const response=await fetch(info.src),bytes=await response.arrayBuffer(),sample=await ac.decodeAudioData(bytes);waves[id]={root:info.root,sample};}
    catch(e){console.warn('sfx preload',id,String(e))}
  })).then(()=>{preloadOk=true;if(waves.rain){const bed=ac.createBufferSource();bed.buffer=waves.rain.sample;bed.loop=true;bed.loopEnd=Math.max(.1,bed.buffer.duration-.5);bed.connect(rain);bed.start()}nextBeat=ac.currentTime+.05;room(scene);activate()});return preloadTask}
  const gain = (target, level) => {
    const g = ac.createGain(); g.gain.value = level; g.connect(target); return g;
  };
  const set = (param, amount, lag) => {
    param.cancelScheduledValues(ac.currentTime);
    param.setTargetAtTime(amount, ac.currentTime, lag);
  };

  // The original sample bank is rendered offline into packaged MP3 assets.
  // The animation reads onsets from the same clock and the same humanised
  // timings as the audio. Keep no references to buffer sources or audio nodes.
  const pianoNotes = [];
  const recallNotes = new Set();
  function trimNotes(now) {
    while (pianoNotes.length && pianoNotes[0].at < now-2.5) {
      recallNotes.delete(pianoNotes.shift());
    }
  }
  function pianoFrame() {
    if (!ac || scene!=='hall' || silent || asleep || ac.state!=='running') return null;
    const now=ac.currentTime;
    trimNotes(now);
    return {now, notes:pianoNotes};
  }
  function play(id, pitch, when, volume, duration = 0, output = bus, send = .16, side = -1) {
    const voice = waves[id], start = Math.max(when,ac.currentTime); if(!voice)return {stop(){}};
    const src = ac.createBufferSource(), g = gain(output,volume);
    src.buffer = voice.sample; src.playbackRate.value = 2 ** ((pitch - voice.root) / 12);
    src.connect(g);
    if (send && roomFX) g.connect(gain(roomFX,send));
    if (duration) {
      g.gain.setValueAtTime(volume, start + duration);
      g.gain.exponentialRampToValueAtTime(.00001, start + duration + Math.min(.4,duration*.6+.11));
    }
    src.start(start); if (duration) src.stop(start + duration + .42);
    if (scene==='hall' && side!==-1) {
      trimNotes(ac.currentTime);
      const note={at:start, p:pitch, side, force:Math.sqrt(Math.min(1,volume/.17))};
      let i=pianoNotes.length;
      while (i && pianoNotes[i-1].at>start) i--;
      pianoNotes.splice(i,0,note);
      if (output===phraseBus) recallNotes.add(note);
    }
    return src;
  }

  // Each bar holds bass, fifth, upper voicing, then a short syncopated lead phrase.
  const tune = [
    [41,36,[57,62,67,72],[[.65,69],[1,72],[1.67,74],[2.67,76],[3,74]]],
    [42,36,[57,63,66,72],[[.02,72],[2,69],[2.65,66]]],
    [43,38,[58,62,65,69],[[.05,67],[.67,69],[1,70],[2.65,74],[3,77]]],
    [36,43,[58,62,64,69],[[.65,76],[1,74],[1.67,72]]],
    [33,40,[55,60,64,71],[[1,69],[1.65,72],[2,76],[3.65,79]]],
    [38,45,[54,60,65,69],[[0,77],[1.65,74],[2,72],[2.67,69]]],
    [43,38,[58,62,65,69],[[.05,70],[2,69],[2.66,65]]],
    [36,43,[58,61,64,67],[[.04,64],[.65,67],[1,70]]],
    [41,36,[57,60,64,67],[[0,69],[1.65,72],[2,76],[2.65,79],[3,81]]],
    [41,36,[57,62,63,67],[[.67,79],[1,75],[2.68,72]]],
    [34,41,[57,60,62,65],[[.04,74],[1.65,77],[2,76],[3,72]]],
    [39,46,[55,61,65,69],[[.04,73],[1.65,69],[2,67]]],
    [33,40,[55,60,64,71],[[.66,64],[1,67],[1.66,69],[2,72],[3.65,76]]],
    [32,39,[54,60,65,70],[[.01,75],[1.65,72],[2,70]]],
    [43,38,[58,62,65,69],[[0,69],[1,67],[2.67,62],[3,65]]],
    [36,43,[58,62,64,69],[[.01,64],[.65,67],[1,72]]]
  ];
  function score(index, at) {
    const i = index % 4, n = Math.floor(index/4), bar = n % 16, alt = Math.floor(n/16)%2;
    const [base,fifth,chord,melody] = tune[bar];
    const hit = (id,p,delay,v,len=0) => play(id,p,at+delay*quarter,v,len,trio,0);
    if (i===0 || i===2) hit('bass',i===0?base:fifth,.01,i===0?.146:.109,quarter*1.54);
    if (i===3 && (bar+alt)%2) hit('bass',tune[(bar+1)%16][0]+1,.63,.084,.19);
    if (!i || i===2 || (i===3 && bar%4===1)) {
      const off = i===0?(bar%4===3?.62:0):i===2?(bar%2?.025:.64):.64;
      chord.forEach((p,j)=>{
        if (i===3 && j%2===0) return;
        hit('felt',p,off+.015*j,.040+(i===0?.011:0)+random()*.007,i===0?.91:.32);
      });
    }
    if (at > lastEcho+.94 && at > lastReply+1.21) {
      if (!alt) melody.forEach(([d,p])=>{
        if ((d|0)===i) hit('lead',p,d-i+.013,.07+random()*.011,(d%1>.5?.165:.4));
      });
      else if (bar%4!==3) {
        if (i===1 || i===2 && bar%2) hit('lead',chord[(bar+i)%3]+12,.65,.056,.24);
        if (i===3) hit('lead',chord[2],.025,.072,.57);
      }
    }
    hit('swish',60+rand()*1.8,0,.039);
    if (i%2) {
      hit('brush',62+rand(),.015,.048);
      hit('hat',62+rand(),.67,.033);
    }
    hit('hat',59+rand(),0,i%2?.025:.043);
  }
  // The four notes are the suitcase's first little joke slowed to a rocking 6/8.
  // Lower broken chords and the right hand each have six possible onsets per bar.
  const motif = [69,62,72,67];
  const hallScore = [
    [[41,48,57,60,57,48], [...motif,0,0]],
    [[38,45,53,57,53,45], [65,64,0,62,0,0]],
    [[34,41,50,57,53,50], [69,62,72,67,0,65]],
    [[36,43,52,58,52,0],  [64,0,0,0,67,69]],
    [[33,40,48,55,52,48], [72,0,71,69,0,64]],
    [[38,45,53,60,57,53], [65,69,0,74,0,72]],
    [[43,50,58,62,58,50], [70,0,69,67,0,65]],
    [[36,43,52,58,0,0],   [64,0,0,62,64,0]],
    [[41,48,57,60,64,60], [69,62,72,67,0,69]],
    [[40,48,55,60,55,48], [67,0,64,60,0,64]],
    [[38,45,53,57,60,57], [65,0,69,72,0,74]],
    [[36,41,48,57,53,48], [76,0,0,72,69,67]],
    [[34,41,50,57,53,50], [65,0,0,74,0,72]],
    [[31,38,46,53,50,46], [70,0,69,67,65,62]],
    [[36,43,50,53,55,50], [65,0,62,64,0,67]],
    [[41,48,57,60,0,0],   [65,0,0,0,0,0]],
    [[38,45,53,57,60,57], [77,0,76,74,0,69]],
    [[37,45,52,55,52,45], [76,0,72,73,0,69]],
    [[36,45,53,57,53,45], [74,0,69,65,0,69]],
    [[35,43,50,53,0,0],   [67,0,0,0,0,65]],
    [[34,41,50,57,53,50], [69,62,72,67,0,65]],
    [[33,40,48,55,52,48], [64,0,0,67,0,72]],
    [[31,38,46,53,50,46], [74,0,70,69,67,65]],
    [[36,43,52,58,0,0],   [64,0,0,0,0,0]],
    [[41,48,57,60,57,48], [81,74,84,79,0,0]],
    [[38,45,53,57,53,45], [77,76,0,74,0,72]],
    [[34,41,50,57,53,50], [69,62,72,67,0,69]],
    [[43,50,58,62,58,50], [70,0,0,67,0,65]],
    [[33,40,48,55,52,48], [64,0,0,72,0,69]],
    [[38,45,53,60,57,53], [65,69,0,74,0,72]],
    [[36,43,50,58,52,43], [70,0,67,65,64,0]],
    [[41,48,57,60,0,0],   [65,0,0,0,0,0]]
  ];
  let gallery, focused=false, pulse=0, nextPulse=0, holdUntil=-1;
  const museum = id => id==='hall' || id==='salon';
  function focus(value) {
    focused = !!value;
    if (gallery) {
      const level = ({hall:.86, salon:.4})[scene] || 0;
      set(gallery.gain,scoreLevel*level*(focused?.24:1),focused?.095:.31);
    }
  }
  function exhibit(at) {
    const j=pulse%6, b=Math.floor(pulse/6)%hallScore.length;
    const [lh,rh]=hallScore[b];
    const duration=.358*[1.07,.97,.96,1.08,.94,1.02][j]*
      (b%8===7 ? 1.07+j*.033 : b>=16&&b<23 ? .964 : 1);
    pulse++;
    if (at<holdUntil) return duration;
    const strike = (p,offset,force,span,side) => play(p>67?'ivory74':'ivory60',p,at+offset,force,span,gallery,0,side);
    if (lh[j] && (!focused || j===0 || j===3)) {
      strike(lh[j],0,[.077,.05,.047,.054,.039,.037][j],j===0?1.94:.91,0);
    }
    if (rh[j] && !focused) {
      let len=1;
      while (j+len<6 && !rh[j+len]) ++len;
      const accent=[1,.77,.81,.94,.79,.75][j]*(b%8===7?.89:1);
      strike(rh[j],.019+rand()*.011,.116*accent,.34*len+.08,1);
      if (b>=16 && j===0 && rh[j]>72) strike(rh[j]-12,.006,.036,1.06,1);
    }
    return duration;
  }
  // Beyond the exhibition hall, all three instruments share one waltz clock.
  // Crossing a threshold changes the orchestration without restarting a bar.
  // Each row is [room tone, music box, dance heard through walls, nylon strings].
  const upstairs={
    riverside:[.046,0,0,0],crossing:[.041,0,0,0],atbar:[.012,0,0,0],afterhall:[.018,0,0,0],master:[.009,0,0,0],
    foyer:[.012,0,0,0],
    dream:[0,.76,0,0],garden:[0,.74,0,0],clock:[0,.78,0,0],sea:[0,.72,0,0],post:[0,.8,0,0],moon:[0,.63,0,0],pier:[.041,.71,0,0],
    manor:[.058,0,.22,0],cloak:[.009,0,.48,0],kitchen:[.011,0,.34,0],
    store:[.017,0,.19,0],ball:[.007,0,.84,0],library:[.019,0,.29,0],
    market:[.031,0,0,.86],mirrorfilm:[.019,0,0,0],studio:[.024,0,0,0],end:[0,0,0,0]
  };
  // D minor. Small deviations inside the measure add lift on the second beat.
  // Each upper phrase leaves room for the suitcase and the player's footsteps.
  const maskedDance=[
    [38,53,57,62, [69,0,65,0,0,64]],
    [43,53,58,62, [62,0,0,0,67,0]],
    [36,52,58,60, [64,0,65,67,0,0]],
    [41,53,57,60, [69,0,0,0,0,0]],
    [34,50,53,57, [72,0,69,0,65,0]],
    [40,50,55,58, [67,0,0,0,64,0]],
    [33,49,55,57, [61,0,64,0,67,0]],
    [38,53,57,62, [65,0,0,0,0,0]],
    [41,53,57,64, [64,0,65,0,69,0]],
    [36,52,55,60, [67,0,0,0,64,0]],
    [38,53,57,60, [65,0,64,0,62,0]],
    [33,52,55,61, [61,0,0,64,69,0]],
    [34,50,53,57, [70,0,0,0,65,0]],
    [43,50,53,58, [67,0,65,0,62,0]],
    [33,52,55,61, [64,0,0,0,61,0]],
    [38,53,57,62, [62,0,0,0,0,0]]
  ];
  let upstairsMix=null,nextTurn=0,turn=0,doorDistance=0,scoreLevel=1;
  let transport=null;
  const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
  function nearDoor(value) {
    const roomTone=upstairs[scene];
    if (!roomTone?.[1]) return;
    value=unit(value);
    if (value===doorDistance || (value>0 && value<1 && Math.abs(value-doorDistance)<.012)) return;
    doorDistance=value;
    if (upstairsMix) set(upstairsMix.dance.gain,.51*value*value,.16);
  }
  // Only the original underscores are on this fader. Room tone, footsteps,
  // mechanical sounds and the alarm have independent paths to the master.
  function setScoreLevel(value) {
    scoreLevel=unit(value);
    if (gallery) focus(focused);
    if (upstairsMix) set(upstairsMix.music.gain,scoreLevel,scoreLevel>.01?.38:.18);
  }
  function makeMix() {
    if (upstairsMix) return;
    const music=gain(bus,scoreLevel);
    upstairsMix={music,box:gain(music,0),dance:gain(music,0),strings:gain(music,0),fx:gain(bus,1)};
  }
  function turnPage(index,at,row) {
    const j=index%3,bar=Math.floor(index/3)%16,second=Math.floor(index/48)%2;
    const span=(60/108)*[1.035,.95,1.015][j];
    const [bass,low,mid,top,phrase]=maskedDance[bar];
    const {box,dance,strings}=upstairsMix;
    const notes=phrase.slice(j*2,j*2+2);
    if (row[1]) {
      // Only the music box is audible until paper on the right path starts to stir.
      notes.forEach((p,n)=>{
        if (p) play('latch',p+12,at+n*span*.5,n?.042:.064,1.06,box,0);
      });
      if (!j) play('latch',low+12,at+.017,.028,1.12,box,0);
      else if (second && !notes[0]) play('latch',j===1?mid+12:top+12,at+.014,.021,.63,box,0);
    }
    if (row[2] || row[1] && (doorDistance>.01 || dance.gain.value>.002)) {
      if (!j) play('bass',bass,at,.092,.92,dance,0);
      else {
        const delay=j===1?.013:.022;
        play('felt',low,at+delay,.041,.22,dance,0);
        play('felt',mid,at+delay+.012,.034,.24,dance,0);
        play('felt',top,at+delay+.021,.029,.21,dance,0);
      }
      notes.forEach((p,n)=>{
        if (!p) return;
        play('lead',p,at+.011+n*span*.5,n?.055:.078,n?.19:.56,dance,0);
        if (second && !j) play('felt',p-12,at+.032,.026,.71,dance,0);
      });
    }
    if (row[3] && (bar%8===0 || bar%8===1 || bar%8===4)) {
      // Short phrases, separated by literal rests as the two of them talk.
      const triad=bar%8===0?[50,57,65]:bar%8===1?[43,58,62]:[46,53,62];
      play('nylon',triad[j],at+.006,.084,.94,strings,0);
      if (j===2) play('nylon',triad[2]+7,at+.23,.05,.66,strings,0);
    }
    return span;
  }
  function updateMix(before) {
    const row=upstairs[scene];
    if (row && scene!=='end') makeMix();
    if (!upstairsMix) return;
    // If the player taps through the film quickly, don't let a scheduled
    // glass fragment or warning siren survive the cut to the tape room.
    if (scene!==before && (scene==='studio' || scene==='end' || !row && upstairs[before])) {
      set(upstairsMix.fx.gain,0,.018);
      upstairsMix.fx=gain(bus,1);
    }
    const {box,dance,strings,fx}=upstairsMix;
    if (before!==scene) doorDistance=0;
    // Ease the score independently of sharp mechanical cues and alarm cuts.
    const lag=(!row || !(row[1] || row[2] || row[3])) ? .24 : .31;
    set(box.gain,row?.[1]||0,lag);
    set(dance.gain,row?.[2]||.51*doorDistance*doorDistance,lag);
    set(strings.gain,row?.[3]||0,lag);
    set(fx.gain,(!row || scene==='end')?0:1,.036);
    const prior=upstairs[before];
    if (row && (!nextTurn || !prior || !(prior[1] || prior[2] || prior[3]) || !!row[3]!==!!prior[3])) {
      nextTurn=ac.currentTime+.089; turn=0;
    }
    if (scene==='studio') startTransport();
    else if (transport) {
      set(transport.volume.gain,0,.063);
      transport.source.stop(ac.currentTime+.51);
      transport=null;
    }
  }
  // Integer cycles over four seconds allow seamless, sample-accurate looping
  // of a thin mains hum, capstan and slightly uneven spool bearings.
  function startTransport() {
    if (transport) return;
    if(!waves.transport)return;
    const source=ac.createBufferSource(),volume=gain(bus,0);
    source.buffer=waves.transport.sample;source.loop=true;source.connect(volume);source.start();
    set(volume.gain,.019,.34);transport={source,volume};
  }
  function warning() {
    if(!waves.warning)return;
    const start=ac.currentTime+.018;
    play('warning',60,start,.076,0,upstairsMix.fx,0);
    play('warning',59.92,start+.087,.019,0,upstairsMix.fx,0);
  }
  function schedule() {
    if (!ac || !preloadOk || asleep || silent || ac.state !== 'running') return;
    const now = ac.currentTime;
    if (museum(scene)) {
      if (nextPulse < now-.06) nextPulse=now+.028;
      while (nextPulse < now+.14) nextPulse+=exhibit(nextPulse);
      return;
    }
    const row=upstairs[scene];
    if (row) {
      if (!(row[1] || row[2] || row[3]) || !upstairsMix) return;
      if (nextTurn<now-.06) nextTurn=now+.028;
      while (nextTurn<now+.14) nextTurn+=turnPage(turn++,nextTurn,row);
      return;
    }
    if (nextBeat < now-.06) nextBeat = now+.028;
    while (nextBeat < now+.14) {
      if (scene==='street' && trio.gain.value > .004) score(beat,nextBeat);
      beat++; nextBeat += quarter;
    }
  }
  function room(id) {
    if (id!==scene) { hushSong(); pianoNotes.length=0;ac?.stopTransient?.(); }
    const before=scene;
    scene = id;
    if (!ac) return;
    if (scene==='end' || before==='end') set(bus.gain,silent || scene==='end'?0:.86,.032);
    updateMix(before);
    if (museum(scene) && (!nextPulse || !museum(before))) {
      pulse=0; nextPulse=ac.currentTime+.124; holdUntil=-1;

    }
    focus(focused);
    set(trio.gain,scene==='street'?.07:0,scene==='street'?.28:.018);
    set(rain.gain,upstairs[scene]?.[0]??(({bar:.009,street:.065,alley:.063,gate:.043,hall:.012,salon:.016})[scene]||0),.32);
  }
  function activate() {
    if (!ac || asleep || silent) return;
    if (ac.state !== 'running') ac.resume()?.catch(()=>{});
    if (!tick) { tick = setInterval(schedule,65); schedule(); }
  }
  function wake() {
    if (!ac) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if(typeof dy!=='undefined')ac=nativeFileClock();else{if (!Context) return;try { ac = new Context(); } catch { return; }}
      if (ac.state !== 'running') ac.resume()?.catch(()=>{});
      bus=gain(ac.destination,silent||scene==='end'?0:.86);trio=gain(bus,0);keys=gain(bus,1);rain=gain(bus,0);
      gallery=gain(bus,0);
      if (roomFX) {
        gallery.connect(gain(roomFX,.35));
        // Keep the existing street reverb level but let its fader also
        // close the send when the recording starts inside the bar.
        trio.connect(gain(roomFX,.13/.07));
      }
      preloadBank();
    }
    activate();
  }
  function mute(value) {
    silent = !!value;
    if (bus) set(bus.gain,silent || scene==='end'?0:.86,.023);
    if (!silent) activate();
  }
  function suspend(value) {
    asleep=!!value;
    if (asleep) {
      clearInterval(tick); tick=0;
      if (ac) ac.suspend()?.catch(()=>{});
    } else activate();
  }
  function ivory(p,t,v,d,side=-1) {
    play(p>67?'ivory74':'ivory60',p,t,v,d,keys,.33,side);
  }
  function walk(fast, answer, noBag=false) {
    if (!ac || silent || asleep || scene==='studio' || scene==='mirrorfilm' || scene==='end') return;
    const now = ac.currentTime, side = ++step % 2;
    play('heel',54+side*4+rand(),now,fast?.144:.12,0,bus,.09);
    play('wood',44+side*2,now,.033,0,bus,.06);
    if (!noBag && (!upstairs[scene] || upstairs[scene][1] || scene==='manor')) {
      play('wheel',57+side*4+rand(),now+.039,.049,0,bus,.07);
      play('wheel',60+rand(),now+(fast?.094:.113),.032,0,bus,.07);
    }
    if (answer) {
      if (now-lastEcho>1.14) echo=0;
      const chord = tune[Math.floor(Math.max(0,beat-1)/4)%16][2];
      const k = [0,1,3,2,1,0,1,2][echo++%8];
      ivory(chord[k]+(k===0?12:0),now+.081,side?.160:.137,fast?.13:.208);
      lastEcho=now;
    }
  }
  // Only the curator plays the opening figure back on the grand. The bar
  // scene is scored separately, with the two lines left as captions.
  let phraseBus=null, phraseSources=[];
  function hushSong() {
    if (!phraseBus) return;
    const now=ac.currentTime;
    set(phraseBus.gain,0,.007);
    for (const source of phraseSources) {
      try { source.stop(now+.026); } catch {}
    }
    for (let i=pianoNotes.length-1;i>=0;--i) {
      if (pianoNotes[i].at>now && recallNotes.has(pianoNotes[i])) pianoNotes.splice(i,1);
    }
    recallNotes.clear();
    phraseSources=[]; phraseBus=null;
  }
  const tavernFigure=[69,72,67,65,62];
  function recallFigure() {
    hushSong();
    const at=ac.currentTime+.031;
    const timing=[0,.83,1.93,3,4.06];
    phraseBus=gain(bus,1);
    if (roomFX) phraseBus.connect(gain(roomFX,.25));
    holdUntil=at+1.93;
    tavernFigure.forEach((p,i)=>{
      const id=p>67?'ivory74':'ivory60',strength=[1,.82,.69,.84,.9][i];
      phraseSources.push(play(id,p,at+(timing[i]+.064)*.262,.132*strength,i===4?.74:.23,phraseBus,0,1));
    });
  }
  // A shared voice lets a newly opened case gently cut off the previous one.
  function openCase(which) {
    hushSong();
    const at=ac.currentTime+.031;
    phraseBus=gain(bus,1);
    if (roomFX) phraseBus.connect(gain(roomFX,which==='ringcase'?.38:.21));
    const note=(id,p,delay,v,len=0)=>{
      phraseSources.push(play(id,p,at+delay,v,len,phraseBus,0));
    };
    if (which==='nightcase') {
      // A sheet turning and the weight of a printing press.
      note('brush',47,0,.09);note('swish',58,.14,.072);
      note('wood',40,.46,.069);note('heel',43,.465,.059);
      note('ivory60',50,.67,.049,1.1);
    } else if (which==='ringcase') {
      // A pair of light knocks with a plucked string underneath.
      for(const d of [0,.31]){
        note('wood',d?46:52,d,.109);
        note('bass',d?45:50,d+.026,.12,.83);
        note('ivory60',d?57:62,d+.035,.065,.65)
      }
    } else if (which==='wingcase') {
      note('swish',48,0,.061);
      for(const [i,p] of [69,65,62].entries()){
        note('ivory74',p,.12+i*.33,.066-i*.007,.88)
      }
    } else {
      note('swish',38,0,.048);note('glass',62,.48,.042);
    }
    holdUntil=at+(which==='emptycase'?2.1:1.67)
  }
  function cue(name) {
    if (!ac || silent || asleep || scene==='end' || scene==='studio' && name!=='tape') return;
    const now=ac.currentTime+.005;
    const s=(id,key,v,d=0)=>play(id,key,now+d,v,0,bus,.18);
    if (name==='alarm' || name==='snap' || name==='tape') {
      makeMix();
      const fx=(id,key,v,d=0)=>play(id,key,now+d,v,0,upstairsMix.fx,0);
      if (name==='alarm') warning();
      if (name==='snap') {
        fx('wood',62,.121);fx('wheel',60,.125,.009);fx('brush',53,.105,.021);
        [77,84,80,89,75,82,86].forEach((p,i)=>{
          fx('glass',p,.088/(1+i*.47),.023+.014*i+.013*i*i);
          fx('wheel',p-18,.058/(1+i*.42),.018+.014*i+.013*i*i);
        });
      }
      if (name==='tape') {
        fx('wood',50,.094);fx('heel',64,.118,.012);
        fx('wheel',54,.108,.056);fx('wood',55,.053,.124);fx('door',69,.054,.132);
        // The transport slips by the same half beat as the broken wheel.
        if(scene==='studio')for(const dt of [.63,.95,1.27,1.75]){
          fx('wood',50,.102,dt);fx('wheel',62,.088,dt+.022)
        }
      }
      return;
    }
    if (scene==='studio' || scene==='mirrorfilm') return;
    switch (name) {
      case 'shelter':
        s('brush',50,.063,.26);s('swish',56,.059,.54);
        s('heel',55,.103,3.63);s('heel',59,.068,4.10);
        s('brush',49,.076,4.45);s('wood',68,.042,5.10);break;
      case 'tandem':
        for(let i=0;i<10;i++){
          const when=.29+i*.38;
          s('heel',55+(i%2)*3,.095,when);s('heel',62-(i%2)*2,.058,when+.16);
        }break;
      case 'rainKeys':
        [62,69,65,64].forEach((v,i)=>ivory(v,now+[0,.34,.68,1.22][i],.18,.5));break;
      case 'badWheel':
        [0,.23,.46,.83].forEach((v,i)=>s('wheel',i===3?53:60,.112,v));break;
      case 'verse1': case 'verse2': break;
      case 'recall': recallFigure(); break;
      case 'nightcase': case 'ringcase': case 'wingcase': case 'emptycase': openCase(name); break;
      case 'rainbox': {
        play('rain',56,now,.092,2.55,bus,.24);
        for(let j=0;j<(typeof dy!=='undefined'?5:46);j++) {
          const d=random()*2.85;
          s('wheel',55+15*rand(),(.021+random()*.038)*Math.min(1,(3-d)*3),d);
          if (j%6===0) s('wood',76+rand()*5,.022,d);
        }
        break;
      }
      case 'call':
        for(let j=0;j<8;j++){
          s('bell',j%2?86:82,.075, j*.071);
          s('glass',j%2?84:80,.051,j*.071+.006);
        }
        s('wood',63,.109,.85); s('wheel',59,.109,.87); s('wood',55,.103,.936);
        break;
      case 'plane':
        for(let j=0;j<6;j++){
          s('swish',58+j*2,.095-j*.009,j*.114);
          s('brush',68+rand()*6,.046-j*.004,j*.114+.09);
        }
        break;
      case 'miss':
        ivory(66,now,.121,.128,1); ivory(65,now+.023,.116,.103,1);
        ivory(47,now+.306,.066,.168,0); s('wood',53,.077,.372); break;
      case 'key0': case 'key1': case 'key2': case 'key3':
        // The fourth wheel goes quiet for half a beat before touching the tile.
        ivory(motif[Number(name[3])],now+(name==='key3'?.162:0),.162,.72,1);
        holdUntil=now+1.17; break;
      case 'answer':
        [...motif,65,64,65].forEach((key,i)=>{
          const start=now+[.514,.813,1.112,1.71,2.05,2.27,2.536][i];
          ivory(key,start,[.129,.106,.119,.116,.112,.109,.123][i],i===6?1.43:.48,1);
        });
        [41,48,57,38,45,41].forEach((p,i)=>ivory(p,now+[.492,.8,1.094,1.69,2.04,2.51][i],.069,.89,0));
        holdUntil=now+3.5; break;
      case 'pour': case 'sip': {
        const pouring=name==='pour';
        const duration=pouring?1.38:.38;
        play('rain',pouring?50:67,now,.058,duration,bus,.09);
        if (pouring) s('glass',86,.038,.01);
        const count=typeof dy!=='undefined'?(pouring?7:4):(pouring?25:7);
        for (let j=0;j<count;j++) {
          const start=now+duration*j/count+.012*random();
          const pitch=70+j/count*9+rand()*7;
          const drop=play('wood',pitch,start,.031+random()*.027,0,bus,.12);
          drop.playbackRate?.setValueAtTime?.(drop.playbackRate.value,start);
          drop.playbackRate?.exponentialRampToValueAtTime?.(2**((pitch-42+6)/12),start+.032);
        }
        if(!pouring) s('wood',44,.056,.44);
        break;
      }
      case 'tick':
        s('wheel',66,.098); s('wood',68,.071); s('glass',80,.021,.018); break;
      case 'glass':
        s('wood',57,.072); s('glass',88,.12,.009); s('glass',93,.053,.103); break;
      case 'door':
        s('wood',39,.147); s('door',49,.253,.015);
        if (upstairs[scene]) {s('wood',37,.084,.403);break}
        s('bell',83,.071,.114);
        s('bell',88,.044,.195); s('wood',37,.117,.424); break;
      case 'bell':
        s('bell',79,.099); s('bell',86,.067,.111); break;
      case 'sign':
        [53,60,67,69,76].forEach((p,j)=>ivory(p,now+[0,.093,.217,.355,.667][j],j===4?.116:.095,1.92));
        s('bell',88,.04,.679); lastReply=now; break;
      case 'reply': {
        if (museum(scene)) {
          motif.slice(0,3).forEach((p,i)=>ivory(p,now+i*.30,.116,.31,1));
          holdUntil=now+1.38; break;
        }
        const chord=tune[Math.floor(Math.max(0,beat-1)/4)%16][2];
        [0,1,2].forEach((j)=>ivory(chord[j]+12,now+[0,.166,.376][j],[.131,.101,.139][j],j===2?.61:.119));
        lastReply=now; break;
      }
      case 'knock': s('wood',53,.14); s('wood',52,.13,.149); break;
      case 'stamp': s('heel',54,.24); s('wood',40,.135); s('wood',55,.047,.088); break;
      case 'menu': s('brush',51,.065); s('wheel',54,.039); break;
    }
  }
  window.soundtrack={wake, mute, room, walk, cue, suspend, focus, pianoFrame,nearDoor,setScoreLevel};
})();

;
// Stream each recording through one persistent element. The media clock owns
// playback and looping. Game frames and scene transitions never drive the song.
window.chapterMusic = (() => {
  'use strict';
  const tracks = {
    1: {src:'bar.m4a', level:.50},
    2: {src:'museum.m4a', level:.45},
    3: {src:'alice.m4a', level:.43},
    4: {src:'count.m4a', level:.34},
    // The source contains the 4.8 s fade and its mix level so iOS WebViews
    // that ignore element volume hear the same entrance and loop.
    wake: {src:'wake-soft.m4a', level:1},
    6: {src:'rain-full.m4a', level:.46}
  };
  function recording(id) {
    if(id==='riverside')return null;
    // The first movement after closing time starts one continuous performance.
    if(id==='atbar')return flags.outcome==='escape'&&(flags.waking||flags.awake)?tracks.wake:null;
    if(id==='crossing'||id==='afterhall'||id==='master'){
      if(flags.tapeResult==='received'&&flags.outcome==='stay')return tracks[6];
      if(id!=='crossing'&&flags.outcome==='escape')return tracks.wake;
      return null;
    }
    if (id==='studio'||id==='end') return null;
    if (id==='market'||id==='mirrorfilm') return tracks[4];
    if (id==='bar' || id==='alley' || id==='gate') return tracks[1];
    if (id==='hall'||id==='salon') return tracks[2];
    if ((tracks[3] || tracks[4]) && typeof afterHours!=='undefined') {
      const n=afterHours.chapter(id);
      if (n===3 || n===4) return tracks[n];
    }
    return null;
  }
  let media, context, output, source, ramp, exitTimer;
  // track and offset belong to the destination, loaded owns the element during a fade.
  let track=null, loaded=null, location='', offset=null, prepared=false, unlocked=false;
  let watch=null, tail=false;
  const fadeIn=980, fadeOut=840, loopTail=1.15;
  let muted=false, asleep=false, ducked=false, revision=0;
  const allowed=()=>unlocked && !asleep && !muted;
  // Leave effects and footsteps on their own bus throughout the recording.
  function replaceScore(value) {
    if (ducked===value) return;
    ducked=value;
    window.soundtrack?.setScoreLevel?.(value?0:1);
  }
  let quiet=false;
  // The flashback and mirror share the manor's playback clock. Keep it turning
  // silently under the alarm so returning to the library never restarts the song.
  function manorMix(id) {
    if (id==='mirrorfilm') return 0;
    if (id==='market') return .48;
    if (id==='library') return .64;
    return 1;
  }
  function level() {
    if (track===tracks[2] && quiet) return track.level*.29;
    if (track===tracks[3] && location==='sea') return track.level*.31;
    if (track===tracks[4]) return track.level*manorMix(location);
    return track.level;
  }
  function entrance(){
    if(track===tracks[1])return 320;
    if(track===tracks.wake && media.currentTime<.25)return 0;
    return fadeIn;
  }
  function adjust(ms) {
    if (track && loaded===track && !tail && !exitTimer && allowed() && media && !media.paused)
      volume(level(),ms);
  }
  function focus(value) {
    if (quiet===value) return;
    quiet=value;
    if (track===tracks[2]) adjust(value?160:600);
  }
  // Keep the element's native loop and clock. Only the gain is automated.
  // The first recording retains its original entrance and unaltered loop.
  function boundary() {
    if (!track || track===tracks[1] || track!==loaded || !allowed() || exitTimer ||
        media.paused || !Number.isFinite(media.duration) || media.duration<=0) return;
    const left=media.duration-media.currentTime;
    const fadeWindow=track===tracks[4]?.68:loopTail;
    if (left<=fadeWindow && !tail) {
      tail=true;
      volume(0,Math.max(0,Math.round(left*1000)-36));
    } else if (left>fadeWindow && tail) {
      tail=false;
      volume(level(),entrance());
    }
  }
  function stopWatch() {
    clearInterval(watch);watch=null;tail=false;
  }
  function volume(level, ms=0) {
    if (!media) return;
    clearInterval(ramp);
    if (output) {
      const p=output.gain, now=context.currentTime, from=p.value;
      p.cancelScheduledValues(now);
      p.setValueAtTime(ms?from:level,now);
      if (ms) p.linearRampToValueAtTime(level,now+ms/1000);
    } else {
      // WebViews without MediaElementAudioSourceNode can use native volume.
      const assign=v=>{try {media.volume=v} catch {}};
      if (!ms) {assign(level);return}
      const from=media.volume, start=Date.now();
      ramp=setInterval(()=>{
        const f=Math.min(1,(Date.now()-start)/ms);
        assign(from+(level-from)*f);
        if (f===1) clearInterval(ramp);
      },32);
    }
  }
  function pause(keepScore=false) {
    stopWatch();
    ++revision;
    clearTimeout(exitTimer);exitTimer=null;
    if (!media) return;
    volume(0);media.muted=true;media.pause();
    if (!keepScore) replaceScore(false);
    if (context && (!track || !allowed()) && context.state==='running') {
      try {context.suspend?.()?.catch(()=>{})} catch {}
    }
  }
  function seekWhenReady() {
    if (!media || !track || track!==loaded || offset===null || media.readyState===0) return;
    const duration=media.duration;
    try {
      media.currentTime=duration>0 && offset>=duration ? offset%duration : offset;
      offset=null;
      media.muted=!allowed();
    } catch {} // Some WebViews cannot seek until canplay.
  }
  function init() {
    if (media) return true;
    if (typeof window.Audio!=='function') return false;
    try { media=new window.Audio() } catch {return false}
    media.preload='auto';media.muted=true;
    media.setAttribute?.('playsinline','');
    media.setAttribute?.('webkit-playsinline','');
    media.addEventListener('loadedmetadata',seekWhenReady);
    media.addEventListener('canplay',seekWhenReady);
    media.addEventListener('playing',()=>{
      if (!track || track!==loaded || !allowed() || media.paused || exitTimer) return;
      seekWhenReady();
      stopWatch();
      volume(level(),entrance());
      replaceScore(track!==tracks[1]);
      if (track!==tracks[1]) {
        boundary();
        watch=setInterval(boundary,80);
      }
    });
    media.addEventListener('timeupdate',boundary);
    media.addEventListener('seeked',boundary);
    media.addEventListener('error',()=>{
      if (track===loaded) {stopWatch();replaceScore(false)}
    });
    const AC=typeof dy==='undefined'?(window.AudioContext || window.webkitAudioContext):null;
    if (AC) {
      let ac;
      try {
        ac=new AC();
        const node=ac.createGain();
        node.gain.value=0;node.connect(ac.destination);
        source=ac.createMediaElementSource(media);
        source.connect(node);
        context=ac;output=node;
        ac.onstatechange=()=>{
          if (!track || !allowed()) return;
          if (ac.state==='running') play();
          else if (!media.paused) pause();
        };
      } catch {
        // Keep the direct native route if graph creation is unavailable.
        try {ac?.close?.()?.catch(()=>{})} catch {}
      }
    }
    volume(0);
    return true;
  }
  function resumeGraph() {
    if (context && context.state!=='running') {
      try {context.resume()?.catch(()=>{})} catch {}
    }
  }
  function prepare() {
    if (!allowed() || !init()) return;
    resumeGraph();
    if (prepared) return;
    loaded=null;
    // A 4 ms silent PCM clip primes this exact element in the start gesture
    // on iOS. No samples from the recording are consumed outside the bar.
    prepared=true;
    media.loop=false;media.muted=false;
    media.src='data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
    try {media.play()?.catch(()=>{prepared=false})} catch {prepared=false}
  }
  function play() {
    if (!track || !allowed() || exitTimer || !init()) return;
    if (loaded!==track) {loadTrack();return}
    resumeGraph();
    if (!media.paused && !media.ended) return;
    seekWhenReady();
    // Start unmuted on the gesture when the silent gain already protects
    // a pending seek. WebKit may otherwise pause on a later unmute.
    media.muted=!output && offset!==null;
    const ticket=++revision;
    const blocked=()=>{
      if (ticket===revision) pause();
    };
    try {
      media.play()?.then(()=>{
        if (ticket===revision && context && context.state!=='running') pause();
      },blocked);
    } catch {blocked()}
  }
  function unlock() {
    unlocked=true;
    if (location==='street' && !exitTimer) prepare();
    else if (track) play();
  }
  // The walk to the door and its fade can outlive the tap that triggered
  // them. Retry directly on the next trusted gesture, including iOS touchend.
  if (typeof document!=='undefined' && document.addEventListener) {
    for (const event of ['touchend','pointerup','click','keydown']) {
      document.addEventListener(event,()=>{
        if (track && (!media || media.paused || context && context.state!=='running')) unlock();
      },{capture:true,passive:true});
    }
  }
  function loadTrack() {
    // Keep the procedural underscore quiet between consecutive recordings.
    // Changing src before the outgoing gain reaches zero would cut off the last beat.
    pause(!!track && track!==tracks[1]);
    loaded=null;
    if (!track) {
      if (location==='street') prepare();
      return;
    }
    if (!init()) return;
    loaded=track;
    media.loop=true;
    media.src=track.src;
    media.playbackRate=1;
    play();
  }
  function room(id, seconds) {
    const before=location;
    location=id;
    const next=recording(id);
    if (next===track) {
      if (track && Number.isFinite(seconds)) seek(seconds);
      if (track===tracks[3] && (before==='sea')!==(id==='sea')) adjust(id==='sea'?220:740);
      if (track===tracks[4] && manorMix(before)!==manorMix(id))
        adjust(id==='mirrorfilm'?fadeOut:manorMix(id)<manorMix(before)?380:fadeIn);
      if ((id==='street'||id==='riverside'||id==='crossing'&&!track) && !exitTimer) prepare();
      return;
    }
    ++revision;
    track=next;
    offset=track && Number.isFinite(seconds) && seconds>0 ? seconds : null;
    if (!track || track===tracks[1]) replaceScore(false);
    // Returning through a doorway during its fade restores the same performance.
    if (exitTimer && loaded===track && track) {
      clearTimeout(exitTimer);exitTimer=null;
      // A quick restart from the cover is a new performance, even if the
      // previous one is still fading. Doorway reversals retain their clock.
      if (!before || before==='street' || seconds===0) offset=offset??0;
      seekWhenReady();
      replaceScore(track!==tracks[1]);
      volume(level(),480);
      boundary();watch=setInterval(boundary,80);
      return;
    }
    if (loaded && loaded!==tracks[1] && track!==tracks[1] && media &&
        !media.paused && allowed() && (!context || context.state==='running')) {
      if (exitTimer) return;
      stopWatch();
      volume(0,fadeOut);
      exitTimer=setTimeout(loadTrack,fadeOut+38);
      return;
    }
    loadTrack();
  }
  function mute(value) {
    muted=!!value;
    if (muted) pause(!!track); else play();
  }
  function suspend(value) {
    asleep=!!value;
    if (asleep) pause(!!track); else play();
  }
  function reset() {
    quiet=false;asleep=false;
    if (track) room('');
    else if (!exitTimer) pause();
    location='';offset=null;
  }
  function position() {
    return track ? (offset ?? (loaded===track ? media?.currentTime || 0 : 0)) : 0;
  }
  function seek(seconds) {
    if (!track || !Number.isFinite(seconds)) return;
    offset=Math.max(0,seconds);
    seekWhenReady();
    boundary();
  }
  return {unlock,room,mute,suspend,reset,position,seek,focus};
})();

;
// Landscape WebViews. Keep the native pixel grid for the game, then present
// dialogue and gamepad in that same visible frame at higher type resolution.
const handheldView=(()=>{
 const stage=document.createElement('canvas');stage.width=W;stage.height=H;
 const display=maskContext(cv.getContext('2d',{alpha:false})),scene=maskContext(stage.getContext('2d',{alpha:false}));
 const portraits={},dialog=document.createElement('canvas');
 let enabled=false,geometry,captionKey='',scale=1,dialogPos={x:0,y:0},presented=null;const host=typeof dy!=='undefined';
 const colors=['#101829','#101d1e'],edges=['#b6ac92','#93a69f'];
 const sans='"PingFang SC","Noto Sans CJK SC",system-ui,sans-serif';
 const song='"Songti SC",STSong,"Noto Serif CJK SC",serif';
 const bound=(x,a,b)=>Math.max(a,Math.min(b,x));
 for(const [role,src] of Object.entries({her:'her.jpeg',count:'count.jpeg',me:'him.jpeg',xue:'xue.jpeg',menni:'menni.jpeg'})){
  const img=portraits[role]=new Image();
  img.onload=()=>{captionKey=''};img.src=src
 }
 portraits.stranger=portraits.menni;
 function setup(){
  const root=document.documentElement,ua=navigator.userAgent;
  const w=window.visualViewport?.width||window.innerWidth||screen.width;
  const h=window.visualViewport?.height||window.innerHeight||screen.height;
  const short=Math.min(w,h),width=Math.min(w,h*16/9),height=width*9/16;
  const u=width/W;
  const env=window.getComputedStyle?.(root);
  const safe=k=>parseFloat(env?.getPropertyValue('--edge-'+k))||0;
  const platform=/aweme|douyin|bytedance|toutiao|ttwebview|newsarticle/i.test(ua)||
       root.dataset?.douyin==='1'||/(?:^|[?&])douyin=1(?:&|$)/.test(location.search||'');
  const tablet=/iPad|Tablet|Kindle|Silk/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1)||
    (/Android/i.test(ua)&&!/Mobile/i.test(ua)&&short>=550);
  const screenTouch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches;
  const small=short<=540,handset=/iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua)||navigator.userAgentData?.mobile;
  phone=!tablet&&!!((screenTouch&&(handset||small))||(platform&&(small||handset)));
  touch=screenTouch||phone||tablet;
  enabled=phone||platform||tablet;
  root.classList.toggle('phone',!!phone);root.classList.toggle('handheld',enabled);
  root.classList.toggle('embedded',platform);
  const sideBar=(w-width)/2,topBar=(h-height)/2;
  const leftInset=Math.max(0,safe('left')-sideBar),rightInset=Math.max(0,safe('right')-sideBar);
  const lowInset=Math.max(0,safe('bottom')-topBar);
  const left=bound(Math.max(19*u,leftInset+5),0,70*u);
  const right=bound(Math.max(19*u,rightInset+5,platform||phone?58-sideBar:0),0,75*u);
  const bottom=bound(Math.max(15*u,lowInset+3),0,31*u);
  const size=bound(48*u,Math.min(44,60*u),68);
  const action=bound(42*u,Math.min(44,56*u),62),gap=10*u;
  // Only the title uses the old inset. Keep gameplay controls above the actors.
  const coverTop=bound(Math.max(95*u,Math.min(96,h*.29)-topBar),90*u,114*u);
  const top=Math.max(10*u,safe('top')-topBar+4);
  const navRight=Math.max(right,platform&&topBar<54?Math.min(106-sideBar,92*u):0);
  const narrow=enabled&&width<580;
  const vars={cw:width/100,vh:h,stageWidth:width,padLeft:left,padRight:right,
   low:bottom,keySize:size,keyGap:gap,actSize:action,navTop:top,navRight,coverTop,
   talkLeft:Math.max(27*u,leftInset+5),talkRight:Math.max(27*u,rightInset+5),
   talkBottom:Math.max(12*u,lowInset+3)};
  for(const name in vars)root.style.setProperty('--'+name,vars[name]+'px');
  geometry={left:left/u,right:right/u,bottom:bottom/u,size:size/u,gap:gap/u,action:action/u,
   l:vars.talkLeft/u,r:vars.talkRight/u,b:vars.talkBottom/u,narrow};
  scale=enabled?2:1;
  if(host){presented=null;enabled=true;if(cv.width!==960)cv.width=960;if(cv.height!==540)cv.height=540}
  else if(cv.width!==W*scale||cv.height!==H*scale){cv.width=W*scale;cv.height=H*scale}
  c=enabled?scene:display;
  captionKey='';
  return enabled
 }
 function gamepad(g,archive){
  const {left,right,bottom,size,gap,action}=geometry;
  const pad=(x,y,r,d,held)=>{
   g.beginPath();g.arc(x,y,r-.8,0,2*Math.PI);
   g.fillStyle=held?'#b5cbc6':archive?'#0b191ede':'#101828da';g.fill();
   g.strokeStyle=held?'#e4f4ee':d?'#abbecaad':edges[archive];g.lineWidth=1;g.stroke();
   g.fillStyle=held?'#142025':'#f7faf6';
   if(d){
    g.beginPath();g.moveTo(x+d*r*.33,y);g.lineTo(x-d*r*.24,y-r*.34);
    g.lineTo(x-d*r*.24,y+r*.34);g.closePath();g.fill()
   }else{
    g.font='500 '+Math.min(14,r*.64)+'px '+sans;g.textAlign='center';g.textBaseline='middle';
    g.fillStyle=held?'#142025':archive?'#e6eede':'#ffe4b1';g.fillText('互动',x,y-.2)
   }
  };
  const r=size/2,cy=360-bottom-r;
  pad(left+r,cy,r,-1,keys.left);pad(left+r+gap+size,cy,r,1,keys.right);
  if(room!=='crossing')pad(W-right-action/2,360-bottom-action/2,action/2,0,$('act').classList.contains('pressed'))
 }
 function lines(g,text,max){
  const out=[];let row='';
  for(const ch of text){
   if(ch==='\n'||(g.measureText(row+ch).width>max&&row&&!/[。、？！，」…]/.test(ch))){
    out.push(row);row=''
   }
   if(ch!=='\n')row+=ch
  }
  if(row)out.push(row);
  return out
 }
 function dialogFrame(archive){
  const label=$('who').textContent,text=$('line').textContent;
  const key=[archive,speaking,label,text,songLine,!!faceCanvases[speaking]].join('|');
  if(key===captionKey)return;
  captionKey=key;
  const {l,r,b,narrow}=geometry,relic=speaking==='relic';
  const w=relic?464:W-l-r,px=relic?(W-w)/2:l,font=narrow?17:15;
  const w2=Math.ceil(w*scale);
  dialog.width=w2;dialog.height=126*scale;
  const g=maskContext(dialog.getContext('2d'));g.scale(scale,scale);
  const faceSize=61,tx=faceSize+24;
  const fontSpec=(relic?'600 ':'400 ')+font+'px '+(relic?song:sans);
  g.font=fontSpec;
  const rows=lines(g,text,w-(relic?54:tx+34)),step=font*1.45;
  const h=Math.max(relic?51:80,Math.ceil((relic?25:43)+rows.length*step));
  dialogPos={x:px,y:H-b-h};
  g.fillStyle=colors[archive];g.fillRect(0,0,w,h);
  g.strokeStyle=edges[archive];g.lineWidth=1;g.strokeRect(.5,.5,w-1,h-1);
  g.strokeStyle=edges[archive]+'3d';g.lineWidth=.6;g.strokeRect(3.5,3.5,w-7,h-7);
  g.textBaseline='middle';
  if(!relic){
   const f=portraits[speaking]||faceCanvases[speaking],fy=(h-faceSize)/2;
   if(f&&(f.naturalWidth||f.width)){
    const n=speaking==='me'?f.width/5.35:speaking==='her'?f.width/5.39:Math.min(f.width,f.height);
    const sx=(f.width-n)*(speaking==='me'?.027:speaking==='her'?.022:.5),sy=(f.height-n)*(speaking==='me'?.143:speaking==='her'?.043:.5);
    g.drawImage(f,sx,sy,n,n,11,fy,faceSize,faceSize)
   }
   g.strokeStyle=edges[archive]+'98';g.strokeRect(11,fy,faceSize,faceSize);
   g.font='600 13px '+sans;g.fillStyle=archive?'#c8ddcc':'#ffda99';
   g.fillText(label,tx,(h-rows.length*step)/2+1)
  }
  g.fillStyle=songLine?'#ffedbc':'#faf4e6';g.font=fontSpec;g.textAlign=relic?'center':'left';
  const y=(h-(rows.length-1)*step)/2+(relic?0:11);
  rows.forEach((row,j)=>g.fillText(row,relic?w/2:tx,y+j*step));
  g.fillStyle=edges[archive];g.beginPath();g.moveTo(w-25,h-19);
  g.lineTo(w-15,h-19);g.lineTo(w-20,h-13);g.closePath();g.fill()
 }
 function present(){
  if(!enabled)return;
  const g=display,a=+(inMuseum()||room==='gate'||chapterNow>=3);
  // Replace the full previous frame before drawing inputs. No floating
  // portrait or direction layer is left in the WebView compositor.
  g.save();if(host)applyFit(g);else g.setTransform(scale,0,0,scale,0,0);g.imageSmoothingEnabled=false;
  if(!host)g.drawImage(stage,0,0,W,H);
  if(!paused&&mode==='play'&&phone&&!$('phone').hidden)gamepad(g,a);
  if(!paused&&mode==='talk'){
   dialogFrame(a);g.drawImage(dialog,Math.round(dialogPos.x),Math.round(dialogPos.y),dialog.width/scale,dialog.height/scale)
  }
  g.restore()
 }
 function measure(){const b=cv.getBoundingClientRect();const w=b.width||window.innerWidth||640,h=b.height||window.innerHeight||360;const k=Math.min(w/W,h/H),width=k*W,height=k*H,dx=(w-width)/2,dy0=(h-height)/2;return {left:(b.left||0)+dx,top:(b.top||0)+dy0,width,height,w,h,dx,dy0}}
 function show(){if(!host)return;const r=measure();const g=display,BW=cv.width,BH=cv.height,px=BW/r.w,py=BH/r.h;g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.shadowColor='transparent';g.shadowBlur=0;g.imageSmoothingEnabled=false;g.fillStyle='#040813';if(r.dx>0){g.fillRect(0,0,Math.ceil(r.dx*px),BH);g.fillRect(Math.floor((r.dx+r.width)*px),0,BW,BH)}if(r.dy0>0){g.fillRect(0,0,BW,Math.ceil(r.dy0*py));g.fillRect(0,Math.floor((r.dy0+r.height)*py),BW,BH)}g.drawImage(stage,r.dx*px,r.dy0*py,r.width*px,r.height*py);g.restore();presented=r}
 function applyFit(g){const r=presented||measure(),px=cv.width/r.w,py=cv.height/r.h;g.setTransform(r.width*px/W,0,0,r.height*py/H,r.dx*px,r.dy0*py)}
 function point(e){const r=presented||measure();return [(Number(e.clientX??e.x)-r.left)*W/r.width,(Number(e.clientY??e.y)-r.top)*H/r.height]}
 return {setup,present,show,point,applyFit,overlay:()=>display,geometry:()=>presented||measure()}
})();

;
// The signs share their architraves with the other rooms. All carving, stained
// glass and brass inlays are drawn at native stage resolution, once per portal.
window.wonderPorts=(()=>{
 'use strict';
 const {round,sin,cos,abs,sqrt,floor}=Math;
 const ink='#1a1922',dark='#58372c',bronze='#926032',gold='#d59c57',ivory='#ffe2a0';
 const noise=i=>{const n=sin(i*80.117+42.1)*472.6;return n-floor(n)};
 const square=(g,x,y,c,w=1,h=1)=>{g.fillStyle=c;g.fillRect(round(x),round(y),w,h)};
 const line=(g,x,y,X,Y,color)=>{
   const n=Math.max(abs(X-x),abs(Y-y),1);
   for(let k=0;k<=n;k++)square(g,x+(X-x)*k/n,y+(Y-y)*k/n,color);
 };
 function glow(g,x,y,r,color){
   const v=g.createRadialGradient(x,y,0,x,y,r);v.addColorStop(0,color);v.addColorStop(1,'transparent');
   g.fillStyle=v;g.fillRect(x-r,y-r,2*r,2*r)
 }
 function circle(g,x,y,r,color){
   for(let j=-r;j<=r;j++){const a=round(sqrt(r*r-j*j));square(g,x-a,y+j,color,a*2+1)}
 }
 function star(g,x,y,h,c){
   square(g,x,y-h,c,1,2*h+1);square(g,x-round(.62*h),y,c,round(.62*h)*2+1,1);
   if(h>=3)square(g,x-1,y-1,c,3,3)
 }
 function screw(g,x,y){
   square(g,x-1,y-1,dark,3,3);square(g,x,y,gold);square(g,x,y-1,ivory)
 }
 function envelope(g,x,y,w){
   const a=round(w*.56);
   square(g,x-w-1,y-a-1,ink,w*2+3,a*2+3);square(g,x-w,y-a,'#b28c5e',2*w+1,2*a+1);
   square(g,x-w+1,y-a+1,'#e7cf9e',2*w-1,2*a-1);
   for(const s of [-1,1]){
     line(g,x+s*(w-1),y+a-1,x,y-1,'#ae8158');
     line(g,x+s*(w-1),y-a+1,x,y+1,'#8d553e');
     line(g,x+s*(w-1),y-a,x,y,ivory)
   }
   square(g,x-1,y,'#993933',3,3);square(g,x,y,'#dc7b4f')
 }
 function post(g){
   // Vermilion lacquer. Old timber is visible between the inset panels.
   for(let j=33;j<128;j++){
     const d=j<54?round(sqrt(441-(54-j)**2)):21;
     for(let i=-d;i<=d;i++){
       const gap=abs(i)%7,edge=d-abs(i),v=noise(i+j*54);
       const col=edge<=1?'#1b1720':edge<=2?'#a87349':edge<=3?'#53272d':
        gap===1?'#512026':gap===2?'#944235':v<.05?'#692528':v<.18?'#8c3a30':'#80302b';
       square(g,i,j,col)
     }
   }
   for(const s of [-1,1]){
     const u=s<0?-16:2;
     square(g,u,95,'#451d24',15,29);square(g,u+1,96,'#a5553b',13,27);
     square(g,u+2,97,'#632629',12,26);square(g,u+3,98,'#7a2d2b',10,24);
     for(const y of [97,122])screw(g,u+7,y);
     // Wing tips turn upwards at the edges of the brass escutcheon.
     for(let j=0;j<3;j++){
       const w=18-2*j,h=50+4*j;
       line(g,s*7,h+5,s*w,h,ink);line(g,s*7,h+4,s*w,h-1,bronze);
       line(g,s*7,h+3,s*w,h-2,gold);line(g,s*7,h+2,s*w,h-3,ivory);
     }
   }
   envelope(g,0,56,9);
   for(const [j,col] of [ink,bronze,gold,dark].entries())square(g,-16+j,71+j,col,33-2*j,12-2*j);
   square(g,-12,75,ink,25,4);square(g,-12,79,'#a97645',25);
   for(let s of [-1,1])screw(g,14*s,77);
   square(g,-19,90,ink,39,3);square(g,-18,90,bronze,37);square(g,-13,91,gold,25);
   for(const s of [-1,1]){
     screw(g,s*17,91);line(g,s*7,40,s*13,46,bronze);line(g,s*3,39,s*8,41,gold)
   }
   star(g,0,40,3,ivory);glow(g,0,53,26,'#ffbb463b');
   // Winged wax seal above the lintel.
   g.clearRect(-18,0,37,16);

   for(const s of [-1,1])for(let j=0;j<3;j++){
     const w=s*(21-j*3),a=5+j*4;
     line(g,s*6,a+5,w,a,ink);line(g,s*6,a+4,w,a-1,bronze);
     line(g,s*6,a+3,w,a-2,gold);line(g,s*6,a+2,w,a-3,'#e9c786')
   }
   circle(g,0,10,10,ink);circle(g,0,10,9,bronze);circle(g,0,10,8,gold);circle(g,0,10,7,'#531d21');
   circle(g,0,10,6,'#822b25');star(g,0,10,4,ivory)
 }
 function moon(g){
   // Vitreous midnight enamel over aged brass.
   for(let y=42;y<126;y++){
     const h=y<63?round(sqrt(441-(63-y)**2)):21;
     for(let x=-h;x<=h;x++){
       const d=h-abs(x),v=noise(y*43+x);
       const tone=d===0?'#422e36':d===1?'#a59476':d===2?'#292534':
        v<.12?'#24273e':v<.22?'#353558':'#2b3050';
       square(g,x,y,tone)
     }
   }
   for(let i=0;i<53;i++){
     const x=round(noise(i+123)*31)-16,y=53+round(noise(i+821)*65);
     square(g,x,y,i%4?'#8788ad':'#d8d4ea')
   }
   for(let s of [-1,1]){
     for(let i=0;i<2;i++){
       const x=s*(i?14:9),u=(i?42:50)+(s<0?4:0);
       square(g,x,u,'#aa9681',1,15);star(g,x,u+15,i?2:3,'#ffd88d')
     }
     line(g,s*18,102,s*12,112,'#a08561');line(g,s*12,112,0,120,'#a08561')
   }
   glow(g,0,80,37,'#7d9eee9e');
   for(let y=-16;y<=16;y++)for(let x=-16;x<=16;x++){
     const d=x*x+y*y,e=(x-7)**2+(y+5)**2;
     if(d>225||e<176)continue;
     square(g,x,y+82,d>210?'#cea86b':e<205?'#faf6cb':d>175?'#ead092':'#fff2bd')
   }
   star(g,6,75,5,'#fff6d0');star(g,13,82,2,'#e3fff8');star(g,3,85,1,'#dfeccf');
   star(g,0,109,4,'#dfbc7b');
   circle(g,0,26,11,'#22253b');circle(g,0,26,10,'#495879');circle(g,0,26,9,'#313f63');
   for(let j=0;j<8;j++)square(g,9*sin(j*.785),26+9*cos(j*.785),'#fed78b');
   star(g,0,26,6,'#fff0b0');glow(g,0,26,17,'#ffe9bb67')
 }
 function pier(g){
   // A sea-green bollard and an inverted umbrella skiff under a striped awning.
   for(let y=46;y<121;y++){
     const h=y<67?round(sqrt(441-(67-y)**2)):21;
     for(let x=-h;x<=h;x++){
       const d=h-abs(x),v=noise(y*43+x);
       const tone=d===0?ink:d===1?'#a78152':d===2?'#273034':
        x%7===0?'#132e32':x%7===1?'#3e5f5c':v<.14?'#234245':'#1e3b40';
       square(g,x,y,tone)
     }
   }
   for(let j=0;j<3;j++)for(let i=-17;i<=17;i++)square(g,i,98+4*j+sin(.46*i+j),['#88b5a2','#4c9291','#336b74'][j]);
   // Handle, gooseneck and shaft.
   line(g,-5,89,1,67,ink);line(g,-4,89,2,67,gold);line(g,-3,89,3,67,ivory);
   for(let j=0;j<17;j++){
     const a=j*.25;
     square(g,6-4*cos(a),68-4*sin(a),bronze,2,2);square(g,6-4*cos(a),67-4*sin(a),ivory)
   }
   for(let i=-16;i<=16;i++){
     const a=1-(i/16)**2,b=81+round(.19*i),d=b+round(13*a),v=round(2*abs(sin(.38*i)));
     square(g,i,b+v,ink,1,d-b-v+1);
     if(d>b+v+1)square(g,i,b+v+1,abs(i)<6?'#d55838':'#913636',1,d-b-v-1);
     square(g,i,b+v,'#ffd184');square(g,i,d,gold)
   }
   line(g,-9,81,-4,92,'#f5954f');line(g,7,84,0,93,'#ffc56a');
   for(let s of [-1,1])screw(g,17*s,116);
   for(let i=-30;i<=30;i++){
     const a=i/30,u=22+round(15*a*a),f=abs(i)%12;
     const b=50+round(4*sin(f*.26));
     square(g,i,u,ink,1,b-u+3);
     const panel=floor((i+30)/12);
     square(g,i,u+1,panel%2?'#ad7646':'#893433',1,b-u);
     square(g,i,u+1,gold);
     square(g,i,u+3,panel%2?'#dcc395':'#b7442d',1,b-u-6);
     square(g,i,b-1,'#f4b86f',1,2)
   }
   for(let i=-30;i<=30;i++){
     const y=22+round(15*(i/30)**2);
     const f=(i+30)%12;
     square(g,i,y+2,['#220d1499','#280d155e','#23081217','#e8c9ab22','#ffe9bc38','#ffefd122','#e3b9a914','#260c2109','#240f1919','#2a0b1923','#3e19233c','#23121b65'][f],1,49-y)
   }
   for(let i of [-18,-6,6,18]){line(g,i*.6,26,i,52,dark);line(g,i*.6+1,26,i+1,51,'#db8c57')}
   for(const s of [-1,1]){
     line(g,s*22,57,s*22,75,dark);
     square(g,22*s-3,66,dark,7,10);square(g,22*s-2,67,'#d88c4e',5,8);
     square(g,22*s-1,68,ivory,3,6);glow(g,s*22,71,14,'#ffb94d73')
   }
 }
 function sprite(name,baseSprite){
   const original=baseSprite(({post:'dream',moon:'clock',pier:'sea'})[name]);
   if(!original)return null;
   const canvas=document.createElement('canvas');canvas.width=original.width;canvas.height=original.height;
   const g=maskContext(canvas.getContext('2d'));g.drawImage(original,0,0);
   g.save();g.translate(canvas.width/2,0);
   ({post,moon,pier})[name](g);
   const shade=g.createLinearGradient(-22,0,22,0);
   shade.addColorStop(0,'#03071499');shade.addColorStop(.42,'#03071400');shade.addColorStop(.66,'#16161e02');shade.addColorStop(1,'#0202117a');
   square(g,-22,36,shade,44,92);
   const lit=g.createLinearGradient(0,38,0,130);
   lit.addColorStop(0,'#11122000');lit.addColorStop(.54,'#09142600');lit.addColorStop(1,'#0f0d18a1');
   square(g,-22,38,lit,44,92);
   for(let i=0;i<1950;i++){
     const x=floor(noise(463+i)*45)-22,y=floor(24+noise(i)*104);
     square(g,x,y,i%3?'#160c191e':'#ffe1b51a',1,1+Number(i%5===0))
   }
   g.restore();
   return canvas
 }
 const seeds=Array.from({length:254},(_,i)=>noise(i+153));
 function ambient(g,name,camera,t){
   g.save();
   if(name==='post'){
     // A small flock of lost correspondence. Faces tilt into the draught.
     for(let j=0;j<10;j++){
       const a=j*45+t*(.77+seeds[j]),x=(seeds[j]*1260+t*(15+18*seeds[j+1]))%1260-55;
       if(x<camera-16||x>camera+656)continue;
       const y=32+120*seeds[44+j]+14*sin(a*.81);
       g.save();g.globalAlpha=.72+.14*sin(a);g.translate(round(x),round(y));g.rotate(.18+.52*sin(a));
       g.scale(1,.81+.19*sin(2*a));envelope(g,0,0,4+j%3);g.restore()
     }
     for(let j=0;j<49;j++){
       const x=seeds[j]*1152+6*sin(1.6*t+j);
       if(x<camera-4||x>camera+644)continue;
       const y=37+173*seeds[j+67]+8*sin(t+j);
       g.globalAlpha=.44*(.5+.5*cos(2.1*t+j));square(g,x,y,'#f7ca81',1+(j%2))
     }
   }else if(name==='moon'){
     for(let j=0;j<74;j++){
       const a=(t*(.052+seeds[j]*.084)+seeds[74+j])%1,x=seeds[j+133]*1152+sin(a*12+j)*13;
       if(x<camera-12||x>camera+652)continue;
       const y=8+205*a;
       const v=sin(a*Math.PI)*(.58+.42*cos(t*2.3+9*j));g.globalAlpha=v*.97;
       if(v>.73){glow(g,x,y,9,'#fae69d57');star(g,x,y,2,'#fff5bc')}
       else square(g,x,y,j%3?'#d7ddfa':'#fff2c4',1,j%3?1:2)
     }
   }else if(name==='pier'){
     for(let j=0;j<89;j++){
       const a=(seeds[j]+t*(.55+seeds[j+50]*.7))%1;
       const x=seeds[j+149]*1152+24*a;
       if(x<camera-18||x>camera+658)continue;
       g.globalAlpha=.16+.25*sin(a*Math.PI);
       if(a<.12){
         const w=1+floor(a*81);
         square(g,x-w,244+seeds[j]*64,'#b3e8f0',2*w,1)
       }else{
         const y=251-a*244;
         square(g,x,y,'#ade2e7',1,2+j%5);
         if(j%7===0)square(g,x+1,y,'#f0fffc')
       }
     }
   }
   g.restore()
 }
 return {sprite,ambient}
})();

;
// Mechanical luggage and paper transport. Coordinates are design pixels, time in seconds.
(() => {
  'use strict';
  const {sin,cos,round,PI}=Math, ink='#0b101b', edge='#281824',
    brass='#bd7950', gold='#e1ab69', glint='#ffe2a1', cool='#96bfca';
  function layer(g,x,y,sx=1,sy=1) {
    g.save(); g.translate(round(x),round(y)); g.scale(sx,sy);
    g.imageSmoothingEnabled=false;
  }
  function tools(g) {
    const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(round(x),round(y),round(w),round(h))};
    const dot=(x,y,c)=>box(x,y,1,1,c);
    function line(a,b,x,y,c,size=1) {
      const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-a),Math.abs(y-b))));
      const r=Math.floor(size*.5);
      g.fillStyle=c;
      for(let i=0;i<=n;i++)g.fillRect(round(a+(x-a)*i/n)-r,round(b+(y-b)*i/n)-r,size,size);
    }
    // Fill convex folded-paper faces using whole pixels at their seams.
    function face(c,...p) {
      let top=Infinity,base=-Infinity;
      for(let i=1;i<p.length;i+=2){top=Math.min(top,p[i]);base=Math.max(base,p[i])}
      g.fillStyle=c;
      for(let y=Math.ceil(top);y<=base;y++){
        let left=Infinity,right=-Infinity;
        for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
          let a=p[i+1],b=p[j+1];
          if(y<Math.min(a,b)||y>Math.max(a,b)||a===b)continue;
          const x=p[i]+(p[j]-p[i])*(y-a)/(b-a);
          left=Math.min(left,x);right=Math.max(right,x);
        }
        if(left<=right)g.fillRect(round(left),y,round(right)-round(left)+1,1);
      }
    }
    function sparkle(x,y,c) {
      box(x-2,y,5,1,c);box(x,y-3,1,7,c);dot(x,y,'#fff9cf');
    }
    return {box,dot,line,face,sparkle};
  }
  function wing(g,x,y,dir,lift) {
    layer(g,x,y,dir,1);
    const {face,line,box}=tools(g);
    const tip=round(-10-lift*9);
    face(ink,-2,4,3,-4,26,tip-1,19,tip+8,21,tip+10,12,tip+15,5,8);
    face('#7e98a3',0,5,14,tip+5,20,tip+10,7,7,4,8);
    face('#d2cdb5',0,5,3,-3,24,tip,16,tip+9,5,5);
    face('#f6e8ca',3,-3,24,tip,12,tip+6,1,4);
    line(3,-3,24,tip,'#fff7db');
    line(4,5,17,tip+8,'#594f4b');line(4,6,16,tip+9,'#e7dabb');
    line(6,-2,17,tip+3,'#927863');
    line(6,0,13,round((tip+8)*.72),'#76858a');
    box(5,2,3,1,'#766559');g.restore();
  }
  function leg(g,sign,phase,m,hip) {
    // At maximum extension the foot meets the boards. Only the returning foot lifts.
    const front=sign>0, s=sign*sin(phase), h=Math.max(0,sign*cos(phase))*m;
    const ax=sign*5,ex=round(ax*(1-m*.64)+s*12*m),ey=-4-round(h*7);
    const knee=round((ax+ex)*.5+1+h*6),ky=round((hip+ey)*.5-h*2);
    const {box,line,dot}=tools(g);
    for(const z of [4,2]){
      line(ax,hip,knee,ky,z===4?ink:front?gold:brass,z);
      line(knee,ky,ex,ey,z===4?ink:front?'#a96d43':'#644139',z);
    }
    box(knee-1,ky-1,3,3,edge);box(knee-1,ky-1,2,2,front?glint:brass);
    layer(g,ex,ey);
    if(h>.29)g.rotate(h*.78);else if(s>.6&&m>.4)g.rotate(-.24*m);
    box(-3,-2,6,6,ink);box(-1,0,8,4,ink);box(3,-1,3,2,ink);
    box(-2,-1,4,4,front?'#673638':'#442536');box(-2,-1,4,1,front?gold:brass);
    box(0,1,6,2,front?'#a04937':'#6a3536');box(-2,2,8,1,front?brass:'#926046');
    box(3,0,2,1,front?'#ffa969':'#bd724c');dot(1,0,glint);
    g.restore();
  }
  function bagBody(g){const {box,line,dot,face}=tools(g);
    // Pivoting handle and the iron struts behind it.
    box(-7,-29,4,6,ink);box(2,-29,4,6,ink);box(-5,-30,10,4,ink);
    box(-6,-28,2,5,'#8496a0');box(3,-28,2,5,'#8496a0');
    box(-5,-29,9,2,'#673430');box(-5,-29,8,1,'#b07556');box(-3,-29,3,1,'#f6c182');
    box(-6,-27,1,3,'#e5dbc5');box(4,-27,1,3,'#a5cad2');
    box(-14,-24,28,25,ink);box(-16,-22,32,21,ink);
    box(-14,-23,28,23,'#57302b');box(-15,-21,30,19,'#472431');
    box(-14,-22,25,21,'#713636');box(-14,-22,25,5,'#994b3b');
    box(-13,-22,23,1,'#e09258');box(-11,-21,15,1,'#b86346');
    box(-13,-15,23,12,'#864033');box(-12,-14,20,8,'#8f4938');
    box(-12,-14,19,1,'#a5583d');box(-13,-4,22,2,'#743232');
    box(11,-22,1,21,edge);box(12,-21,2,18,'#622d31');box(14,-21,1,18,'#a7583f');
    box(-15,-17,30,2,edge);box(-14,-16,25,1,brass);
    for(const u of [-14,9])for(const v of [-22,-4]){
      box(u,v,3,3,'#623c34');box(u,v,2,3,brass);box(u,v,3,1,gold);dot(u,v,glint);
    }
    for(const u of [-10,4]){
      box(u-1,-23,5,23,'#472029');box(u,-22,3,21,'#693632');box(u,-22,2,20,'#b76a40');
      box(u,-22,1,19,'#d28a53');box(u,-22,3,2,gold);
      box(u-1,-17,5,6,edge);box(u-1,-17,5,5,brass);box(u,-16,3,3,edge);
      box(u-1,-17,5,1,glint);box(u+1,-15,1,3,gold);
      for(const v of [-19,-9,-6,-3])dot(u+1,v,edge);
    }
    box(-5,-18,7,6,edge);box(-4,-17,5,5,brass);box(-4,-17,5,2,gold);
    box(-3,-17,3,1,glint);box(-2,-15,1,2,edge);
    for(const u of [-6,-4,-2,0,2]){dot(u,-20,'#d37c4b');dot(u,-4,'#bf6641')}
    line(1,-9,2,-10,'#b06341');dot(13,-19,brass);dot(13,-5,brass);
  }
  function bag(g,x,footY,{scale=1,dir=1,motion=1,phase=0,wings=false,stand=1,t=0}={}) {
    const m=Math.max(0,Math.min(1,motion));
    layer(g,x,footY,(dir<0?-1:1)*scale,scale);
    const {box,line,dot,face}=tools(g);
    const jump=round(m*(1+cos(phase*2))*1.45),hip=-3-round(10*stand)-jump;
    if(!wings){
      box(-13,0,27,1,'#0a081a80');box(-10,-1,21,2,'#0909176b');
    }
    if(stand>.08){leg(g,-1,phase,m,hip-1);leg(g,1,phase,m,hip)}
    layer(g,0,hip+1);
    if(wings){
      const beat=sin(t*12);
      wing(g,12,-12,1,beat*.8+.15);wing(g,-12,-12,-1,beat);
    }
    g.rotate(.052*sin(phase)*m+.052*m);
    if(hostFast)tile(g,'bagBody',bagBody);else bagBody(g);
    // The label trails the handle rather than being painted on the leather.
    layer(g,-5,-25);g.rotate(.31+m*(.22+.17*sin(phase*2+.55))+.05*sin(t*4));
    line(0,0,0,5,ink,2);line(0,0,0,5,gold);
    face(edge,0,3,4,6,4,14,-3,14,-3,6);
    face('#e5bd82',0,4,3,6,3,13,-2,13,-2,6);
    box(-2,7,1,6,glint);dot(0,6,edge);box(-1,8,4,1,'#866249');
    box(-1,10,3,1,'#995c48');box(-1,11,2,1,'#995c48');
    g.restore();g.restore();g.restore();
  }
  function noteBody(g){const {box,dot}=tools(g);
    box(-1,-10,5,16,'#552d23');box(3,-8,3,3,'#552d23');box(5,-6,3,6,'#552d23');
    box(-6,2,9,7,'#552d23');box(-8,4,11,4,'#552d23');
    box(0,-9,3,15,'#e28a3c');box(0,-9,2,14,glint);box(0,-8,1,12,'#fffeed');
    box(2,-8,2,5,gold);box(3,-7,3,4,'#ffc95e');box(5,-5,2,4,'#ed973a');box(5,-5,1,4,glint);
    box(2,-8,2,2,'#fff7bd');dot(4,-7,glint);
    box(-5,3,7,5,'#e98938');box(-7,4,8,3,'#ffc34e');box(-5,3,6,3,'#ffdb71');
    box(-5,3,5,1,'#fff6b4');box(-6,4,3,2,'#fffde1');box(-4,7,4,1,gold);
  }
  function note(g,x,y,t=0,lit=false) {
    layer(g,x,y);
    const {box,dot,sparkle}=tools(g);
    const v=sin(t*5+x*.009);
    const r=lit?22:16+v*2,halo=g.createRadialGradient(0,0,0,0,0,r);
    halo.addColorStop(0,lit?'#fff3a5b8':'#ffe3898a');halo.addColorStop(.45,'#ffa5384f');
    halo.addColorStop(1,'#ffb24200');g.fillStyle=halo;g.fillRect(-r,-r,r*2,r*2);
    if(hostFast)tile(g,'noteBody',noteBody);else noteBody(g);
    if(lit||v>.35)sparkle(-6,-5,glint);else dot(-6,-5,gold);
    if(lit||v<-.2)sparkle(7,6,glint);
    g.restore();
  }
  function trunks(g) {
    const {box,dot}=tools(g);
    for (let j=0;j<2;j++){
      const w=j?34:44,a=j?-13:-22,y=j?-37:-20,h=j?17:20;
      box(a-1,y+2,w+2,h-4,ink);box(a,y,w,h,ink);
      box(a+1,y+1,w-2,h-2,j?'#834330':'#336067');
      box(a+1,y+1,w-2,4,j?'#ad6143':'#508080');box(a+1,y+5,w-2,2,edge);
      box(a+1,y+7,w-2,1,j?'#ce7951':'#71938c');
      box(a+1,y+h-4,w-2,3,j?'#562735':'#253441');
      box(a+3,y+1,w-7,1,j?'#e59b63':cool);box(a+w-5,y+2,4,h-4,'#271929a6');
      for(const u of [a+1,a+w-4]){
        for(const v of [y+1,y+h-4]){
          box(u,v,3,3,brass);box(u,v,3,1,gold);dot(u,v,glint);dot(u+1,v+1,edge)
        }
      }
      for(const u of [a+6,a+w-11]){
        box(u,y+1,4,h-2,edge);box(u+1,y+1,2,h-3,'#894f39');
        box(u+1,y+1,1,h-5,brass);box(u,y+4,4,5,gold);box(u+1,y+5,2,2,edge);
        box(u,y+4,4,1,glint);dot(u+1,y+12,edge)
      }
      const mid=a+w/2;
      box(mid-6,y+7,12,5,edge);box(mid-4,y+7,8,3,j?'#915337':'#30535c');
      box(mid-5,y+10,10,1,'#9e5e3d');
      for(const u of [mid-6,mid+4]){
        box(u,y+6,2,3,brass);box(u,y+6,2,1,glint);
      }
    }
    box(-2,-40,12,3,ink);box(0,-38,8,1,'#565455');box(0,-40,8,1,gold);
  }
  function cupBody(g){
    const {box,dot,line,face}=tools(g);
    // Cobalt tea service, pierced ear, gilt rims and a band of willow leaves.
    face(ink,8,-31,19,-32,23,-28,21,-17,14,-11,7,-10);
    face('#7a9aab',10,-29,19,-30,21,-27,19,-18,13,-13,9,-12);
    face(ink,11,-26,17,-27,17,-21,11,-16);
    line(11,-29,18,-30,'#ffebc0');line(19,-29,20,-26,'#e8ded0');
    line(19,-23,18,-19,'#f1e3c3');line(17,-18,12,-14,gold);
    face(ink,-22,-5,17,-5,14,-1,7,0,-13,0);
    box(-21,-5,37,1,'#f1dcab');box(-19,-4,33,1,'#a7b7bd');box(-14,-3,24,1,'#4e7793');
    box(-13,-2,21,1,brass);box(-12,-9,17,4,ink);box(-11,-8,15,3,'#7996a1');box(-10,-6,14,1,gold);
    face(ink,-22,-35,-19,-38,10,-38,14,-35,12,-20,8,-13,2,-8,-10,-8,-17,-14,-21,-24);
    face('#516b83',-21,-34,12,-34,10,-20,5,-12,0,-9,-10,-10,-16,-15,-20,-24);
    face('#a1b7b9',-21,-34,9,-33,7,-21,1,-13,-9,-11,-16,-16,-20,-26);
    face('#e0d9bd',-20,-34,4,-33,2,-21,-2,-13,-12,-14,-18,-21);
    for(let x=-19;x<=10;x++){
      let sag=round(3-3*Math.pow((x+4)/15,2));
      box(x,-36-sag*.32,1,4,'#723c34');dot(x,-35+sag,gold);
      box(x,-31+sag,1,2,'#2a507b');dot(x,-29+sag,'#e7d199');
      if(x%3===0)dot(x,-30+sag,'#a6c2c0');
    }
    line(-20,-35,-16,-37,glint);line(-16,-37,7,-37,gold);line(7,-37,12,-35,glint);
    box(-15,-35,20,1,'#d07a35');box(-14,-35,7,1,'#ffcf83');
    for(let i=-13;i<7;i+=8){
      const v=i===-5?-19:-21;
      line(i-4,v-2,i,v+1,'#24406c');line(i,v+1,i+3,v-3,'#24406c');
      box(i-3,v-4,3,2,'#3d698e');box(i-2,v-5,1,4,'#365889');
      dot(i-2,v-4,glint);box(i,v-2,2,1,'#517f92');dot(i,v+3,'#2a5683')
    }
    line(-13,-14,-9,-12,'#153759');line(-9,-12,1,-12,'#153759');line(1,-12,5,-14,'#153759');
    box(-17,-28,2,5,'#fff5d6b8');box(-15,-22,1,3,'#ffebcba8');
  }
  const propTiles=new Map();
  function tile(g,id,paint){let canvas=propTiles.get(id);if(!canvas){canvas=document.createElement('canvas');canvas.width=100;canvas.height=100;const ctx=maskContext(canvas.getContext('2d'));ctx.imageSmoothingEnabled=false;ctx.translate(50,60);paint(ctx);propTiles.set(id,canvas)}g.drawImage(canvas,-50,-60)}
  function cup(g,t){tile(g,'teaCup',cupBody);const {box}=tools(g);for(let j=0;j<2;j++)for(let k=0;k<10;k++){const l=(k+t*7+j*4)%10;box(-11+j*13+2*sin(t*3-l*.48+j),-38-l,2,1,l>6?'#d8f6e81c':'#d8f6e849')}}
  function gearBody(g) {
    const {box,dot,line,sparkle}=tools(g);
    function disc(r,c){
      for(let b=1-r;b<r;b++){let a=round(Math.sqrt(r*r-b*b));box(-a,b,2*a,1,c)}
    }
    function ring(r,w,c){
      for(let b=-r;b<=r;b++){
        const a=round(Math.sqrt(r*r-b*b)),k=Math.abs(b)>r-w?0:round(Math.sqrt((r-w)**2-b*b));
        box(-a,b,a-k,1,c);box(k,b,a-k,1,c);
      }
    }
    layer(g,0,0);
    for(let i=0;i<10;i++){
      g.rotate(PI/5);box(-4,13,8,7,ink);box(-3,14,6,6,brass);
      box(-3,17,1,3,'#753f2e');box(-2,19,5,1,gold);box(2,17,1,3,glint);
    }
    for(let i=0;i<5;i++){
      g.rotate(PI*2/5);box(-3,2,6,12,ink);box(-2,3,4,11,'#955938');box(1,4,1,9,gold)
    }
    ring(17,6,ink);ring(16,4,'#865037');ring(16,1,gold);ring(15,2,brass);ring(13,1,'#db9654');
    for(let i=0;i<10;i++){
      const a=PI*i/5,x=round(14*sin(a)),y=round(14*cos(a));
      box(x-1,y-1,2,2,'#65332b');dot(x,y-1,glint);
    }
    disc(7,ink);disc(6,brass);disc(5,gold);disc(4,'#472435');disc(3,'#a76a3d');
    line(-2,-1,2,-1,glint);line(-2,0,2,0,edge);g.restore();
  }
  function gear(g,t){layer(g,0,-20);g.rotate(t*.65);tile(g,'gear',gearBody);g.restore();if(sin(t*4)>.5)tools(g).sparkle(-10,-33,glint)}
  function obstacle(g,kind,x,floorY,t=0,flip=false) {
    layer(g,x,floorY,1,flip?-1:1);
    const {box}=tools(g);
    box(-21,0,42,1,'#0908178f');box(-16,-1,32,2,'#0b091a9c');
    if(kind==='cup')cup(g,t);
    else if(kind==='gear')gear(g,t);
    else tile(g,'trunks',trunks);
    g.restore();
  }
  function plane(g,x,y,t=0,tilt=0){
    layer(g,x,y);g.rotate(tilt);
    const {line,face,box,dot}=tools(g);
    face(ink,-48,-12,48,1,-23,18,-27,5);
    face('#8d9faa',-45,-10,45,1,-22,16,-26,3);
    face('#e9dbba',-46,-10,45,1,-25,3);
    face('#4e6374',-26,3,45,1,-19,12);
    face('#9daab0',-23,15,43,1,-20,8);
    face(ink,-41,8,48,1,-20,-1);
    face('#eee2c2',-38,7,43,1,-19,0);
    line(-44,-10,39,0,'#fff1cd');line(-40,-8,-25,2,'#f8e9cd');
    line(-20,0,44,1,'#fff8dc');line(-37,7,33,2,'#d5b988');
    line(-38,-7,-18,-5,'#968063');line(-35,-5,-22,-4,'#b4a383');
    line(-28,4,-8,2,'#b09c76');line(-28,5,-14,4,'#b09c76');
    line(-20,10,4,5,'#5d7789');line(-16,11,2,7,'#657e8c');
    box(-25,1,4,2,'#a74b3a');box(-23,0,3,4,'#a54c42');dot(-22,1,glint);
    for(let i=0;i<3;i++){
      let k=(t*28+i*6)%19;
      box(-48-k,(-5+9*i)+sin(t*5+i),round(6-k*.22),1,'#b7e3eb77')
    }
    g.restore();
  }
  function boat(g,x,y,t=0) {
    layer(g,x,y);
    const {line,face,box,dot}=tools(g);
    // The cane is behind the rider and ends in a little brass curl.
    for(const n of [4,2]){
      const c=n===4?ink:brass;
      line(-22,1,-26,-29,c,n);line(-26,-29,-22,-34,c,n);
      line(-22,-34,-17,-34,c,n);line(-17,-34,-14,-30,c,n);
      line(-14,-30,-15,-26,c,n)
    }
    line(-26,-28,-22,-33,glint);line(-21,-34,-18,-34,gold);line(-24,-19,-23,-12,gold);
    box(-16,-28,3,3,gold);dot(-15,-28,glint);
    face(ink,-47,-6,-30,-1,0,-3,27,-1,47,-6,39,8,21,17,0,21,-21,17,-39,8);
    face('#431e30',-45,-5,-29,0,0,-2,28,0,45,-5,15,10,-15,10);
    box(-24,-1,48,1,'#80423e');box(-18,0,36,1,brass);
    for (const dir of [-1,1]){
      layer(g,0,0,dir,1);
      face(dir>0?'#873243':'#af3c42',0,19,13,1,29,4,45,-4,38,7,21,16);
      face(dir>0?'#612535':'#762738',0,19,29,4,24,12,16,16);
      face(dir>0?'#9d3540':'#c04942',0,19,8,10,13,1,1,3,-1,4);
      face('#902b38',0,19,8,9,11,5,5,17);
      line(0,19,15,15,'#522333');line(15,15,29,4,'#612334');
      line(0,19,18,17,'#723239');line(20,16,37,7,'#652435');
      line(1,3,13,0,gold);line(13,0,27,4,brass);line(28,4,45,-5,gold);
      line(1,5,12,2,'#f47250');line(29,5,42,-2,'#d9764a');
      box(44,-6,3,3,brass);dot(45,-6,glint);dot(46,-5,glint);
      box(12,0,3,2,gold);dot(13,0,glint);dot(28,4,glint);
      for(let j=4;j<36;j+=5)dot(j,round(6+sin(j*.1)*2),brass);
      g.restore();
    }
    line(0,4,0,19,'#602637');line(-1,5,-1,16,'#d96a49');
    box(-3,18,6,3,edge);box(-2,18,4,2,brass);box(-1,20,2,4,gold);dot(-2,18,glint);
    for(let k=0;k<3;k++){
      const v=(t*17+k*5)%15;box(-40+k*37,round(22+v*.5+sin(v)),6-v/4,1,'#9dd1dc69');
    }
    g.restore();
  }
  window.chaseArt={bag,note,obstacle,plane,boat};
})();

;
/* The floating sea. Coordinates and clock are local to a 640 × 360 stage. */
window.makeEcho = function makeEcho(api) {
  const phrase = [0,1,2,1];
  const xs = [231,320,409], ys = [197,180,163];
  const colors = [
    ['#79f9ec','#299d9f','#143846','#defefa'],
    ['#ffcd76','#bc6938','#4d2d2c','#fff6cb'],
    ['#c3b9ff','#7569ba','#272549','#f6edff']
  ];
  const clamp = t => Math.min(1,Math.max(0,t));
  const step = t => t*t*(3-2*t);
  const previous = api.saved || {};
  let count = Number.isInteger(previous.count) && previous.count >= 0 && previous.count <= phrase.length ? previous.count : 0;
  let state = count === phrase.length ? 'cross' : 'ready', age = 0, now = 0, next = 0, selected = -1, misses = 0, assist = false;
  let lastBad = -1, badAt = -1, called = false;
  const flashes = [-2,-2,-2];
  const rhythm = [0,.54,1.08,1.89];
  const bob = i => ys[i] + Math.round(2.6*Math.sin(now*2.6+i*1.8));
  const save = () => ({count});
  const setProgress = () => api.progress(count/phrase.length);
  const cue = () => api.hint(assist ? '跟着金色箭头，点亮下一盏灯' : count ? '接着点亮剩下的灯，顺序对就好' : '轮到你了，按刚才的顺序点灯');
  setProgress();
  api.hint(state==='cross' ? '它踩着你的拍子，跑回来了。' : '轻点海面，听听箱子在唱什么');

  function light(i) {
    flashes[i] = now;
    api.note(i);
  }
  function demo() {
    state = 'listen'; age = 0; next = 1; selected = -1; lastBad = -1;
    light(phrase[0]);
    api.hint('记住亮灯的顺序，第三声后空半拍。');
  }
  function play(i) {
    if (state === 'ready') { demo(); return; }
    if (state !== 'play') return;
    if (i !== phrase[count]) {
      lastBad=i; badAt=now; misses++; assist=true; age=0;
      api.cue('tick');
      api.hint('这声飘远了，跟着箭头接上就好');
      return;
    }
    lastBad=-1; age=0; light(i);
    count++; setProgress();
    if (count === phrase.length) {
      state = 'cross'; next=0; selected=-1;
      api.hint('它踩着你的拍子，跑回来了。');
    } else {
      assist = misses >= 2 || assist;
      cue();
    }
    api.checkpoint();
  }
  function tick(dt) {
    now+=dt; age+=dt;
    if (state === 'listen') {
      while (next < phrase.length && age >= rhythm[next]) light(phrase[next++]);
      if (age >= rhythm[phrase.length-1]+.42) {
        state='play'; age=0; cue();
      }
    } else if (state === 'play') {
      if (!assist && age > 3.8) { assist=true; cue(); }
    } else if (state === 'cross') {
        // The suitcase answers with the missing fourth footfall.
        const beats=[.32,.62,.92,1.37];
        while (next < 4 && age >= beats[next]) {
          flashes[phrase[next]]=now;
          api.note(next);
          next++;
        }
        if (age > 1.91 && !called) { called=true; api.win(); }
    }
  }
  function down(x,y) {
    if (state==='cross') return;
    selected=-1;
    if (state==='ready' || (Math.abs(x-554)<=51 && Math.abs(y-80)<=24)) { demo(); return; }
    for(let i=0;i<3;i++) if (Math.abs(x-xs[i])<=44 && Math.abs(y-ys[i])<=46) { play(i); return; }
    if (state==='play') { assist=true; cue(); }
  }
  function key(code) {
    if (state==='cross') return;
    if (state==='ready' || code==='KeyR') { demo(); return; }
    if (state!=='play') return;
    if (/^(Digit|Numpad)[1-3]$/.test(code)) { selected=-1; play(+code.slice(-1)-1); }
    else if (['ArrowLeft','KeyA','ArrowDown'].includes(code)) selected=selected<0 ? 2 : (selected+2)%3;
    else if (['ArrowRight','KeyD','ArrowUp'].includes(code)) selected=(selected+1)%3;
    else if (['Space','Enter','KeyF'].includes(code)) {
      if (selected<0) selected=0;
      play(selected);
    }
  }

  const discTiles=new Map();
  function draw(g,settle=0) {
    g.save();
    g.imageSmoothingEnabled=false;
    // The instruments dissolve into the doorway, not the two figures below.
    g.save();g.globalAlpha*=1-step(clamp(settle/.28));
    const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),w,h);};
    const disc=(x,y,r,c)=>{const key=r+'|'+c;let v=discTiles.get(key);if(!v){v=document.createElement('canvas');v.width=v.height=2*r+1;const p=v.getContext('2d');p.fillStyle=c;for(let j=-r;j<=r;j++){const w=Math.round(Math.sqrt(r*r-j*j));p.fillRect(r-w,r+j,w*2+1,1)}if(discTiles.size>=128)discTiles.delete(discTiles.keys().next().value);discTiles.set(key,v)}g.drawImage(v,x-r,y-r)};
    const sparkle=(x,y,r,c)=>{
      rect(x-r,y,2*r+1,1,c);rect(x,y-r,1,2*r+1,c);
      if(r>=3) rect(x-1,y-1,3,3,c);
    };
    const halo=(x,y,r,col,strength)=>{
      const h=g.createRadialGradient(x,y,0,x,y,r);
      h.addColorStop(0,col);h.addColorStop(1,col+'00');
      g.save();g.globalAlpha*=strength;g.fillStyle=h;
      g.fillRect(x-r,y-r,2*r,2*r);g.restore();
    };
    const label=(x,y,s,c,size=14)=>{
      g.font='bold '+size+'px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
      g.fillStyle=c;g.textAlign='center';g.textBaseline='middle';g.fillText(s,x,y+1);
    };
    // Pixel numerals stay legible without a device font.
    const digit=(x,y,i,c,s=2)=>{
      const map=[[2,6,2,2,7],[7,1,7,4,7],[7,1,7,1,7]][i];
      map.forEach((b,j)=>{for(let k=0;k<3;k++) if(b & (4>>k)) rect(x+(k-1.5)*s,y+(j-2.5)*s,s,s,c);});
    };
    const plate=(x,y,w,h)=>{
      rect(x-w/2+3,y-h/2,w-6,h,'#091825');rect(x-w/2,y-h/2+3,w,h-6,'#091825');
      rect(x-w/2+4,y-h/2+1,w-8,1,'#997657');rect(x-w/2+4,y+h/2-2,w-8,1,'#684a3b');
      for(const d of [-1,1]) {
        rect(x+d*(w/2-2),y-h/2+4,1,h-8,'#815e47');
        sparkle(x+d*(w/2-4),y,2,'#e8bc73');
      }
    };
    // The refrain appears one note at a time. A longer spacer holds the rest.
    if (state!=='ready') {
      const w=(phrase.length-1)*32+16;
      const oy=102;
      plate(320,oy,w+54,32);
      rect(320-w/2,oy,w,1,'#936546');
      {
        const pause=state==='listen' && age>1.40 && age<1.89;
        for(let k=0;k<2;k++) rect(320+w/2-28+k*5,oy-4,2,8,pause?'#fff4be':'#b28e65');
      }
      phrase.forEach((i,j)=>{
        const x=320-w/2+32*j+(j===3?16:0), col=colors[i];
        const revealed=state!=='listen'||j<next;
        const done=j<count;
        const highlight=state==='listen' ? j===next-1 : j===count && assist;
        disc(x,oy,11,highlight?'#fff6c5':done?'#eef8dc':revealed?col[1]:'#4c5052');
        disc(x,oy,10,done||highlight?col[0]:'#112632');
        if(revealed) digit(x,oy,i,done||highlight?'#162333':col[0]);
        else sparkle(x,oy,1,'#9e9074');
      });
    }
    if (state!=='cross') {
      plate(554,80,84,30);
      const ink='#f1d29b';
      if (state==='ready') {
        for(let j=0;j<6;j++) rect(530+j,75+j,1,11-j*2,ink);
      } else {
        g.beginPath();g.arc(533,80,6,-2.4,2.72);g.lineWidth=2;g.strokeStyle=ink;g.stroke();
        for(let j=0;j<5;j++) rect(527+j,73+j,1,5-j,ink);
      }
      label(566,80,state==='ready'?'听听':'重听',ink);
    }

    function lantern(i) {
      const x=xs[i], y=bob(i), [a,b,c,white]=colors[i], t=now-flashes[i];
      const lit=clamp(1-t/.51), ready=state==='ready';
      const guide=state==='play' && assist && i===phrase[count];
      const wrong=i===lastBad && now-badAt<.36;
      const kick=wrong ? Math.round(Math.sin((now-badAt)*46)*3) : 0;
      const breath=.5+.5*Math.cos(now*4-i*1.2);
      g.save();g.translate(x+kick,y-Math.round(4*Math.sin(lit*Math.PI)));
      // The lamp's stem and reflected bars meet the dark wood of the pier.
      const floor=248-y;
      for(let j=0;j<6;j++){
        const w=8+Math.round(Math.sin(now*4+j)*4)+(6-j)*3;
        rect(-w/2+3*Math.cos(now*2-j),floor+j*3,w,1+j%2,lit>.2?a+'a0':a+'52');
      }
      for(const d of [-1,1]) {
        rect(3*d-1,23,2,floor-22,'#172230');
        rect(3*d,23,1,floor-22,'#947055');
      }
      rect(-13,floor-2,26,3,'#16212b');rect(-11,floor-3,22,1,'#bb8a58');
      rect(-7,floor-6,14,4,'#705540');rect(-5,floor-6,10,1,'#edc57c');
      halo(0,0,43+lit*27,a,.29+lit*.59+(ready?.13*breath:0));
      if(lit>0) {
        const r=Math.round(26+17*(1-lit));
        g.save();g.globalAlpha=lit;
        for(let k=0;k<48;k++) {
          const q=k*Math.PI/24;
          rect(Math.cos(q)*r,Math.sin(q)*r,2,2,white);
        }
        g.restore();
      }
      const brass='#ae754b', dark='#452e2e', pale='#f3ce82';
      // Tarnished brass caps, a glass lens and scalloped wirework.
      for(const d of [-1,1]){
        rect(-5,d*23-5,11,11,dark);rect(-3,d*23-4,7,9,brass);
        rect(-2,d*23-4,2,8,pale);rect(-11,d*21-2,23,5,dark);
        rect(-10,d*21-1,21,3,brass);rect(-9,d*21-1,12,1,pale);
      }
      rect(-1,-32,3,4,dark);sparkle(0,-31,2,pale);
      disc(0,0,23,'#0b1622');disc(0,0,22,dark);disc(0,0,21,brass);
      disc(-1,-1,20,pale);disc(0,0,19,'#322e34');
      disc(0,0,17,a);disc(0,0,16,b);disc(0,-2,14,c);
      disc(0,-1,12,lit>.3?white:lit>.05?a:'#112330');
      for(const d of [-1,1]) {
        rect(d*21-2,-5,5,11,dark);rect(d*21-1,-4,3,9,brass);
        rect(d*21-1,-4,1,6,pale);rect(d*21-1,-1,3,3,white);
        for(let k=0;k<3;k++)rect(d*(12+k)-1,9-k*2,2,2,a);
      }
      rect(-11,-11,3,3,white);rect(-8,-13,5,2,white);
      rect(-7,14,12,1,white);rect(-3,15,8,1,a);
      digit(0,0,i,lit>.05?c:ready?white:a,3);
      if(lit>0||guide||ready) {
        for(let k=0;k<6;k++){
          const p=(now*.79+k*.37)%1;
          const dx=(k%2?1:-1)*(24+(k*7)%13+3*Math.sin(k*5+now*3));
          sparkle(dx,16-p*50,p<.6?1:lit>0?3:2,k%2?a:white);
        }
      }
      if (guide||selected===i) {
        const ink=guide?'#ffdc82':'#ffffff';
        for(const d of [-1,1]) {
          const k=d*(33+Math.round(2*breath));
          for(let j=0;j<6;j++) {
            rect(k+d*j-1,j-1,3,3,'#172032');rect(k+d*j-1,-j-1,3,3,'#172032');
          }
          for(let j=0;j<6;j++) { rect(k+d*j,j,2,2,ink);rect(k+d*j,-j,2,2,ink); }
        }
      }
      if(wrong) {
        const dx=-33,dy=-25;
        for(let j=-4;j<5;j++) {
          rect(dx+j,dy+j,3,3,'#ff9a7d');rect(dx-j,dy+j,3,3,'#ff9a7d');
        }
      }
      g.restore();
    }
    for(let i=0;i<3;i++) lantern(i);
    g.restore();
    const crossing=state==='cross';
    const end=crossing;
    const travel=crossing ? clamp(age/1.52) : 0;
    const bx=Math.round(553-416*step(travel));
    const moving=travel>0 && travel<1;
    const hop=moving ? Math.abs(Math.sin(travel*Math.PI*4))*11 : state==='listen' ? 3*Math.abs(Math.sin(age*Math.PI/.54)) : 0;
    if (moving) {
      for(let j=0;j<6;j++) {
        const d=(j*7+age*70)%43;
        sparkle(bx+19+d,272-3*Math.sin(d+j),d<12?2:1,'#f0d58c');
      }
    }
    api.hero(79,275,{scale:1,dir:1,motion:0,phase:now*2,run:0});
    api.bag(bx,Math.round(279-hop),{scale:1,dir:-1,motion:moving?1:0,phase:now*18});
    if (end && age>1.53) {
      g.globalAlpha*=1-step(clamp(settle/.24));
      const p=clamp((age-1.53)/.65);
      for(let k=0;k<13;k++) {
        const q=k*Math.PI*2/13;
        sparkle(135+(25+18*p)*Math.cos(q),250+(15+10*p)*Math.sin(q)-16*p,p<.6?3:1,k%2?'#fff1b3':'#83f3eb');
      }
    }
    g.restore();
  }
  return {tick,draw,down,up(){},key,save};
};

;
/* 月亮渡口。月牙在两排泡泡之间换乘，落脚时的选择决定下一跳。 */
window.makeMoon = function makeMoon(api) {
  const N=10, X=119, DX=188, S=api.saved||{}, PI=Math.PI;
  const sat=v=>Math.min(1,Math.max(0,v)), ease=v=>v*v*(3-2*v), sin=Math.sin;
  let step=Math.min(N-1,Math.max(0,S.step|0)), side=S.side===0?0:1, stars=S.stars|0;
  let t=Number(S.t)||0, flight=null, spray=[], trail=[], spring=0, queued=null, end=0, done=false, idle=0;
  const spot=(i,s,time=t)=>({
    x:DX*i+X+sin(i*3.8+time*1.43+s*2)*13,
    y:(s?261:171)+sin(i*1.52+time*1.8+s*2.1)*10+sin(i*4.7+s)*7
  });
  const moonSide=()=>((Math.floor(t/1.45)+step*7)&1);
  const hasMoon=()=>step<N-1&&(step%4!==0||step===0);
  function prompt(){
    api.hint(step===0?'点前面的泡泡起跳，踩中月牙多飞一格':step>=N-1?'追上箱子了，再跳一次！':
    idle>4?'点上、下任意泡泡，也可按空格起跳':stars?'已接住 '+stars+' 枚月牙  ·  继续追！':'点泡泡起跳，月牙会在上下两排换位');
  }
  function burst(x,y,gold,n=24) {
    for(let i=0;i<n;i++){
      const a=i*2*PI/n, v=25+Math.random()*72;
      spray.push({x,y,vx:Math.cos(a)*v,vy:sin(a)*v-34,life:.31+Math.random()*.39,gold});
    }
  }
  function jump(s,boost=false){
    if(done||end||step>=N)return;
    if(flight){
      if(flight.u>.73&&!flight.gold)queued=s;
      return;
    }
    idle=0;
    const gold=!boost&&hasMoon()&&s===moonSide();
    const at=spot(step,side);
    burst(at.x-step*DX,at.y,false,14);
    flight={s,u:0,dur:boost?.56:.83,boost,gold};
    api.note(boost?3:(step+s*2)%4);
    if(gold)api.hint('接住月牙，借它的光再跳一次');
  }
  function down(x,y){
    if(done||end)return;
    const a=spot(step+1,0), b=spot(step+1,1);
    jump(y<(a.y+b.y)/2+22?0:1);
  }
  function key(k){
    if(['ArrowUp','KeyW','ArrowLeft','KeyA','Digit1','Numpad1'].includes(k))jump(0);
    else if(['ArrowDown','KeyS','ArrowRight','KeyD','Digit2','Numpad2'].includes(k))jump(1);
    else if(['Space','Enter','KeyE'].includes(k))jump(side);
    else return false;
    return true;
  }
  function position(){
    const a=spot(step,side), u=flight?flight.u:0, b=flight?spot(step+1,flight.s):a;
    const scroll=ease(u), lift=4*u*(1-u);
    return {x:a.x+(b.x-a.x)*u-DX*(step+scroll)+lift*48,
      y:Math.max(135,a.y+(b.y-a.y)*u-lift*(flight?.boost?61:side===0&&flight?.s===0?26:45))+Math.sin(spring*PI*2)*spring*5,
      scroll:DX*(step+scroll)};
  }
  function tick(dt){
    if(done)return;
    t+=dt; idle+=dt;
    if(idle>=4&&idle-dt<4&&!flight)prompt();
    spring=Math.max(0,spring-dt*2.7);
    for(const p of spray){p.life-=dt;p.x+=p.vx*dt;p.y+=dt*p.vy;p.vy+=170*dt}
    spray=spray.filter(p=>p.life>0);
    for(const p of trail){p.life-=dt;p.x-=113*dt}
    trail=trail.filter(p=>p.life>0);
    if(end){
      end+=dt;
      if(end>.8){done=true;api.win()}
      return;
    }
    if(!flight)return;
    flight.u=sat(flight.u+dt/flight.dur);
    const p=position();
    if(flight.boost||flight.gold)trail.push({x:p.x,y:p.y-7,life:.37});
    api.progress((step+flight.u)/N);
    if(flight.u<1)return;
    const {s,gold,boost}=flight;
    step++; side=s; flight=null; spring=1;
    burst(p.x,p.y,gold||boost);
    if(gold){stars++;api.cue('bell')}
    if(step>=N){
      end=.01;
      api.hint(stars?'借了 '+stars+' 次月光，终于赶上了。':'总算追上你了。');
      api.cue('stamp');
      return;
    }
    api.checkpoint();
    if(gold){jump(1-side,true);return}
    prompt();
    if(queued!==null){const q=queued;queued=null;jump(q)}
  }
  function draw(g){
    const p=position();
    const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),w,h)};
    function sparkle(x,y,n,col){
      rect(x-n,y,2*n+1,1,col);rect(x,y-n,1,2*n+1,col);
      if(n>3)rect(x-1,y-1,3,3,'#fff9d7');
    }
    function ball(x,y,r,gold,focus,carried){
      x=Math.round(x);y=Math.round(y);
      const col=gold?'#ffc477':'#85deec', mid=gold?'#a65d42':'#44718a', shine=gold?'#fff5ac':'#e1fffb';
      const gl=g.createRadialGradient(x,y,1,x,y,r*1.9);
      gl.addColorStop(0,gold?'rgba(255,189,93,.53)':'rgba(111,232,242,.32)');
      gl.addColorStop(1,'rgba(141,228,242,0)');
      g.fillStyle=gl;g.fillRect(x-r*2,y-r*2,r*4,r*4);
      for(let i=-r;i<=r;i++){
        const w=Math.round(Math.sqrt(r*r-i*i));
        const inner=Math.abs(i)>r-2?0:Math.round(Math.sqrt((r-2)**2-i*i));
        rect(x-w-1,y+i,w*2+3,1,'#162039bb');
        rect(x-w,y+i,w*2+1,1,i<-r*.57||i>r*.8?shine:col);
        if(inner)rect(x-inner,y+i,2*inner+1,1,i>r*.5?mid:gold?'#533142':'#203650');
      }
      rect(x-r*.68,y-r*.55,4,5,shine);
      rect(x-r*.54,y-r*.68,6,3,shine);
      rect(x+r*.64,y+r*.31,2,4,col);
      if(gold){
        const a=Math.round(sin(t*5)*2);
        for(let i=-10;i<=10;i++){
          const w=Math.round(Math.sqrt(100-i*i)), j=i+4;
          const k=Math.abs(j)>=9?w:Math.min(w,6-Math.round(Math.sqrt(81-j*j)));
          rect(x-w,y+i+a,k+w+1,1,i>6?'#ffae56':'#ffe790');
        }
        sparkle(x+6,y-4+a,3,shine);
        for(let i=0;i<4;i++)sparkle(x+Math.cos(t*1.6+i*1.57)*(r+7),y+sin(t*1.6+i*1.57)*(r+7),i%2?1:3,shine);
      }else if(focus){
        const d=Math.round(sin(t*5)*2);
        for(let i=0;i<5;i++)rect(x-i*2-1,y+i*2-5+d,4*i+3,2,shine);
        rect(x-2,y+4+d,5,5,shine);
      }else if(!carried)sparkle(x,y,3,col);
    }
    g.save();
    // Far bubbles show the following landing and the travel direction.
    for(let i=Math.min(N,step+2);i>=step;i--){
      for(const s of [0,1]){
        if(i===step&&s!==side)continue;
        const q=spot(i,s), next=i===step+1;
        const gold=next&&(flight?flight.gold&&s===flight.s:hasMoon()&&s===moonSide());
        const a=i===step+2?.42+(flight?.u||0)*.58:i===step&&flight?1-flight.u:1;
        g.globalAlpha=a;
        const r=i===step?24:next?26:20;
        ball(q.x-p.scroll,q.y+r,r,gold,next&&(!flight||flight.s===s),i===step);
        g.globalAlpha=1;
      }
    }
    for(const z of trail){g.globalAlpha=sat(z.life*2.5);sparkle(z.x,z.y,2,'#ffe196')}
    for(const z of spray){g.globalAlpha=sat(z.life*3);sparkle(z.x,z.y,z.life>.35?2:1,z.gold?'#ffdc80':'#bafdf6')}
    g.globalAlpha=1;
    const d=sat((step+(flight?.u||0)-(N-4))/4);
    // On the last landing, the two bubbles draw level and drift to a stop.
    const rest=ease(sat(end/.76));
    const bx=(493-d*240+sin(t*2.2)*13)*(1-rest)+(p.x+62)*rest;
    const by=(136+d*57+sin(t*2)*10)*(1-rest)+p.y*rest;
    ball(bx,by+16,16,false,false,true);
    api.bag(bx,by,{scale:1,dir:-1,motion:1-rest,phase:t*9});
    api.hero(p.x,p.y,{scale:.82,dir:1,motion:flight?.9:.03*(1-rest),phase:flight?1.3+flight.u*2.9:t*2,run:flight?.65:0});
    g.restore();
  }
  api.progress(step/N);prompt();
  return {tick,draw,down,up(){},key,save(){return {step,side,stars,t}}};
};

;
// The world advances in design pixels. A missed obstacle waits at arm's
// length, preserving all notes and momentum already earned in that room.
window.makeChase=function(api,id){
 const {sin,cos,abs,PI,round,max,min}=Math, art=window.chaseArt;
 const jump=id==='dream',tea=id==='garden',letter=id==='post',rain=id==='pier',flip=id==='clock';
 const floor=255,ceiling=67,X=133,old=api.saved||{};
 const speeds={dream:121,garden:110,post:119,clock:115,pier:132};
 const paths={
  dream:[82,405,689,923,1313],
  garden:[246,501,819,1190],
  post:[215,538,856,1105,1427],
  clock:[232,518,841,1050],
  pier:[216,451,688,836,1188,1336]
 };
 const gates=paths[id],length=gates[gates.length-1]+165,speed=speeds[id];
 const high=i=>(tea||flip||letter)&&i%2===0;
 const tap=touch?'轻点':'按空格',hold=touch?'按住屏幕':'按住空格';
 const welcome=jump?'箱子长脚了！　'+tap+'跳过行李，追上它':
  tea?tap+'变小，钻过茶杯底下的空隙':
  flip?tap+'翻转重力，躲过齿轮':letter?hold+'起飞，松开下降':tap+'出发，等音符落进伞里';
 const how=jump?tap+'起跳　·　空中再按一次可以跳得更高':
  tea?'遇到悬空的杯子就变小，落地的就变大':
  flip?tap+'翻到另一面，跟着音符跑':letter?hold+'上升，松开下降　·　穿过信封间的空隙':'音符靠近红伞时，'+tap+'合拍';
 let s={p:0,i:0,age:0,run:false,blocked:false,y:0,v:0,jumps:0,on:false,size:1,roll:0,beat:0,
  notes:0,chain:0,seen:[],boost:0,flash:0,wait:0,tilt:0,phase:0,...old};
 // Resume earlier long runs without waiting at a gate beyond the new exit.
 if(s.i>=gates.length){s.blocked=false;s.p=min(s.p,length)}
 const save=()=>({...s,seen:[...s.seen]});
 let holding=false,particles=[],act=0,early=0;
 const coins=[];
 for(let i=0;i<gates.length;i++){
  const u=gates[i],d=high(i);
  if(jump){
   coins.push([u-33,155],[u,126-i%3*9],[u+36,149]);
   if(i===2)coins.push([u+88,87],[u+128,89]);
  }else if(!rain){
   let h=tea?(d?233:141):flip?(d?95:225):(d?108:214);
   for(let k=-1;k<=1;k++)coins.push([u+k*41,h+6*sin(i+k)]);
  }
 }
 const updateScore=()=>api.score('♪ '+s.notes+(s.chain>=4?'　连击 '+s.chain:''));
 const guide=()=>jump?tap+'跳过行李':tea?(high(s.i)?tap+'变小，从杯底钻过去':tap+'变大，把茶杯踢开'):
 flip?tap+'翻转重力，绕开齿轮':letter?(high(s.i)?hold+'，从信封上方飞过去':'松开，从信封下方滑过去'):tap+'敲响伞面';
 api.hint(s.blocked?guide():s.run?how:welcome);api.progress(s.p/length);updateScore();
 function burst(u,v,col='#ffdc86',n=11){
  for(let i=0;i<n;i++)particles.push({x:u,y:v,a:cos(PI*2*i/n)*(30+i*5),b:sin(PI*2*i/n)*(45+i*6)-50,life:.48,col})
 }
 function collect(u,v,bonus=false){
  s.notes++;s.chain++;api.note((s.chain-1)%4);burst(u,v,bonus?'#ffefa6':'#ffd480',bonus?18:8);
  if(s.chain%6===0){s.boost=1.16;api.cue('bell')}
  updateScore()
 }
 function clear(){
  const at=gates[s.i];s.blocked=false;s.wait=0;
  if(rain){
   const perfect=at-s.p>2&&at-s.p<47;
   collect(X,218,perfect);if(perfect){s.notes++;updateScore();s.flash=.56}
   s.beat=.55;api.cue('glass');
  }else if(tea&&!high(s.i)){burst(X+40,230,'#b3e6f2');api.cue('knock')}
  s.i++;api.hint(how);api.checkpoint()
 }
 function down(){
  if(!s.run){
   s.run=true;api.hint(how);api.cue(letter?'plane':'tick');
   if(rain)return
  }
  if(jump){
   if(s.jumps>=2){if(s.y<18)early=.14;return}
   s.v=s.jumps?335:406;s.jumps++;burst(X-3,floor-s.y,'#b6d8d9',7);api.cue('tick')
  }else if(letter){holding=true;act=.56;api.cue('tick')}
  else if(rain){
   if(s.i<gates.length&&gates[s.i]-s.p<73)clear();
   else {early=.18;s.beat=.19;api.cue('tick')}
  }else{
   s.on=!s.on;api.cue(tea?'sip':'tick');burst(X,floor-52-s.roll*86,tea?'#ffdeb0':'#93dce0')
  }
 }
 function check(d){
  if(jump)return s.y>34;
  if(tea)return high(s.i)?s.size<.6:s.size>1.08;
  if(flip)return high(s.i)?s.roll>.64:s.roll<.36;
  if(letter)return high(s.i)?s.y>61:s.y<51;
  return early>0&&d<49
 }
 function tick(dt){
  s.age+=dt;early=max(0,early-dt);act=max(0,act-dt);
  for(const p of particles){p.life-=dt;p.x+=dt*p.a;p.y+=dt*p.b;p.b+=215*dt}
  particles=particles.filter(q=>q.life>0);
  s.beat=max(0,s.beat-dt);s.flash=max(0,s.flash-dt);
  if(!s.run)return;
  if(jump){
   s.v-=904*dt;s.y+=s.v*dt;
   if(s.y>109){s.y=109;s.v=min(s.v,0)}
   if(s.y<=0){
    if(s.jumps)burst(X,floor,'#bfc994',5);
    s.y=s.v=s.jumps=0;if(early>0){early=0;down()}
   }
  }else if(tea)s.size+=((s.on?.4:1.21)-s.size)*(1-Math.exp(-dt*15));
  else if(flip)s.roll=clamp(s.roll+(s.on?1:-1)*dt*3.9,0,1);
  else if(letter){
   s.v+=((holding||act>0?176:-129)-s.v)*(1-Math.exp(-dt*10));
   s.y=clamp(s.y+s.v*dt,0,120);s.tilt=clamp(-s.v*.0012,-.19,.16)
  }
  // A successful pass lasts until the back foot (or the tail of the plane)
  // clears the object. An early release cannot clip through an envelope.
  const behind=s.p-gates[s.i-1];
  if(jump&&behind<26&&s.y<39&&s.v<0){s.y=39;s.v=0;s.jumps=0}
  if(tea&&behind<27&&high(s.i-1))s.size=min(s.size,.51);
  if(letter&&behind<48){
   if(high(s.i-1))s.y=max(65,s.y);else s.y=min(49,s.y)
  }
  const d=gates[s.i]-s.p,limit=rain?0:letter?54:tea?41:35;
  if(s.i<gates.length&&d<=limit+.01){
   if(check(d))clear();
   else if(!s.blocked){
    s.blocked=true;s.chain=0;s.wait=0;api.hint(guide());updateScore();api.cue('knock')
   }
  }
  if(s.blocked){s.wait+=dt;return}
  if(rain&&early>0&&gates[s.i]-s.p<49){early=0;clear()}
  s.boost=max(0,s.boost-dt);
  const forward=dt*speed*(s.boost>0?1.17:1);
  s.p=min(s.p+forward,s.i<gates.length?gates[s.i]-limit:length);
  s.phase+=forward*.091;
  for(let j=0;j<coins.length;j++){
   const [u,v]=coins[j],dist=u-s.p;
   if(dist>29||dist< -33||s.seen[j])continue;
   const center=jump?floor-s.y-35:tea?floor-s.size*72:flip?floor-32-124*s.roll:225-s.y;
   if(abs(center-v)<(jump?49:tea?40:37)){
    s.seen[j]=1;collect(X+dist,v)
   }else if(dist< -28){s.seen[j]=-1;s.chain=0;updateScore()}
  }
  api.progress(s.p/length);
  if(s.p>=length)api.win(s.notes)
 }
 function rail(g,u,v,invert){
  g.save();g.translate(0,v);if(invert)g.scale(1,-1);
  box(0,0,640,3,'#101827');box(0,0,640,1,'#eab67a8e');
  for(let i=0;i<13;i++){
   let a=i*58-round(u%58);box(a,2,56,3,'#171d2a');box(a+1,2,53,1,'#b5865d9c');
   box(a+3,0,2,4,'#dfbe80');box(a+4,2,1,1,'#714346');box(a+45,4,1,5,'#dab78162');
   box(a+10,6+(i%4)*2,27,1,'#adc6e633')
  }
  g.restore()
 }
 function shadow(g,u,v,r){
  g.save();g.translate(u,v);g.scale(1,.19);glow(0,0,r,'#01040de6');g.restore()
 }
 function stamp(g,u,v){
  g.save();g.translate(u,v);g.rotate(.06*sin(s.age*2+v));
  box(-24,-15,48,31,'#201222');box(-22,-13,44,27,'#dec39a');
  for(let z=-19;z<22;z+=5){box(z,-13,3,2,'#903a45');box(z,12,3,2,'#36606d')}
  poly([-21,11,0,-4,21,11],'#f6e3c1');poly([-22,-11,0,7,22,-11],'#715149');poly([-21,-11,0,4,21,-11],'#f3d9a9');
  disc(0,2,5,'#601d38');disc(0,1,4,'#b74236');box(-1,-2,2,2,'#f8b574');g.restore()
 }
 function barrier(g,i,u){
  const h=high(i);
  if(jump)art.obstacle(g,'trunk',u,floor,s.age);
  if(flip)art.obstacle(g,'gear',u,h?floor:ceiling,s.age,!h);
  if(tea){
   if(h){
    for(const k of [-17,17]){
     for(let j=1;j<12;j++){
      const a=j*16;box(u+k-1,a,3,13,'#261a24');box(u+k,a,1,14,'#e5b567');
      box(u+k-2,a+8,5,3,'#8a5d39');box(u+k-1,a+8,3,1,'#fee8a3')
     }
    }
    box(u-33,197,66,6,'#201b2c');box(u-32,197,64,2,'#ce996a');
    art.obstacle(g,'cup',u,197,s.age);box(u-30,201,60,1,'#ac7444');
   }else if(i<s.i){
    const f=(gates[i]-s.p-41)/-160;
    g.save();g.translate(u+f*222,floor-sin(min(1,f)*PI)*113);g.rotate(f*7);g.globalAlpha=clamp(1-f,0,1);
    art.obstacle(g,'cup',0,0,s.age);g.restore()
   }else art.obstacle(g,'cup',u,floor,s.age)
  }
  if(letter){
   const y=h?212:113;
   for(let j=h?208:0;j<(h?280:135);j+=7)box(u-1,j,3,5,'#252337');
   stamp(g,u,y);stamp(g,u,y+(h?29:-29));if(!h)stamp(g,u,y-58);
   box(u-23,h?192:130,46,2,'#fee0a1')
  }
 }
 function draw(g,settle=0){
  // Integrate one diminishing stride. Ground, legs and the paper plane share
  // its velocity, without advancing the level or touching the checkpoint.
  const uStop=min(1,settle/.36),pace=1-curve(uStop);
  const coast=.36*uStop*(1-uStop*uStop*(1-.5*uStop));
  const drift=speed*coast*(s.boost>0?1.17:1),phase=s.phase+drift*.091;
  const p=s.p+drift,a=s.age+settle,bob=sin(a*3),moving=s.run&&!s.blocked?pace:0;
  g.save();
  if(!rain&&!letter)rail(g,p,floor,false);
  if(flip)rail(g,p,ceiling,true);
  if(rain){
   wash(0,246,640,114,'#29778d1a','#0d2a3cd0','#071422c4');
   for(let k=0;k<110;k++){
    const yy=248+(k*7)%77,u=(k*109+8000-p*(1+(yy-250)*.016)+6*sin(a*2+k))%680;
    box(u,yy+sin(a*4+k),4+k%18,1,k%3?'#86c3dd6b':'#f0ce9aab')
   }
   for(let k=0;k<60;k++){
    const y=(a*237+31*k)%252,u=(k*147+2800-p*.5-y*.29)%678;
    for(let i=0;i<4;i++)box(u-i,y+i*3,1,3,'#c2f5ff5e')
   }
  }
  for(let i=0;i<30;i++){
   const v=(i*91%215)+65,u=round((i*223+3000-p*.63-a*7)%715);
   const w=s.boost>0?20:i%7===0?7:2;
   box(u,v+sin(a+i)*4,w,1,'#ffe79a80')
  }
  const by=227+4*sin((s.age+coast)*3)-sin((.55-s.beat)*PI/.55)*25;
  if(!rain)for(let i=0;i<gates.length;i++){
   const u=round(X+gates[i]-p);if(u< -45||u>694)continue;
   barrier(g,i,u)
  }
  if(rain){
   const near=gates[s.i]-p<73;
   if(near)glow(X,by,41,'#ffd68e99');
   for(let i=s.i;i<gates.length;i++){
    const d=gates[i]-p;if(d>640)break;
    const u=X+d,y=by-10-min(137,d*.42);
    for(let k=5;k>=1;k--)box(u+4*k,y-1.8*k,2,2,'#ffebad97');
    art.note(g,u,y,a,d<73)
   }
   if(s.flash>0){
    g.save();g.globalAlpha=min(1,s.flash*4);
    txt('♪ +2',X+43,by-59+s.flash*40,17,'#ffe5ad');g.restore()
   }
  }else for(let j=0;j<coins.length;j++){
   if(s.seen[j])continue;
   const [u,v]=coins[j],l=X+u-p;if(l< -24||l>664)continue;
   art.note(g,l,v+1.5*sin(j+a*3),a,l<207)
  }
  if(s.blocked&&s.wait>.2){
   const u=X+gates[s.i]-p,up=!tea&&!flip&&!letter||!high(s.i)&&tea||high(s.i)&&!tea;
   const y=(rain?147:up?109:212)+sin(a*7)*4;
   g.save();g.translate(u+(rain?58:0),y);if(!up||rain)g.scale(1,-1);
   glow(0,0,19,'#ef8724a6');
   for(let k=0;k<2;k++){
    const b=k*10;poly([-9,b+6,0,b-2,9,b+6,9,b+11,0,b+4,-9,b+11],'#111627');poly([-7,b+6,0,b,7,b+6,7,b+9,0,b+3,-7,b+9],'#ffe8ab')
   }
   g.restore()
  }
  // The suitcase runs ahead, glances back at a stop and hops over the same hurdles.
  const gap=clamp((length-s.p)/370,0,1),wind=letter||rain;
  const close=min(1,settle/.46);
  const u=round(X+88+gap*(112+86*curve(a/.98)+11*sin(a*2.1))-(wind?10:24)*close*(2-close));
  const planeY=246-clamp(s.y+s.v*coast,0,120)+sin((s.age+coast)*3)*3;
  const roll=curve(clamp(s.roll+(s.on?1:-1)*settle*3.9,0,1));
  let height=0;
  for(const pos of gates)height=max(height,55*max(0,1-((pos-p-u+X)/68)**2));
  let shoe=wind?(rain?156:131)+sin(a*3)*25:floor-height;
  if(tea||flip)shoe=181+sin(a*3)*25;
  if(wind||tea||flip){
   // The winged case drops alongside its rider as the last obstacle recedes.
   const rest=letter?planeY-14:rain?by-12:flip?232-roll*109:232;
   shoe+=(rest-shoe)*curve((settle+max(0,.28-(length-s.p)/speed))/.74)
  }
  if(!wind)shadow(g,u,floor,29);
  api.bag(u,shoe,{dir:s.blocked||!s.run?-1:1,motion:a<.9?1:moving,phase:(s.age+coast)*18,wings:wind||tea||flip,t:s.age+coast});
  if(letter){
   const tilt=s.tilt*pace;
   shadow(g,X,264,42);
   api.hero(X,planeY,{scale:.65,tilt:tilt*.6,motion:.25*pace,phase:1});art.plane(g,X,planeY,s.age+coast,tilt)
  }else if(rain){
   api.hero(X-11,by,{scale:.71,motion:.14*pace,phase:s.age+coast});art.boat(g,X,by,a)
  }else{
   // A late jump must land even when the last note was taken in midair.
   const gravity=max(452,(s.y+s.v*.45)/(.45*.45));
   const lift=jump?clamp(s.y+s.v*settle-gravity*settle*settle,0,109):0;
   const size=1+(s.size-1)*pace;
   shadow(g,X,floor,33);
   if(flip){
    g.save();g.translate(X,round(205-89*roll));g.rotate(-PI*roll);api.hero(0,50,{dir:roll>.5?-1:1,phase,motion:moving,run:.58*pace});g.restore()
   }else api.hero(X,floor-lift,{scale:size,motion:moving,phase,run:.62*pace,jump:curve(lift/45)});
   if(moving&&!lift&&!roll)for(let i=1;i<7;i++){
    const z=(phase*.079+i/6)%1;box(X-15-z*47,floor-1-Math.sin(z*PI)*(i+3),2,1,'#eab97aa6')
   }
  }
  for(const b of particles){g.globalAlpha=min(1,b.life*4)*pace;box(b.x,b.y,2,2,b.col);if(b.life>.39)box(b.x+1,b.y-1,1,4,'#fff8dc')}
  g.restore()
 }
 return {tick,draw,save,down,up(){holding=false},key(k){if(['Space','ArrowUp','KeyW'].includes(k))down()}}
};

;
// Draw three different stops once. Store their order with the chapter, including return visits.
const wonderPlay=(()=>{
 const descriptions={dream:'跳过行李，追箱子',garden:'变小钻过杯底',post:'驾驶纸飞机',moon:'跳上月牙泡泡',clock:'倒转重力',pier:'撑伞逐浪',sea:'听回声，点亮灯',manor:'第四章 · 假贵族'};
 const tasks={dream:'追上你的行李箱',garden:'穿过下午茶',post:'别被寄回原处',moon:'追着月亮跳',clock:'去天花板上跑',pier:'乘伞穿过雨幕',sea:'让箱子认出你'};
 let name='',stage=null,done=false,progress=0,age=0,auto=false,ending=0,message='',last='',tally='',best=0,passage=null,passageArt=null;
 const passageTitles=['雨窗候厅','镜面长廊','晨光前庭'];
 function preparePassage(n){n=Math.max(1,Math.min(3,n));if(passageArt?.n===n)return;const image=new Image();passageArt={n,image};image.src='passage-'+n+'.png'}
 function passageNumber(){return Math.max(1,Math.min(3,count()))}
 const entryThoughts={dream:['这地方……怎么到处都是行李？','箱子？你还真长腿了。等我一下！'],garden:['是我变小了吗？连茶杯都比我高。','先钻出去吧，不能真留在这儿。'],post:['我怎么坐到纸飞机上来了？','喂，你倒是告诉我往哪儿飞啊！'],moon:['月亮怎么变成了一个一个的？','只好踩过去了。千万别摔下去。'],clock:['不对，脚底下怎么是天花板？','我得找个出口。这地方什么都是反的。'],pier:['等等，伞在脚底下？那我拿什么挡雨？','不能一直这么漂下去，得找岸。'],sea:['海怎么跑到天上去了？','那边亮的是什么……箱子，你带我出去吧。']};
 const passageThoughts=[['……又是一间候车室。窗外怎么没有车？','那边还有扇门，走过去看看。'],['这镜子里……连我自己的影子都没有。','不能在这里干等，我一定要出去。'],['好像有光了。是出口吗？','不管门后是什么，我得走过去。']];
 const reactions={
  dream:'你有腿，刚才怎么不自己走？',
  garden:'是我变小了，还是茶杯变大了？',
  post:'……这玩意儿谁在开？',
  clock:'……我怎么跑钟里来了？',
  moon:'谁把月亮晾起来了？',
  pier:'伞在脚底下，那我拿什么挡雨？',
  sea:'等会儿……海怎么跑天上去了？'
 };
 // A short aside as the station appears. The real controls are live immediately.
 let reacting=false;
 const route=()=>flags.route||[];
 const count=()=>route().filter(id=>flags['wonder_'+id]).length;
 function plan(current){
  const pool=lookingGlass.pool;
  if(Array.isArray(flags.route)&&flags.route.length===3&&new Set(flags.route).size===3&&
     flags.route.every(id=>pool.includes(id))&&(!current||flags.route.includes(current)))return flags.route;
  // Carry over stamps and the active stop from the older seven-stop map.
  const known=Object.keys(flags.trips||{}).filter(id=>pool.includes(id));
  const chosen=known.filter(id=>flags['wonder_'+id]&&id!==current).slice(0,current?2:3);
  if(current&&pool.includes(current))chosen.push(current);
  for(const id of known)if(!chosen.includes(id)&&chosen.length<3)chosen.push(id);
  const rest=pool.filter(id=>!chosen.includes(id));
  while(chosen.length<3)chosen.push(rest.splice(Math.floor(Math.random()*rest.length),1)[0]);
  flags.route=chosen;
  return chosen
 }
 function next(){
  const ids=route(),i=ids.indexOf(name);
  return ids.slice(i+1).find(id=>!flags['wonder_'+id])||ids.find(id=>!flags['wonder_'+id])||'manor'
 }
 function hero(u,v,{scale=1,dir=1,motion=0,phase=0,run=0,tilt=0,invert=false,jump=0}={}){
  c.save();c.translate(Math.round(u),Math.round(v));if(tilt)c.rotate(tilt);
  c.scale(scale,invert?-scale:scale);c.translate(0,-270);
  person(0,0,phase,dir,1.075,motion,run,false,jump);c.restore()
 }
 function bag(u,v,o={}){
  chaseArt.bag(c,u,v,{t:age,...o});
  if(done&&next()==='manor'){
   c.save();c.globalAlpha*=curve((ending-.18)/.27);
   lookingGlass.newspaper(c,u+2,v-32,.69,-.16,.2);c.restore()
  }
 }
 function hint(v){message=v;if(name&&!done)caption(v)}
 function caption(v){const el=$('wonderCaption');if(el.textContent!==v)el.textContent=v;el.hidden=!v}
 function label(v){if(v!==last||$('task').textContent!==v){last=v;$('task').textContent=v}}
 function score(v){tally=v;if(!done)label(reacting?reactions[name]:tasks[name]+(v?'　'+v:''))}
 function reset(){
  name='';stage=null;passage=null;passageArt=null;age=progress=ending=0;auto=false;message=tally=last='';done=false;best=0;
  $('wayOut').hidden=true;caption('')
 }
 function api(saved){
  return {hero,bag,hint,score,saved,win,progress:v=>{progress=clamp(v,0,1)},note:i=>audio.cue('key'+(i%4)),cue:s=>audio.cue(s),checkpoint:()=>{if(stage&&!done)save()}}
 }
 function enter(id,data,again=false){
  plan(id);name=id;age=0;ending=0;message=tally=last='';stage=null;passage=null;progress=0;auto=false;
  const d=data||flags.trips?.[id];best=flags['best_'+name]||0;
  reacting=false;
  done=!again&&(d?!!d.done:!!flags['wonder_'+id]);preparePassage(done?passageNumber():Math.min(3,count()+1));
  if(done){progress=1;auto=!!data?.auto&&!data?.passage;ending=auto?0:1;if(!auto){startPassage(d?.passage);return}}
  else{
   const start=id==='sea'?window.makeEcho:id==='moon'?window.makeMoon:window.makeChase;
   stage=start(api(again?null:d?.state),id);
   if(!again&&!flags['wonder_intro_'+id]){say(entryThoughts[id].map(v=>['me',v]),()=>{flags['wonder_intro_'+id]=true;ui();save()});return}
  }
  hud()
 }
 function snapshot(){
  if(!name)return null;
  const data={done,progress,state:done?{}:stage?.save(),...(passage?{passage:{x:passage.x,dir:passage.dir}}:{})};
  flags.trips={...flags.trips,[name]:data};
  return {...data,auto}
 }
 function win(value=0){
  if(done)return;
  best=Math.max(best,value||stage?.save()?.stars||0);
  if(best)flags['best_'+name]=best;
  flags['wonder_'+name]=true;done=true;auto=true;ending=0;progress=1;preparePassage(passageNumber());
  lookingGlass.prepare(next());
  audio.cue('stamp');ui();save()
 }
 function hud(){
  if(!name||chapterNow!==3)return;
  $('wayOut').hidden=!done||auto||!!passage;
  if(passage){label(passageTitles[passageNumber()-1]+'　·　'+count()+' / 3');caption(mode==='play'?'点地面行走，走进右侧亮门':'');return}
  if(!done){score(tally);caption(message);return}
  const dest=next(),lastStop=dest==='manor';
  if(auto){
   label('已盖章　'+count()+' / 3');
   caption(lastStop?'箱子上多了张行李签，「交给伯爵」。':'下一站　·　'+lookingGlass.title[dest]);
   return
  }
  label('已盖章'+(best?'　最佳 '+best+(name==='moon'?' 枚月牙':' 个音符'):''));
  caption(touch?'点亮着的门继续':'空格继续　·　R 重玩本站');
  const button=$('path0');
  button.style.left='66.875%';button.classList.add('picked');
  $('name0').textContent=lastStop?'伯爵庄园':lookingGlass.title[dest];
  $('move0').textContent=descriptions[dest]
 }
 function connect(){
  $('path0').onclick=leave;
  $('tryAgain').onclick=replay
 }
 function replay(){
  if(!done||auto||mode!=='play'||paused)return;
  audio.cue('menu');enter(name,null,true);ui();save()
 }
 function startPassage(data){
  if(passage)return;auto=false;stage=null;ending=1;reacting=false;preparePassage(passageNumber());lookingGlass.prepare(next());
  passage={x:clamp(Number(data?.x)||137,35,520),dir:data?.dir===-1?-1:1,to:null,phase:0,motion:0};
  if(!flags['wonder_passage_'+name]){const lines=passageThoughts[Math.max(0,Math.min(2,count()-1))];say(lines.map(v=>['me',v]),()=>{flags['wonder_passage_'+name]=true;ui();save()})}else{ui();save()}
 }
 function leave(){
  if(!done||mode!=='play'||paused)return;
  if(!passage){startPassage();return}
  if(passage.x<516){passage.to=520;return}
  const dest=next();auto=false;transition(dest,dest==='manor'?211:107)
 }
 function down(u,v){
  if(!done){stage?.down(u,v);return}
  if(passage){passage.to=u>=483&&v>=88&&v<330?520:clamp(u,35,520);return}
  if(!auto&&v>=88&&v<314&&Math.abs(428-u)<88)startPassage()
 }
 function up(){if(!done)stage?.up()}
 function key(k){
  if(!name||!['Space','Enter','KeyW','KeyS','KeyF','KeyE','KeyA','KeyD','KeyR','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Digit1','Digit2','Digit3'].includes(k))return false;
  if(done){
   if(passage){if(['KeyD','ArrowRight'].includes(k))passage.to=Math.min(520,(passage.to??passage.x)+76);else if(['KeyA','ArrowLeft'].includes(k))passage.to=Math.max(35,(passage.to??passage.x)-76);else if(['Space','Enter','KeyF','KeyE','ArrowUp'].includes(k))passage.to=520;else if(k==='KeyR')replay();return true}
   if(!auto&&k==='KeyR')replay();
   else if(!auto&&['Space','Enter','KeyF','KeyE','ArrowUp'].includes(k))leave()
  }else stage?.key(k==='KeyE'||k==='KeyF'||k==='Enter'?'Space':k);
  return true
 }
 function tick(dt){
  age+=dt;
  if(reacting&&age>=2.7){reacting=false;if(!done)score(tally)}
  if(done){
   ending+=dt;
   if(auto&&ending>=(next()==='manor'?.86:.48)){startPassage();return}
   if(passage){if(passage.to!==null){const d=passage.to-passage.x,step=Math.min(Math.abs(d),96*dt);passage.dir=d<0?-1:1;passage.x+=Math.sign(d)*step;passage.phase+=step*Math.PI/20;passage.motion=1;if(Math.abs(d)<=step+.01){passage.x=passage.to;passage.to=null;passage.motion=0;if(passage.x>=516)leave()}}else passage.motion=0;return}
  }else stage?.tick(dt);
  audio.nearDoor?.(name==='sea'?0:clamp((progress-.86)*4,0,.6))
 }
 function shadow(u,v,r){
  c.save();c.translate(u,v);c.scale(1,.18);glow(0,0,r,'#010411f4');c.restore()
 }
 function paintPassage(g){const n=passageNumber(),dest=next(),x=passage.x;preparePassage(n);const img=passageArt?.image;if(img?.complete&&img.naturalWidth>0){g.save();g.imageSmoothingEnabled=false;g.drawImage(img,0,0,640,360);g.restore()}else{wash(0,0,640,360,'#071323','#152433','#081018');box(0,264,640,96,'#10191e')}
  g.save();g.translate(0,15);g.globalAlpha=.96;lookingGlass.entrance(g,{x:548,to:dest,right:true},age);g.restore();
  // Three unique generated rooms with consistent walk-line and portal placement.
  box(200,43,220,38,'#0c1723d0');surround(200,43,220,38,'#a18a62',1);txt(passageTitles[n-1]+'   ·   '+n+' / 3',310,61,14,'#eed6a4');for(let i=0;i<3;i++){box(283+i*21,70,12,3,i<n?'#e1c38a':'#56656b')}
  glow(548,208,40,dest==='manor'?'#eeb36038':'#88cec42e');shadow(x,270,27);hero(x,270,{scale:.95,dir:passage.dir,motion:passage.motion,phase:passage.phase});shadow(Math.min(510,x+40),270,22);bag(Math.min(510,x+40),270,{dir:passage.dir,motion:passage.motion,phase:passage.phase});vignette()
 }
 function paint(g){
  if(!name)return;
  if(passage){paintPassage(g);return}
  const sky=name==='sea'?0:Math.round(progress*512);
  lookingGlass.landscape(g,name,sky,age);
  if(!done){
   stage?.draw(g);
   if(name!=='sea') {
    const p=368+Math.round(98*progress);
    box(367,28,100,3,'#030e18a6');box(368,29,98,1,'#d7dbbb77');box(368,29,p-368,1,'#ffce8a');
    for(let i=0;i<=4;i++)box(367+24.5*i,28,3,3,p>=368+i*24.5?'#ffdea0':'#75939d');
    glow(p,29,11,'#ffb75a9a');poly([p,24,p+5,29,p,34,p-5,29],'#fff1b7')
   }
   return
  }
  // Leave the camera and the actors on their last marks. The outgoing frame
  // still renders during the fade, after leave() has cleared the auto flag.
  if(stage)stage.draw(g,ending);
  else{
   // A saved stamp has no live stage or vehicle to settle.
   shadow(133,254,34);hero(133,253);
   shadow(192,254,29);bag(192,253,{dir:-1,motion:0})
  }
  const door={x:428,to:next(),right:true},warm=door.to==='manor';
  const open=curve((ending-.07)/.37),lit=curve((ending-.19)/.38);
  g.save();g.globalAlpha*=open;
  lookingGlass.entrance(g,door,age);
  g.globalAlpha*=lit;
  glow(door.x,202,88,warm?'#ffac614d':'#a1ecdf47');
  g.save();g.translate(door.x,254);g.scale(1,.19);
  glow(0,0,96,warm?'#ffb56689':'#9befdf78');g.restore();
  lookingGlass.newspaper(g,door.x-39,191+7*Math.sin(age*2),1,.18+.18*Math.sin(age*2.4),Math.cos(age*2.9));
  g.restore()
 }
 return {plan,connect,enter,snapshot,reset,count,key,down,up,tick,paint,hud}
})();

;
window.wonderTicket=(()=>{
 'use strict';
 const el=id=>document.getElementById(id);
 let resetFocus=null;
 function sky(ids,xy,flags,current){
  const g=maskContext(el('ticketSky').getContext('2d'));
  g.save();g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,560,228);
  // Fixed star positions make a place easy to recognise when revisiting.
  for(let i=0;i<204;i++){
   const x=14+(i*97+i*i*7)%532,y=10+(i*33+i*i*11)%205;
   g.fillStyle=i%3?'#aec9c65e':'#fce6a955';g.fillRect(x,y,1,1);
   if(i%16===0){g.fillRect(x-2,y,5,1);g.fillRect(x,y-2,1,5)}
  }
  for(let i=1;i<ids.length;i++){
   const a=ids[i-1],b=ids[i];
   const [x,y]=xy[a],[u,v]=xy[b],seen=flags['been_'+a]&&flags['been_'+b];
   const direct=a===current||b===current;
   g.strokeStyle=direct?'#eac584be':seen?'#96c2af9e':'#8db9b062';
   g.lineWidth=direct?1.2:.9;g.setLineDash(seen?[]:[2.5,3]);
   g.beginPath();g.moveTo(x,y);
   g.lineTo(u,v);
   g.stroke()
  }
  g.setLineDash([]);
  for(const id of ids){
   const [x,y]=xy[id],here=current===id;
   const glow=g.createRadialGradient(x,y,4,x,y,39);
   glow.addColorStop(0,here?'#ac793a':'#0b2125');glow.addColorStop(.53,here?'#69522f':'#132d30');glow.addColorStop(1,'#0a1d2100');
   g.fillStyle=glow;g.fillRect(x-40,y-40,80,80);
   if(here){
    g.strokeStyle='#f2cc87c4';g.lineWidth=.9;
    g.beginPath();g.arc(x,y,27,.68,Math.PI*2-.68);g.stroke();
    g.fillStyle='#ffdf93';g.fillRect(x-2,y-29,4,4);
   }
  }
  g.restore()
 }
 function open(ids,rooms,flags,room,onClose,onVisit){
  const xy=Object.fromEntries(ids.map((id,i)=>[id,[102+i*178,i===1?72:138]]));
  const root=el('ticket'),exit=el('ticketExit'),stops=el('ticketStops');
  resetFocus=document.activeElement;
  root.hidden=false;stops.replaceChildren();exit.onclick=onClose;
  root.onclick=e=>{if(e.target===root)onClose()};
  let count=0;
  const buttons=[exit];
  sky(ids,xy,flags,room);
  for(const id of ids){
   const [x,y]=xy[id],here=room===id,stamped=flags['wonder_'+id]===true,seen=here||stamped||flags['been_'+id];
   const enabled=seen&&!here;
   if(stamped)count++;
   const b=document.createElement('button');b.type='button';
   b.className='ticketStop'+(here?' here':'')+(stamped?' stamped':'')+(seen?'':' unknown');
   b.style.left=(100*x/560)+'%';b.style.top=(100*y/228)+'%';
   b.disabled=!enabled;
   const name=rooms[id];
   b.setAttribute('aria-label',(here?'所在地点，':enabled?'返回':'')+name+(stamped?'，已盖章':''));
   if(here)b.setAttribute('aria-current','location');
   if(enabled){b.onclick=()=>onVisit(id);buttons.push(b)}
   const icon=document.createElement('canvas');icon.width=46;icon.height=50;
   icon.setAttribute('aria-hidden','true');
   const draw=()=>{
    const art=window.lookingGlass?.sprite?.(id);
    if(!art)return false;
    const g=maskContext(icon.getContext('2d')),w=Math.round(art.width*50/art.height);
    g.imageSmoothingQuality='high';g.drawImage(art,Math.round((46-w)*.5),0,w,50);return true
   };
   if(!draw()&&typeof setTimeout==='function')setTimeout(()=>{if(!root.hidden&&stops.contains(b))draw()},450);
   const label=document.createElement('span');label.textContent=name;b.append(icon,label);
   if(stamped){const seal=document.createElement('i');seal.setAttribute('aria-hidden','true');b.append(seal)}
   if(here){const tab=document.createElement('b');tab.textContent='此处';b.append(tab)}
   stops.append(b)
  }
  el('ticketCount').textContent='印章　'+count+' / '+ids.length;
  root.onkeydown=e=>{
   if(e.key==='Tab'){
    const k=buttons.indexOf(document.activeElement);
    e.preventDefault();buttons[(k+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus({preventScroll:true})
   }
  };
  exit.focus({preventScroll:true})
 }
 function close(){
  const root=el('ticket');root.hidden=true;root.onkeydown=null;root.onclick=null;
  el('ticketExit').onclick=null;el('ticketStops').replaceChildren();
  resetFocus?.focus?.({preventScroll:true});resetFocus=null
 }
 return {open,close}
})();

;
// The seven scenes share a door atlas. Only the active scene owns a full-size canvas.
window.lookingGlass=(()=>{
 'use strict';
 const W=1152,H=360,base=253,PI=Math.PI,tau=2*PI;
 const {sin,cos,floor,round}=Math;
 const title={dream:'倒悬车站',garden:'蘑菇茶园',clock:'钟楼',sea:'空中海',post:'流星邮局',moon:'月亮洗衣房',pier:'雨伞码头',manor:'庄园'};
 const pool=['dream','garden','post','clock','moon','pier','sea'];
 const doors=Object.fromEntries(pool.map(id=>[id,true]));
 const plates={},scenery={},frames={};
 const sourceY={dream:544,garden:514,clock:531,sea:519,post:533,moon:514,pier:535};
 const rects={
  dream:[22,211,76,139],garden:[224,431,84,141],clock:[443,644,82,138],
  sea:[662,857,82,140],manor:[875,1080,94,151]
 };
 function surface(w,h,paint){
  const b=document.createElement('canvas');b.width=w;b.height=h;
  const g=maskContext(b.getContext('2d'));g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  paint(g);return b
 }
 function prepare(name){
  if(!doors[name]&&name!=='doors')return;
  if(plates[name]||scenery[name])return;
  const src=plates[name]=new Image();
  src.src='glass-'+name+(name==='doors'?'.png':'.jpeg')
 }
 function retain(active){
  for(const id of pool){
   if(id===active)continue;
   if(scenery[id]){scenery[id].width=scenery[id].height=0;delete scenery[id]}
   delete plates[id]
  }
  if(doors[active]){prepare('doors');prepare(active)}
  else{
   delete plates.doors;
   for(const key of Object.keys(frames))delete frames[key]
  }
 }
 function ready(img){return !!img&&img.complete&&img.naturalWidth>0}
 function architecture(name){
  if(scenery[name])return scenery[name];
  prepare(name);const img=plates[name];if(!ready(img))return null;
  const pane=surface(W,H,g=>{
   // Align the distant edge of the floor, keeping the whole pane walkable.
   const top=sourceY[name],a=img.naturalWidth,b=img.naturalHeight;
   g.drawImage(img,0,0,a,top,0,0,W,240);
   g.drawImage(img,0,top,a,b-top,0,240,W,120);
   const grad=g.createLinearGradient(0,0,0,H);
   for(const [k,v] of [[0,'#02081633'],[.21,'#040c1104'],[.60,'#06131c24'],[.70,'#0c171f35'],[1,'#030a12a9']])grad.addColorStop(k,v);
   g.fillStyle=grad;g.fillRect(0,0,W,H)
  });
  delete plates[name];
  return scenery[name]=pane
 }
 function sprite(name){
  if(frames[name])return frames[name];
  prepare('doors');const img=plates.doors;if(!ready(img))return null;
  if(!rects[name])return frames[name]=wonderPorts.sprite(name,sprite);
  const [a,b,w,h]=rects[name];
  return frames[name]=surface(w,h,g=>g.drawImage(img,a,0,b-a,345,0,0,w,h))
 }
 const P=Array.from({length:300},(_,i)=>{const v=sin(415*i+37)*13523;return v-floor(v)});
 const dot=(g,x,y,c,w=1,h=1)=>{g.fillStyle=c;g.fillRect(round(x),round(y),w,h)};
 const halo=(g,x,y,r,c)=>{
  const v=g.createRadialGradient(x,y,0,x,y,r);
  v.addColorStop(0,c);v.addColorStop(1,'transparent');
  g.fillStyle=v;g.fillRect(x-r,y-r,2*r,2*r)
 };
 function shine(g,x,y,r,color,f){
  if(f<.01)return;
  g.save();g.globalAlpha*=Math.min(1,f);halo(g,x,y,r,color);g.restore()
 }
 function glint(g,x,y,z,col){
  if(z<.1)return;
  g.save();g.globalAlpha*=z;const d=z>.83?2:0;
  dot(g,x-d,y,col,d*2+1);dot(g,x,y-d,col,1,d*2+1);g.restore()
 }
 function station(g,cam,t){
  // Raindrops gather on the sleepers and fall towards the sky.
  for(let i=0;i<111;i++){
   const x=P[i]*W;if(x<cam-20||x>cam+660)continue;
   const k=(P[150+i]+t*(.28+.42*P[11+i]))%1;
   const y=250-218*k;
   dot(g,x+k*11,y,i%4?'#c5eff032':'#eaf8f86a',1,1+i%4);
   if(k<.08)dot(g,x-k*45,250+P[i+83]*66,'#c2e8f451',1+floor(k*85))
  }
  for(const x of [94,996,1042,136]){
   const y=x===94||x===1042?72:173;
   shine(g,x,y,34,'#ffb05c',.22+.042*sin(t*2.3+x)+.015*cos(t*15))
  }
  for(let j=0;j<25;j++){
   const s=(t*.26+P[j])%1,dx=219+s*110;
   const y=156+sin(PI*s)*22+6*sin(s*8+j);
   dot(g,dx,y,'#cae2e951',1+j%2,1)
  }
  // Travelling reflections across the inverted carriage windows.
  const p=(t*.16)%1;
  for(let j=0;j<12;j++){
   const x=448+17.6*j+(j>=6?90:0);
   shine(g,x,81,12,'#ffd99b',.18*Math.max(0,1-8*Math.abs(p-j/12)))
  }
 }
 function tea(g,cam,t){
  for(const [x,y] of [[206,115],[309,69],[390,31],[471,55],[557,88],[952,95]]){
   shine(g,x,y,29,'#ffbd6c',.2+.078*sin(t*1.72+x))
  }
  for(let j=0;j<62;j++){
   const x=11+P[j]*1130+13*cos(j+t*.63),y=67+P[j+46]*173+9*sin(t*.88+j);
   if(x<cam-8||x>cam+648)continue;
   const z=(.5+.5*sin(2.52*j+t*(1.7+P[j])))**3;
   if(z>.26){shine(g,x,y,6,'#edff73',z*.51);glint(g,x,y,z,'#fff5b9')}
  }
  for(let i=0;i<7;i++){
   const k=(i/7+1.21*t)%1;
   dot(g,352+16*(1-k)**2,110+k*39,'#ffde89ac',1,2)
  }
  for(let j=0;j<3;j++){
   for(let i=0;i<13;i++){
    const v=(i/13+t*.57)%1;g.save();g.globalAlpha*=sin(v*PI)*.24;
    dot(g,343+7*j+4*sin(10*v+t+j),145-31*v,'#d8f9fb',2,2);g.restore()
   }
  }
 }
 function timepiece(g,cam,t){
  // The pendulum drives a backwards escapement.
  if(cam<334){
   const s=t*1.5,step=floor(s)+Math.min(1,(s-floor(s))*6)**.7;
   g.save();g.translate(217.8,119.8);g.scale(1,.86);
   for(const [angle,r,w,color] of [[1.00-t*.021,49,5,'#152b34'],[4.70-t*.135,72,3.7,'#132432'],[-2-step*tau/60,78,1.35,'#993830']]){
    g.save();g.rotate(angle);g.fillStyle=color;
    g.beginPath();g.moveTo(-w*.5,13);g.lineTo(-w,-r*.69);g.lineTo(0,-r);g.lineTo(w,-r*.69);g.lineTo(w*.5,13);g.fill();
    if(w>2){
     g.fillStyle='#b89869';g.fillRect(-1,-r*.82,1,r*.7);
     g.beginPath();g.arc(0,-r*.62,2.7,0,tau);g.fill()
    }
    g.restore()
   }
   for(const [r,k] of [[8,'#121b1f'],[6,'#996d41'],[4,'#cba66a'],[2,'#39464a']]){
    g.fillStyle=k;g.beginPath();g.arc(0,0,r,0,tau);g.fill()
   }
   g.restore()
  }
  const bx=809,by=135;
  for(let j=0;j<12;j++){
   const phase=j/12+t*(.14+.03*P[j]),u=phase-floor(phase);
   const a=bx-u*(33+P[j]*50)+3*sin(13*u+j),b=by-119*u**1.21;
   const r=1+u*(1.5+P[j]*3.8);
   g.save();g.globalAlpha*=sin(PI*u)*.64;g.strokeStyle='#bfe8f5';g.lineWidth=.65;
   g.beginPath();g.arc(a,b,r,0,tau);g.stroke();dot(g,a-1,b-r*.58,'#ffffff');g.restore()
  }
  for(const x of [35,565,1095])shine(g,x,79,35,'#ffad5f',.16+.06*cos(2*t+x))
 }
 function ocean(g,cam,t){
  // Silver water from the flank and fin of the flying whale.
  if(cam<430)for(let j=0;j<39;j++){
   const u=(P[j+97]+t*(.33+.39*P[j]))%1;
   const x=[190,211,243,259,299,374,403][j%7]+P[j]*13;
   const y=(x>242&&x<300?122:90)+u*(23+P[j]*59);
   dot(g,x,y,'#b7ebfe66',1,1+floor(P[j]*4));
  }
  for(let j=0;j<112;j++){
   const u=(t*.42+P[j+152])%1, x=P[j]*W+u*8,y=194+P[j+21]*37;
   if(x<cam-10||x>cam+650)continue;
   g.save();g.globalAlpha*=(sin(u*PI)**4)*.54;
   dot(g,x,y,'#daf9ff',1+floor(u*6));g.restore()
  }
  for(let j=0;j<68;j++){
   const x=21+P[j]*1110,y=P[j+52]*80;
   glint(g,x,y,Math.max(0,cos(t*(.53+P[j])+j*13))**17,'#dbf5ff')
  }
  const a=.5+.5*cos(t*1.29);
  g.save();g.translate(952,44);g.rotate(-.14+.054*sin(t*1.29));g.globalAlpha*=.35+.57*a;
  const light=g.createLinearGradient(0,0,-221,0);light.addColorStop(0,'#ffdf9382');light.addColorStop(1,'#ffdd9900');
  g.fillStyle=light;g.beginPath();g.moveTo(-8,-3);g.lineTo(-231,-42);g.lineTo(-231,23);g.lineTo(-8,4);g.fill();g.restore();
  shine(g,952,44,49,'#ffcb7d',.38+.45*a);
 }
 const effects={dream:station,garden:tea,clock:timepiece,sea:ocean};
 function entrance(g,d,t){
  const panel=sprite(d.to);if(!panel)return;
  const x=d.x,w=panel.width,h=panel.height,y=base-h,l=x-w/2;
  const warm=d.to==='manor',active=d.right,k=.5+.5*sin(t*2+x);
  g.save();g.translate(x,base+1);g.scale(1,.105);halo(g,0,0,w*.85,'#050711e6');g.restore();
  g.save();g.beginPath();g.rect(l,base,w,55);g.maskedPath();
  g.translate(x,base+1);g.scale(1,-.43);g.globalAlpha*=.14;
  g.drawImage(panel,-w/2,-h);g.restore();
  if(active)shine(g,x,base-36,91,warm?'#ef8452':'#8edacc',.13+.08*k);
  g.drawImage(panel,l,y);
  if(d.to==='sea')shine(g,x,y+61,21,'#72f6e4',.31+.13*k);
  if(d.to==='dream')shine(g,x,y+59,31,'#96cdda',.19+.09*k);
  for(const j of [-1,1]){
   if(d.to==='garden')shine(g,x+j*29,base-22,15,'#ffb435',.3+.27*k);
   if(d.to==='clock')shine(g,x+j*31,y+72,11,'#ffc065',.36+.15*k);
   if(warm)shine(g,x+15*j,y+58,31,'#ff9955',.34+.17*k)
  }
  if(active){
   const r=warm?'#ffbd73':'#ecdfb8';
   dot(g,x-21,base-9,r,43);
   g.save();g.translate(x,base+1);g.scale(1,.24);shine(g,0,0,59,r,.24+.11*k);g.restore();
   for(let j=0;j<10;j++){
    const u=(P[j]+t*.28)%1;glint(g,x-29+57*P[j+8]+sin(t+j)*3,base-7-u*42,sin(u*PI)*.82,'#ffdf91')
   }
  }
 }
 // A folded newsprint sheet follows the wind from either end of the map.
 function newspaper(g,x,y,s,ang,fold){
  g.save();g.translate(round(x),round(y));g.rotate(ang);g.scale(s,s);
  for(const side of [-1,1]){
   g.save();g.scale(side,1);g.transform(1,.27*side*fold,.08*fold,1,0,0);
   g.fillStyle='#493e32';g.fillRect(-.3,-6,10.8,13);
   g.fillStyle=side===1?'#faf0ce':'#cfbe9c';g.fillRect(0,-6,10,12);
   dot(g,1,-5,'#655347',8,2);dot(g,1,-2,'#8e7d65',4,4);
   for(let i=0;i<4;i++)dot(g,6,-2+i*2,'#80735d',3);
   for(let i=0;i<2;i++)dot(g,1,3+i*1.6,'#928368',4);
   g.restore()
  }
  g.restore()
 }
 function trail(g,cam,t,target){
  for(const side of [-1,1]){
   const span=side<0?target+44:W-target+44, n=Math.ceil(span/354);
   for(let j=0;j<n;j++){
    const p=(j/n+t*65/span+.19)%1;
    const x=target+side*span*(1-p);
    if(x<cam-25||x>cam+665)continue;
    const f=t*3.8+j+side;
    const y=190+16*sin(x*.024+t)+6*sin(f*.69)+p**8*31;
    g.save();g.globalAlpha*=Math.min(1,p*11,(1-p)*7);
    newspaper(g,x,y,(.75+.22*cos(f))*Math.min(1,(1-p)*12),.35*sin(f)+side*.18,sin(f*1.3));g.restore()
   }
  }
  newspaper(g,target-34,221+4*cos(t*2.4),.83,.18+.25*sin(t*2),cos(t*3.1));
 }
 function draw(ctx,room,cam,t){
  if(!doors[room])return;
  const all=[{x:428,to:'clock',right:true}];
  ctx.save();ctx.imageSmoothingEnabled=false;
  const scene=architecture(room);
  if(scene){ctx.drawImage(scene,0,0);if(effects[room])effects[room](ctx,cam,t);else wonderPorts.ambient(ctx,room,cam,t)}
  else{ctx.fillStyle='#101c25';ctx.fillRect(0,0,W,H)}
  for(const d of all)if(d.x>cam-80&&d.x<cam+720)entrance(ctx,d,t);
  trail(ctx,cam,t,all.find(d=>d.right).x);
  ctx.restore()
 }
 function landscape(g,name,offset,time){
  const scene=architecture(name),dx=Math.round(offset);
  g.save();g.imageSmoothingEnabled=false;g.translate(-dx,0);
  if(scene){
   g.drawImage(scene,0,0);
   if(effects[name])effects[name](g,dx,time);else wonderPorts.ambient(g,name,dx,time)
  }else{g.fillStyle='#101c25';g.fillRect(0,0,W,H)}
  g.restore()
 }
 return {doors,pool,prepare,retain,draw,sprite,landscape,entrance,newspaper,title}
})();

;
// Actors use the same sole, neck, knee and shoulder coordinates as person().
// Faces in the dialogue window stay independent of the in-world costumes.
const masqueCast=(()=>{
 const ids=['steward','waiter','lady','lord','count','boy','girl','cook'];
 const faces=new Image(),portraits=[];
 const ready=new Promise(resolve=>{faces.onload=()=>resolve(true);faces.onerror=()=>resolve(false);faces.src='masque-faces.jpeg'});
 const sheet=(w,h)=>{const v=document.createElement('canvas');v.width=w;v.height=h;return v};
 function portrait(id){
  const k=ids.indexOf(id);
  if(k===-1||!faces.naturalWidth)return null;
  if(!portraits[k]){
   const v=sheet(184,184);
   maskContext(v.getContext('2d')).drawImage(faces,(k%4)*192+4,(k>>2)*192+4,184,184,0,0,184,184);
   portraits[k]=v
  }
  return portraits[k]
 }
 // Body palette ordered by cloth, shade, trim, lit cuff and hair. No
 // baked shadows: all figures are lit on the same side of their outline.
 const materials=[
  ['#39313b','#241e2e','#927666','#e2c6a2','#b5aaa2','#ece0c5','#726877'],
  ['#373142','#211f30','#9c735d','#dfcbb5','#844137','#bc7151','#472536'],
  ['#683047','#351c32','#c49964','#dcbdaa','#512137','#874359','#2a1929'],
  ['#453547','#241d2b','#bc905b','#cdb899','#a39894','#e3cfae','#695b60'],
  ['#2e2937','#1c1926','#776574','#f0e5df','#281f2d','#614858','#161322'],
  ['#75523d','#432d30','#b28852','#d4b892','#2a202d','#4b3340','#191521'],
  ['#719493','#3e555e','#abbbb3','#e4d7c1','#302639','#674353','#1e1829'],
  ['#54455c','#34283e','#aa9078','#d4c0a7','#693b32','#99583b','#38202c']
 ];
 const {sin,cos,PI}=Math,outline='#171522';
 const masqueTiles=new Map();
 function draw(ctx,id,px,floor,height,face=1,time=0,talk=false,shadow=true,phase=0,pace=0){
  if(!hostFast||pace>.01||height>112||height<40)return drawArt(ctx,id,px,floor,height,face,time,talk,shadow,phase,pace);
  const key=[id,height,face<0?-1:1,!!talk,!!shadow].join('|'),slot=Math.floor(time*12);let item=masqueTiles.get(key);if(!item){const b=document.createElement('canvas');b.width=180;b.height=205;item={b,g:maskContext(b.getContext('2d')),slot:-1};if(masqueTiles.size>=16)masqueTiles.delete(masqueTiles.keys().next().value);masqueTiles.set(key,item)}if(item.slot!==slot){const g=item.g;g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,180,205);drawArt(g,id,90,138,height,face,time,talk,shadow,phase,pace);g.restore();item.slot=slot}ctx.drawImage(item.b,Math.round(px)-90,Math.round(floor)-138);return true
 }
 function drawArt(ctx,id,px,floor,height,face=1,time=0,talk=false,shadow=true,phase=0,pace=0){
  const k=ids.indexOf(id);
  if(k===-1)return false;
  const butler=k===0,server=k===1,lady=k===2,lord=k===3,count=k===4,boy=k===5,girl=k===6,cook=k===7;
  const skirt=lady||girl||cook;
  const [coat,shade,trim,linen,hair,rim,deep]=materials[k];
  const skin=count?'#e8af99':butler?'#d0a088':lord||cook?'#d19374':'#d39c83',cheek=lord?'#b46553':'#b77a69';
  const clock=time+4.14*k,breath=sin(clock*2.25),react=talk?1:0;
  const bob=.42*breath+.17*cos(clock*4.15),gaze=.018*breath+(talk?.061*sin(time*5.2):0);
  const blink=clock%(3.05+.23*k)<.115,mouth=talk&&sin(time*19+cos(time*12))>.1;
  // Measured in the same local units as the player's 1.08-scale rig.
  const zoom=height/(lord?94:lady?92:boy?89:87);
  const b=(a,d,w,h,tint)=>{ctx.fillStyle=tint;ctx.fillRect(a,d,w,h)};
  const p=(tint,...a)=>{ctx.fillStyle=tint;ctx.beginPath();ctx.moveTo(a[0],a[1]);for(let i=2;i<a.length;i+=2)ctx.lineTo(a[i],a[i+1]);ctx.closePath();ctx.fill()};
  const e=(a,d,w,h,col)=>{ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(a,d,w,h,0,0,PI*2);ctx.fill()};
  const l=(a,d,x,y,col,w=1)=>{ctx.beginPath();ctx.strokeStyle=col;ctx.lineWidth=w;ctx.moveTo(a,d);ctx.lineTo(x,y);ctx.stroke()};
  const local=(x,y,rot,draw)=>{ctx.save();ctx.translate(x,y);ctx.rotate(rot);draw();ctx.restore()};
  function head(){
   const q=butler?1:lord?.6:0;
   ctx.save();ctx.translate(q,-70);ctx.rotate(gaze+(butler?.065:.012));
   if(count)p('#b77b6e',-3,-5,3,-5,3,1.28,-2,.08,-3,-.5);
   else b(-3,-5,6,8,'#a36b5e');
   if(lady||girl||cook){
    if(girl){
     p(deep,-5,-13,-10,-9,-11,1,-9,6,-13,15,-9,20,-5,18,-6,14,-3,3,0,-4);
     p(hair,-7,-9,-9,-5,-8,4,-11,14,-9,16,-6,9,-5,0);l(-9,1,-8,6,rim);
    }else{e(-8,-9,5,5,deep);e(-8,-10,4,4,hair);l(-11,-11,-8,-13,rim)}
   }
   e(-.4,-8.1,lord?10:9,9,deep);
   p('#563340',-4,-14,5,-15,9,-11,9,-7,11,-5,9,-4,8,.25,4,1,-3,-3);
   p(skin,-3,-13,5,-14,8,-11,8.3,-7,10,-5.25,8,-5,7.6,-1,4,0,-2,-3);
   p(cheek,-2,-6,2,-5,4,-2,7,-1,4,0,-2,-3);
   e(-1,-4.6,1.92,2.5,cheek);b(-1.6,-5.6,1.6,2,'#e1aa89');
   l(4,count?-8.65:-9+(lord?1:0),7.7,count?-8.42:-8,deep,count?.93:1.15);
   b(5.5,blink?-5.8:-7,2,blink?.65:1.65,'#32232e');
   if(!blink)b(6.4,-7,.75,.7,'#ffe0bc');
   b(6,-3,2,mouth?1.9:.7,mouth?'#622e36':'#99594f');
   if(butler||lord){
    p(hair,-9,-6,-10,-12,-6,-16,0,-18,6,-16,8,-13,4,-13,3,-11,0,-8,-2,-7,-3,-2,-7,-1);
    p(rim,-9,-11,-5,-16,1,-17,6,-15,2,-15,-5,-13);
    l(-7,-7,-4,-10,rim);l(-4,-11,1,-13,rim,.75);l(-7,-5,-4,-6,rim,.6);
    if(lord){
     e(6,-2,5.3,3.7,deep);e(6,-2.6,5.3,3.3,hair);
     p(rim,2,-2,7,-5,11,-5,13,-2,10,-3,7,-2,5,0);
     e(1,-3,2.8,3.8,hair);l(-.8,-5,1,-2,rim,1.2);
     p(outline,-12,-10,-12,-13,-9,-14,-10,-24,5,-26,7,-15,11,-14,11,-12);
     p('#332636',-8,-15,-9,-23,4,-25,6,-15);
     l(-5,-23,-4,-16,'#634452',1.8);l(-9,-15,6,-17,'#985464',2.4);l(-11,-12,10,-14,'#b98258');
    }else{
     l(1,-7.5,6,-7,trim);e(7,-6.5,2.65,2.6,'#503945');e(7,-6.5,2.12,2.1,'#afccd1');l(7,-7.9,8.2,-6.9,'#edf4ea');
     l(7.9,-4.6,10.7,-4.1,'#eee0bb',1.3);l(6.3,-4,3.6,-2,'#f0d7b6',1.4);
     l(9,-6,10,-1,'#bc956a',.52)
    }
   }else if(lady||girl||cook){
    p(hair,-9,-7,-8,-13,-4,-16,3,-16,7,-14,9,-11,5,-13,2,-8,-2,-5,-4,-2,-7,0);
    p(rim,-8,-11,-5,-15,0,-15,5,-14,0,-13,-4,-10);l(2,-12,-1,-8,rim,.8);
    l(-5,-7,-3,-9,rim,.8);l(6,-7,4,-8,deep,.8);
    if(cook){
     for(const [a,v] of [[-9,-11],[-6,-14],[-2,-16],[2,-15],[5,-14]])e(a,v,3.6,3.7,linen);
     l(-10,-8,4,-12,'#957262',1.8);l(-10,-10,5,-14,'#fff0d1',1.4)
    }else if(lady){
     l(-11,-8,-4,-14,trim,1.4);e(-7,-11,3.1,3.1,'#8e2f45');e(-7,-11,1.5,1.5,'#db805c');
     p('#642238',-8,-12,-9,-19,-16,-23,-22,-20,-16,-20,-13,-18,-11,-13);
     p('#9b4652',-8,-12,-11,-22,-15,-24,-18,-23,-15,-22,-12,-20);
     l(-13,-22,-8,-12,'#c2764c');l(-1,-3,-.8,.3,trim);b(-2,-.6,2.5,2.4,'#ffe5ae')
    }else{
     p('#aec5bf',-9,-9,-13,-13,-16,-9,-11,-7,-15,-2,-12,-2,-9,-6,-6,-4,-5,-8);
     p('#829da6',-11,-6,-16,5,-13,4,-12,10,-9,-5);b(-11,-9,3,3,'#e3dcca');b(-1,-3,1.3,2.1,'#efd9a6')
    }
   }else if(count)countHair();
   else{
    p(hair,-10,-5,-9,-12,-12,-11,-6,-16,-2,-16,1,-18,6,-16,10,-12,8,-12,9,-9,6,-11,5,-8,3,-10,1,-5,-1,-7,-3,-2,-5,-4,-6,0,-9,-3);
    p(rim,-9,-12,-5,-15,1,-16,5,-15,0,-15,-4,-12);l(-7,-8,-5,-11,rim,1);l(3,-15,6,-13,rim,.9);
    if(boy){
     p(outline,-10,-10,-10,-15,-7,-18,0,-19,6,-17,9,-12,12,-10,8,-8,-8,-8);
     p('#916044',-9,-12,-8,-16,-4,-18,2,-18,7,-15,8,-12,1,-11,-8,-10);
     l(-6,-16,1,-18,'#cf9e60');l(1,-17,4,-12,'#69422f');l(-6,-10,10,-11,'#bd8556');l(4,-9,11,-10,'#62422e')
    }
   }
   ctx.restore()
  }
  function trousers(){
   for(const j of [1,-1]){
    const a=j*(lord?4:3),d=lord?5.1:4;
    const wool=j>0?'#291f2d':boy?'#654336':lord?'#56414a':'#4b3b49';
    p(outline,a-d,-39,a+d,-39,a+d,-21,a+d-1,-5,a+d,-3,a+7,0,a-4,0,a-d,-18);
    p(wool,a-d+1,-38,a+d-1,-38,a+d-1,-21,a+d-2,-5,a-3,-5,a-d+1,-18);
    l(a-d+1.9,-33,a-d+2,-7,'#302232',1.8);l(a+1,-33,a+2,-21,'#88686b',.65);
    l(a-2,-20,a+2,-18,'#241f2f',1);l(a-2,-6,a+3,-6,'#76565b');
    if(boy){b(a-4,-10,8,8,'#372329');b(a-3,-10,6,7,'#634235');b(a-4,-10,8,1.5,'#a57645')}
    p(outline,a-4,-5,a+3,-5,a+6,-3,a+8,-2,a+8,0,a-4,0);
    p('#50383a',a-3,-4,a+3,-4,a+6,-2,a+6,-1,a-3,-1);b(a+3,-3,3,1,'#a47962')
   }
  }
  function gown(){
   const back=lady?-28:girl?-19:-18,front=lady?20:girl?16:18;
   p(outline,-8,-42,8,-42,front-3,-21,front,0,back,0,back+6,-10,back+9,-29);
   p(shade,-8,-41,7,-41,front-4,-21,front-1,-1,back+2,-1,back+7,-10,back+10,-29);
   p(coat,-6,-40,7,-40,front-5,-21,front-2,-2,-8,-2,-3,-27,-12,-4,back+6,-3);
   l(back+6,-4,front-2,-4,trim,1.3);l(6,-32,10,-7,shade,2);
   if(lady){
    p('#872c41',4,-38,8,-34,18,-5,8,-5);
    for(let n=0;n<3;n++){
     const d=-37+n*10;
     p('#4b2138',-7,d,4,d,-4,d+8,-17-n*2,d+12,-12,d+6);
     l(-16-n*2,d+11,-4,d+7,'#a86552',.9);l(-4,d+7,4,d,trim,.75);
     l(7,d+7,10+n*3,d+12,'#d1925a')
    }
   }else if(cook){
    p('#a89082',-4,-40,9,-39,17,-9,-10,-8);
    p(linen,0,-39,8,-39,15,-11,-6,-10);
    l(-9,-13,14,-13,'#997968');l(-5,-12,14,-12,'#ebd1ab');
    p(linen,-7,-39,-14,-42,-15,-36,-9,-37,-15,-27,-11,-28,-7,-36)
   }else {
    l(-13,-12,13,-12,'#acb9ad',2);
    for(let a=-12;a<=14;a+=4)b(a,-11,2,1.7,linen);
    l(0,-34,-3,-6,'#8baaa4',1.5);l(-2,-35,-9,-14,'#435b63')
   }
  }
  function bodice(){
   const cut=lord?14:cook?11:8;
   const waist=lord?15:cook?10:8;
   if(butler){
    const tail=-12-1.6*breath;
    p(shade,-8,-51,6,-40,3,-29,-7,-16,tail-3,-20,-8,-37);
    p(coat,-7,-45,2,-37,-9,-19,tail,-21);l(tail,-20,-8,-33,trim,.9)
   }
   p(outline,-4,-71,6,-70,cut+1,-62,cut+2,-53,waist+1,-36,-waist-1,-35,-cut-1,-63);
   p(coat,-4,-70,5,-69,cut,-62,cut+1,-54,waist,-37,-waist,-36,-cut,-62);
   p(shade,-cut,-62,-4,-66,-3,-46,3,-38,-waist,-36);
   if(lord){
    p('#565133',2,-64,13,-60,16,-51,14,-37,3,-37,-3,-52);
    for(let i=0;i<4;i++)b(11,-54+i*4,1.5,1.5,trim);
    l(2,-46,8,-42,trim);l(8,-42,14,-45,trim)
   }
   if(!skirt){
    p(linen,-6,-67,4,-70,cut,-61,6,-49,-2,-60);
    p(boy||server?'#473538':coat,-8,-67,-4,-67,6,-50,-3,-56,-2,-59,-7,-61);
    l(-5,-66,6,-51,trim);
    if(!lord){
     l(6,-53,6,-36,shade,1.2);
     for(let a=0;a<3;a++)b(4,-49+a*4,1.4,1.4,trim)
    }
    if(butler){
     p(shade,-7,-67,-11,-74,-2,-71,0,-65);
     l(-10,-73,-6,-66,trim);
     p(linen,-4,-69,6,-69,10,-65,7,-64,10,-61,6,-60,9,-57,3,-58,2,-63);
     b(3,-66,3,3,'#5b7075');b(4,-66,1.2,1.2,'#ffe2a4');
     l(-5,-44,2,-42,trim);l(2,-42,6,-45,trim)
    }else if(boy){
     l(-5,-65,6,-42,shade,3);l(-5,-65,6,-42,trim,1.45)
    }else{
     p('#171725',1,-68,5,-66,9,-68,9,-63,5,-65,1,-63);b(5,-66,1.3,1.3,trim)
    }
   }else if(cook){
    p(linen,-3,-66,6,-67,12,-61,10,-37,-5,-37,1,-53);
    l(-1,-63,0,-51,'#997863',1.2);l(0,-56,9,-54,'#fff0d4')
   }else{
    p(girl?linen:skin,-6,-67,5,-69,9,-63,4,-59);
    l(-6,-66,3,-60,trim);l(4,-60,9,-63,trim);
    if(lady){b(3,-62,2,3,'#8ac6b6');b(4,-62,1,1,'#d8ffdb')}
   }
   if(skirt||server){b(-waist,-42,2*waist+1,3,server||cook?linen:shade);b(-waist,-40,2*waist,1,trim)}
  }
  function edge(x1,y1,x2,y2,r1,r2,fill){
   const d=Math.hypot(y2-y1,x2-x1)||1,dx=(y2-y1)/d,dy=(x1-x2)/d;
   p(fill,x1-dx*r1,y1-dy*r1,x1+dx*r1,y1+dy*r1,x2+dx*r2,y2+dy*r2,x2-dx*r2,y2-dy*r2)
  }
  function arm(ax,ay,mx,my,hx,hy,far=false){
   const fabric=server||boy?linen:coat;
   const tone=server||boy?'#987968':shade;
   const width=lord||cook?4.9:3.95;
   for(let a=1;a>=0;a--){
    const fill=a?outline:far?tone:fabric,r=width+a;
    e(ax,ay,r,r,fill);edge(ax,ay,mx,my,r,r-.45,fill);e(mx,my,r-.45,r-.6,fill);
    edge(mx,my,hx,hy,r-.6,r-1.18,fill)
   }
   l(ax-1,ay,mx-2,my,tone,1.7);l(ax+1.6,ay-.7,mx+1.6,my-2,server?'#ffe8ca':trim,.77);
   l(mx,my+1,hx,hy+1,tone,1.3);
   const blend=(a,b,t)=>a+(b-a)*t;
   if(lady||girl||cook){e(ax,ay,5,5,fabric);l(ax-4,ay,ax-2,ay+3,trim,1)}
   if(server||cook||boy)edge(ax,ay,mx,my-4,width-.2,width-.7,fabric);
   if(server||boy)edge(blend(ax,mx,.46),blend(ay,my,.46),blend(ax,mx,.62),blend(ay,my,.62),4.1,4.1,server?shade:trim);
   edge(blend(mx,hx,.78),blend(my,hy,.78),hx,hy,width-.35,width-.4,lady||lord||boy?trim:linen);
   e(hx,hy,2.5,2.45,cheek);e(hx+.4,hy-.45,2.15,1.84,butler||server?'#e5d1b5':skin)
  }
  function lute(){
   // Strings, neck and tuning pins stay fixed under the fretting hand.
   e(1,-39,11,12,outline);e(9,-45,8,8,outline);
   e(1,-39,10,11,'#855037');e(9,-45,7,7,'#ad6939');
   e(3,-39,9,10,'#c88749');l(0,-31,6,-31,'#eabc72');
   e(8,-43,3.8,3.8,'#eabe77');e(8,-43,3.2,3.2,'#402132');
   l(10,-45,29,-62,'#40232c',4.5);l(27,-61,32,-65,'#925333',4.2);
   for(let j=-2;j<2;j+=2)l(1,-36+j,31,-63+j,'#f0c189',.58);
   for(let j=0;j<3;j++)b(27+2*j,-64-j*2,1.45,1.5,trim);
   l(-1,-40,4,-35,'#5c3630',2)
  }
  // The count's shirt front, chain, and gem share one shoulder pivot. The
  // stride follows stepAngle() so the supporting shoe stays planted on a pan.
  function countStep(side,bounce){
   const front=side>0,step=(phase/(2*PI)+(front?.75:.25))%1;
   const air=step<.5?0:Math.sin((step-.5)*2*PI)**2;
   const stride=13/zoom,stand=side*3;
   const travel=step<.5?stride*(1-4*step):-stride*cos((step-.5)*2*PI)-3.5*air;
   const tx=stand*.64,ty=-37+bounce,ax=stand+(travel-stand)*pace,ay=-3-air*7.4*pace;
   const vx=ax-tx,vy=ay-ty,d=Math.hypot(vx,vy);
   const bend=Math.sqrt(Math.max(0,17.7**2-.25*d*d))*(.17+.75*pace);
   const kx=tx+vx*.5+bend*vy/d,ky=ty+vy*.5-bend*vx/d;
   const fabric=front?'#383241':'#24202e',seam=front?'#6e5c65':'#463c4c';
   for(const border of [1,0]){
    const tint=border?'#100f19':fabric;
    edge(tx,ty,kx,ky,4.18+border,3.57+border,tint);
    e(kx,ky,3.57+border,3.57+border,tint);
    edge(kx,ky,ax,ay,3.57+border,3.16+border,tint)
   }
   edge(tx-2.3,ty,kx-2.1,ky,1.32,1,'#191924');
   edge(kx-2,ky,ax-1.6,ay,1,.84,'#191924');
   l(tx+2.4,ty+2,kx+2.3,ky-1.3,seam,.54);
   l(kx+2.45,ky+2,ax+2.4,ay-.7,seam,.55);
   l(kx-2,ky+1,kx+1,ky,'#14121e');l(kx-1,ky+.4,kx+1.5,ky+1.4,seam,.68);
   local(ax,ay,air*.33*pace,()=>{
    p('#0b0c14',-3.9,-2.7,3,-2.7,5,-1,8.4,0,8.4,3,-3.9,3);
    p(front?'#3a3140':'#211e2c',-2.9,-1.8,2.3,-1.8,7.2,.5,7.2,1.6,-2.9,1.6);
    b(3.6,-.2,2.9,.9,front?'#ae8980':'#725f62');b(-3.1,1.2,10.8,.7,seam)
   })
  }
  function countJacket(){
   const flutter=pace*(1.6+sin(phase*2-.55))+.47*breath;
   p('#12111d',-10,-62,-4,-69,4,-69,10,-63,11,-54,9,-35,10,-29,-11-flutter,-28,-9,-45);
   p(coat,-9,-62,-4,-68,4,-68,9,-63,10,-54,8,-36,9,-30,-10-flutter,-29,-8,-45);
   p(shade,-8,-63,-5,-63,-4,-45,1,-30,-9-flutter,-29,-8,-44);
   p('#393240',-4,-47,6,-55,6,-44,7,-35,2,-39);
   l(-9-flutter,-30,-7,-43,'#655360',.8);l(7,-45,8,-31,'#6d5965',.85);
   l(-4,-36,1,-37,'#171421',1.6);l(-4,-37,1,-38,'#544854',.85);
   // Silver embroidered stand collar above the chalk-white shirt.
   p('#9e8b97',-4,-69,6,-70,9,-63,7,-49,-2,-60);
   p(linen,-2,-68,5,-69,8.3,-63,7,-51,0,-60);
   p('#fff3e6',3,-62,8,-64,6,-52);
   p('#443945',-8,-65,-4,-68,-1,-65,7,-48,-3,-57,-1,-59,-5,-60);
   p('#25222d',-6,-65,-4,-67,6,-50,-2,-57,.2,-59,-4,-61);
   l(-4,-67,6,-50,'#8e7982',.55);l(7.8,-49,9,-59,'#9c7f81',.6);
   l(6.4,-49,6.6,-33,'#191521',1.15);
   b(4,-45,1.3,1.3,trim);b(4,-39.4,1.3,1.3,trim);
   p('#bfaeb4',-5,-72,5.5,-71,7.4,-66,2,-63,-4,-65);
   p(linen,-4,-71,5,-70,6.7,-66.5,2,-64.5,-3,-66);
   l(-3,-67.4,2,-65.3,'#aba1a7',1.3);l(2,-65.3,6.4,-67,'#b2a1ac',1.4);
   for(const [hx,hy] of [[-2,-67],[0,-66],[2,-65.5],[4,-66.2],[5.6,-67]])b(hx,hy,1,1,'#fffaf1');
   // A cool, dark setting keeps the amethyst visible against white silk.
   const u=5.88+.47*pace*sin(phase+.22),v=-56+.2*breath;
   l(.3,-63,u,v,'#8e7988',.56);l(7.7,-63,u,v,'#86717f',.61);
   e(u,v,3.43,3.79,'#281f32');e(u,v,2.79,3.11,'#a59bad');
   e(u,v,2.23,2.52,'#332351');e(u+.18,v-.22,1.71,1.98,'#9365de');
   p('#c2a1ff',u-1,v-1.45,u+.3,v-.69,u-.13,v+.69,u-1.5,v-.18);
   b(u-1.52,v-1.78,1.2,1.2,'#f8e5ff');b(u+.68,v+1.24,.98,.98,'#a58cfb');
   b(u+1.8,v-2.7,.85,.78,'#fff3d7');b(u-1.5,v+2.15,.93,.62,'#eee4dd')
  }
  function countHair(){
   // Split fringe, an exposed ear and loose locks at the nape.
   p(deep,-9,-3,-11,-7,-10,-12,-12,-11,-8,-15,-5,-17,-2,-17,1,-18,5,-18,9,-14,11,-9,9,-10,9,-6,7,-8,6,-12,4,-8,1,-5,1,-1,-2,-5,-4,2,-6,.4,-7,2,-8,-2,-10,-1);
   p(hair,-9,-4,-10,-10,-7,-14,-3,-16,1,-16,4,-17,8,-14,10,-10,8,-11,8,-8,6,-14,4,-11,4,-9,2,-6,2,-10,-1,-6,-2,-2,-4,-6,-5,-2,-7,-5,-8,-2);
   p('#453342',-10,-10,-7,-15,-2,-16,2,-16,-2,-14,-5,-11,-6,-8,-6,-12);
   l(-9,-12,-6,-15,rim,.79);l(-6,-15,-2,-16.4,rim,.9);
   l(-8.7,-8,-6.8,-11,'#584353',.83);
   p('#473444',.4,-13,3,-17,5,-17,9,-13,5,-15,3,-14,1,-10,-2,-8);
   l(2.5,-16.2,4.5,-17.2,'#80616d',.76);l(4.3,-17,7.4,-14.4,rim,.74);
   l(3,-13.5,.5,-9,rim,.81);
   p(deep,4.2,-14,5.4,-13,5,-9,3.6,-6,4.2,-10);
   p(hair,5.3,-14.4,6.8,-12,6.25,-8.4,5.45,-10.5);
   p(deep,7,-12,9,-9,8.6,-6.6,7.4,-9);
   e(-1.7,-4.36,1.68,2.37,'#b97666');b(-2.4,-5.75,1.42,2.29,'#e8ac8f');
   p(deep,-4,-7,-2,-8,-2.5,-3,-3.7,.22,-4,-3);
   p('#2a2030',.9,-6.1,1.8,-8,.6,-.62,-.68,-4);
   l(-6.7,-5,-5.3,-1,'#4f3b47',.7);l(-8.3,-8,-7.7,-4.4,rim,.64)
  }
  function countPose(){
   const bounce=-.92*cos(phase*2)*pace;
   countStep(-1,bounce);countStep(1,bounce);
   const lean=-.019+.078*pace;
   ctx.save();ctx.translate(0,-37+bounce+bob*(1-pace));ctx.rotate(lean);ctx.translate(0,37);
   const sleeve=far=>{
    const swing=sin(phase)*(far?-1:1)*pace;
    const up=.13+.42*swing-lean;
    const fore=up-.36-.12*pace-.08*cos(phase)*pace;
    const ax=far?3.4:-3.25,ay=-62.1,mx=ax-14*sin(up),my=ay+14*cos(up);
    const hx=mx-13.7*sin(fore),hy=my+13.7*cos(fore);
    arm(ax,ay,mx,my,hx,hy,far);
    if(!far){
     l(ax-3.55,ay-.74,mx-3.28,my-1,'#907780',.77);
     l(mx-2.82,my+1,hx-2.2,hy-3,'#5e505d',.82);
     l(mx-2.6,my+1,mx+1.5,my-1.1,'#181724',1.1);
     l(mx-2.5,my+2.4,mx+1,my+1.2,'#615260',.7);
     for(const n of [.54,.68])b(mx+(hx-mx)*n-2,my+(hy-my)*n,1,.94,'#a69797')
    }
   };
   sleeve(true);countJacket();head();sleeve(false);
   ctx.restore()
  }
  function figure(){
   if(count){countPose();return}
   if(skirt)gown();else trousers();
   const wave=sin(1.65*clock),beat=sin(4.45*clock);
   const bow=butler?.053+.105*(.5+.5*cos(clock*(talk?3:1.26))):lord?-.053:0;
   ctx.save();ctx.translate(0,-37+bob);ctx.rotate(bow);ctx.translate(0,37);
   if(server){
    const ty=-49+wave*.85;
    arm(3,-61,11,-46,24,ty+1,true);
    p(outline,9,ty-2,36,ty-2,34,ty+1,12,ty+1);
    b(10,ty-2.5,26,1.35,'#d7c2a8');b(20,ty-4,7,1,'#b8bbb6');
    b(23,ty-10,1,6,'#e4d6b7');
    p('#dfd8c6',19,ty-17,28,ty-17,27,ty-11,24,ty-9,21,ty-10);
    p('#882c3d',20,ty-15,27,ty-15,26,ty-11,23,ty-10,21,ty-11);
    b(21,ty-16,1,4,'#ffe8bc')
   }
   if(lord){
    l(25,-39,24,0,outline,3);l(25,-39,24,-1,'#b18c60',1.25);
    e(25,-40,3,3,trim);arm(6,-60,18,-49,24,-40,true)
   }
   if(girl)arm(4,-62,11,-52,10,-37,true);
   if(boy)arm(2,-61,16,-46,21,-54,true);
   bodice();
   if(boy){lute();e(21,-52,2.8,2.7,skin)}
   head();
   if(boy){
    p('#354d42',-7,-72,6,-69,8,-64,2,-61,-8,-67,-10,-53,-13,-45,-11,-62,-10,-67);
    l(-7,-70,6,-66,'#8e9c64',2);l(-7,-67,3,-63,'#687449');
    arm(-4,-61,-8,-45,5+beat,-42+beat*3)
   }else if(butler){
    arm(-3,-62,-11,-46,-10,-33);b(-9,-43,3,1.25,trim)
   }else if(server){
    arm(-3,-62,-8,-49,-4,-37);
    p('#a28a78',-7,-43,1,-42,-1,-24,-10,-26);p(linen,-7,-42,0,-42,-3,-26,-9,-27);
    l(-5,-41,-7,-28,'#b19b83',1.25);l(-9,-28,-2,-27,'#f7e0b7')
   }else if(lady){
    const v=-54+1.9*wave;
    arm(-3,-62,-4,-45,9,v);
    local(10,v,.18+.21*sin(clock*4.3),()=>{
     const span=1.35+.32*beat;
     for(let j=0;j<8;j++){
      const a=-.87+span*j/8,d=a+span/8;
      p(j%2?'#8e293f':'#b4414a',0,0,16*sin(a),-16*cos(a),16*sin(d),-16*cos(d));
      l(0,0,16*sin(a),-16*cos(a),'#502037',.74);l(16*sin(a),-16*cos(a),16*sin(d),-16*cos(d),trim,1.1)
     }
     b(-1,-2,2,3,'#efc584')
    })
   }else if(lord)arm(-6,-60,-13,-46,-7,-37);
   else if(girl){
    arm(-4,-61,-3,-46,8,-37+wave);
    p('#a8bfb5',-8,-65,0,-63,0,-55,-7,-54,-9,-59);
    b(-6,-56,6,1,linen)
   }else{
    const dx=13+1.4*wave;
    l(dx-3,-35,dx+6,-54,'#4c3032',2.75);l(dx-3,-35,dx+6,-54,'#c28745',1);
    e(dx+6,-54,3.7,5,'#714131');e(dx+6,-54,2.5,4,'#b0743e');
    arm(-4,-61,-5,-45,dx,-41)
   }
   ctx.restore()
  }
  ctx.save();ctx.translate(Math.round(px),Math.round(floor));ctx.scale(face<0?-zoom:zoom,zoom);
  if(shadow){
   e(0,.35,lady?24:lord||skirt?19:15,2.3,'#05091680');
   ctx.save();ctx.scale(1,-.47);ctx.globalAlpha*=.115;figure();ctx.restore()
  }
  figure();ctx.restore();return true
 }
 return {draw,portrait,ready,ids}
})();

;
// The two albums each have their own opening track titled "Intro".
const tapeLibrary = [
  {
    name: '门尼', year: '2023',
    songs: ['你在哪片星空', '自愈', '没有了', '暖色', '罗曼蒂克乌托邦', '六年', '风华正茂', '飞飞', '酒吧里的所见所闻', '哀人']
  },
  {
    name: '门尼Ⅱ：剧场', year: '2024',
    songs: ['Intro', '过家家', '窗内窗外', '看不见的人', '红绣花', '礼貌', '如春', '乱七八糟', '泥娃', '生来孤独', '合唱']
  },
  {
    name: '门尼Ⅲ：贵族', year: '2026',
    songs: ['Intro', '假贵族', '豁达下午茶', '了不起', '巴拉莱卡', '21克博物馆', '火漆', '请开口', '预制分手', '呜', '无名指']
  },
  {
    name: '个人单曲', year: '2023–2025',
    songs: ['心酸酸酒会', '看门狗', '墨山', '百年好合', '给小朋友的歌']
  },
  {
    name: '合作作品', year: '2023–2025',
    songs: ['念念', '来吧，占领我的无私', '种种可是', '抑人', '灰纸蝶', '槐花开']
  },
  {
    name: '词曲手稿', year: '2022–2026',
    songs: ['旁观者', '孤寂百年', '妖途', '南京恋爱通告', '在那天回不去的路上', '爱丽丝卿', '扑通扑通', '奇怪我怎么就这样了']
  }
];

;
// The chapter portraits are rendered from the same scenes as the game.
// Saves are informational here. Resume is on the cover and pause menus.
const chapterIndex=(()=>{
 const numbers=[1,2,3,4,5,6],titles=['','酒吧里的所见所闻','馆长的招待','爱丽丝卿','假贵族','在那天回不去的路上','雨中雨'];
 const notes=['','夜航的招牌还亮着。进去喝一杯吧。','钢琴里，怎么会有我的脚步声？','七站里抽三站，追上长了脚的行李箱。','今晚，连一只箱子都有自己的请柬。'];
 notes.push('沿着江边，一把伞走在雨里。','那扇门后，传来了碰杯声。');
 const places={street:'到达口外',bar:'夜航酒吧',alley:'酒吧后巷',gate:'博物馆门前',hall:'展厅',salon:'会客室'};
 const captions=[];
 let chosen=1,returnFocus=null;
 const complete=(n,d)=>!!(d?.finished||n===4&&d?.flags?.sawEnd);
 function preview(n,focus=false){
  chosen=n;
  for(const k of numbers)$('jump'+k).classList.toggle('lit',n===k);
  $('bookFoot').textContent=captions[n];
  if(focus)$('jump'+n).focus({preventScroll:true})
 }
 function open(rooms){
  returnFocus=paused?$('pausedChapters'):$('more');
  const root=$('chapters');
  root.hidden=false;
  for(const n of numbers){
   const button=$('jump'+n),d=saved(n),cleared=complete(n,d);
   const f=d?.flags;
   const stamps=Array.isArray(f?.route)?f.route.filter(k=>f['wonder_'+k]).length:undefined;
   const status=d?'从头开始':'开始本章';
   const place=d&&(rooms[d.room]||places[d.room]);
   const last=n===3&&stamps!==undefined?'已完成 '+stamps+' / 3 站':place?'上次停在「'+place+'」':'';
   const progress=cleared?'已通关':last;
   captions[n]=(progress?progress+'　·　':'')+notes[n];
   $('progress'+n).textContent=status;
   button.classList.toggle('hasSave',!!d&&!cleared);
   button.classList.toggle('finished',cleared);
   button.setAttribute('aria-label',(n===6?'终章':'第'+'一二三四五'[n-1]+'章')+'，'+titles[n]+'，'+status);
   // Opening the catalogue under a stationary pointer must keep the last chapter selected.
   button.onpointermove=e=>{
    if(e.pointerType==='mouse'&&(n!==chosen||document.activeElement!==button))preview(n,true)
   };
   button.onfocus=()=>preview(n)
  }
  preview(chapterNow,true)
 }
 function close(restore=true){
  $('chapters').hidden=true;
  if(restore)returnFocus?.focus?.({preventScroll:true});
  returnFocus=null
 }
 function key(k,e){
  if(k==='Escape')$('backMenu').click();
  else if(/^Digit[123456]$/.test(k))$('jump'+k[5]).click();
  else if(['ArrowLeft','KeyA','ArrowRight','KeyD','Home','End'].includes(k)){
   const n=k==='Home'?1:k==='End'?6:1+((chosen-1+(['KeyA','ArrowLeft'].includes(k)?5:1))%6);
   preview(n,true)
  }else if(k==='Tab'){
   const all=[...numbers.map(n=>$('jump'+n)),$('backMenu')],i=all.indexOf(document.activeElement);
   const next=all[(i+(e.shiftKey?4:1))%5];
   next.focus({preventScroll:true});
   if(next!==$('backMenu'))preview(all.indexOf(next)+1)
  }else if(['Space','Enter','KeyF','KeyE'].includes(k)){
   (document.activeElement===$('backMenu')?$('backMenu'):$('jump'+chosen)).click()
  }else if(k==='KeyM')toggleSound();
  return true
 }
 return {open,close,key}
})();

;
// Full-bleed plates are prefiltered once at the same pixel pitch as the museum.
// Coordinates for characters and hit areas stay in the 640 × 360 projection.
const storyStage=(()=>{
 const plates={},imgs={},uMap={
  manor:['manor',0,423],ball:['manor',512,386],cloak:['vest',0,395],kitchen:['vest',512,381],
  store:['twin',0,416],library:['twin',512,397],studio:['record',0,410],market:['record',512,376]
 };
 const font='"Songti SC","Noto Serif CJK SC",serif',sans='"PingFang SC","Noto Sans CJK SC",sans-serif';
 const cell=(w,h)=>{let s=document.createElement('canvas');s.width=w;s.height=h;return s};
 for(const v of ['manor','vest','record','twin','deck','memories','toast']){
  const i=imgs[v]=new Image();i.src=v+'.jpeg'
 }
 function wall(r){
  const w=widths[r]||1030;
  if(!plates[r]){
   const [src,sy,h]=uMap[r],im=imgs[src];
   if(!im.naturalWidth){box(0,0,w,H,'#10171c');return}
   const tab=cell(w,H),g=maskContext(tab.getContext('2d'));g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   g.drawImage(im,0,sy+2,1536,h-2,0,0,w,243);
   g.drawImage(im,0,sy+h,1536,509-h,0,243,w,117);plates[r]=tab
  }
  c.drawImage(plates[r],0,0);
  wash(0,229,w,131,'#06091300','#070e1418','#06081162')
 }
 const heights={steward:96,waiter:93,lady:98,lord:99,count:97,boy:94,girl:93,cook:92};
 function cast(id,u,face,y=268,h=heights[id],shadow=true,clock=t){
  masqueCast.draw(c,id,u,y,h,face,clock,speaking===id,shadow)
 }
 function bag(u,y,scale=1){
  c.save();c.translate(Math.round(u),Math.round(y));c.scale(scale,scale);
  box(-12,-1,25,2,'#080912a5');box(-4,-40,2,17,'#676065');box(4,-40,1,17,'#b4ac9e');box(-5,-41,11,3,'#241d24');
  box(-8,-28,17,26,'#160e18');box(-7,-27,15,24,'#805042');box(5,-26,3,22,'#512d2a');box(-6,-26,11,1,'#c37b52');box(-1,-27,2,24,'#c59365');box(-6,-3,3,3,'#0d1116');box(4,-3,3,3,'#0d1116');
  box(-1,-23,3,3,'#482621');box(0,-23,1,2,'#dcb26c');c.restore()
 }
 function flame(u,v,amount=1){
  c.save();c.globalAlpha=amount;
  glow(u,v,80,'rgba(238,116,41,'+(.16+.045*Math.sin(6*t+u)+.017*Math.sin(t*17))+')');
  for(let i=0;i<25;i++){
   const age=(t*(.48+rnd(i))+.61*i)%1;
   const px=u+Math.round(44*rnd(i+91)-22+Math.sin(3*t+i)*2);
   if(age<.78)box(px,v-47*age,1,1.9,age<.39?'#ffd07a92':'#f27d4245');
   if(i<15)box(px,v-12*age,1,2+5*age,'#ffe9987d')
  }
  c.restore()
 }
 function steam(px,py){
  for(let i=0;i<44;i++){
   const f=(t*(.26+.3*rnd(i+8))+rnd(12+i))%1;
   box(px+Math.cos(5*f+i)*4+f*Math.cos(t+i*.43)*9,py-35*f,2,1+4*rnd(i),'rgba(214,229,221,'+(.12*(1-f))+')')
  }
 }
 function roomArt(r){
  wall(r);
  switch(r){
   case 'manor':
    for(const u of [33,214,252,412,772,958])glow(u,u===252||u===412?155:119,44,'rgba(255,175,78,'+(.19+.05*Math.sin(2.8*t+u))+')');
    break;
   case 'ball':
    wetPane(488,78,298,129,128,109);flame(987,210);
    for(let p of [295,641,901])glow(p,48,85,'rgba(248,155,65,'+(.09+.023*Math.sin(t*3+p))+')');
    driftingDust(71,64,1050,160,303,91);
    break;
   case 'cloak':
    wetPane(458,112,44,70,19,151);glow(480,44,76,'#f1994622');
    for(const u of [388,568])glow(u,141,43,'rgba(246,167,93,'+(.16+.032*Math.sin(t*4+u))+')');
    break;
   case 'kitchen':
    wetPane(327,40,83,102,43,132);wetPane(526,39,73,101,39,653);steam(183,126);steam(753,156);flame(756,214);flame(214,204,.6);break;
   case 'store':
    wetPane(510,42,88,42,32,134);driftingDust(329,59,289,195,1847,106);glow(685,57,59,'#ffb25230');break;
   case 'library':
    driftingDust(81,26,982,218,361,107);glow(284,143,38,'#ffad502a');
    if(flags.first){
     glow(861,129,106,'rgba(76,175,162,'+(.14+.05*Math.sin(t*2))+')');
     c.save();c.translate(681,5);exhibit(0,0);c.restore();
     for(let i=0;i<20;i++)box(855+Math.sin(i*2.4+t)*32,44+(rnd(i)*126+64*t)%144,1,2,'#d7fff882')
    }break;
   case 'studio':
    for(const u of [304,542,1145])glow(u,69,65,'#ffae5540');
    for(let j=0;j<12;j++){const n=Math.floor(rnd(j+3)*22);box(845+n*13,185+4*(j%3),2,1,Math.sin(t*j+2)>.37?'#ffc978':'#492e2a')}
    for(let j=0;j<4;j++)line(948+43*j,175,949+43*j+Math.round(4*Math.sin(3*t+j)),168,'#322015');
    for(let u of [747,781]){
     disc(u,150,15,'#756857');rim(u,150,15,'#c4ab80');disc(u,150,12,'#988973');
     for(let j=0;j<3;j++){let a=t*2.75+j*2.094;disc(Math.round(u+8*Math.cos(a)),Math.round(150+8*Math.sin(a)),4,'#211815')}
     disc(u,150,3,'#31241c');box(u,149,1,2,'#b8976a')
    }
    if(t%1.35<.97){box(776,179,4,3,'#ff5945');glow(778,180,10,'#ff431a70')}
    // The archive and its real-time input. All four shelf labels sit on the face of the wood.
    for(const [i,u] of [203,319,464,605].entries()){
     box(u-23,208,46,13,'#32271f');surround(u-23,208,46,13,'#836241');
     box(u-21,210,42,9,'#c5ad83');txt(['M  ·  I','M  ·  II','M  ·  III','A  –  F'][i],u,217,8,'#282220','serif','600')
    }
    if(room!=='master'){
     box(528,147,50,49,'#100e13');box(531,149,44,46,'#1c171a');box(531,149,44,3,'#070b0f');
     box(528,190,50,8,'#987349');box(530,190,46,1,'#e7c892');box(533,184,40,12,'#d0b887');
     txt('雨中雨',553,194,10,'#31221b',font,'600');
     bag(819,251,1.18)
    }
    driftingDust(91,57,1060,163,232,80);break;
   case 'market':glow(792,77,62,'#ffa43532');break
  }
 }
 function drawSuit(surface,n){
  const old=c,prior=flags.suit,dir0=dir;
  try{
   flags.suit=n;c=maskContext(surface.getContext('2d'));c.clearRect(0,0,100,120);
   c.save();c.translate(0,-161);person(49,0,0,1,1.08,0,0);c.restore()
  }finally{c=old;flags.suit=prior;dir=dir0}
 }
 function people(r,scene,age){
  const front=p=>x>p?1:-1;
  switch(r){
   case 'manor':{
    cast('steward',753,front(753));
    if(!flags.taken)cast('waiter',634,front(634),268,93);
    if(scene==='carry'){
     const f=curve((age-.18)/1.23);
     // Only the luggage moves: its wheel finds its own way to the door.
     cast('waiter',634,1,268,93);
     const u=678+f*181,y=270-32*f-12*curve((f-.68)/.32);
     c.save();c.globalAlpha=1-curve((f-.85)/.15);
     if(age>=.67){c.translate(u,y);c.rotate(.14*Math.sin(Math.PI*f));bag(0,0)}
     c.restore();glow(853,216,78,'rgba(252,192,106,'+.22*f+')')
    }
   }break;
   case 'cloak':cast('waiter',720,front(720));break;
   case 'kitchen':cast('cook',549,front(549));break;
   case 'ball':
    cast('waiter',230,front(230));
    const guest=mode==='talk'&&flags.suit!==2;
    cast('lord',427,guest?front(427):1);cast('lady',572,guest?front(572):-1);
    if(!flags.first)cast('count',865,front(865));break
  }
 }
 function banner(n,age){
  if(age<0)return;
  c.save();c.globalAlpha=curve(age/.33)*curve((3.55-age)/.79);
  const title=n===3?'爱 丽 丝 卿':'假 贵 族';
  c.translate(320,n===3?69:49);c.scale(1,.37);glow(0,2,144,'#060810cc');c.scale(1,1/.37);
  txt(n===3?'第　三　章':'第　四　章',0,-10,10,'#e4d4b3',font,'500');
  box(-79,-15,44,1,'#cdb89699');box(35,-15,44,1,'#cdb89699');
  txt(title,0,16,20,'#f0e9cf',font,'600');c.restore()
 }
 let originX=320;
 function origin(){return [originX,326]}
 function draw(k,age,zoom){
  if(k&&k!=='handoff'&&k!=='carry'){cinematic(k,age);return}
  const camera=Math.round(cam);
  c.save();
  if(zoom>.001){
   const [cx,cy]=origin();c.translate(cx,cy);c.scale(1+zoom,1+zoom);c.translate(-cx,-cy)
  }else originX=clamp(x-camera+dir*30,95,545);
  c.translate(-camera,0);
  if(lookingGlass.doors[room])lookingGlass.draw(c,room,camera,t);
  else{roomArt(room);people(room,k,age)}
  if(mode!=='cover')drawHero(x)
  if(room==='library'&&!flags.inviteSeen&&mode==='play'){
   glow(352,169,17,'rgba(220,176,96,'+(.17+.08*Math.sin(3*t))+')')
  }
  if(k==='carry'&&age<.67){
   const f=curve((age-.18)/1.23);
   c.save();c.translate(678+f*181,270-32*f);c.rotate(.14*Math.sin(Math.PI*f));bag(0,0);c.restore()
  }
  c.restore();
  if(room==='manor')rainLayer(324,.7);
  vignette()
 }
 function insert(second){
  const which=second?'toast':'fish';
  const source=second?imgs.toast:imgs.memories;
  if(!source.naturalWidth)return false;
  if(!plates[which]){
   const ct=cell(640,360),g=maskContext(ct.getContext('2d'));
   g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   if(second)g.drawImage(source,0,0,640,360);else g.drawImage(source,0,0,1182,664,0,0,640,360);
   plates[which]=ct
  }
  c.drawImage(plates[which],0,0);
  if(second){
   const p=.5+.5*Math.sin(4*t);
   glow(622,111,36,'rgba(255,194,95,'+(.10+.06*p)+')');
   driftingDust(194,31,167,214,429,26);
   for(let j=0;j<4;j++)box(591+8*j,107+Math.sin(t*3+j)*1.7,2,1,'#fff9daac')
  }else{
   wetPane(312,9,106,164,76,148);
   glow(111,62,68,'rgba(247,149,55,'+(.11+Math.sin(t*4)*.012)+')')
  }
  vignette();return true
 }
 function cinematic(k,age){
  box(0,0,W,H,'#090e13');
  if(k==='deck'||k==='first'||k==='last'){deck(k,age);return}
  if((k==='turn'||k==='market'&&mode==='talk'&&story.length<=4)&&insert(k==='turn'))return;
  const market=k==='market',dance=['dance','turn','alarm'].includes(k);
  const r=market?'market':dance?'ball':'library';
  const focus=market?607:dance?667:770;
  const mirrors=!dance&&!market;
  const z=market?1.56:dance?1.48:1.12+.04*curve(age/2.6);
  c.save();c.translate(320,167);c.scale(z,z);c.translate(-focus,mirrors?-145:-199);
  roomArt(r);
  if(market){
   cast('boy',556,1,249);cast('girl',653,-1,250)
  }else if(dance){
   cast('lord',814,-1,249);cast('lady',493,1,239,87);
   cast('count',701,k==='dance'?-1:1,256,105);
   c.save();if(k==='alarm')c.globalAlpha=1-curve(age/1.04);
   cast('girl',627,k==='dance'?1:-1,253,96);c.restore()
  }else{
   mirrorSequence(k,age)
  }
  c.restore();
  if(market)rainLayer(140,.46);vignette();box(0,0,640,21,'#070b11');box(0,339,640,21,'#070b11');
  if(k==='alarm')box(0,0,640,360,'rgba(3,8,10,'+curve((age-1.15)/1.35)+')');
  if(k==='crack'&&age<.21)box(0,0,W,H,'rgba(134,175,171,'+((1-age/.21)*.57)+')')
 }
 function mirrorSequence(k,age){
  const crack=k==='crack',take=k==='take',f=crack?0:take?curve((age-.22)/1.38):1;
  const broken=crack?curve((age-.53)/.37):1;
  for(let j=0;j<2;j++){
   const u=j?863:677;
   c.save();c.beginPath();c.ellipse(u,113,50,79,0,0,7);c.maskedPath();
   glow(u,137,94,j?'#3e314e7d':'#3f6c708d');
   c.save();c.globalAlpha=j?.89:.95*(1-f);
   const who=j?'count':'boy';
   cast(who,u,1-2*j,197,144,false);
   c.restore();
   wash(u-51,34,102,162,'#adc6c227','#1729312f','#09192189');
   if(broken>0){
    c.save();c.globalAlpha=.71*broken;
    for(let b=0;b<7;b++){
     const px=u+(j?-12:12),py=116;
     let ox=px,oy=py;
     for(let l=1;l<=8;l++){
      const ang=b*.898+.22*(rnd(b+l*12)-.5),dist=broken*l*13;
      let x1=px+dist*Math.cos(ang),y1=py+dist*Math.sin(ang);
      line(ox,oy,x1,y1,l<4?'#d0dbc9a5':'#bfc4ab63');
      if(l===2||l===4)line(ox,oy,ox+15*Math.cos(ang+.7),oy+16*Math.sin(ang+.7),'#9bb8bb80');
      ox=x1;oy=y1
     }
    }
    c.restore()
   }
   c.restore()
  }
  if(f>0){
   for(let j=0;j<90;j++){
    const amt=curve(f*1.55-rnd(j+20)*.52);
    const a0=677+(rnd(j+62)-.5)*55,b0=69+rnd(j+21)*107;
    const px=blend(a0,683,amt)+(1-amt)*Math.sin(amt*6+j)*20;
    const py=blend(b0,186,amt);
    box(px,py,1+(j%3===0),1,j%2?'#f7d9a7':'#7bbab7')
   }
   if(!flags.first){
    c.save();c.globalAlpha=curve((f-.23)/.7);c.translate(680,6+16*(1-f));exhibit(0,0);c.restore()
   }
  }
  cast('count',771,-1,259,104);
  if(take||k==='listen'){
   const p=Math.max(0,Math.round(21*f));
   c.save();c.globalAlpha=curve(age/.37);box(741,127,61,17,'#071918ed');surround(741,127,61,17,'#8b987c');
   txt('− '+p+' g',771,139,11,'#d8e3bb','monospace','500');c.restore()
  }
 }
 let deckBase=null;
 function deck(k,age){
  const final=k==='received'||k==='lost',success=k==='received';
  const source=imgs.deck;
  if(!source.naturalWidth)return;
  if(!deckBase){
   deckBase=cell(W,H);let g=maskContext(deckBase.getContext('2d'));g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(source,0,0,W,H)
  }
  c.drawImage(deckBase,0,0);
  for(const [u,v,speed] of [[105,110,1.32],[261,110,1.18]]){
   c.save();c.translate(u,v);c.beginPath();c.arc(0,0,71.5,0,Math.PI*2);c.maskedPath();c.rotate((final?Math.min(1,age)*.7:(t%3600))*speed);
   c.drawImage(deckBase,u-74,v-74,148,148,-74,-74,148,148);c.restore()
  }
  const pulse=k==='deck'?[.63,.95,1.27,1.75].some(v=>age>v&&age-v<.14):(t*1.05)%1<.6;
  if(!final&&(pulse||age>2.3&&(t*1.05)%1<.6))glow(281,239,17,'#ff5613a0');else disc(281,239,5,'#5c1e16');
  const personal=k!=='first';
  const lines=final?['《雨中雨》','', '',success?'提取成功':'提取失败']:personal?['《雨中雨》','素材　　未知男性','重量　　    21 g','正在提取']:['《假贵族》','编号　　　 001','重量　　    21 g','已获得 DEMO'];
  c.save();c.beginPath();c.rect(380,81,202,134);c.maskedPath();
  c.shadowColor='#6fffbd55';c.shadowOffsetX=0;c.shadowOffsetY=1;
  for(let i=0;i<4;i++){
   const eta=i===3?resultAt:.11+.36*i,alpha=k==='last'?1:curve((age-eta)/.26);
   if(!alpha)continue;
   c.save();c.globalAlpha=alpha;
   const y=[99,128,150,188][i];
   if(!i)txt(lines[0],484,y,18,'#d3f3c9',font,'600');
   else if(i===3){
    box(407,163,154,1,'#7dbba16f');
    txt(lines[i]+(personal&&!final?' ·'.repeat(1+Math.floor(2*t)%3):''),484,y,14,final&&!success?'#ffac82':personal?'#b7f5cf':'#ffd99e',sans,'500')
   }else{
    c.font='13px '+sans;c.textAlign='left';c.fillStyle='#9fceb6';c.fillText(final?(i===1?'音轨':'重量'):i===1?(personal?'素材':'编号'):'重量',414,y);
    c.textAlign='right';c.fillText(final?(success?(i===1?'DEMO 01':'21 g'):i===1?'空白':'0 g'):i===1?(personal?'未知男性':'001'):'21 g',554,y)
   }
   c.restore()
  }
  if(age>.14)box(380,83+Math.round(t*25%124),208,2,'#aeffc40b');
  c.restore();vignette();
  if(k==='last')box(0,0,640,360,'rgba(3,8,10,'+curve((age-.24)/1.28)+')');
  else if(mode==='cinema'&&age<.28)box(0,0,640,360,'rgba(3,8,10,'+(1-curve(age/.28))+')')
 }

 const resultAt=.11+.36*3;
 return {draw,drawSuit,origin,banner,roomArt,bag,deck,resultAt}
})();

;
// A quiet place to wake up before the ticket is drawn. There is no stage timer here.
const dreamFoyer=(()=>{
 const readyAt=5.8,doorStep=519;
 let plate=null,image=null,age=0,exit=0,loading=0;
 const settled=(age,exit)=>age>=readyAt&&!exit;
 const ready=()=>settled(age,exit);
 const speakingNow=()=>age>=1.03&&age<3.92;
 function prepare(){
  if(plate||image)return;
  const img=image=new Image();
  img.onload=()=>{
   const b=document.createElement('canvas');b.width=640;b.height=360;
   const g=maskContext(b.getContext('2d'));g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   g.drawImage(img,0,0,640,360);plate=b;image=null
  };
  img.onerror=()=>{image=null};
  img.src='glass-foyer.jpeg'
 }
 function enter(data){
  prepare();age=clamp(Number(data?.age)||0,0,readyAt);exit=loading=0;
  x=clamp(x,35,505);cam=0;
  if(!ready())freeze()
 }
 function snapshot(){return {age:Math.min(age,readyAt)}}
 function hud(){
  $('hud').classList.add('waking');
  $('info').hidden=true;
  $('phone').hidden=true;
  $('task').textContent=ready()?'跟着行李箱穿过右边的门':'';
  const caption=$('wonderCaption');
  caption.textContent='这…这是梦？';caption.hidden=!speakingNow()
 }
 function hint(){
  const el=$('hint'),hide=mode!=='play'||paused||!ready()||to===doorStep;
  if(el.hidden!==hide)el.hidden=hide;
  if(!hide){
   const name=(touch?'':'F　')+'跟上行李箱';
   if(lastHint!==name){el.textContent=name;lastHint=name}
  }
 }
 function waitHere(){
  age=readyAt;freeze();dir=1;ui();save()
 }
 function action(){
  if(mode!=='play'||paused)return;
  if(!ready()){if(age>=1.25)waitHere();return}
  walkTo(doorStep);hint()
 }
 function down(u,v){
  if(!ready()||u>422&&v>80){action();return}
  releasePad();walkTo(clamp(u,35,doorStep));hint()
 }
 function tick(dt){
  if(mode==='cinema'&&exit){
   exit+=dt;
   if(exit>=.72)transition(wonderPlay.plan()[0],107);
   return
  }
  if(mode!=='play'||paused)return;
  if(!plate&&image&&(loading+=dt)<2.5)return;
  const prev=age,wasSpeaking=speakingNow();
  age+=dt;
  if(prev<readyAt){
   if(age>=readyAt){waitHere();return}
   if(wasSpeaking!==speakingNow())hud();
   for(const beat of [3.62,3.94,4.24,4.52,4.79,5.06,5.33])if(prev<beat&&age>=beat)audio.cue('tick');
   return
  }
  move(dt);x=Math.max(x,35);
  if(x>=516){
   freeze();dir=1;exit=.001;mode='cinema';ui();return
  }
  hint()
 }
 // The title uses the same shot as the playable foyer. Its clock and pose
 // are independent of the visitor's chapter, save slot and door animation.
 function cover(){
  if(!plate){box(0,0,640,360,'#061625');return}
  render(readyAt+t,0,205,1,0,0,0)
 }
 function paint(){render(age,exit,x,dir,stride,motion,sprint)}
 function render(age,exit,x,dir,stride,motion,sprint){
  const ease=(start,duration)=>curve((age-start)/duration);
  function dust(){
   c.save();
   for(const [u,v,r] of [[104,72,42],[536,72,42],[39,176,31]]){
    c.globalAlpha=.69+.11*Math.sin(age*2.6+u)+.07*Math.sin(age*5.6+v);
    glow(u,v,r,'#ffb45169')
   }
   glow(429,71,54,'#adf5ff29');
   for(let i=1;i<61;i++){
    const a=rnd(i)*6.28,phase=age*(.64+rnd(i+22)) + a;
    const u=50+543*rnd(103+i)+Math.sin(phase*.46)*6;
    const v=255-(207*rnd(i+284)+age*(1.9+3*rnd(i+44)))%207;
    c.globalAlpha=(.49+.45*Math.sin(phase))*(v<85?.92:.65);
    box(u,v,1,1,i%3?'#c4efff':'#ffd58e');
    if(i%11===1&&Math.sin(phase)>.76){
     box(u-1,v,3,1,'#e5feffab');box(u,v-2,1,5,'#d7f3ff90')
    }
   }
   c.restore()
  }
  function light(){
   const opening=curve(exit/.43),glint=.59+.22*Math.sin(age*2.9);
   c.save();
   c.globalAlpha=(.32+glint*.58)*ease(4.64,.97);
   glow(551,153,48,'#ffca7d94');
   glow(530,190,12,'#ffde7cbd');
   if(settled(age,exit)){
    const h=188+Math.round(3*Math.sin(age*3));
    glow(551,h,19,'#ffc57caa');
    poly([551,h-7,556,h,551,h+7,546,h],'#ffe8af');
    poly([551,h-4,554,h,551,h+4,548,h],'#87512f')
   }
   if(opening){
    c.globalAlpha=opening;
    c.beginPath();c.moveTo(526,246);c.lineTo(526,150);
    c.bezierCurveTo(526,119,551,115,551,115);
    c.bezierCurveTo(551,115,577,119,577,150);
    c.lineTo(577,246);c.closePath();c.maskedPath();
    const width=Math.ceil(52*opening);
    wash(526,115,width,133,'#ffc681','#fff7d2','#ffdb93')
   }
   c.restore();
   if(opening){
    c.save();c.globalAlpha=opening;
    poly([526,246,526+52*opening,246,640,348,300,348],'#ffd29524');
    glow(550,205,128,'#ffdb8ca6');glow(551,245,61,'#fff3ba99');c.restore()
   }
  }
  function shade(u,v,r){
   c.save();c.translate(u,v);c.scale(1,.19);glow(0,0,r,'#020411f5');c.restore()
  }
  function luggage(){
   const stand=ease(3.24,.49),first=ease(3.77,.44),run=ease(4.36,1.18);
   const near=curve((x-355)/152),leap=curve(exit/.46);
   const u=264+37*first+162*run+77*near+12*leap;
   const v=270-12*near-10*leap;
   const stride=Math.max(Math.sin(Math.PI*first),Math.min(1,Math.sin(Math.PI*run)*2),Math.sin(Math.PI*near));
   c.save();c.globalAlpha=1-curve((exit-.11)/.27);
   shade(u,v,33);
   const facing=run===1&&near===0&&age>5.66?-1:1;
   chaseArt.bag(c,u,v-9*Math.sin(Math.PI*leap),{t:age,stand,dir:facing,motion:stride,phase:(u-264)*Math.PI/19});
   c.restore()
  }
  function passenger(){
   const cup=ease(1.83,.49)*(1-ease(2.91,.42));
   const notice=ease(3.26,.39)*(1-ease(5.27,.53));
   const gesture=settled(age,exit)||exit?null:{
    look:.35*(1-ease(.23,.47))-.22*ease(.63,.33)*(1-ease(1.83,.48))+.27*cup+.33*notice,
    lean:.19*(1-ease(.12,.65))-.085*ease(.65,.41)*(1-ease(1.71,.33))+.045*cup+.13*notice-.17*ease(3.73,.16)*(1-ease(3.94,.43)),
    palm:cup+.43*ease(3.82,.21)*(1-ease(4.38,.46))
   };
   const face=age>.56&&age<1.43?-1:dir;
   const cross=curve((exit-.18)/.51),u=Math.round(x+cross*(551-x));
   c.save();c.globalAlpha=1-curve((exit-.38)/.32);
   c.translate(u,Math.round(-20*cross));shade(0,270,40);
   person(0,0,stride+cross*6,face,1.075,exit?Math.sin(Math.PI*cross):motion,sprint,false,0,gesture);
   c.restore()
  }
  c.save();
  const z=1+.27*(1-ease(.33,3.96));
  c.translate(Math.round(225*(1-z)),Math.round(202*(1-z)));c.scale(z,z);
  if(plate)c.drawImage(plate,0,0);
  else{
   wash(0,0,640,360,'#071523','#153345','#07111c');box(0,247,640,113,'#0a1922');
   box(525,115,52,132,'#533e32');box(532,127,38,45,'#ffbe7b')
  }
  if(hostFast)renderTile('foyer-dust',Math.floor(age*12),640,360,dust);else dust();light();luggage();passenger();c.restore();vignette();
  if(age<.6){c.save();c.globalAlpha=1-ease(0,.6);box(0,0,640,360,'#01050c');c.restore()}
 }
 return {prepare,cover,enter,hud,hint,action,down,snapshot,tick,paint,passageBackdrop(g){prepare();if(plate)g.drawImage(plate,0,0);else{wash(0,0,640,360,'#071523','#153345','#07111c');box(0,247,640,113,'#0a1922')}},coverReady:()=>!!plate}
})();

;
// Three continuous sections of one rainy street. The world is 1920 × 360.
// Paint the actors between draw and front, on the y = 270 walk line.
const rainRoad=(()=>{
 'use strict';
 const {round,floor,sin,abs,max,min}=Math;
 const frac=x=>x-floor(x),noise=i=>frac(sin(i*138.581+173.73)*52321.38);
 const pixel=(g,u,v,w,h,color)=>{g.fillStyle=color;g.fillRect(round(u),round(v),w,h)};
 function halo(g,u,v,r,color){
  const light=g.createRadialGradient(u,v,0,u,v,r);
  light.addColorStop(0,color);light.addColorStop(1,'transparent');
  g.fillStyle=light;g.fillRect(u-r,v-r,r+r,r+r)
 }
 let scene=null,source=null,shade=null;
 function prepare(){
  if(scene||source)return;
  const img=source=new Image();
  img.onload=()=>{if(source===img){scene=img;source=null}};
  img.onerror=()=>{if(source===img){scene=false;source=null}};
  img.src='road-river.jpeg'
 }
 function release(){
  if(source)source.onload=source.onerror=null;
  scene=source=shade=null
 }
 const rows=[0,541,1082];
 function street(g,left){
  g.imageSmoothingEnabled=true;g.imageSmoothingQuality='medium';
  // Trim the atlas dividers. Each tile lands on integer pixels to keep motion steady.
  for(let i=floor(left/640);i<3&&i*640<left+640;i++){
   const x=i*640-left;
   g.drawImage(scene,0,rows[i],971,534,x,0,640,352);
   g.drawImage(scene,0,rows[i]+525,971,8,x,352,640,8)
  }
  if(!shade){
   shade=g.createLinearGradient(0,0,0,360);
   shade.addColorStop(0,'#01061840');shade.addColorStop(.28,'#06102300');
   shade.addColorStop(.56,'#0811230c');shade.addColorStop(.74,'#07102828');
   shade.addColorStop(1,'#010514b0')
  }
  g.fillStyle=shade;g.fillRect(0,0,640,360);g.imageSmoothingEnabled=false
 }
 const lights=[
  [61,177,46],[118,170,76],[160,156,26],[180,124,35],[296,90,86],
  [958,174,53],[1012,121,68],[1096,151,52],[1194,145,49],
  [1360,31,65],[1558,31,66],[1744,31,65],[1910,31,72]
 ];
 const reflections=[52,117,167,297,529,686,957,1016,1067,1122,1185,1325,1399,1574,1645,1818];
 function glowLights(g,left,t){
  for(const [u,v,r] of lights){
   if(u<left-r||u>left+640+r)continue;
   const neon=u===180||u===958;
   g.globalAlpha=neon?.77+.2*sin(t*2.5+u):.81+.09*sin(3.3*t+u)+.08*sin(t*6+u);
   halo(g,u,v,r,neon?'#ff361950':u===296?'#ff9c415a':'#ffac482f')
  }
  // Shimmer broken into short horizontal pixels in each pool of light.
  g.fillStyle='#ffdb98';
  for(const u of reflections){
   if(u<left-40||u>left+680)continue;
   for(let i=0;i<14;i++){
    const x=u+(noise(i*4+u)-.5)*36, y=262+noise(i+u+185)*74;
    const f=sin(t*(u>1280?.87:3.36)+u*.57+i*27);
    g.globalAlpha=(u>1280?.027:.063)*(1+f);
    g.fillRect(round(x),round(y),1+round(6*noise(i+64)),1)
   }
  }
  if(left<875){
   for(const u of [270,339,391,440,523,748,809,881]){
    if(u<left-8||u>left+640)continue;
    for(let i=1;i<11;i++){
     g.globalAlpha=.18+.16*sin(t*3.1+i*6.9+u);
     g.fillRect(u+floor(8*noise(i+u*.5)),199+i,1+i%3,1)
    }
   }
  }
  g.globalAlpha=1
 }
 const showers=Array.from({length:456},(_,i)=>{
  const near=i%6===0;
  return {
   x:noise(i+25)*1270, y:near?283+75*noise(i+174):258+12*noise(i+41),
   speed:(near?1.29:.9)*(.74+noise(i+83)*.44), seed:noise(i+77),
   len:near?9+i%7:4+i%5,bright:.09+noise(i+15)*.13+(near?.085:0),near
  }
 });
 function rain(g,left,t,front){
  if(left>=1280)return;
  const wind=9+4*sin(.83*t)+2*sin(t*1.7);
  g.save();g.beginPath();g.rect(0,0,1275,360);g.maskedPath();
  g.fillStyle=front?'#d6efff':'#bfdff7';
  for(const p of showers){
   if(p.near!==front||p.x<left-36||p.x>left+684)continue;
   const age=t*p.speed+p.seed, phase=frac(age);
   // The next fall has a slightly different landing point. All drops hit the floor.
   const landing=round(p.x+28*noise(floor(age)+p.seed*223)-14);
   if(phase<.78){
    const k=phase/.78,y=round(k*(p.y+21)-21);
    const x=round(landing+(1-k)*wind*(front?1.3:1));
    if(x<left||x>left+640)continue;
    const n=min(p.len,p.y-y);
    g.globalAlpha=p.bright;
    if(n>0)g.fillRect(x,y,1,min(n,6));
    if(n>6)g.fillRect(x-1,y+6,1,n-6)
   }else{
    const a=(phase-.78)/.22;
    const d=round((front?7:4)*a);
    g.globalAlpha=(1-a)*p.bright*1.5;
    g.fillRect(landing-d,p.y,2,1);g.fillRect(landing+d,p.y,2,1);
    if(front&&d>2){
     g.fillRect(landing-d+2,p.y-1,d,1);g.fillRect(landing,p.y+1,d,1)
    }
    if(a<.45)g.fillRect(landing+1,p.y-round(2.4*sin(6.4*a)),1,1)
   }
  }
  g.restore()
 }
 function apron(g,left,t){
  if(left+640<1274)return;
  // Runway markers behind the terminal glazing. They stay behind the mullions.
  for(let j=0;j<7;j++){
   const x=[1488,1520,1544,1583,1628,1775,1908][j];
   g.globalAlpha=.52+.34*sin(t*2.4-j*.71);
   halo(g,x,225,6,'#32cafead');pixel(g,x,225,1,1,'#cbf5ff')
  }
  for(const [x,y,s] of [[1425,146,2.1],[1691,169,1.42],[1885,121,1.42]]){
   const blink=frac(t/s);
   if(blink>.18)continue;
   g.globalAlpha=sin(blink*17.45);
   halo(g,x,y,9,'#ff4426b8');pixel(g,x-1,y,2,1,'#ff9a71')
  }
  // A second, slower layer of rain runs down the outside of the glass.
  g.fillStyle='#c8ecff';
  for(let i=1;i<=118;i++){
   const u=1300+round(624*noise(i+719));
   if(u<left||u>left+640||abs(u-1460)<4||abs(u-1652)<4||abs(u-1841)<4)continue;
   const f=frac(t*(.09+.26*noise(i+621))+noise(i+719)*17);
   const y=round(60+f*178);
   g.globalAlpha=(.1+.14*noise(i))*sin(f*3.14);
   g.fillRect(u,y,1,2);g.globalAlpha*=.31;g.fillRect(u,y-7,1,7)
  }
  g.globalAlpha=1
 }
 function draw(g,cam,t){
  if(scene===null)prepare();
  const left=round(max(0,min(1280,cam)));
  g.save();g.beginPath();g.rect(0,0,640,360);g.maskedPath();g.imageSmoothingEnabled=false;
  if(!scene){
   pixel(g,0,0,640,258,'#092337');pixel(g,0,258,640,102,'#121826');
   for(const u of [118,295,956,1190,1360,1560,1740]){
    halo(g,u-left,150,64,'#ffac4866');pixel(g,u-left-12,144,24,7,'#ebbb74')
   }
   g.restore();return
  }
  street(g,left);
  g.translate(-left,0);glowLights(g,left,t);apron(g,left,t);rain(g,left,t,false);
  g.restore()
 }
 function front(g,cam,t){
  const left=round(max(0,min(1280,cam)));
  g.save();g.beginPath();g.rect(0,0,640,360);g.maskedPath();g.translate(-left,0);rain(g,left,t,true);g.restore()
 }
 return {prepare,release,draw,front}
})();

;
// Only an explicit choice commits the ending. Walking stages the decision.
const rainEnd=(()=>{
 const rooms=['riverside','crossing','atbar','afterhall','master'];
 const targets=[446,926,1215,1621],stops=[523,1000,1316,1776];
 // Chapter VI uses the rightmost viewport of chapter V, in local coordinates.
 const terminal={camera:1280,him:targets[3]-1280,her:stops[3]-1280,bag:105};
 const meetAt=terminal.her-59;
 const font='"Songti SC",STSong,"Noto Serif CJK SC",serif';
 let arrived=0,herSpeed=0,caseAt=-20,clink=-20,canAt=-20;
 let shots={},pending={};
 const beat=()=>Math.min(flags.landmark||0,3);
 const isHall=()=>room==='afterhall'||room==='master';
 const player=()=>flags.outcome==='stay';
 const sayHere=(rows,next='',k='')=>afterHours.perform(k,rows,next?'r.'+next:'');
 const film=(k,length,then,cue)=>{afterHours.cinema(k,length,'r.'+then,cue);save()};
 const go=(name,u)=>transition(name,u);
 function reset(){shots={};pending={};rainRoad.release()}
 function loadArt(name,count){
  if(shots[name]||pending[name])return;
  const img=pending[name]=new Image();
  img.onload=()=>{
   if(pending[name]!==img)return;
   const b=document.createElement('canvas');b.width=W;b.height=H*count;
   const g=maskContext(b.getContext('2d'));g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   const h=img.naturalHeight/count;
   for(let i=0;i<count;i++)g.drawImage(img,0,i*h+2,img.naturalWidth,h-4,0,i*H,W,H);
   shots[name]=b;delete pending[name]
  };
  img.onerror=()=>{if(pending[name]===img)delete pending[name]};
  img.src=name+'.jpeg'
 }
 function prepare(){
  if(room==='riverside'||room==='crossing'||room==='atbar')rainRoad.prepare();
  if(room==='crossing'){loadArt('meet',1);loadArt('shelter',2)}
  if(isHall())reset();
  herSpeed=0;caseAt=canAt=clink=-20;arrived=t
 }
 function cover(n){
  view='last';chapterNow=n;
  room=n===5?'riverside':'crossing';x=n===5?186:terminal.him;cam=0;prepare();
  $('eyebrow').textContent=n===5?'第五章':'终章';
  $('titlename').textContent=n===5?'在那天回不去的路上':'雨中雨';
  $('switch').textContent='返回第一章';$('switch').setAttribute('aria-label','返回第一章');
  $('cover').classList.add('part2');
  const v=saved(n);$('restart').hidden=!v;$('caption').textContent=v?'继续游戏':'开始游戏'
 }
 function enter(load){
  if(load){
   if(flags.rolled)finish();
   else if(room==='crossing'){
    clink=t;
    if(flags.choice)walkBranch();
    else {x=terminal.him;dir=1}
   }
   return
  }
  flags.taken=true;flags.suit=0;
  if(room==='riverside'){
   flags.landmark=0;flags.umbrellaX=stops[0];audio.cue('badWheel');
   sayHere([
    ['me','……下雨了。'],['me','那把伞……'],
    thought('我没敢喊。只要她不回头，我就还能当那是她。')
   ],'start')
  }else if(room==='crossing'){
   flags.called=false;flags.choice='';flags.outcome='';flags.tapeResult='';dir=1;
   sayHere([
    ['her','你怎么才来呀？'],
    thought('那天没说出口的那句「别走」，后来我一个人说了好多遍。'),
    thought('她就站在那儿。我怎么又说不出来了。')
   ],'callBack')
  }else if(room==='atbar'){
   dir=1;flags.waking=flags.awake=false;audio.cue('glass');
   sayHere([['barkeeper','哎，醒醒。'],['barkeeper','打烊了。']],'sitUp','sleep')
  }else if(room==='afterhall'){
   if(!flags.seenHall){
    flags.seenHall=true;dir=1;
    sayHere([['menni',player()?'……难怪他舍不得走。':'轮子坏了，倒跑得挺快。','','门尼']],'hallStart')
   }
  }else if(room==='master')dir=1
 }
 function thought(text){return ['me',text,'','我 · 心声']}
 function choose(branch){
  if(room!=='crossing'||mode!=='play'||paused||flags.choice||flags.outcome||$('rainChoice').hidden)return;
  if(branch!=='stay'&&branch!=='escape')return;
  freeze();flags.choice=branch;flags.called=false;
  audio.cue('menu');walkBranch();ui();save()
 }
 function walkBranch(){
  dir=flags.choice==='stay'?1:-1;
  walkTo(dir===1?meetAt+4:flags.called?144:219)
 }
 function key(k){
  const left=k==='KeyA'||k==='ArrowLeft',right=k==='KeyD'||k==='ArrowRight';
  if(left||right){
   if(!$('rainChoice').hidden)$(left?'goBack':'goWithHer').focus({preventScroll:true});
   return true
  }
  if(['KeyE','KeyF','Enter','Space'].includes(k)){
   const b=document.activeElement;
   if(b===$('goBack')||b===$('goWithHer')){b.click();return true}
  }
  return k==='ShiftLeft'||k==='ShiftRight'
 }
 function run(k){
  switch(k){
   case 'start':case 'hallStart':arrived=t;break;
   case 'callBack':
    dir=-1;
    sayHere([
     ['barkeeper','喂，醒醒！','glass','远处的声音'],
     thought('我知道。要是跟她走，我可能就醒不过来了。')
    ],'hesitate');break;
   case 'hesitate':
    dir=1;flags.offered=true;
    sayHere([
     thought('可她刚把伞往我这边偏了偏。'),
     thought('就那么一下，我居然想……'),
     thought('醒不过来，也行。')
    ],'fork');break;
   case 'fork':arrived=clink=t;break;
   case 'step':
    if(beat()===1)canAt=t;
    if(beat()===2)caseAt=t;
    flags.umbrellaX=stops[beat()];herSpeed=0;
    flags.landmark=beat()+1;dir=1;break;
   case 'gate':film('gateRain',.78,'cross','bell');break;
   case 'cross':
    markChapterComplete(5);
    place('crossing',terminal.him);break;
   case 'stay':
    flags.outcome='stay';flags.called=false;
    film('lookback',6.2,'together','shelter');break;
   case 'together':film('sideBySide',4.4,'receipt','tandem');break;
   case 'receipt':film('received',3.34,'hall','tape');break;
   case 'turned':flags.called=true;if(flags.choice==='escape')walkBranch();break;
   case 'leave':
    flags.outcome='escape';film('gone',3,'wake','badWheel');break;
   case 'wake':go('atbar',266);break;
   case 'sitUp':flags.waking=true;film('rise',1.08,'woke');break;
   case 'woke':
    sayHere([
     ['me','刚才坐我旁边的那位女士呢？'],['barkeeper','你旁边？'],
     ['barkeeper','你一直把这只箱子放在凳子上。'],
     thought('我差点问他，能不能再让我睡五分钟。')
    ],'feet','up');break;
   case 'feet':flags.waking=false;flags.awake=true;flags.taken=false;dir=-1;bagOffset=21;x=263;audio.cue('badWheel');break;
   case 'outside':film('alone',3.45,'hall','badWheel');break;
   case 'hall':go('afterhall',663);break;
   case 'note':
    if(player())sayHere([['menni','……《雨中雨》。','','门尼']],'label','received');
    else sayHere([['menni','……又跑了一个。','','门尼']],'keys','lost');
    break;
   case 'label':film('label',2.36,'submit','tick');break;
   case 'submit':
    afterHours.perform('label',[['menni','呃…拿去投音乐猿计划吧！']],'r.finish',2.36);break;
   case 'keys':film('keys',4.42,'finish');break;
   case 'finish':finish();break
  }
 }
 function finish(){
  freeze();flags.rolled=true;
  mode='play';save();markChapterComplete(6);
  mode='end';$('endTitle').textContent=player()?'结局　·　留下':'结局　·　醒来';ui()
 }
 function memory(){
  dir=1;
  switch(beat()){
   case 0:
    sayHere([['her','慢点儿。我鞋里进水了。'],['me','……每次走到这儿，都得等你一下。']],'step');break;
   case 1:
    canAt=t;audio.cue('tick');
    sayHere([['her','把烫的那罐给我，捂会儿手。'],['me','我还没投币呢。'],['me','……连这句话都跟那天一样。']],'step');break;
   case 2:
    audio.cue('glass');dir=-1;
    sayHere([['barkeeper','喂！能听见我说话吗？','','远处的声音'],['me','……是酒吧那个人。'],
     ['menni','往前走。她还在等你。','','门尼 · 广播'],
     ['me','你能把她找回来，怎么关不掉酒吧的声音？'],
     ['menni','……那头一断，这头就录不到你的心跳了。','','门尼 · 广播']],'step');break;
   case 3:
    audio.cue('badWheel');
    sayHere([
     thought('那天我送她到登机口，说了三遍「到了给我发个消息」。'),
     ['her','……还有呢？'],
     thought('我记得，我还笑了一下。'),
     thought('我说，没了。')
    ],'gate');break
  }
 }
 function hud(){
  $('info').hidden=room==='crossing';
  $('hud').classList.toggle('guided',room!=='crossing');
  $('lead').hidden=true;
  $('loc').textContent=room==='riverside'?'第五章　·　在那天回不去的路上':room==='crossing'?'终章　·　雨中雨':room==='atbar'?'夜航酒吧':room==='afterhall'?'尾声　·　馆长':'尾声　·　录音室';
  $('task').textContent=room==='riverside'?['跟上那把伞','去便利店门口','听听玻璃那边的声音','走向候机厅的她'][beat()]:
   room==='crossing'?'跟箱子回去，或走向她':room==='atbar'?'带着箱子离开酒吧':room==='afterhall'?'看看展柜，或去右边的录音室':'查看录音机里的磁带'
 }
 function nearCase(){return exhibits.findIndex(({u})=>Math.abs(x-u)<55)}
 function hint(){
  const el=$('hint');
  if(mode!=='play'||paused||to!==null||room==='crossing'){el.hidden=true;return}
  const i=nearCase();
  const s=room==='riverside'?['追上她','走到售卖机前','走近玻璃门','跟进候机厅'][beat()]:
   room==='atbar'?'推门出去':room==='afterhall'?(i>=0&&!flags.justRead?'查看'+(i===3?'第四只展柜':'《'+exhibits[i].name+'》'):Math.abs(x-935)<50&&!flags.justRead?'试弹琴键':'回录音室'):
   x<133?'返回展厅':'查看录音机';
  const msg=(touch?'':'F　')+s;
  if(lastHint!==msg){lastHint=msg;el.textContent=msg}
  if(el.hidden)el.hidden=false
 }
 function inspect(i){
  const messages=[
   '那半张报纸，还留着她写的点歌单。',
   '寄存的人说，散场了就来拿。',
   '玻璃擦了两遍。这根线，在里面。',
   player()?'行李签上多了一行小字。\n《雨中雨》　·　21 g':'第四只柜子还是空的。'
  ];
  flags.sawCabinet=true;dir=x<exhibits[i].u?1:-1;
  sayHere([['relic',messages[i],'tick',i===3?'第四只展柜':exhibits[i].name]])
 }
 function approach(pos){releasePad();walkTo(pos);hint()}
 function action(){
  if(mode!=='play'||paused)return;
  if(room==='riverside'){approach(targets[beat()]+4);return}
  if(room==='crossing')return
  if(room==='atbar'){approach(44);return}
  if(room==='afterhall'){
   const i=nearCase();
   if(i>=0&&!flags.justRead){flags.justRead=i+1;inspect(i);return}
   if(Math.abs(x-935)<50&&!flags.justRead){flags.justRead=5;audio.cue('rainKeys');return}
   approach(1215);return
  }
  if(room==='master'){if(x<133)go('afterhall',1124);else approach(720)}
 }
 function click(u,v){
  if(room==='riverside'){
   const girl=herX();
   if(u>x&&Math.abs(u-girl)<85){action();return}
   approach(Math.min(u,targets[beat()]+5));return
  }
  if(room==='crossing')return;
  if(room==='atbar'){approach(u<157?43:Math.min(u,470));return}
  if(room==='afterhall'){
   const i=exhibits.findIndex(p=>Math.abs(p.u-u)<62&&v>76&&v<257);
   if(i>=0){flags.inspectAt=i+1;approach(exhibits[i].u+31);return}
   if(u>894&&u<1132&&v>90&&v<249){flags.inspectAt=5;approach(927);return}
   flags.inspectAt=0;approach(u>1150?1215:u);return
  }
  if(room==='master'){approach(u<142?85:Math.abs(u-764)<85?720:u)}
 }
 // Persist her world position. Match each footfall to distance, not to a timer.
 function herX(){return flags.umbrellaX??stops[beat()]}
 function followSpeed(requested){
  return Math.min(requested,Math.max(0,herSpeed+3.5*(herX()-x-67)))
 }
 function limitStep(delta){
  return Math.max(0,Math.min(delta,targets[beat()]-x,herX()-x-56))
 }
 function paceUmbrella(dt){
  const y=herX(),goal=Math.min(stops[beat()],x+172);
  const gap=Math.max(0,goal-y);
  const speed=Math.min(84,Math.sqrt(2*290*gap));
  herSpeed+=clamp(speed-herSpeed,-330*dt,270*dt);
  const step=Math.min(gap,herSpeed*dt);
  flags.umbrellaX=y+step;
  if(step>=gap)herSpeed=0
 }
 function tick(dt,reel,age){
  if(mode==='cinema'&&!flags.tapeResult&&age>=storyStage.resultAt&&
     ((reel==='received'&&player())||(reel==='lost'&&flags.outcome==='escape'))){
   flags.tapeResult=reel;
   if(reel==='received')chapterMusic.room(room);
   save()
  }
  if(mode!=='play'||paused)return;
  if(room==='riverside'){
   paceUmbrella(dt);
   if(x>=targets[beat()]-1&&herX()>=stops[beat()]-.05){herSpeed=0;memory();return}
  }else if(room==='crossing'){
   if(!flags.choice){
    if(t-clink>9.8){audio.cue('glass');clink=t}
    return
   }
   if(to===null)walkBranch();
   if(flags.choice==='stay'){
    if(x>=meetAt)sayHere([['her','还有呢？'],['me','……别走。'],['me','要不，带我一起走吧。']],'stay');
    return
   }
   if(x<=225&&!flags.called){dir=1;sayHere([['her','这次，不等我了吗？']],'turned');return}
   if(x<=148&&flags.called){dir=-1;sayHere([['me','……我已经等了很久了。']],'leave');return}
  }else if(room==='atbar'){
   if(flags.awake&&x<68){audio.cue('door');run('outside');return}
  }else if(room==='afterhall'){
   if(flags.justRead&&Math.abs(x-(exhibits[flags.justRead-1]?.u||927))>55)flags.justRead=0;
   const i=flags.inspectAt-1;
   if(flags.inspectAt&&to===null){
    flags.inspectAt=0;
    if(i===4&&Math.abs(x-927)<8){audio.cue('rainKeys');flags.justRead=5}
    else if(i<4&&Math.abs(x-exhibits[i].u)<48){flags.justRead=i+1;inspect(i);return}
   }
   if(x>=1184){go('master',362);return}
  }else if(room==='master'){
   if(x<104){go('afterhall',1124);return}
   if(x>=713&&x<=804){film(player()?'received':'lost',2.7,'note','tape');return}
  }
  hint()
 }
 function mist(a,white=false){
  if(a>0){c.save();c.globalAlpha=fade01(a);box(0,0,W,H,white?'#fff9eb':'#030812');c.restore()}
 }
 function light(u,v){
  v=Math.round(v+2*Math.sin(3*t));u=Math.round(u);
  glow(u,v,19,'#e9b36396');poly([u-5,v,u,v-7,u+5,v,u,v+7],'#fff2c4');
  poly([u-3,v,u,v-4,u+3,v,u,v+4],'#805330')
 }
 function caption(top,bottom,alpha){
  if(alpha<=0)return;
  c.save();c.globalAlpha=alpha;
  c.translate(320,79);c.scale(1,.3);glow(0,0,178,'#030810ed');c.scale(1,1/.3);
  c.shadowColor='#050917';c.shadowOffsetX=1;c.shadowOffsetY=1;
  txt(top,0,-12,11,'#e8c797',font,'500');txt(bottom,0,13,19,'#f6eed9',font,'600');c.restore()
 }
 function umbrella(u,v,scale=1,shared=false,lean=0){
  c.save();c.translate(u,v);c.scale(scale,scale);
  const sway=.018*Math.sin(2*t);
  c.rotate((shared?-.04:-.085)+sway-lean*.24);
  c.translate(0,25);
  line(0,-89,0,-16,'#141b27',2);line(0,-88,0,-16,'#c1c0b4');
  line(0,-16,3,-13,'#333446',2);line(3,-13,6,-16,'#222034',2);
  box(6,-19,2,4,'#76524a');box(-1,-91,3,6,'#ceb093');
  const rim=[-43,-34,-18,0,18,34,43];
  for(let i=0;i<6;i++){
   const a=rim[i],b=rim[i+1];
   const edge=q=>-58+q*q/515;
   const pts=[a,edge(a),a*.86,-69,a*.51,-79,0,-85,b*.51,-79,b*.86,-69,b,edge(b),(a+b)/2,edge((a+b)/2)-3];
   poly(pts,['#354456cf','#536779c4','#9ab8c4bf','#819caccc','#58728db9','#4a617793'][i]);
   for(let j=0;j<16;j+=2)line(pts[j],pts[j+1],pts[(j+2)%16],pts[(j+3)%16],j<4?'#f8dda6b8':'#d3e3ea95');
   box(a,edge(a),1,2,'#f8e2af');
   const drop=(t*2.3+i*3.18)%4;if(drop<.33)box(a,edge(a)+drop*62,1,2,'#d9edffbc')
  }
  c.restore()
 }
 function her(u,d=1,pace=0,phase=0,opacity=1,shared=false,lean=0){
  c.save();c.globalAlpha=opacity;
  const hand=[u+(13+lean*2)*d,211+Math.sin(2*t)*.7-Math.cos(phase*2)*pace];
  person(u,1,phase,d,1.085,pace,0,true,0,{hand,look:.02-.07*lean});
  umbrella(hand[0],hand[1],shared?1.26:1,shared,lean);
  dot(hand[0],hand[1],2,'#ddaa83');
  c.restore()
 }
 function caseWalk(u,v,dir,amount,phase){
  chaseArt.bag(c,Math.round(u),v,{t,dir,motion:amount,phase})
 }
 function road(k,a){
  const camera=Math.round(cam),i=beat(),y=herX();
  rainRoad.draw(c,camera,t);
  if(mode==='cover'){her(505,1);rainRoad.front(c,0,t);vignette();return}
  if((i>=2||t-canAt<6)&&camera<985){
   for(const j of [0,1]){
    const u=951+j*10-camera,h=246-13*(1-curve((t-canAt-.16*j)/.31));
    box(u,h,7,10,'#161d2d');box(u+1,h+1,5,8,j?'#a54737':'#755042');box(u+1,h+2,5,3,'#efd8ab');box(u,h,7,1,'#e7e4c6')
   }
  }
  her(Math.round(y)-camera,1,herSpeed/84,stepAngle(y-stops[0]),i===3?1:.97);
  // It runs ahead one last time, then turns back towards the live sound.
  const retreat=i===3;
  const elapsed=t-caseAt,fallBack=curve((elapsed-.95)/1.22);
  const bagX=retreat?1171+326*curve(elapsed/1.42)-112*fallBack:x-44;
  const bagPace=retreat?curve(elapsed/.26)*(1-curve((elapsed-1.97)/.23)):motion;
  caseWalk(bagX-camera,270,retreat&&elapsed>1.28?-1:1,bagPace,retreat?elapsed*15:stride);
  person(Math.round(x)-camera,0,stride,dir,1.075,motion,sprint);
  rainRoad.front(c,camera,t);vignette();
  if(mode==='play'&&y-camera>628)light(606,158);
  if(mode==='play')caption('第 五 章','在那天回不去的路上',curve((t-arrived)/.5)*curve((3-t+arrived)/.65))
 }
 // The two reaction shots and the hand insert interrupt a continuous, live
 // walk. All pose and camera values are a function of saved film time.
 function bars(height){
  box(0,0,W,height,'#050812');box(0,H-height,W,height,'#050812')
 }
 function roomCamera(zoom,u,v){
  c.save();c.translate(320,180);c.scale(zoom,zoom);
  c.translate(-clamp(u,320/zoom,640-320/zoom),-clamp(v,180/zoom,360-180/zoom))
 }
 function closeShot(index,age){
  const src=index===0?shots.meet:shots.shelter;
  if(!src)return false;
  c.drawImage(src,0,index===2?360:0,W,H,0,0,W,H);
  const blink=.5+.5*Math.sin(t*2.75);
  if(index===0){
   glow(175,103,31,'rgba(248,201,138,'+(.15+.15*blink)+')');
   glow(563,167,9,'rgba(231,77,57,'+(.52*blink**7)+')')
  }else if(index===1){
   glow(452,171,14,'rgba(239,76,44,'+(.59*blink**7)+')');
   glow(232,119,3,'rgba(255,238,211,'+(.12+.29*blink)+')')
  }else glow(222,113,54,'rgba(241,184,118,'+(.13*blink)+')');
  // Beads form on the ribs, detach, and accelerate through the foreground.
  const tips=index===0?[[180,128],[256,129],[295,120],[501,102],[558,90]]:
    index===1?[[416,65],[483,63],[282,218],[178,191]]:[[280,335],[134,231],[235,233],[358,252]];
  for(let i=0;i<tips.length;i++){
   const [u,v]=tips[i],f=(age*.89+i*.37+.29)%1;
   const d=Math.max(0,f-.37),y=v+720*d*d;
   box(u-d*4,y,1,2+9*d,'#ccedffcf');box(u-1-d*4,y+1,3,1,'#abd6ec85')
  }
  // Rain traces the terminal windows behind the actors and the wet umbrella.
  const glass=index===0?[[190,277,150],[535,625,119]]:
    index===1?[[330,462,109]]:[[51,170,32],[421,582,38]];
  for(const [l,r,top] of glass)for(let j=0;j<17;j++){
   const y=top+((t*(19+21*rnd(j+3))+rnd(j+14)*141)%140);
   const u=l+(r-l)*rnd(j+l);
   box(u,y,1,2,'#cde6f239');box(u,y-10,1,10,'#cde6f213')
  }
  vignette();bars(18);return true
 }
 function meeting(a){
  if(a>=.74&&a<1.99&&closeShot(0,a-.74))return;
  if(a>=1.99&&a<3.16&&closeShot(1,a-1.99))return;
  if(a>=5.06&&closeShot(2,a-5.06))return;
  // The first step stalls. After the reverse shot the two hands meet at
  // one shared point on the shaft. The umbrella pivots around that point.
  const turn=curve((a-.18)/.67),q=curve((a-3.34)/.98),raise=curve((a-4.01)/.86);
  const zoom=a<3.16?1+.46*curve(a/.95):2.04+.41*curve((a-3.16)/2.1);
  roomCamera(zoom,blend(320,terminal.her-28,curve(a/.93)),blend(180,208,curve(a/.93)));
  rainRoad.draw(c,terminal.camera,t);
  const ux=meetAt+30*q,uy=terminal.her-3*raise;
  const f=a<1?1:-1;
  const hx=uy+f*(13+2*raise),hy=211-6*raise+Math.sin(2*t)*.49;
  const femaleHand=[hx,hy],maleHand=[blend(ux+3,hx-1,raise),blend(231,hy-3,raise)-Math.sin(Math.PI*raise)*3];
  person(uy,1,0,f,1.085,0,0,true,0,{hand:femaleHand,look:-.13*turn+.1*raise,lean:.03*raise});
  person(ux,0,stepAngle(30*q),1,1.075,.59*Math.sin(Math.PI*q),0,true,0,
   {hand:maleHand,look:.1-.18*turn+.16*raise,lean:.046*Math.sin(q*Math.PI)});
  umbrella(hx,hy,1+.13*raise,false,1-.57*raise);
  dot(hx,hy,2.05,'#dfac8f');
  if(raise>.94)dot(hx-1,hy-3,2.15,'#d69c79');
  caseWalk(terminal.bag,270,-1,0,0);
  rainRoad.front(c,terminal.camera,t);c.restore();vignette();bars(18*curve(a/.69))
 }
 function walkTogether(a){
  // Follow them past the same row of windows, leaving the suitcase behind.
  const p=curve(a/4.4),distance=35*(a-.23*(1-Math.exp(-a/.23)));
  const u=meetAt+30+distance,v=u+26,walk=curve(a/.42);
  const phase=stepAngle(distance),lift=Math.cos(phase*2)*walk;
  const hand=[u+14,205-lift*.78];
  roomCamera(2.15-1.15*p,blend(terminal.her-12,320,p),blend(209,180,p));
  rainRoad.draw(c,terminal.camera,t);
  caseWalk(terminal.bag,270,-1,0,0);
  person(v,1,phase+1.12,1,1.085,.84*walk,0,true,0,{look:-.065*Math.sin(a*1.42),lean:.012});
  person(u,0,phase,1,1.075,.86*walk,0,true,0,{hand,look:.08-.12*curve((a-.4)/.94)});
  umbrella(hand[0],hand[1],1.19,true,.04+Math.sin(phase)*.048);
  dot(hand[0],hand[1],2,'#deb08f');
  rainRoad.front(c,terminal.camera,t);c.restore();
  vignette();bars(18*(1-p));mist(curve((a-3.36)/1.04),true)
 }
 function departure(a){
  // On the other route the footsteps stop for a glance back. She stays
  // where she was, slowly lowering the umbrella as the bar comes into view.
  const head=curve((a-.09)/.34)-curve((a-.89)/.33),p=curve((a-1.04)/1.69);
  const distance=65*p,step=Math.sin(p*Math.PI);
  roomCamera(1+.15*curve(a/1.69),320-73*p,180+9*p);
  rainRoad.draw(c,terminal.camera,t);
  her(terminal.her,-1,0,0,1-curve((a-1.19)/1.36),false,1-curve((a-.54)/1.1));
  const u=148-distance,trail=terminal.bag-distance;
  caseWalk(trail,270,-1,step,stepAngle(distance));
  person(u,0,stepAngle(distance),head>.51?1:-1,1.075,step,0,true,0,{look:.11-.17*head});
  rainRoad.front(c,terminal.camera,t);c.restore();
  vignette();mist(curve((a-2.06)/.94))
 }
 function fork(k,a){
  if(k==='received'){storyStage.deck(k,a);return}
  if(k==='lookback'){meeting(a);return}
  if(k==='sideBySide'){walkTogether(a);return}
  if(k==='gone'){departure(a);return}
  rainRoad.draw(c,terminal.camera,t);
  const lean=flags.choice||mode==='play'?1:flags.offered?curve(a/.7):0;
  her(terminal.her,1,0,0,1,false,lean);
  if(mode!=='cover'){
   caseWalk(terminal.bag,270,-1,0,0);
   person(x,0,stride,dir,1.075,motion,sprint);
   if(mode==='play'&&!flags.choice){
    const pulse=Math.sin(t*2.7);
    glow(terminal.bag,246,28,'rgba(255,204,126,'+(.21+.1*pulse)+')');
    glow(terminal.her,195,49,'rgba(220,248,255,'+(.15+.063*pulse)+')')
   }
  }
  rainRoad.front(c,terminal.camera,t);vignette();
  if(mode==='play'&&!flags.choice){
   caption('终　章','雨 中 雨',curve((t-arrived)/.45)*curve((3.35-t+arrived)/.61));
  }
 }
 function home(k,a){
  if(k==='alone'){
   const p=curve(a/4),u=109+312*p;
   rainRoad.draw(c,0,t);bagOffset=-21;person(u,0,37*p,1,1.08,.8,0);
   rainRoad.front(c,0,t);vignette();mist(1-curve(a/.63));mist(curve((a-2.42)/1));return
  }
  const sitting=!flags.awake;
  c.save();
  if(sitting){c.translate(310,192);c.scale(1.72,1.72);c.translate(-284,-194)}
  backdrop('bar',1216,backbar);
  castDraw(c,'barkeeper',333,243,-1,t,0,0,speaking==='barkeeper');
  backdrop('barfront',480,barFront);
  if(sitting){
   stool(262);
   storyStage.bag(195,219,.99);
   seated(1,0,0,0,k==='sleep'?1:k==='rise'?1-curve(a/1.05):0,true,false)
  }else{
   light(54,142);drawHero(x)
  }
  c.restore();vignette()
 }
 function cabinet(k,a){
  if(k==='keys'||mode==='end'&&!player()){
   c.save();c.translate(320,172);c.scale(1.4,1.4);c.translate(-1002,-174);
   c.save();c.translate(640,0);hallScene(c,t,640);c.restore();
   pianoScene(c,t,mode!=='end'&&a<2.45,false,.15);c.restore();
   vignette();if(mode!=='end')mist(1-curve(a/.68));return
  }
  if(['received','lost','label'].includes(k)||mode==='end'){
   storyStage.deck(player()?'received':'lost',Math.max(0,a));
   if(k==='label'){
    c.save();c.globalAlpha=curve(a/.55);c.translate(177,207+42*(1-curve(a/.78)));c.rotate(-.053);
    box(-89,-19,179,39,'#141719');box(-84,-16,168,33,'#d2b78c');box(-81,11,163,1,'#9a6853');
    txt('雨中雨　·　DEMO 01',0,5,14,'#362b29',font,'600');c.restore()
   }
   return
  }
  const camera=Math.round(cam);
  c.save();
  if(room==='afterhall'){
   hallScene(c,t,camera);c.translate(-camera,0);
   exhibits.forEach(({u},i)=>{if(u>camera-65&&u<camera+705)exhibit(u,i)});
   unplayedPiano(c,t);
   box(1195,128,42,17,'#0c1516');surround(1196,129,40,15,'#938772');
   txt('录音室',1216,140,10,'#d9d9bf',font,'500');
   if(mode==='play'){
    light(1216,111);
    if(!flags.sawCabinet)light(782,99)
   }
  }else{
   c.translate(-camera,0);storyStage.roomArt('studio');
   if(mode==='play'){light(765,120);light(85,120)}
  }
  hostDraw(c,Math.round(x),269,dir,t,stride,motion,speaking==='menni');
  c.restore();vignette();
  if(mode==='play'&&room==='afterhall')caption('尾　声','馆　长',curve((t-arrived)/.48)*curve((2.8-t+arrived)/.55))
 }
 function paint(k,a){
  if(room==='riverside')road(k,a);
  else if(room==='crossing')fork(k,a);
  else if(room==='atbar')home(k,a);
  else cabinet(k,a)
 }
 return {rooms,terminal,cover,enter,run,hud,click,hint,action,tick,paint,prepare,reset,choose,key,followSpeed,limitStep}
})();

;
// Chapters III and IV share the original controller, camera, saves and dialogue.
const afterHours=(()=>{
 const dreams=lookingGlass.doors;
 const sizes={riverside:1920,crossing:640,atbar:640,afterhall:1280,master:1280,foyer:640,dream:1152,garden:1152,clock:1152,sea:1152,post:1152,moon:1152,pier:1152,manor:1040,cloak:960,kitchen:972,store:960,ball:1248,library:1088,studio:1280};
 const rooms={riverside:'沿江路',crossing:'雨中雨',atbar:'夜航酒吧',afterhall:'闭馆后',master:'录音室',foyer:'失物招领处',dream:'倒悬车站',garden:'蘑菇茶园',clock:'钟楼',sea:'空中海',post:'流星邮局',moon:'月亮洗衣房',pier:'雨伞码头',manor:'庄园前庭',cloak:'衣帽间',kitchen:'后厨',store:'旧储藏室',ball:'假面舞会',library:'伯爵书房',studio:'私人录音室'};
 const suits=['旅客','报童','侍者','贵族'];
 const chapter=r=>r==='riverside'?5:rainEnd.rooms.includes(r)?6:r==='foyer'||dreams[r]?3:sizes[r]?4:(r==='hall'||r==='salon')?2:1;
 let reel='',at=0,wait=null,modal='',shelf=0,selection=0,exposure=-20,activeLine=null,queuedFace='',zoom=0;
 let introAt=-20,introN=0,current=null;
 const castNames=masqueCast.ids;
 const paintFace=id=>{
   if(id==='count'){faces.count='count.jpeg';return}
   if(!castNames.includes(id))return;
   let canvas=masqueCast.portrait(id);
   if(canvas&&!faces[id]){
    faceCanvases[id]=canvas;faces[id]=canvas.toDataURL();
   }
 };
 function reset(){
  rainEnd.reset();
  reel='';at=t;wait=null;introAt=-20;activeLine=null;queuedFace='';zoom=0;current=null;
  wonderTicket.close();wonderPlay.reset();modal='';$('chapters').hidden=$('catalogue').hidden=$('costume').hidden=$('dress').hidden=true
 }
 function cover(n){
  if(n>=5){rainEnd.cover(n);return}
  view=n===3?'third':'fourth';chapterNow=n;
  room=n===3?'dream':'ball';x=n===3?150:523;cam=n===3?0:420;
  $('eyebrow').textContent='第'+(n===3?'三':'四')+'章';
  $('titlename').textContent=n===3?'爱丽丝卿':'假贵族';
  $('switch').textContent='返回第一章';$('switch').setAttribute('aria-label','返回第一章');
  $('cover').classList.add('part2');const v=saved(n);
  $('restart').hidden=!v;$('caption').textContent=v?'继续游戏':'开始游戏'
 }
 function startAfter(n,resume){
  const d=resume?saved(n):null;
  reset();flags=d?.flags||{};story=[];endSay=null;expanded=false;paused=false;speaking='';walked=true;
  // Earlier saves used the count for the present-day curator as well.
  for(const line of d?.beat?.rows||[]){
   if(line[0]==='count'&&(line[3]==='门尼'||line[3]==='门尼 · 广播'))line[0]='menni'
  }
  if(d?.room==='atbar'&&flags.waking==null){
   flags.waking=d.film?.key==='rise'||d.beat?.key==='up'
  }
  // A pre-airport save used a street camera and a later cut of the wake song.
  if(d&&n===6&&!d.terminal){
   if(d.room==='crossing'&&!flags.choice)d.x=rainEnd.terminal.him;
   if(flags.outcome==='escape'&&d.music>0)d.music+=49.29;
   if(d.film?.key==='label'&&d.film.next==='r.finish')d.film.next='r.submit'
  }
  // Restore the deck state separately from the playback position.
  if(d&&n===6&&flags.tapeResult==null){
   const pastResult=d.film?.age>=storyStage.resultAt;
   flags.tapeResult='';
   if(flags.outcome==='stay'&&(d.room==='afterhall'||d.room==='master'||d.film?.key==='received'&&pastResult))flags.tapeResult='received';
   if(flags.outcome==='escape'&&d.room==='master'&&(flags.rolled||d.beat?.key==='lost'||d.film?.key==='keys'||d.film?.key==='lost'&&pastResult)){
    flags.tapeResult='lost'
   }
  }
  audio.wake();chapterMusic.unlock();audio.suspend(false);chapterMusic.suspend(false);
  $('shade').style.opacity=0;
  if(d)place(d.room,d.x,d);
  else if(n>=5)place(n===5?'riverside':'crossing',n===5?186:rainEnd.terminal.him);
  else {
   place(n===3?'foyer':'manor',n===3?205:211);
   introAt=t;introN=n;
  }
 }
 function enter(load){
  const n=chapter(room),crossed=n!==chapterNow;
  if(crossed&&!load){introAt=t;introN=n}
  wonderPlay.reset();chapterNow=n;flags['been_'+room]=true;view=n===3?'third':'fourth';expanded=false;walked=true;
  at=t;wait=null;reel='';current=null;zoom=0;activeLine=null;speaking='';queuedFace='';
  if(n>=5){
   rainEnd.prepare();
   if(load?.film){const f=load.film;cinema(f.key,f.left,f.next);at=t-f.age;wait.seconds+=f.age;return}
   if(load?.beat){const b=load.beat;perform(b.key,b.rows,b.next,b.time);return}
   rainEnd.enter(load);return
  }
  if(room==='foyer'){dreamFoyer.enter(load?.foyer);return}
  if(n===3){wonderPlay.enter(room,load?.chase);return}
  if(load?.beat){const b=load.beat;perform(b.key,b.rows,b.next,b.time);return}
  if(room==='studio'&&!flags.inside){
   flags.inside=true;
   perform('',[['me','这里……怎么全是磁带？'],['me','每一盒，都贴着博物馆的编号。'],['me','只空了一个位置。……《雨中雨》，等待录制？']])
  }
 }
 function snapshot(d){
  if(chapterNow===6)d.terminal=true;
  if(chapterNow>=5&&mode==='cinema'&&wait){d.film={key:reel,age:t-at,left:Math.max(.001,wait.seconds-t+at),next:wait.then};return}
  if(room==='foyer'){d.foyer=dreamFoyer.snapshot();return}
  if(chapterNow===3){d.chase=wonderPlay.snapshot();return}
  if(mode==='talk'&&activeLine){
   d.beat={key:reel,rows:[activeLine,...story],next:current,time:Math.min(6,t-at)}
  }
 }
 function speak(id,text){
  paintFace(id);queuedFace=id;
  if(reel==='handoff'&&id!=='me')dir=id==='waiter'?-1:1;
  activeLine=[id,text,'',null];
  if(id==='boy'&&flags.knowsName)activeLine[3]='门尼';
 }
 function preserve(row){if(chapterNow>=3&&row)activeLine=[row[0],row[1],'',row[3]]}
 function perform(key,rows,next='',time=0){
  reel=key;at=t-(time||0);current=next;wait=null;
  if(key){audio.room(musicRoom(key));chapterMusic.room(musicRoom(key))}
  say(rows,()=>{const done=current;current=null;activeLine=null;if(done)beat(done);else reel=''})
 }
 const musicRoom=k=>({market:'market',dance:'ball',turn:'ball',alarm:'mirrorfilm',crack:'mirrorfilm',take:'mirrorfilm',first:'mirrorfilm',listen:'mirrorfilm',deck:'studio',last:'studio'})[k]||room;
 function cinema(k,seconds,then,cue){
  freeze();mode='cinema';reel=k;at=t;wait={seconds,then};audio.room(musicRoom(k));chapterMusic.room(musicRoom(k));if(cue)audio.cue(cue);ui()
 }
 function beat(name){
  if(name.startsWith('r.')){rainEnd.run(name.slice(2));return}
  switch(name){
   case 'give':flags.taken=true;dir=1;cinema('carry',1.57,'admit','stamp');break;
   case 'admit':reel='';go('cloak');break;
   case 'market':cinema('market',1.08,'voices','bell');break;
   case 'voices':perform('market',[
    ['girl','昨天那首歌呢？'],
    ['boy','昨天我唱了十七首。'],
    ['girl','唱到一半，卖鱼的把电拔了那首。'],
    ['boy','……你昨天也在？'],
    ['girl','我天天都在。你唱歌的时候，倒是抬头看看呀。'],
    ['boy','那，今天唱完了你再走。'],
    ['girl','好。你叫什么？'],
    ['boy','门尼。白天送报，晚上在这儿。']
   ],'returnGuitar',1.08);break;
   case 'returnGuitar':flags.knowsName=flags.guitar=true;cinema('market',.58,'afterGuitar');break;
   case 'afterGuitar':audio.room(room);chapterMusic.room(room);perform('',[['me','门尼……原来那顶帽子是他的。'],['me',flags.inviteSeen?'这半张，正好能拼上书房那张请柬。':flags.heard?'琴盒里有半张请柬。去书房看看。':'琴盒里有半张请柬。换上侍者服，去舞厅打听打听。']]);break;
   case 'dance':cinema('dance',1.22,'vow','bell');break;
   case 'vow':perform('dance',[
    ['girl','伯爵先生，能请您唱首歌吗？'],['count','你以前没这么叫过我。'],
    ['girl','我叫了三遍门尼，你都没回头。'],
    ['girl','还记得卖场门口那首歌吗？'],['count','当然。'],
    ['girl','那唱给我听听。'],['count','……']
   ],'toast',1.22);break;
   case 'toast':perform('turn',[
    ['lord','诸位，敬我们的伯爵！','glass'],['count','承蒙各位厚爱。'],
    ['lord','伯爵，往这边看！']
   ],'alarm');break;
   case 'alarm':cinema('alarm',2.6,'crack','alarm');break;
   case 'crack':cinema('crack',2.1,'glassTalk','snap');break;
   case 'glassTalk':perform('crack',[
    ['boy','今天唱完了你再走。','', '镜子里的门尼'],['count','……后面那一段，我怎么也想不起来了。'],
    ['count','你还会唱。']
   ],'take',2.1);break;
   case 'take':cinema('take',2.55,'first','nightcase');break;
   case 'first':cinema('first',2.45,'sample','tape');break;
   case 'sample':perform('first',[['count','……是这段。'],['count','原来，歌是这么来的。']],'insight',2.45);break;
   case 'insight':flags.first=true;cinema('listen',1.25,'passage','door');break;
   case 'passage':audio.room(room);chapterMusic.room(room);perform('',[['me','馆里第一件藏品……是以前的门尼。原来他也把什么留在了这里。'],['me','镜子后面有声音。是我的箱子！','knock']]);break;
   case 'deck':cinema('deck',2.4,'broadcast','tape');break;
   case 'broadcast':perform('deck',[
    ['me','……这是我的箱子。'],['me','三下。停了半拍，又是一下。'],['me','……跟我一路拖箱子的声音一样。'],['me','这些歌，都是这么来的？'],
    ['menni','这半拍，还是空着好。','','门尼 · 广播'],
    ['me','所以……你把我带到这里，就是为了写歌？'],['menni','嗯。','','门尼 · 广播'],
    ['me','用我的命？'],['menni','准确地说，是你的灵魂。','','门尼 · 广播']
   ],'close',2.4);break;
   case 'close':rainRoad.prepare();cinema('last',1.75,'rewind','tape');break;
   case 'rewind':perform('deck',[
    ['me','这…这是梦？','','我 · 录音'],
    ['me','……那我是不是还能再见她一面？','','我 · 录音'],
    ['me','我没说过这句话。'],
    ['menni','我知道。','','门尼 · 广播'],
    ['menni','我等的就是你没说出口的那句。','','门尼 · 广播']
   ],'road',2.6);break;
   case 'road':flags.sawEnd=true;transition('riverside',186);break;
   case 'end':beat('close');break;
  }
 }
 function returnStudio(){audio.wake();chapterMusic.unlock();reset();flags.inside=true;place('studio',733)}
 function go(dest){
  if(dreams[dest]){
   if(!flags.route){
    const prior=saved(3);
    if(prior?.room==='foyer'){transition('foyer',205);return}
    if(prior?.flags?.route){
     // Rejoin a saved chase without replacing any of the manor's story flags.
     for(const [key,value] of Object.entries(prior.flags))
      if(key==='route'||key==='trips'||/^(wonder_|best_)/.test(key)||key.startsWith('been_')&&dreams[key.slice(5)])flags[key]=value;
     dest=prior.room
    }else if(prior){
     Object.assign(flags,prior.flags);wonderPlay.plan(prior.room);dest=prior.room
    }else dest=wonderPlay.plan()[0]
   }
   transition(dest,107);return
  }
  const back=room;reel='';const p=spots(dest).find(d=>d[0]==='to-'+back);
  const u=p?p[1]:dest==='manor'?112:66;
  const gap=dreams[dest]?75:74;
  const land=clamp(u+(u>sizes[dest]*.53?-gap:gap),30,sizes[dest]-30);
  transition(dest,land)
 }
 function lineTalk(...rows){perform('',rows)}
 function arrival(){
  if(flags.taken){go('cloak');return}
  perform('handoff',[
   ['waiter','先生，箱子交给我就好。'],['me','等等，我还没说要进去呢。'],
   ['steward','先生，您的行李已经决定了。'],['me','我连名字都没报，怎么就替我寄存了？'],
   ['steward','凭寄存牌。先进衣帽间，挑件合适的衣服。'],['me','没有寄存牌，却要拿身份来换。'],['waiter','送报的从镜子里进。您要找落下的东西，先去后厨问问。']
  ],'give')
 }
 function visitLady(){
  if(flags.suit===2){
   flags.heard=true;
   perform('',[
    ['lady','放这儿就行。谁把行李箱拖进伯爵的书房了？'],
    ['lord','老规矩，镜子后头。'],['lady','他把钥匙搁哪儿了？'],
    ['lord','哪有什么钥匙。穿件像样的衣服，门就开了。'],
    ['lady','当心那个侍者。'],['lord','侍者？这里又没有旁人。']
   ]);return
  }
  if(flags.suit===3){
   lineTalk(['lady','我每年都在这儿遇见您。'],['me','可我是头一回来。'],['lady','那我可真有先见之明。']);return
  }
  lineTalk(['lady','小报童，你挡着我的狗了。'],['me','您手里只牵着根绳子。'],['lady','乖，你看他多安静。'])
 }
 function visitLord(){
  if(flags.suit===3){
   lineTalk(['lord','尊敬的先生！您今天的气色真好。'],['me',flags.snubbed?'……咱俩三分钟前刚见过。':'我们见过吗？'],['lord','我向来只认得体面人。'],['me','换了一身衣服，连我踩过的那只脚也改口了。']);return
  }
  if(flags.suit===2){visitLady();return}
  flags.snubbed=true;lineTalk(['lord','离远点，你把我的鞋弄脏了。'],['me','是您踩在我的脚上了。'],['lord','报童也敢和我讲道理？'])
 }
 function libraryDoor(){
  if(!flags.heard){lineTalk(['me','门把手没有锁孔。'],['me','穿上侍者的衣服，去听听客人们在聊什么。']);return}
  if(flags.suit!==3){lineTalk(['me','门上的铜牌刻着「仅限贵宾」。换身礼服试试。']);return}
  go('library')
 }
 function faceGlass(){
  if(!flags.inviteSeen){lineTalk(['me','两面镜子都照不出人。桌上好像有封信。']);return}
  if(!flags.guitar){lineTalk(['me','镜面上结了一层雾，隐约能看见一把吉他。'],['me','戴上报童帽，去后厨旁边的储藏室看看。']);return}
  if(flags.first){go('studio');return}
  beat('dance')
 }
 function spots(r){
  const list=[];
  const obj=(id,u,title,fn,y=143,w=46,offset=-48)=>list.push([id,u,u+offset,title,fn,w,y]);
  const portal=(u,dest,act=()=>go(dest),label='去'+rooms[dest])=>obj('to-'+dest,u,label,act,98,51,0);
  if(dreams[r])return list;
  switch(r){
   case 'manor':
    {const back=flags.route?.[2];portal(122,back||'sea',()=>go(back||'sea'),back?'回到'+rooms[back]:'回到爱丽丝卿')}
    obj('coach',338,'敲敲车门',()=>lineTalk(['me','里面有人吗？','knock'],['me','……里面也有人在敲门。','knock']),120,90);
    obj('steward',753,'同管家说话',arrival,137,45,-54);
    portal(859,'cloak',arrival,'进入庄园');if(!flags.taken)list[list.length-1][2]=699;break;
   case 'cloak':
    portal(61,'manor');
    obj('rack',270,'挑选衣服',costume,106,84);
    portal(481,'kitchen',()=>{if(flags.suit===1||flags.suit===2)go('kitchen');else lineTalk(['me','镜子里有条窄廊。门边钉着送报和送餐的时刻表。'],['me','左边的衣架上，好像有顶报童帽。'])},'走进镜中后厨');
    obj('waiter',720,'打听寄存牌',()=>lineTalk(['waiter','报童往镜子里走，客人上右边的舞厅。'],['me','我的箱子呢？'],['waiter','已经有专人替您称重了。'],['me','柜台上压着一张行李牌：收件人：伯爵／品名：尚未完成的作品。'],['me','一个行李箱，怎么就成了作品？']),142,47);
    portal(907,'ball',()=>{if(!flags.suit){lineTalk(['waiter','穿成这样出去，别人会以为您是来找人的。'],['me','……我来找箱子的。'],['waiter','那也先到左边衣架挑一件。']);return}go('ball')});break;
   case 'kitchen':
    portal(57,'cloak');
    obj('kettle',188,'听听水壶',()=>lineTalk(['me','炉火还亮着，壶里却结了冰。','glass'],['me','壶盖内侧贴着一张纸：客人说热，便是热。']),124,57);
    obj('cook',549,'和厨娘说话',()=>lineTalk(['cook','来得正好，帮我瞧瞧今天的报纸。'],['me','您要看什么新闻？'],['cook','明天的。昨天那份我已经看过两回了。'],['cook','右头储藏室，只让送报的小子进。']),143,57);
    portal(915,'store',()=>flags.suit===1?go('store'):lineTalk(['cook','送报的才能进去，帽子戴上。']));break;
   case 'store':
    portal(74,'kitchen');
    obj('bike',322,'翻看车上的旧报纸',()=>{flags.bike=true;lineTalk(['me','这顶帽子……我在博物馆里见过。'],['me','送报单上写着「门尼」。最后一站，是这座庄园。'],['me','他把送报的路线画在纸背，偏偏有一条通往卖场。那是去唱歌的路吧？'])},109,106);
    obj('guitar',693,flags.guitar?'再听那晚的故事':'拨一下琴弦',()=>beat('market'),74,69);
    obj('news',884,'摸摸报纸',()=>lineTalk(['me','最上面一摞还没干。'],['me','「本报明日停刊，详情请见明日本报。」']),120,52);break;
   case 'ball':
    portal(81,'cloak');
    obj('server',230,'问问侍者',()=>lineTalk(['waiter','夫人怕酒，每回都点空杯。'],['me','那她怎么也喝醉了？'],['waiter','怕扫大家的兴。']),144,47);
    obj('lord',427,'拜会戴礼帽的先生',visitLord,133,56);
    obj('lady',572,flags.suit===2?'端酒，听客人闲谈':'同夫人搭话',visitLady,130,57,54);
    if(!flags.first)obj('count',865,'走近伯爵',()=>lineTalk(['me','……门尼？'],['count','您认错人了。'],['me','您看都没看我一眼。'],['count','这儿没人这么叫我。']),132,57);
    obj('fire',997,'看壁炉上的钟',()=>lineTalk(['me','分针每次走到十二，都会往后退一格。','tick']),64,56);
    portal(1170,'library',libraryDoor);break;
   case 'library':
    portal(83,'ball');
    obj('invite',347,'细看两张请柬',()=>{flags.inviteSeen=true;
     lineTalk(['me','同一个编号，两张请柬。','menu'],['me','这张是报纸裁的，反面还印着鱼价。另一张盖着金印，名字却是同一个。'],['me',flags.guitar?'和琴盒里那半张正好能拼上。':'右下角缺了一半。是谁把它撕走了？'])
    },121,81);
    obj('mirror',682,flags.first?'查看第一件藏品':'触碰古镜',()=>flags.first?lineTalk(['me','你曾是一个报童……'],['me','原来是他写给自己的。']):faceGlass(),95,77);
    if(flags.first)portal(862,'studio',()=>go('studio'),'穿过镜后的暗门');
    else obj('reflection',864,'看向另一面镜子',faceGlass,95,73);
    break;
   case 'studio':
    portal(84,'library',()=>go('library'),'返回伯爵书房');
    for(const [i,u] of [203,319,464,605].entries())obj('shelf'+i,u,['查看首张专辑','查看《剧场》','查看《贵族》','查看单曲与手稿'][i],()=>catalogue(i),69,56,-43);
    obj('recorder',765,'查看正在转动的磁带',()=>beat('deck'),111,61,-66);
    obj('mic',991,'靠近录音棚',()=>lineTalk(['me','隔音玻璃里面没人。'],['me','可我一呼吸，里面的指针就跟着动。'],['me','我屏住呼吸试试……它停了。']),79,70);
    obj('phones',1156,'拿起耳机',()=>lineTalk(['me','耳机里传来酒吧碰杯的声音。'],['me','有人在拍我的肩膀，叫我醒醒。'],['me','等等。那声音，好像不止是从耳机里传来的。']),111,62);break;
  }
  return list
 }

 // Only the next local action is shown. It is recomputed from the actual
 // room, clothes and evidence, including on backtracking and old saves.
 function guide(){
  const s=flags.suit||0;
  const step=(id,text,suit=0)=>({id,text,suit});
  const change=(n,text)=>step('dress',text,n);
  if(flags.sawEnd)return step('','自由探索');
  const needGuitar=!flags.guitar&&!flags.first;
  const needTalk=!flags.heard&&!flags.first;
  switch(room){
   case 'manor':return flags.taken?step('to-cloak','进庄园，回衣帽间'):step('steward','找门前的管家寄存行李');
   case 'cloak':
    if(!s)return step('rack','去衣架挑一顶报童帽',1);
    if(needTalk&&s===2)return step('to-ball','去舞厅听听客人聊什么');
    if(needGuitar)return s===1?step('to-kitchen','穿过落地镜，去后厨'):change(1,'戴上报童帽，去后厨');
    if(needTalk)return change(2,'换上侍者服，去舞厅打听');
    return s===3?step('to-ball','穿过舞厅去书房'):change(3,'换上贵族礼服去书房');
   case 'kitchen':
    if(!needGuitar)return step('to-cloak','从后厨回衣帽间');
    return s===1?step('to-store','进储藏室找旧吉他'):change(1,'戴上报童帽才能进储藏室');
   case 'store':return needGuitar?step('guitar','拨响木箱上的旧吉他'):step('to-kitchen','带上半张请柬，原路回后厨');
   case 'ball':
    if(needTalk)return s===2?step('lady','给执扇夫人端酒，听她说话'):change(2,'换侍者服，靠近执扇夫人');
    if(needGuitar)return step('to-cloak','回衣帽间，从镜子去后厨');
    return s===3?step('to-library','推开通往书房的门'):change(3,'换上贵族礼服进书房');
   case 'library':
    if(flags.first)return step('to-studio','穿过镜后的暗门');
    if(!flags.inviteSeen)return step('invite','看看书桌上的两张请柬');
    return needGuitar?step('to-ball','穿过舞厅，回衣帽间找报童帽'):step('mirror','触碰左边的古镜');
   case 'studio':return step('recorder','查看行李箱旁的录音机');
   default:return step('','')
  }
 }
 let nextSpot=null,edgeSpot=null;
 function lead(){
  if(chapterNow!==4||paused||mode!=='play')return;
  const g=guide();
  if(!g.id)return;
  releasePad();
  if(g.id==='dress'){costume();return}
  const target=spots(room).find(p=>p[0]===g.id);
  if(target)interact(target)
 }
 function guidance(){
  edgeSpot=null;
  if(!nextSpot||chapterNow!==4)return;
  const u=Math.round(nextSpot[1]-cam);
  const edge=u<19||u>621;
  const right=u>320;
  const a=edge?(right?610:30):u;
  const b=(edge?175:Math.max(76,nextSpot[6]-7))+Math.round(2.4*Math.sin(3*t));
  edgeSpot={a,b};
  c.save();c.translate(a,b);
  glow(0,0,23,'rgba(255,194,96,'+(.31+.11*Math.sin(3*t))+')');
  if(edge)c.rotate(right?-Math.PI/2:Math.PI/2);
  poly([-8,-1,0,-11,8,-1,0,10],'#120f1b');
  poly([-6,-1,0,-9,6,-1,0,7],'#ffe1a5');
  poly([-4,-1,0,-6,4,-1,0,4],'#69401d');
  poly([-2,-1,0,-4,2,-1,0,2],'#fff9d8');
  const v=10+Math.floor(1.5*Math.sin(t*4));
  poly([-5,v-2,0,v+1,5,v-2,0,v+5],'#251823');
  poly([-5,v-3,0,v,5,v-3,0,v+3],'#ffdf9f');
  c.restore()
 }
 function hud(){
  $('costume').hidden=mode!=='costume';$('catalogue').hidden=mode!=='catalogue';
  $('dress').hidden=chapterNow!==4||!flags.suit||mode!=='play'||paused||room==='studio';
  $('hud').classList.remove('wander','waking');
  const fourth=chapterNow===4;
  $('ticketBtn').hidden=chapterNow!==3||room==='foyer'||mode!=='play'||paused;
  $('ticketBtn').classList.toggle('stamped',!!flags['wonder_'+room]);
  if(chapterNow===3&&room!=='foyer'){
   const count=wonderPlay.count();
   $('ticketText').textContent='车票　'+count+' / 3';
   $('ticketBtn').setAttribute('aria-label','打开车票，已盖章 '+count+' 站');
   $('ticketBtn').classList.toggle('complete',count===3)
  }
  const goal=fourth?guide():null;
  $('hud').classList.toggle('guided',fourth);
  $('lead').hidden=!fourth||!goal.id;
  $('dress').classList.toggle('needed',goal?.id==='dress');
  nextSpot=null;edgeSpot=null;
  if(chapterNow<3)return;
  $('loc').textContent=(chapterNow===3?'爱丽丝卿':'假贵族')+'　·　'+rooms[room];
  const compact=handheld&&expanded&&!$('dress').hidden;
  $('dress').textContent=compact?'换装':suits[flags.suit||0]+' · 换装';
  $('dress').setAttribute('aria-label','当前身份为'+suits[flags.suit||0]+'，更换身份');
  if(!fourth){
   $('hud').classList.add('wander');
   if(chapterNow>=5){$('hud').classList.remove('wander');rainEnd.hud();return}
   if(room==='foyer'){dreamFoyer.hud();return}
   $('info').hidden=false;const i=flags.route?.indexOf(room)??-1;
   $('loc').textContent=(i<0?'':'第'+'一二三'[i]+'站　·　')+rooms[room];
   wonderPlay.hud();
   return
  }
  $('info').hidden=false;
  $('task').textContent=goal.text;
  $('lead').textContent=goal.id==='dress'?'换装':'带路';
  $('lead').setAttribute('aria-label',goal.text+'，'+$('lead').textContent);
  if(goal.id&&goal.id!=='dress')nextSpot=spots(room).find(p=>p[0]===goal.id);
 }
 function interact(p){
  if(!p)return;
  if(Math.abs(x-p[2])>3){walkTo(p[2],p[0]);return}
  if(Math.abs(x-p[1])>1)dir=x>p[1]?-1:1;
  p[4]()
 }
 function click(u,v){
  if(chapterNow>=5){rainEnd.click(u,v);return}
  if(chapterNow===4&&edgeSpot&&Math.abs(u-cam-edgeSpot.a)<22&&Math.abs(v-edgeSpot.b)<21){lead();return}
  if(zoom>.005){
   const [cx,cy]=storyStage.origin();
   u=cam+cx+(u-cam-cx)/(1+zoom);v=cy+(v-cy)/(1+zoom)
  }

  const list=spots(room);
  // Prefer the closest visible hotspot instead of the first overlapping hitbox.
  const candidates=list.filter(p=>Math.abs(p[1]-u)<=p[5]+(handheld?7:0)&&v>=p[6]-(handheld?38:30)&&v<=269);
  let hit=candidates.sort((a,b)=>(Math.abs(a[1]-u)+Math.abs(v-a[6])*.12)-(Math.abs(b[1]-u)+Math.abs(v-b[6])*.12))[0];
  if(!hit&&room==='manor'&&!flags.taken&&Math.abs(u-640)<62&&v>117&&v<268)hit=list.find(p=>p[0]==='steward');
  if(!hit&&room==='cloak'&&u>597&&u<672&&v<248&&v>88)hit=list.find(p=>p[0]==='rack');
  if(hit){if(Math.abs(x-hit[2])<=4)interact(hit);else walkTo(hit[2],hit[0])}else walkTo(u)
 }
 function modalClose(){
  if(!modal&&mode==='catalogue'){mode='play';ui();save();return}
  if(!modal)return;
  const back=modal;modal='';
  if(back==='chapters'){chapterIndex.close();if(!paused)audio.cue('menu');return}
  wonderTicket.close();
  mode='play';audio.cue('menu');ui();save()
 }
 function costume(){
  const want=guide().suit;
  freeze();mode=modal='costume';selection=want||flags.suit||1;
  for(let i=1;i<=3;i++)$('suit'+i).classList.toggle('recommended',want===i);
  for(let i=1;i<=3;i++)storyStage.drawSuit($('look'+i),i);
  mark();audio.cue('menu');ui()
 }
 function mark(){
  for(let i=1;i<=3;i++)$('suit'+i).classList.toggle('on',i===selection)
 }
 function wear(i){
  if(mode!=='costume')return;
  flags.suit=i;exposure=t;modalClose();audio.cue('tick')
 }
 function catalogue(i=0){
  freeze();mode=modal='catalogue';audio.cue('tick');ui();turnPage(i)
 }
 function turnPage(i){
  shelf=(i+tapeLibrary.length)%tapeLibrary.length;
  const {songs,name,year}=tapeLibrary[shelf];
  $('album').textContent=name+'　·　'+year;
  const total=tapeLibrary.slice(0,shelf).reduce((n,a)=>n+a.songs.length,0);
  $('tapes').style.setProperty('--stripe',['#907249','#805042','#8a764d','#567969','#5d697e','#64577e'][shelf]);
  $('tapes').innerHTML=songs.map((name,j)=>{
   // The cap was entered before the shelving was sorted by record.
   const n=name==='假贵族'?1:total+j+(total+j<22?2:1);
   return '<div><small>'+String(n).padStart(3,'0')+'</small>'+name+'</div>'
  }).join('');
  $('tapeCount').textContent='第 '+(shelf+1)+' / '+tapeLibrary.length+' 架'
 }
 function connect(){
  $('ticketBtn').onclick=()=>{
   if(chapterNow!==3||room==='foyer'||paused||mode!=='play')return;
   save();freeze();mode=modal='ticket';audio.cue('menu');ui();
   wonderTicket.open(flags.route,rooms,flags,room,modalClose,dest=>{
    if(!flags.route.includes(dest)||dest===room||!flags['been_'+dest])return;
    modalClose();audio.cue('stamp');
    transition(dest,107)
   })
  };
  wonderPlay.connect();
  $('lead').onclick=lead;
  $('more').onclick=$('pausedChapters').onclick=()=>{
   if((mode!=='cover'&&!paused)||modal)return;
   freeze();modal='chapters';chapterIndex.open(rooms);if(!paused)audio.cue('menu')
  };
  $('leaveDress').onclick=$('leaveTapes').onclick=$('backMenu').onclick=modalClose;
  $('dress').onclick=()=>{if(!paused&&mode==='play')costume()};
  for(let i=1;i<=6;i++){
   $('jump'+i).onclick=()=>{
    if(modal!=='chapters')return;
    // A portrait always starts at the chapter opening, even from a paused scene.
    chapterIndex.close(false);title(i);start(true)
   };
   if(i<4)$('suit'+i).onclick=()=>wear(i)
  }
  $('prevTape').onclick=()=>{turnPage(shelf-1);audio.cue('tick')};
  $('nextTape').onclick=()=>{turnPage(shelf+1);audio.cue('tick')};
  masqueCast.ready.then(()=>{for(const id of castNames)paintFace(id);
   if(castNames.includes(speaking)&&faces[speaking])$('face').style.backgroundImage='url('+faces[speaking]+')'
  })
 }
 function key(k,e){
  if(modal==='chapters')return chapterIndex.key(k,e);
  if(paused)return false;
  if(modal==='ticket'){
   if(k==='Escape'||k==='KeyT'){modalClose();return true}
   if(k==='Tab'||k==='Enter'||k==='Space')return false;
   return true
  }
  if(modal){
   if(k==='Tab'||(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(k)&&e.target.offsetHeight&&e.target.matches(':focus-visible')))return false;
   if(k==='Escape')modalClose();
   else if(modal==='catalogue'){
    if(['ArrowRight','KeyD','ArrowLeft','KeyA'].includes(k))turnPage(shelf+(['ArrowLeft','KeyA'].includes(k)?-1:1));
    else if(['Space','KeyF','Enter'].includes(k))modalClose()
   }else if(modal==='costume'){
    if(['Enter','Space','KeyF'].includes(k))wear(selection);
    else if(/^Digit[123]$/.test(k))wear(+k[5]);
    else if(['ArrowRight','KeyD','ArrowLeft','KeyA'].includes(k)){selection=((selection+(['ArrowLeft','KeyA'].includes(k)?1:0))%3)+1;mark()}
   }
   return true
  }
  if(room==='foyer')return k==='KeyT';
  if(k==='KeyT'&&mode==='play'&&chapterNow===3){$('ticketBtn').click();return true}
  if(mode==='play'&&chapterNow===3){
   if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(k)&&e.target.offsetHeight&&e.target.matches(':focus-visible'))return false;
   return wonderPlay.key(k)
  }
  if(k==='KeyG'&&mode==='play'&&chapterNow===4){lead();return true}
  if(k==='KeyC'&&!$('dress').hidden){costume();return true}
  return false
 }
 function tick(dt){
  if(wait&&t-at>=wait.seconds){const then=wait.then;wait=null;beat(then);return}
  if(chapterNow>=5){rainEnd.tick(dt,reel,t-at);return}
  if(room==='foyer'){dreamFoyer.tick(dt);return}
  if(chapterNow===3&&mode==='play'){wonderPlay.tick(dt);return}
  const focus=mode==='talk'&&(!reel||reel==='handoff')&&chapterNow===4?.30:0;
  zoom+=(focus-zoom)*(1-Math.exp(-dt*(focus?5:11)));
  if(zoom<.001)zoom=0
 }
 function paint(){
  if(chapterNow>=5){rainEnd.paint(reel,t-at);return}
  if(room==='foyer'){dreamFoyer.paint();return}
  if(chapterNow===3&&mode!=='cover'){wonderPlay.paint(c);return}
  if(queuedFace&&!faces[queuedFace]&&castNames.includes(queuedFace))paintFace(queuedFace);
  storyStage.draw(reel,t-at,zoom,at);
  if(room==='manor'&&mode==='cover')return;
  if(mode==='play'&&!paused){
   if(zoom<.03){markers(nextSpot?.[0]);guidance();hint()}
   if(t-introAt<3.55)storyStage.banner(introN,t-introAt);

   if(t-exposure<.4)wash(0,0,640,360,'#e8dab114','rgba(246,235,200,'+.12*(1-(t-exposure)/.4)+')','#fff0c800')
  }
 }
 return {perform,cinema,guide,lead,costume,catalogue,modalClose,turnPage,catalogueState:()=>({shelf,total:tapeLibrary.length,item:tapeLibrary[shelf],offset:tapeLibrary.slice(0,shelf).reduce((n,a)=>n+a.songs.length,0)}),widths:sizes,chapter,reset,connect,enter,snapshot,speak,preserve,hud,cover,start:startAfter,returnStudio,points:()=>spots(room),click,interact,tick,paint,key}
})();

;
'use strict';
const widths={street:640,bar:1216,alley:966,gate:640,hall:1280,salon:640,...afterHours.widths};
const slotKey=n=>'nightflight.after.rain.chapter'+n+(n===3?'.v2':'.v1');
const lastKey='nightflight.after.rain.last.v1';
const audio=window.soundtrack,clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
let keys={},to=null,arrive=null,vel=0,step=0,mode='cover',flags={},muted=false,paused=false,phone=false,touch=false;
let songLine=false,speaking='',story=[],endSay=null,order=0,soundAt=-10,guideX=988,guideStride=0,guidePace=0,light=0,sceneStart=0,stepOut=0,autoSave=0,walked=false;
let memorySlot={},canStore=true,lastHint='';
const roleNames={her:'她',steward:'管家',waiter:'侍者',lady:'执扇夫人',lord:'戴礼帽的先生',count:'伯爵',girl:'女孩',cook:'厨娘',boy:'报童',relic:'',me:'我',drunk:'醉汉',friend:'朋友',xue:'陌生女人',barkeeper:'调酒师',stranger:'弹琴的人',menni:'门尼'};
const faces={},faceCanvases={};
let handheld=false,expanded=false;
const heldPointers=new Map();
let padSince=0;
for(let role of ['drunk','friend','barkeeper']){let v=document.createElement('canvas');v.width=v.height=96;castPortrait(maskContext(v.getContext('2d')),role);faceCanvases[role]=v;faces[role]=v.toDataURL()}
function saved(n=chapterNow){
 try{
 let p=JSON.parse(localStorage.getItem(slotKey(n)));
 // Older builds saved an extra room after the drink. Replay the closing beat instead.
 if(n===2&&p?.room==='dream'&&p.flags){
  p.room='salon';p.x=269;p.flags.sat=p.flags.sipped=true;p.part={sipped:true,line:0};
 }
 if(p&&widths[p.room]&&p.flags&&Number.isFinite(p.x)&&n===afterHours.chapter(p.room))return p
 }catch{canStore=false}
 return memorySlot[n]
}
function lastChapter(){
 const target=location.hash.match(/^#chapter([1-6])$/);
 if(target)return Number(target[1]);
 try{return clamp(Number(localStorage.getItem(lastKey))||1,1,6)}catch{return 1}
}
function save(){
 if(!['play','talk','drinks','leaving','answer'].includes(mode)&&!(chapterNow>=5&&mode==='cinema'))return;
 let d={room,x,dir,guideX,flags:{...flags}};
 if(chapterNow>=3){afterHours.snapshot(d);d.flags={...flags}}
 d.music=chapterMusic.position();
 if(mode==='talk'&&room==='salon')d.part={sipped:!!flags.sipped,line:story.length};
 memorySlot[chapterNow]=d;
 try{localStorage.setItem(slotKey(chapterNow),JSON.stringify(d));localStorage.setItem(lastKey,String(chapterNow))}catch{canStore=false}
}
function markChapterComplete(n){
 const d=saved(n);if(!d)return;
 d.finished=true;memorySlot[n]=d;
 try{localStorage.setItem(slotKey(n),JSON.stringify(d))}catch{canStore=false}
}
function releasePad(){
 const previousButtons=[...heldPointers];
 heldPointers.clear();
 keys.left=keys.right=false;
 $('act').classList.remove('pressed');
 for(const [pointer,id] of previousButtons){
  const button=$(id);
  try{if(button.hasPointerCapture(pointer))button.releasePointerCapture(pointer)}catch{}
 }
}
function freeze(){if(chapterNow===3)wonderPlay.up();releasePad();keys={};vel=motion=sprint=0;to=arrive=null}
function layout(){
 freeze();
 handheld=handheldView.setup();
 if(!handheld)expanded=false;
 controlsText();
 ui();
 if(paused)paint()
}
function controlsText(){
 $('keys').textContent=phone?'点地面行走，点人物或物品互动。':touch?'点地面行走，点人物或物品互动。':'A / D 或方向键移动，Shift 跑，F 或空格互动。';
 $('help').textContent=phone?'点地面行走，点酒吧的门进入':touch?'点地面行走，点酒吧的门进入':'A / D 移动　·　F 互动　·　也可以直接点击场景';
}
function ui(){
 $('game').classList.toggle('crossroads',room==='crossing');
 $('game').classList.toggle('archive',inMuseum()||room==='gate'||chapterNow>=3);
 $('cover').hidden=mode!=='cover';$('talk').hidden=mode!=='talk';$('hud').hidden=mode!=='play'||paused;$('over').hidden=mode!=='end';
 $('drinks').hidden=mode!=='drinks';$('pause').hidden=!paused;
 $('controls').hidden=paused||!['play','cover','talk','end'].includes(mode);
 const folding=handheld&&(mode==='play'||mode==='talk');
 if(mode==='cover'||mode==='end')expanded=false;
 const folded=folding&&!expanded;
 $('fold').hidden=!folding||paused;
 $('fold').textContent=expanded?'收起':'展开';
 $('fold').setAttribute('aria-expanded',String(expanded));
 $('menu').hidden=mode==='cover'||mode==='end'||folded;
 $('mute').hidden=folded;
 $('info').hidden=folded;
 $('phone').hidden=true;$('help').hidden=walked||room!=='street';
 $('rainChoice').hidden=room!=='crossing'||mode!=='play'||paused||!!flags.choice||!!flags.outcome;
 $('loc').textContent={street:'到达口外',bar:'夜航酒吧',alley:'酒吧后巷',gate:flags.reveal?'21克博物馆':'巷子尽头'}[room];
 $('task').textContent=room==='street'?'去街边的酒吧坐坐':room==='bar'?(flags.guide?'和薛女士一起从后门出去':!flags.drink?'去吧台点一杯':!flags.echo?'拖着箱子往右走走':x<705?'往右走，找找琴声的来处':'跟窗边的女人搭句话'):room==='alley'?'跟着薛女士穿过拱门':flags.bye?'推开大门':flags.reveal?'走近大门':'';
 if(inMuseum()){
 $('loc').textContent={hall:'第二章　馆长的招待',salon:'会客室'}[room];$('task').textContent=taskTwo()
 }
 afterHours.hud();
 $('game').classList.toggle('tools-open',handheld&&expanded&&!$('dress').hidden);
 chapterMusic.focus(room==='hall'&&(mode==='answer'||!!(flags.test&&!flags.duet)));
 audio.focus(room==='hall'&&(mode==='talk'||mode==='answer'||flags.test&&!flags.duet));
 $('scene').setAttribute('aria-label',mode==='cover'?'失物招领处。弯月下，旅客和长出双脚的行李箱隔着站台对望。':$('loc').textContent+'。'+$('task').textContent);
 hint()
}
let transitionEpoch=0;
function releaseSceneCaches(next){if(!hostFast||room===next)return;for(const b of Object.values(layers))releaseCanvas(b);for(const key of Object.keys(layers))delete layers[key];for(const v of renderTiles.values())releaseCanvas(v.b);renderTiles.clear();for(const b of glowTiles.values())releaseCanvas(b);glowTiles.clear();for(const b of dreamActorTiles.values())releaseCanvas(b);dreamActorTiles.clear();window.releaseIdleCastTiles?.();for(const pool of maskPools.values())for(const b of pool)releaseCanvas(b);maskPools.clear();for(const key of Object.keys(plates))if(key!==next)delete plates[key]}
function title(n=chapterNow){
 transitionEpoch++;
 const target=typeof n==='boolean'?(n?2:1):n;
 dreamFoyer.prepare();afterHours.reset();chapterMusic.reset();story=[];endSay=null;expanded=false;

 releaseSceneCaches('street');freeze();room='street';mode='cover';flags={};speaking='';paused=false;t=Math.max(t,0);dir=1;stride=0;bagOffset=-21;x=232;cam=0;guideX=988;light=0;
 mTitle(target===2);if(target>=3)afterHours.cover(target);lookingGlass.retain(room);audio.room(target>=3?'end':room);audio.suspend(false);walked=false;
 $('shade').style.opacity=0;ui()
}
function place(r,p,load){
 if(!load&&mode==='fade'&&((r==='riverside'&&chapterNow===4)||(r==='hall'&&chapterNow===1)||(r==='manor'&&chapterNow===3)))markChapterComplete(chapterNow);
 releaseSceneCaches(r);freeze();room=r;x=p;cam=clamp(x-320,0,widths[r]-640);dir=load?.dir||1;bagOffset=-21*dir;stride=step=0;
 guideX=load?.guideX??(r==='bar'?(flags.guide?1110:988):r==='alley'?185:r==='gate'?(flags.bye?726:393):988);
 guideStride=guidePace=0;sceneStart=t;light=flags.reveal?1:0;stepOut=0;
 mode='play';lookingGlass.retain(r);audio.room(r);chapterMusic.room(r,load?.music);if(inMuseum())museumRestore(load);else if(afterHours.chapter(r)>=3)afterHours.enter(load);ui();save()
}
function start(fresh=false){
 if(mode!=='cover'&&mode!=='end')return;
 if(chapterNow>=3){afterHours.start(chapterNow,!fresh);return}
 if(view==='second'){beginMuseum(!fresh);return}
 audio.wake();chapterMusic.unlock();let v=fresh?null:saved();flags=v?.flags||{};walked=!!v;paused=false;speaking='';
 if(v){place(v.room,v.x,v);return}
 place('street',232,null);
 say([['me','下了飞机，箱子有个轮子就不太听话。'],['me','这一路咔哒咔哒的。……先喝一杯吧。']])
}
function transition(r,p){
 if(mode==='fade')return;
 const gateCut=room==='gate'&&r==='hall',shade=$('shade');
 lookingGlass.prepare(r);if(mode!=='cinema')save();freeze();mode='fade';ui();audio.cue('door');
 shade.classList.toggle('gate-cut',gateCut);
 shade.style.opacity=1;
 const epoch=++transitionEpoch;
 setTimeout(()=>{
  if(epoch!==transitionEpoch||mode!=='fade')return;
  place(r,p);
  if(r==='hall')announce();
  // Present the hall before revealing it, even on a throttled webview.
  if(gateCut)paint();
  shade.style.opacity=0;
 },gateCut?150:315)
}
function say(rows,done){
 freeze();story=rows.slice();endSay=done;mode='talk';nextLine()
}
function nextLine(){
 const row=story.shift();
 if(!row){
 speaking='';mode='play';let f=endSay;endSay=null;if(f)f();ui();save();return
 }
 const [id,text,cue,named]=row;speaking=id;
 if(chapterNow>=3){afterHours.speak(id,text);afterHours.preserve(row)}
 $('talk').classList.toggle('relic',id==='relic');
 $('who').textContent=typeof named==='string'?named:named?'薛女士':roleNames[id];$('line').textContent=text;
 $('face').className=id;$('face').style.backgroundImage=faces[id]?'url('+faces[id]+')':'';
 if(cue)audio.cue(cue);songLine=!!cue&&cue.startsWith('verse');$('talk').classList.toggle('verse',songLine);ui();if(chapterNow>=3)save()
}
const names=['昨日重现','前程似锦','记忆断片','早日放下','白开水'];
const drinks=[
 [['me','来杯「昨日重现」。'],['barkeeper','昨天喝的什么？'],['me','……飞机上那杯橙汁。'],['barkeeper','好嘞。半杯冰，两口就没。','glass']],
 [['me','一杯「前程似锦」。'],['barkeeper','好。要不要加点冰？'],['me','算了。前程已经够凉了。'],['barkeeper','那给你温一下。','glass']],
 [['me','一杯「记忆断片」。'],['barkeeper','您刚刚已经点过了。'],['me','真的？'],['barkeeper','假的。看来这名字还挺管用。','glass']],
 [['me','来杯「早日放下」。'],['barkeeper','卖完了。'],['me','那……「昨日重现」呢？'],['barkeeper','这个倒是没人点。','glass']],
 [['me','白开水，麻烦了。'],['barkeeper','今晚第一位点这个的。','glass'],['me','怎么还拿高脚杯装？'],['barkeeper','总不能让您白来一趟。']]
];
function markDrink(){[...$('list').children].forEach((b,i)=>b.classList.toggle('selected',order===i))}
names.forEach((s,i)=>{let b=document.createElement('button');b.textContent=s;b.onclick=()=>serve(i);b.onmouseenter=()=>{order=i;markDrink()};$('list').append(b)});
function menuDrinks(){freeze();mode='drinks';order=3;markDrink();audio.cue('menu');ui()}
function serve(i){if(mode!=='drinks')return;
 say(drinks[i],()=>{flags.drink=i+1;audio.cue('glass')})}
function gossip(){
 const song=[['drunk','纷飞的大雪绕开了车队。','verse1'],['drunk','轰鸣声敲开门外的漆黑。','verse2']];
 say(flags.sang?[['friend','再唱一遍。'],['drunk','说好两句的啊。'],...song]:
 [['drunk','我跟你说，我以前的故事被人写成歌了！'],['friend','又开始了。'],['drunk','真的！那天晚上我就坐这儿。','glass'],['friend','那你唱两句。'],...song,['friend','哎，怎么停了？'],['drunk','你说的，唱两句。']],()=>{flags.tale=true;flags.sang=true})
}
function echo(){flags.echo=true;soundAt=t;audio.cue('reply');ui()}
function listen(){
 echo();
 say([['me','我往前走了三步。隔壁的钢琴，弹了三个音。'],['me','我故意往回拖了一下。','knock'],['me','……连箱子卡了一下都学。','reply']],()=>flags.listened=true)
}
function speakXue(){
 if(flags.guide){transition('alley',85);return}
 if(!flags.drink){say([['me','请问，在哪儿点单？'],['xue','点喝的，得去左边吧台。']],()=>walkTo(276,'drink'));return}
 if(!flags.echo)echo();
 say([['me','您也听见了？'],['xue','听见了。'],['me','我一拉箱子，他就跟着弹。','reply'],['xue','难得听见他把一段曲子弹完。'],['me','隔壁弹琴的人，您认识？'],['xue','我学生。'],['me','他是干什么的？'],['xue','写歌的。想去看看吗？'],['me','好啊。还不知道怎么称呼您？'],['xue','免贵姓薛。'],['xue','走吧，带你去见见我的学生。','',true]],()=>{flags.guide=true;guideX=988;dir=1})
}
function rear(){
 if(flags.guide){transition('alley',85);return}
 say([['me','这扇门从里面扣住了。'],['me','窗边那位好像一直在看我。']],()=>walkTo(1030,'talk'))
}
function gateMeet(){
 if(!flags.reveal)return;
 if(flags.bye){transition('hall',62);return}
 say([['me','……21克博物馆？'],['me','您学生在这里写歌？'],['xue','嗯。进去就能听见。','',true],['me','您不进去？'],['xue','我进去，他又得从头弹一遍。','',true]],()=>{
 flags.bye=true;stepOut=t;mode='leaving';audio.cue('reply')})
}
function finish(){markChapterComplete(2);afterHours.start(3,false)}
function points(){
 if(inMuseum())return museumPoints();
 if(chapterNow>=3)return afterHours.points();
 // id, anchor, arrival, caption, action, hit radius, marker height
 switch(room){
 case 'street':return [['entry',473,467,'推门进去',()=>transition('bar',83),52,135],['list',404,368,'看小黑板',()=>say([['me','「今晚有现场演奏。曲目由过路的人决定。」']]),24,204]];
 case 'bar':return [
 ['drink',318,274,flags.drink?'再看一眼酒单':'看看酒单',menuDrinks,51,129],
 ['guests',608,517,'听他们聊聊',gossip,70,142],
 ['music',805,761,'听听琴声',listen,50,135],
 ...(flags.guide?[]:[['talk',988,941,'搭句话',speakXue,40,145]]),
 ['exit',1147,1093,flags.guide?'跟上薛女士':'看看后门',rear,43,81]];
 case 'alley':return [['arch',884,871,'穿过拱门',()=>transition('gate',228),73,133]];
 case 'gate':return flags.reveal?[['gate',320,flags.bye?320:261,flags.bye?'推开大门':'抬头看招牌',gateMeet,92,151]]:[]
 }
}
function nearest(){let v=null,minimum=999;for(let spot of points()){
 let d=Math.abs(x-spot[1]),len=spot[0]==='guests'?103:spot[0]==='gate'?116:spot[0]==='list'?33:spot[0]==='arch'?95:room==='hall'&&spot[0].endsWith('case')?83:64;
 if(spot[0]==='wonder')len=79;
 if(d<=len&&d<minimum){minimum=d;v=spot}
 }return v
}
function hint(){
 if(chapterNow>=5){rainEnd.hint();return}
 if(room==='foyer'){dreamFoyer.hint();return}
 let p=mode==='play'?nearest():null;
 if(mode==='play'&&room==='hall'&&flags.test&&!flags.duet)p=['duet',0,0,'拖着箱子往左走'];
 if(!p&&mode==='play'&&room==='bar'&&flags.guide&&x>929)p=['follow',0,0,'跟上薛女士'];
 if(!p&&mode==='play'&&room==='alley'&&Math.abs(guideX-x)<144)p=['follow',0,0,'跟上薛女士'];
 $('hint').hidden=!p;if(p){let h=(touch?'':'F　')+p[3];if(h!==lastHint){$('hint').textContent=h;lastHint=h}}
}
function interact(spot){
 if(mode!=='play')return;
 if(inMuseum()){museumAct(spot);return}
 if(chapterNow>=3){afterHours.interact(spot);return}
 if(spot){
 if(Math.abs(spot[1]-x)>5)dir=x<spot[1]?1:-1;
 if(spot[0]==='gate'&&!flags.bye&&x>=322){walkTo(261,'gate');return}
 if(spot[0]==='gate'&&flags.bye&&Math.abs(x-320)>6){walkTo(320,'gate');return}
 if(spot[0]==='guests'&&x>526&&x<689){walkTo(x<608?517:696,'guests');return}
 if(spot[0]==='talk'&&Math.abs(x-988)<42){walkTo(x>988?1034:941,'talk');return}
 if(spot[0]==='drink'&&Math.abs(x-318)<37){walkTo(274,'drink');return}
 spot[4]();return
 }
 if(room==='bar'&&flags.guide&&x>929)walkTo(1093,'exit');
 else if(room==='alley')walkTo(871,'arch');
}
function walkTo(pos,id=null){to=clamp(pos,23,widths[room]-23);arrive=id;walked=true;$('help').hidden=true}
function clickScene(e){const b=cv.getBoundingClientRect();clickWorld(640*(e.clientX-b.left)/b.width,360*(e.clientY-b.top)/b.height)}
 function clickWorld(rawU,v){const u=cam+rawU;
 if(inMuseum()){museumClick(u,v);return}
 if(chapterNow>=3){afterHours.click(u,v);return}
 if((room==='alley'||room==='bar'&&flags.guide)&&Math.abs(u-guideX)<39&&v>=125&&v<290){room==='bar'?walkTo(1093,'exit'):walkTo(871,'arch');return}
 let p=points().find(([id,a,,,f,r,h])=>Math.abs(a-u)<=r&&v<282&&v>(id==='gate'?55:h-34));
 if(!p&&room==='bar'&&u>=176&&u<413&&v>=136&&v<244)p=points()[0];
 if(p){walkTo(p[2],p[0]);return}
 walkTo(u)
}

function doAction(){
 if(paused){pauseToggle();return}
 if(chapterNow>=5&&mode==='play'){rainEnd.action();return}
 if(room==='foyer'&&mode==='play'){dreamFoyer.action();return}
 if(mode==='cover')start();else if(mode==='talk')nextLine();else if(mode==='drinks')serve(order);
 else if(mode==='play')interact(nearest());else if(mode==='end')title()
}
function pauseToggle(){
 if(!['play','talk'].includes(mode))return;
 paused=!paused;freeze();audio.suspend(paused);chapterMusic.suspend(paused);
 if(paused){save();$('progress').textContent=canStore?'进度已保存在当前浏览器。':'当前环境仅在本次打开期间保留进度。'}
 if(paused)controlsText();
 if(paused&&room==='foyer')$('keys').textContent='想出发时，跟着行李箱穿过右边的门。';
 else if(paused&&chapterNow===3)$('keys').textContent=touch?'随机三站，过关后自动前进。点车票可回到去过的站。':'过三站即可出馆　·　空格操作　·　T 打开车票';
 if(paused&&chapterNow>=5)$('keys').textContent=room==='crossing'?(flags.choice?'轻点画面继续对话。':touch?'听完心声，轻点下方的一个选项。':'点击选项，或用左右键选中、回车确认。'):touch?'点地面行走，点发光处或下方提示互动。':'A / D 或方向键移动，F 或空格互动。';
 if(paused&&chapterNow===4)$('keys').textContent=touch?'点金色菱形或「带路」去下一处。换装时留意推荐的衣服。':'A / D 移动　·　F 互动　·　G 带路　·　C 换装';
 ui();
 if(handheld)handheldView.present()
}
function backDrink(){mode='play';audio.cue('menu');ui()}
function toggleSound(){muted=!muted;audio.mute(muted);chapterMusic.mute(muted);$('mute').classList.toggle('muted',muted);$('mute').setAttribute('aria-label',muted?'打开声音':'静音')}
document.addEventListener('pointerdown',e=>{if(typeof dy!=='undefined'||e.button!==0)return;audio.wake();chapterMusic.unlock();
 if(e.target.closest('button')||paused||!$('chapters').hidden||e.isPrimary===false)return;
 if(mode==='talk'){e.preventDefault();nextLine();return}
 if(mode==='cover'&&$('cover').contains(e.target)){start();return}
 if(mode==='play'&&e.target===cv){
  if(chapterNow===3){
   e.preventDefault();document.activeElement?.blur?.();const b=cv.getBoundingClientRect();
   (room==='foyer'?dreamFoyer:wonderPlay).down((e.clientX-b.left)*640/b.width,(e.clientY-b.top)*360/b.height);
   return
  }
  releasePad();clickScene(e)
 }
},true);
$('start').onclick=()=>start();$('restart').onclick=()=>start(true);$('again').onclick=()=>{title(6);start(true)};$('title').onclick=()=>title(6);
$('switch').onclick=()=>{if(view==='first'){beginMuseum(false)}else{title(1)}};
$('mute').onclick=toggleSound;$('menu').onclick=$('resume').onclick=pauseToggle;
$('return').onclick=()=>{save();title()};
$('fold').onclick=()=>{if(!$('fold').hidden){expanded=!expanded;ui()}};
$('hint').onclick=()=>{if(mode==='play'&&!paused)doAction()};
$('goBack').onclick=()=>rainEnd.choose('escape');
$('goWithHer').onclick=()=>rainEnd.choose('stay');
$('put').onclick=backDrink;
// A thumb on either control can be released independently, even outside the button.
function syncPad(){
 const old=Number(!!keys.right)-Number(!!keys.left);
 keys.left=keys.right=false;
 let action=false;
 for(const name of heldPointers.values()){
  if(name==='act')action=true;else keys[name]=true
 }
 if(old!==Number(keys.right)-Number(keys.left))padSince=t;
 $('act').classList.toggle('pressed',action)
}
function releasePointer(e){
 if(chapterNow===3&&e.isPrimary!==false)wonderPlay.up();
 if(heldPointers.delete(e.pointerId))syncPad()
}
if(typeof dy==='undefined')for(const id of ['left','right','act']){
 const b=$(id);
 b.onpointerdown=e=>{
  if(!phone||mode!=='play'||paused||$('phone').hidden||e.button!==0||heldPointers.has(e.pointerId))return;
  e.preventDefault();
  if(id!=='act')to=arrive=null;
  heldPointers.set(e.pointerId,id);syncPad();
  try{b.setPointerCapture(e.pointerId)}catch{}
  if(id==='act')doAction()
 };
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=releasePointer;
 b.oncontextmenu=e=>e.preventDefault()
}
// Pointer taps have already been handled on contact. A zero-detail click
// also supports keyboard and accessibility activation without a pointer.
$('act').onclick=e=>{if(!e?.detail&&mode==='play'&&!paused)doAction()};
window.addEventListener('pointerup',releasePointer,true);
window.addEventListener('pointercancel',releasePointer,true);
window.addEventListener('keydown',e=>{
 if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return;
 const k=e.code;audio.wake();chapterMusic.unlock();
 if(afterHours.key(k,e)){e.preventDefault();return}
 if(k==='Escape'){if(mode==='drinks')backDrink();else pauseToggle();return}
 if(k==='KeyM'){toggleSound();return}
 if(!paused&&room==='crossing'&&mode==='play'&&rainEnd.key(k)){e.preventDefault();return}
 if(['Space','Enter','KeyF','KeyE'].includes(k)){
 if(e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&['Space','Enter'].includes(k)&&e.target.offsetHeight)return;
 e.preventDefault();doAction();return
 }
 if(paused)return;
 if(mode==='drinks'&&['ArrowUp','ArrowDown','KeyW','KeyS'].includes(k)){order=(order+(['ArrowUp','KeyW'].includes(k)?4:1))%5;markDrink();e.preventDefault();return}
 if(mode==='play'&&['ArrowRight','KeyD','ArrowLeft','KeyA','ShiftLeft','ShiftRight'].includes(k)){
 e.preventDefault();if(!k.startsWith('Shift'))to=arrive=null;keys[k]=true
 }
});
window.addEventListener('keyup',e=>{keys[e.code]=false;if(chapterNow===3&&['Space','ArrowUp','KeyW','KeyF','KeyE','Enter'].includes(e.code))wonderPlay.up()});
window.addEventListener('blur',freeze);
window.addEventListener('pagehide',()=>{save();freeze();chapterMusic.suspend(true)});
window.addEventListener('pageshow',()=>chapterMusic.suspend(document.hidden||paused));
document.addEventListener('visibilitychange',()=>{previous=0;if(document.hidden)save();freeze();audio.suspend(document.hidden||paused);chapterMusic.suspend(document.hidden||paused)});
window.addEventListener('resize',layout);
window.addEventListener('orientationchange',layout);
window.visualViewport?.addEventListener('resize',layout);
function move(dt){
 let sign=+(keys.right||keys.ArrowRight||keys.KeyD||false)-(keys.left||keys.ArrowLeft||keys.KeyA||false);
 if(to!==null){
 sign=Math.sign(to-x);
 if(Math.abs(to-x)<1.2){
 x=to;to=null;let id=arrive;arrive=null;sign=0;vel=0;
 if(id){let target=points().find(a=>a[0]===id);if(target)interact(target);return}
 }}
 const padRun=to===null&&keys.left!==keys.right&&t-padSince>=.5;
 let speed=(keys.ShiftLeft||keys.ShiftRight||padRun||(room!=='foyer'&&room!=='crossing'&&room!=='riverside'&&to!==null&&Math.abs(to-x)>164))?174:94;
 if(chapterNow===3)speed=Math.min(speed,94);
 if(room==='riverside'&&sign>0)speed=rainEnd.followSpeed(speed);

 vel+=(sign*speed-vel)*(1-Math.exp(-(sign===0?32:sign*vel<0?30:21)*dt));if(Math.abs(vel)<.3)vel=0;if(Math.abs(vel)>5)dir=Math.sign(vel);
 let old=x,delta=vel*dt;
 if(room==='riverside'&&delta>0)delta=rainEnd.limitStep(delta);
 if(to!==null&&Math.abs(delta)>=Math.abs(to-x)&&Math.sign(delta)===Math.sign(to-x))delta=to-x;
 x=Math.max(21,Math.min(widths[room]-21,x+delta));let dist=Math.abs(x-old);
 if(!dist)vel=0;
 let v=dist/Math.max(dt,.001);motion+=(Math.min(1,v/82)-motion)*(1-Math.exp(-dt*22));
 sprint+=(Math.min(1,Math.max(0,(v-93)/73))-sprint)*(1-Math.exp(-dt*14));
 // The curator uses the same fixed 26-pixel stride as in the salon.
 stride+=stepAngle(dist,room==='afterhall'||room==='master'?0:sprint);
 if(dist>.01&&!walked){walked=true;$('help').hidden=true}
 if(Math.abs(vel)>10&&stride>=step){
 step=stride+Math.PI;
 const answer=room==='bar'&&x>695&&x<975&&!flags.guide;
 audio.walk(sprint>.5,answer,!!flags.taken);
 if(answer){soundAt=t;if(!flags.echo){flags.echo=true;ui()}}
 }
 if(room==='bar'&&flags.echo&&((x>=705)!==(old>=705)))ui();
 if(room==='alley'&&x>=875)transition('gate',228);
 if(room==='bar'&&flags.guide&&x>=1100&&dir===1&&x>old)transition('alley',85);
 if(t-autoSave>1){save();autoSave=t}
}
function guide(dt){
 let goal=guideX;
 if(room==='bar'&&flags.guide)goal=1138;
 if(room==='alley')goal=clamp(x+112,185,911);
 if(room==='gate'&&flags.bye)goal=715;
 let d=Math.max(0,goal-guideX),amount=Math.min(d,dt*(room==='alley'?Math.min(200,86+d*1.15):room==='gate'?145:113));
 guidePace+=((amount>0?1:0)-guidePace)*(1-Math.exp(-dt*20));
 guideX+=amount;guideStride+=amount*Math.PI/26
}
function drawGuide(){
 if(guideX>widths[room]+42)return;
 let f=guidePace>.22||room==='gate'&&flags.bye?1:(x>guideX?1:-1);
 castDraw(c,'xue',guideX,room==='bar'?260:266,f,t,guideStride,guidePace,speaking==='xue')
}
function markers(skip){
 const p=nearest();
 for(let [id,u,,,,,y] of points()){
 if(id===skip)continue;
 let a=u-cam,d=Math.abs(x-u);
 if(a<8||a>632||d>(room==='street'?260:175))continue;
 let cool=inMuseum()||room==='gate'||chapterNow>=3,active=p?.[0]===id,b=(id==='list'&&d<24?156:y)+2*Math.sin(t*2+u);
 c.save();c.globalAlpha=active?1:.62;glow(a,b,16,cool?'#b3d9cf60':'#f9c96688');poly([a-5,b,a,b-7,a+5,b,a,b+7],'#141323');
 poly([a-4,b,a,b-6,a+4,b,a,b+6],cool?(active?'#f8edd2':'#a7c9c5'):active?'#fff5b9':'#ffc777');
 poly([a-2,b,a,b-3,a+2,b,a,b+3],cool?'#203538':active?'#995124':'#0d1b32');c.restore()
 }
}
function update(dt){
 t+=dt;
 if(mode==='play'&&chapterNow!==3&&!(room==='salon'&&flags.sat)&&(room!=='crossing'||flags.choice))move(dt);
 if(inMuseum())twoUpdate(dt);
 else if(chapterNow>=3)afterHours.tick(dt);
 if(chapterNow===1&&(mode==='play'||mode==='leaving'))guide(dt);
 bagOffset+=(-dir*21-bagOffset)*(1-Math.exp(-dt*9));
 let target=clamp(x-320+vel*.19,0,widths[room]-640);if(mode!=='cover')cam+=(target-cam)*(1-Math.exp(-8*dt));
 if(room==='gate'&&mode==='play'&&!flags.reveal){
 let a=t-sceneStart;if(a>.68&&!light)audio.cue('sign');
 light=clamp((a-.68)/1.12,0,1);
 if(light>=1){flags.reveal=true;ui();save()}
 }
 if(mode==='leaving'&&t-stepOut>1.48){mode='play';ui();save()}
}
const feedBoot=Date.now();let feedReadyCallback=typeof dy!=='undefined'&&typeof dy.deferFeedReady==='function'?dy.deferFeedReady():null,feedReported=false; function paint(){paintWorld();handheldView.show();handheldView.present();museumCanvasUI.draw();if(!feedReported&&dreamFoyer.coverReady()){feedReported=true;if(feedReadyCallback){feedReadyCallback();feedReadyCallback=null;}else if(typeof dy!=='undefined'&&typeof dy.reportFirstSceneReady==='function'){dy.reportFirstSceneReady(Date.now()-feedBoot)}}}
function paintWorld(){
 c.imageSmoothingEnabled=false;
 if(mode==='cover'){dreamFoyer.cover();return}
 if(inMuseum()){paintMuseum();return}
 if(chapterNow>=3){afterHours.paint();return}
 if(room==='street')street();else if(room==='bar')bar();else if(room==='alley'){laneScene(c,t,cam);c.save();c.translate(-Math.round(cam),0);drawGuide();c.restore()}else if(room==='gate'){gateScene(t,light);drawGuide()}
 if(room!=='bar')rainLayer(room==='street'?510:room==='alley'?256:155,room==='street'?1:.65);
 drawHero(x-Math.round(cam));
 vignette();
 if(mode==='play'&&!paused){markers();hint()}
}
let previous=0,lastRenderAt=-1e9;
function animate(ms){
 if(ms<=previous)return;
 let dt=previous?Math.min((ms-previous)*.001,.6):0;previous=ms;
 if(!paused&&!document.hidden&&$('chapters').hidden){
 // Integrate the 2.8 controller in small steps, independent of display cadence.
 let n=Math.max(1,Math.ceil(dt*60));
 if(!museumCanvasUI.aligning?.())for(let i=0;i<n;i++)update(dt/n);
 if(!hostFast||ms-lastRenderAt>=32){lastRenderAt=ms;paint()}
 }
}
function redraw(ms){try{animate(ms)}finally{requestAnimationFrame(redraw)}}
/* Canvas UI preserves original state actions and touchscreen gameplay. */

const museumCanvasUI=(()=>{
 const host=typeof dy!=='undefined',zones=[];
 if(!host)return {draw(){},bind(){},point(e){const b=cv.getBoundingClientRect();return [(e.clientX-b.left)*640/b.width,(e.clientY-b.top)*360/b.height]}};
 const names6=['酒吧里的所见所闻','馆长的招待','爱丽丝卿','假贵族','在那天回不去的路上','雨中雨'];
 const gold='#efcf91',ink='#0c1724ee',white='#f4ead5',dimText='#a9bbc0';
 let surface=null,frame=null;
 let detail=typeof dy.onLifecycleChange!=='function',alignment=null,alignFirst=null,alignPress=null,alignDrawn=-1,viewKey='';
 const targets=[[84,295],[530,125]];
 let safeTop=0,lastTouch=null;
 function readSafe(v){const top=Number(v?.safeArea?.top);if(Number.isFinite(top))safeTop=top}
 function toolbarY(){const r=handheldView.geometry();return Math.max(74,Math.min(235,Math.ceil((safeTop-r.dy0)*360/r.height)+6))}
 function duplicatePress(e){const x=Number(e.clientX??e.x),y=Number(e.clientY??e.y),stamp=Number(e.timeStamp),at=Number.isFinite(stamp)?stamp:performance.now(),id=e.pointerId;const last=lastTouch;const duplicate=last&&Math.abs(at-last.at)<=60&&Math.hypot(x-last.x,y-last.y)<=8&&(id!==last.id||(Number.isFinite(stamp)&&stamp>0&&Math.abs(at-last.at)<2));if(!duplicate)lastTouch={x,y,at,id};return duplicate}
 function fitting(a,b){let fit=[];for(let i=0;i<2;i++){const A=targets[0][i],B=targets[1][i],span=(b[i]-a[i])/(B-A);if(!Number.isFinite(span)||span<.22||span>4.6)return null;const k=Math.abs((b[i]-a[i])-(B-A))<7?1:1/span;let shift=((A-k*a[i])+(B-k*b[i]))*.5;if(Math.abs(shift)>(i?96:178))return null;if(k===1&&Math.abs(shift)<4)shift=0;fit.push(k,shift)}return fit}
 function rawPoint(e){return handheldView.point(e)}
 function checkGeometry(){const r=handheldView.geometry();const key=[Math.round(r.w),Math.round(r.h),Math.round(r.width),Math.round(r.height)].join('x');if(viewKey&&key!==viewKey){alignment=null;alignFirst=null;alignPress=null;alignDrawn=-1}viewKey=key}
 function aligning(){return detail&&!alignment}
 function alignDraw(g){const n=alignFirst?1:0;alignDrawn=n;const [x,y]=targets[n];rect(g,0,0,640,360,'#050c1bd8',null);rect(g,184,144,272,72,'#172431','#ac9974');text(g,'触控校准 '+(n+1)+' / 2',320,162,17,gold);text(g,n?'轻点右上方圆心':'轻点左下方圆心',320,192,14,white);g.beginPath();g.arc(x,y,23,0,Math.PI*2);g.fillStyle='#132232';g.fill();g.strokeStyle='#ffdb9a';g.lineWidth=1.5;g.stroke();g.beginPath();g.arc(x,y,12,0,Math.PI*2);g.stroke();g.beginPath();g.arc(x,y,5,0,Math.PI*2);g.fillStyle='#fff5d8';g.fill()}
 function alignDown(e){if(!aligning())return false;if(alignDrawn===(alignFirst?1:0)&&!alignPress){alignPress={id:e.pointerId,point:rawPoint(e)};try{cv.setPointerCapture?.(e.pointerId)}catch{}}e.preventDefault?.();return true}
 function alignUp(e){if(!alignPress)return aligning();const p=alignPress;if(p.id!==e.pointerId)return aligning();alignPress=null;if(e.type==='pointercancel')return true;const b=rawPoint(e),a=p.point;if(Math.hypot(a[0]-b[0],a[1]-b[1])>30)return true;const v=[(a[0]+b[0])*.5,(a[1]+b[1])*.5];if(!alignFirst)alignFirst=v;else{const m=fitting(alignFirst,v);if(m){alignment=m;alignFirst=null}else alignFirst=null}alignDrawn=-1;paint();return true}

 const str=(id)=>String($(id)?.textContent||'');
 const vis=id=>$(id)&&!$(id).hidden;
 function point(e){const [x,y]=rawPoint(e),a=alignment;return detail&&a?[x*a[0]+a[1],y*a[2]+a[3]]:[x,y]}
 function text(g,v,x,y,size=13,color=white,align='center'){g.font='600 '+size+'px Songti SC,serif';g.textAlign=align;g.textBaseline='middle';g.fillStyle=color;g.fillText(String(v),x,y)}
 function rect(g,x,y,w,h,fill=ink,line='#9e906e'){g.fillStyle=fill;g.fillRect(x,y,w,h);if(line){g.lineWidth=.8;g.strokeStyle=line;g.strokeRect(x+.4,y+.4,w-.8,h-.8)}}
 function button(g,label,x,y,w,h,action,selected=false,disabled=false,hit=0){rect(g,x,y,w,h,selected?'#edcf98':'#111e29ef',disabled?'#3a4650':'#a9a082');text(g,label,x+w/2,y+h/2,Math.min(14,(w-8)/Math.max(1,String(label).length)),selected?'#172126':disabled?'#6d7a81':white);if(!disabled&&action)zones.push({x:x-hit,y:y-hit,w:w+hit*2,h:h+hit*2,action})}
 const action=id=>()=>{if(id==='mute'){toggleSound();return}if(id==='menu'||id==='resume'){pauseToggle();return}if(id==='lead'){afterHours.lead();return}if(id==='dress'){if(!paused&&mode==='play')afterHours.costume();return}if(id==='fold'){if(!paused&&(mode==='play'||mode==='talk')){expanded=!expanded;ui()}return}const el=$(id);if(el&&el.disabled!==true&&typeof el.onclick==='function')el.onclick({target:el,detail:0});};
 function panel(g,title){rect(g,0,0,640,360,'#040b13d9',null);rect(g,35,30,570,300,'#11212bee','#bdab84');text(g,title,320,51,20,gold)}
 function draw(){
  const g=surface||(surface=handheldView.overlay());if(!g)return;zones.length=0;
  g.save();handheldView.applyFit(g);g.globalAlpha=1;g.globalCompositeOperation='source-over';checkGeometry();if(aligning()){alignDraw(g);g.restore();return}
  if(vis('chapters')){
    panel(g,'21克博物馆  ·  章节选择');names6.forEach((name,i)=>{const xx=55+(i%3)*178,yy=79+Math.floor(i/3)*99;rect(g,xx,yy,169,88,'#182733','#9e906e');text(g,i===5?'终章':'第'+('一二三四五'[i])+'章',xx+84.5,yy+21,12,gold);text(g,name,xx+84.5,yy+48,12);text(g,str('progress'+(i+1)),xx+84.5,yy+71,10,dimText);zones.push({x:xx,y:yy,w:169,h:88,action:action('jump'+(i+1))})});button(g,'返回',271,283,98,32,action('backMenu'));
  }else if(paused){
    panel(g,'旅程暂停');text(g,'R12',570,51,10,dimText,'right');text(g,'点地面行走，点人物或物品互动',320,94,14);text(g,str('progress'),320,117,11,dimText);button(g,'继续游戏',210,148,220,40,action('resume'),true);button(g,'章节选择',210,202,220,38,action('pausedChapters'));button(g,'返回标题',210,252,220,38,action('return'));
  }else if(mode==='cover'){
    text(g,'21克博物馆',320,58,34,'#fff0ce');text(g,'R12',594,284,10,dimText,'right');text(g,str('eyebrow')+'   '+str('titlename'),320,285,15,gold);
    const list=[['start',str('caption')||'开始游戏'],['restart','重新开始'],['more','章节选择'],['switch',str('switch')||'直达第二章']].filter(([id])=>vis(id));
    const bw=120,gap=8,base=(640-(bw*list.length+gap*(list.length-1)))/2;
    list.forEach(([id,label],i)=>button(g,label,base+i*(bw+gap),307,bw,35,action(id),i===0));
  }else if(mode==='drinks'){
    panel(g,'夜 航 酒 单');names.forEach((n,i)=>button(g,n,180,80+i*39,280,34,()=>serve(i),i===order));button(g,'合上酒单',232,282,176,30,action('put'));
  }else if(mode==='costume'){
    panel(g,'衣帽间');['报童','侍者','贵族'].forEach((v,i)=>{let xx=69+i*174;rect(g,xx,83,154,185,'#152431','#a69a76');const art=$('look'+(i+1));try{g.drawImage(art,xx+39,97,76,91)}catch{}text(g,v,xx+77,207,17,gold);text(g,['后厨与储藏室','席间听人闲谈','拜访伯爵书房'][i],xx+77,232,11,dimText);if(afterHours.guide().suit===i+1)text(g,'推荐',xx+77,250,11,gold);else if(flags.suit===i+1)text(g,'当前',xx+77,250,11,dimText);zones.push({x:xx,y:83,w:154,h:185,action:action('suit'+(i+1))})});button(g,'合上',263,282,114,30,action('leaveDress'));
  }else if(mode==='catalogue'){
    const {shelf,total,item,offset}=afterHours.catalogueState();panel(g,item.name+'　·　'+item.year);
    const rows=Math.ceil(item.songs.length/2);item.songs.forEach((name,i)=>{const col=Math.floor(i/rows),row=i%rows,xx=63+col*259,yy=82+row*28;const n=name==='假贵族'?1:offset+i+(offset+i<22?2:1);rect(g,xx,yy,248,25,'#192a34','#3c5055');text(g,String(n).padStart(3,'0'),xx+18,yy+13,10,gold);text(g,name,xx+44,yy+13,13,white,'left')});
    text(g,'第 '+(shelf+1)+' / '+total+' 架',320,271,12,gold);button(g,'上一架',83,283,105,36,()=>afterHours.turnPage(shelf-1));button(g,'放回',266,283,108,36,()=>afterHours.modalClose(),true);button(g,'下一架',452,283,105,36,()=>afterHours.turnPage(shelf+1));
  }else if(mode==='ticket'){
    panel(g,'爱丽丝卿 · 三站车票');text(g,str('ticketCount'),320,75,13,gold);Array.from($('ticketStops').children||[]).forEach((b,i)=>{let name=String(b.getAttribute?.('aria-label')||b.textContent||'车站');button(g,name,57+i*179,137,169,68,()=>b.onclick?.(),false,!!b.disabled)});text(g,'点去过的站就能回去，进度会保留',320,249,13,dimText);button(g,'合上',263,282,114,30,action('ticketExit'));
  }else if(mode==='end'){
    panel(g,str('endTitle')||'终章');text(g,'21克博物馆',320,118,27,gold);button(g,'回到候机厅',210,172,220,42,action('again'),true);button(g,'返回标题',210,232,220,42,action('title'));
  }else{
    if(mode==='play'||mode==='talk'){button(g,expanded?'收起':'展开',430,toolbarY(),70,42,action('fold'));if(expanded){button(g,'Ⅱ',375,toolbarY(),48,42,action('menu'));button(g,muted?'开声音':'静音',507,toolbarY(),58,42,action('mute'));}}
    if(mode==='play'){
      if(expanded&&vis('info')){rect(g,24,43,Math.min(290,Math.max(190,str('task').length*12+20)),43,'#07131dc9',null);text(g,str('loc'),32,55,12,gold,'left');text(g,str('task'),32,73,11,white,'left');}
      if(chapterNow===4){const y=Math.max(92,toolbarY());const goal=afterHours.guide();button(g,'带路',24,y,82,40,action('lead'),false,!goal.id,4);button(g,'换装',118,y,82,40,action('dress'),goal.id==='dress',!vis('dress'),4)}
      if(vis('ticketBtn'))button(g,str('ticketText')||'车票',20,99,105,34,action('ticketBtn'));
      if(vis('help'))text(g,str('help'),320,330,12,gold);
      if(vis('hint')&&str('hint')){const w=Math.max(106,Math.min(380,str('hint').length*13+24));button(g,str('hint'),(640-w)/2,304,w,35,action('hint'))}
      if(vis('wonderCaption')&&str('wonderCaption')){rect(g,128,266,384,29,'#0c1724be',null);text(g,str('wonderCaption'),320,281,13,gold)}
      if(vis('wayOut')){button(g,str('name0')||'下一站',360,156,130,65,action('path0'));button(g,'再玩一次',38,301,96,34,action('tryAgain'))}
      if(vis('rainChoice')){button(g,'跟箱子回去',55,294,225,42,action('goBack'));button(g,'走向她',360,294,225,42,action('goWithHer'))}
    }
  }
  g.restore();
 }
 function bind(){
  try{const v=dy.getSafeArea?.();readSafe(v);if(v?.then)v.then(readSafe);dy.onSafeAreaChange?.(readSafe)}catch{}
  if(typeof dy.onLifecycleChange==='function')dy.onLifecycleChange(ev=>{const next=ev.scene==='detail';if(detail!==next||ev.type==='hide'){alignFirst=null;alignPress=null;alignDrawn=-1}detail=next;if(detail){checkGeometry();setTimeout(()=>paint(),100)}});
  window.addEventListener?.('resize',()=>{alignPress=null;alignFirst=null;alignDrawn=-1});
  cv.onpointerdown=e=>{
   if(e.button>0||e.isPrimary===false||duplicatePress(e)||alignDown(e))return;
   const [u,v]=point(e);if(!(u>=0&&u<640&&v>=0&&v<360))return;
   e.preventDefault?.();audio.wake();chapterMusic.unlock();
   const z=zones.slice().reverse().find(q=>u>=q.x&&u<=q.x+q.w&&v>=q.y&&v<=q.y+q.h);
   if(z){z.action();paint();return}
   if(vis('chapters')||paused)return;
   if(mode==='talk'){nextLine();paint();return}
   if(mode==='cover')return;
   if(mode==='play'){
    if(chapterNow===3){(room==='foyer'?dreamFoyer:wonderPlay).down(u,v)}
    else{releasePad();clickWorld(u,v)}
   }
  };
  cv.onpointerup=cv.onpointercancel=e=>{if(alignUp(e))return;if(chapterNow===3)wonderPlay.up();releasePointer(e)};
 }
 return {draw,bind,point,aligning}
})();

afterHours.connect();museumCanvasUI.bind();layout();title(lastChapter());paint();if(location.hash==='#chapters')$('more').click();requestAnimationFrame(redraw);
// Some in-app webviews only request frames sporadically. Keep touch targets responsive.
setInterval(()=>{if(!paused&&!document.hidden&&performance.now()-previous>110)animate(performance.now())},90);

