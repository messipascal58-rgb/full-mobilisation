// PEOPLE. Smooth human soldiers that are posed inside the graphics card, all original.
// Every vertex knows its bone. Legs and arms are solved from where the foot and the hand must be,
// so feet stay planted and both hands stay on the weapon.
(function () {
const T = THREE;

/* ================= THE POSE: one source, used as shader code AND as JavaScript ================= */
const SRC = `
vec3 gP; vec3 gN; vec3 gE; vec3 gH; float gFx; float gFy; float gFp;
mat3 rx(float a){ float c=cos(a),s=sin(a); return m3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 ry(float a){ float c=cos(a),s=sin(a); return m3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rz(float a){ float c=cos(a),s=sin(a); return m3(c,s,0., -s,c,0., 0.,0.,1.); }
float sat(float x){ return clamp(x,0.,1.); }
float ss(float a, float b, float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
void ik(vec3 S, vec3 H, float A, float B, vec3 pole){
  vec3 d=sub(H,S); float L=max(length(d),.0001); vec3 n=mul(d,1./L); float D=clamp(L,abs(A-B)+.02,A+B-.0015);
  float a=(A*A-B*B+D*D)/(2.*D); float h=sqrt(max(A*A-a*a,0.)); vec3 q=normalize(sub(pole,mul(n,dot(pole,n))));
  gE=add(S,add(mul(n,a),mul(q,h))); gH=add(S,mul(n,D)); }
void limb(vec3 p, vec3 n, vec3 A, vec3 B, vec3 front){
  vec3 y=normalize(sub(A,B)); vec3 x=normalize(sub(front,mul(y,dot(front,y)))); vec3 z=cross(x,y);
  gP=add(A,add(mul(x,p.x),add(mul(y,p.y),mul(z,p.z)))); gN=add(mul(x,n.x),add(mul(y,n.y),mul(z,n.z))); }
void rigid(vec3 p, vec3 n, mat3 R, vec3 O){ gP=add(O,mv(R,p)); gN=mv(R,n); }
void foot(float ph, float run, float duty, float D){
  float u=fract(ph/6.2831853); float a=D*duty*.5; float c=-.055*run;
  if(u<duty){ float s=u/duty; float k=ss(mix(.55,.42,run),1.,s); gFp=mix(.7,1.05,run)*k-mix(.32,.12,run)*(1.-ss(0.,.16,s)); gFx=a-2.*a*s+c+.045*k; gFy=.069+mix(.055,.088,run)*k; }
  else { float t=(u-duty)/(1.-duty); float v=-2.*a*(1.-duty)/duty; float t2=t*t; float t3=t2*t;
    gFx=(2.*t3-3.*t2+1.)*(-a)+(t3-2.*t2+t)*v+(3.*t2-2.*t3)*a+(t3-t2)*v+c+.045*(1.-ss(0.,.3,t));
    gFy=.069+mix(.055,.088,run)*(1.-ss(0.,.45,t))+mix(.078,.2,run)*pow(sin(3.14159*pow(t,.8)),1.3);
    gFp=mix(mix(.7,1.05,run),-mix(.32,.12,run),ss(.1,.85,t))+.55*run*sin(3.14159*sat(t*1.5)); } }
void pose(vec3 p, vec3 n, float code, float ph, float m, float az, float t, float pitch, float bank, float cr, float sd){
  float sty=floor(code/16.+.01); float b=code-sty*16.;
  float act=floor(az+.001); float w=sat(1.-(az-act));
  float idle=act<.5?1.:0.; float aim=act==1.?w:0.; float work=act==2.?w:0.; float die=act==3.?1.:0.; float thr=act==4.?1.:0.; float kn=act==5.?w:0.; float fly=act==6.?w:0.;
  aim=max(aim,fly*.85);
  float dk=die*sat(t/.8); float fall=dk*dk*(1.6-.6*dk); float back=sd<.62?1.:-1.;
  float run=ss(.3,1.,m); float free_=(1.-kn)*(1.-fly)*(1.-die); float amp=ss(0.,.28,m)*free_;
  float D=.8+.65*sat((m-.35)/.65); float duty=mix(.6,.37,run); float st=1.-amp; float calm=st*free_*(1.-work);
  float br=sin(t*1.8+sd*6.28)*idle*calm; float ws=sin(t*.5+sd*20.)*idle*calm;
  float rc=act==1.&&t<.25?pow(1.-t/.25,2.)*sin(min(t/.03,1.)*1.5708):0.;
  float heavy=sty==2.?1.:0.;
  float sw=0.; if(work>0.){ float s=fract(t*.95+sd); sw=s<.55?ss(0.,.55,s):1.-ss(.55,.7,s); }
  // hips
  float hy=.552+amp*(cos(2.*ph-6.2831853*duty)*mix(.011,-.026,run)-mix(.012,.036,run))+br*.002-(cr*.13+aim*.022*st)*(1.-fly)-kn*.215-work*(.03+.05*(1.-sw))-die*.17*sin(3.14159*sat(dk*1.15));
  float pyaw=-amp*.2*cos(ph)+ws*.06; float lean=amp*mix(.05,.25,run)*(1.-.35*aim)+cr*.3+kn*.5+fly*.32+aim*(.07-pitch*.35)-rc*.09+work*mix(.62,.02,sw)+heavy*.02-die*back*.25*sin(3.14159*dk);
  vec3 hip=vec3(amp*run*.012,hy,ws*.014);
  mat3 Rp=mm(rz(-lean*.35),mm(ry(pyaw),rx(-ws*.05)));
  // chest and head
  float ay=sty==0.?-.5:sty==1.?-.3:sty==2.?-.25:sty==3.?.2:0.;
  float wind=thr*(ss(0.,.28,t)-1.7*ss(.3,.46,t)+.7*ss(.5,.7,t));
  float cy=amp*mix(.09,.26,run)*cos(ph)*(1.-.75*aim)+aim*ay+calm*(ws*.07+(sty==0.?-.12:0.))-wind*.75;
  mat3 Rc=mm(rz(-lean),mm(rx(bank+ws*.02),ry(cy))); vec3 waist=add(hip,mv(Rp,vec3(0.,.07,0.)));
  float look=calm*(1.-aim)*(ss(.1,.6,sin(t*.37+sd*40.))-ss(.1,.6,sin(t*.31+sd*70.)))*.75;
  // weapon: right hand position in the chest, direction in the body
  float carry=amp*run*(1.-aim); vec3 hr; vec3 lg; float wy; float wp; float sway=amp*cos(ph);
  hr=mix(vec3(.12,.075,.1),vec3(.15,.085,.085),carry); wy=mix(.62,.82,carry); wp=mix(-.42,.5,carry); lg=vec3(.175,.028,0.); vec3 ha=vec3(.125,.2,.085);
  if(sty==1.){ hr=vec3(.11,.17,.13); wy=.12; wp=mix(.22,.12,carry); lg=vec3(.15,.0,-.02); ha=vec3(.13,.185,.125); }
  if(sty==2.){ hr=mix(vec3(.05,.03,.15),vec3(.07,.045,.14),carry); wy=mix(.5,.6,carry); wp=mix(-.2,.12,carry); lg=vec3(.2,.055,-.02); ha=vec3(.06,.06,.15); }
  if(sty==3.){ hr=mix(vec3(.12,-.015,.17),vec3(.15,.05+.05*sway,.16),carry); wy=.1; wp=mix(-.75,.25,carry); ha=vec3(.27,.19,.09); }
  if(sty==4.){ hr=vec3(.13,.1+.02*sway,.14); wy=.15; wp=2.15; ha=hr; lg=vec3(-.1,0.,0.); }
  if(sty==7.){ hr=vec3(.15,.05+.02*sway,.08); wy=.1; wp=-.35; ha=vec3(.16,.33,.055); lg=vec3(0.,0.,-.11); }
  hr=mix(hr,ha,aim); wy=mix(wy+cy,0.,aim); wp=mix(wp,pitch,aim)+rc*(sty==1.?.05:.13)+br*.012+sway*.05*run*(1.-aim);
  hr=add(hr,vec3(-.04*rc,.006*br+.012*sway*run*(1.-aim),0.));
  if(sty==4.){ hr=mix(hr,mix(vec3(.27,.03,.05),vec3(.1,.36,.08),sw),work); wp=mix(wp,mix(-.62,2.05,sw)-lean*.3,work); wy=mix(wy,0.,work); }
  mat3 Rw=mm(ry(wy),rz(wp)); vec3 wo=add(waist,mv(Rc,hr));
  // where each hand goes
  float side=(b==11.||b==12.||b==14.)?-1.:1.; vec3 sh=add(waist,mv(Rc,vec3(.0,.232+br*.003,side*.14))); vec3 palm=wo; vec3 pole=mv(Rc,vec3(-.45,-1.,side*mix(.55,.35,aim)));
  float arm=side*cos(ph); vec3 hang=mix(vec3(.05+.01*ws,-.085,side*.175),vec3(.13+.14*arm*mix(.7,1.,run),mix(-.05,.05,run)+.05*arm,side*.135),amp);
  hang.x=hang.x-(1.-run)*amp*.07;
  if(side<0.){ palm=add(wo,mv(Rw,lg));
    if(sty==3.) palm=add(waist,mv(Rc,add(mix(vec3(.2,.075,-.12),vec3(.23,.12,-.07),max(aim,carry*.4)),vec3(0.,.012*sway,0.))));
    if(sty==4.) palm=mix(add(waist,mv(Rc,hang)),palm,work);
    if(sty==5.) palm=add(waist,mv(Rc,mix(mix(vec3(.02,-.1,-.17),vec3(.06+.05*arm,-.06,-.17),amp),vec3(.24,-.06+.02*sin(t*7.),-.06),kn)));
    if(sty==6.) palm=add(waist,mv(Rc,vec3(.19,.09+.01*sway,-.05))); }
  else { if(sty==5.) palm=add(waist,mv(Rc,mix(mix(hang,vec3(.27,.19,.09),aim),vec3(.27,-.04+.025*sin(t*9.),.05),kn)));
    if(sty==6.) palm=add(waist,mv(Rc,mix(vec3(.17+.008*sin(t*11.),.13+.012*sin(t*13.),.03),hang,carry)));
    if(thr>0.) palm=add(waist,mv(Rc,mix(mix(mix(hr,vec3(-.12,.37,.2),ss(0.,.26,t)),vec3(.24,.44,.08),ss(.3,.42,t)),vec3(.22,.05,.02),ss(.46,.66,t)))); }
  if(die>0.) palm=mix(palm,add(waist,mv(Rc,vec3(.06*back,.3-side*.12+sd*.1,side*.36))),ss(.05,.7,dk));
  // legs
  if(b>=3.&&b<=8.){ float sg=b<6.?-1.:1.; float bb=b<6.?b:b-3.;
    vec3 hj=add(hip,mv(Rp,vec3(0.,-.005,sg*.062))); vec3 f; float fp=0.; float fy=-sg*mix(.28,.04,amp);
    foot(ph+(sg>0.?3.14159265:0.),run,duty,D);
    float wide=max(aim,max(work,cr))*.035; f=mix(vec3(-sg*(.052+wide),.066,sg*(.085+wide*.4)),vec3(gFx,gFy,sg*mix(.062,.04,run)),amp); fp=gFp*amp;
    if(kn>0.){ f=mix(f,sg<0.?vec3(.15,.062,-.085):vec3(-.2,.095,.07),kn); fp=mix(fp,sg<0.?0.:1.15,kn); }
    if(fly>0.){ f=mix(f,vec3(-.15-sg*.05+.02*sin(t*5.+sg),hy-.43-sg*.035,sg*.07),fly); fp=mix(fp,1.,fly); }
    if(die>0.){ f=mix(f,vec3(sg*back*(.07+sd*.06)+.02,hy-.475+(sg*back>0.?.07:0.),sg*(.085+sd*.05)),ss(.3,1.,dk)); fp=mix(fp,.5,dk); }
    vec3 kp=vec3(1.,.0,sg*mix(.28,.06,amp)); ik(hj,f,.262,.247,kp); vec3 E=gE; vec3 H=gH;
    if(bb==3.) limb(p,n,hj,E,kp); else if(bb==4.) limb(p,n,E,H,kp); else rigid(p,n,mm(ry(fy),rz(-fp)),H); }
  else if(b==0.) rigid(p,n,Rp,hip);
  else if(b==1.) rigid(p,n,Rc,waist);
  else if(b==2.) rigid(p,n,mm(rz(-lean*.35+aim*pitch*.8+die*back*.35*dk),mm(ry(look+aim*.06+cy*.15*calm-sty*0.),rx(aim*(sty==0.?.16:0.)))),add(waist,mv(Rc,vec3(.012,.272,0.))));
  else if(b==13.){ rigid(p,n,Rw,wo); if(die>0.&&sty!=5.){ float q=ss(.05,.8,dk); vec3 g=gP; vec3 h=gN; rigid(p,n,mm(rx(1.45),mm(ry(.3+sd),rz(1.35))),vec3(-back*.075,.62,.4)); gP=mix(g,gP,q); gN=normalize(add(mix(h,gN,q),vec3(0.,.0001,0.))); } }
  else if(b==14.){ float up=sty==6.?.55:0.; rigid(p,n,mm(ry(cy*.6*(1.-aim)),rz(up-lean*.2*(sty==5.?0.:1.)-carry*.12)),palm); if(die>0.){ float q=ss(.05,.8,dk); vec3 g=gP; vec3 h=gN; rigid(p,n,rx(-.3-sd),vec3(-back*.06,.45,-.5)); gP=mix(g,gP,q); gN=normalize(add(mix(h,gN,q),vec3(0.,.0001,0.))); } }
  else { ik(sh,palm,.166,.19,pole); vec3 fr=mul(pole,-1.); if(b==9.||b==11.) limb(p,n,sh,gE,fr); else limb(p,n,gE,gH,fr); }
  if(die>0.){ float bn=fall-.05*sin(3.14159*sat((t-.8)/.28)); mat3 R=mm(ry((sd-.5)*2.2*fall),rz(back*1.5708*min(bn,1.))); gP=add(mv(R,gP),vec3(back*(.42*fall-.28*sin(1.5708*dk)),mix(0.,back>0.?.1:.085,fall),0.)); gN=mv(R,gN); }
}
`;
const GL = `mat3 m3(float a,float b,float c,float d,float e,float f,float g,float h,float i){return mat3(a,b,c,d,e,f,g,h,i);}
vec3 add(vec3 a,vec3 b){return a+b;} vec3 sub(vec3 a,vec3 b){return a-b;} vec3 mul(vec3 a,float b){return a*b;} vec3 mv(mat3 a,vec3 b){return a*b;} mat3 mm(mat3 a,mat3 b){return a*b;}
`;
const DECL = 'attribute vec4 aP2;attribute vec4 aPk;\n#define aBone aPk.w\nattribute vec4 iA;attribute vec4 iB;\n' + GL + SRC;
const POSE = 'pose(transformed,objectNormal,aBone,iA.x,iA.y,iA.z,iA.w,iB.x,iB.y,iB.z,iB.w);transformed=gP;objectNormal=gN;{float bw=fract(aP2.w);if(bw>.005){vec3 g1=gP;vec3 n1=gN;pose(aP2.xyz,n1,floor(aBone/16.+.01)*16.+floor(aP2.w)-1.,iA.x,iA.y,iA.z,iA.w,iB.x,iB.y,iB.z,iB.w);transformed=mix(g1,gP,bw/.98);objectNormal=n1;}}';
// the same source as JavaScript
const js = SRC.replace(/\/\/.*$/gm, '').replace(/\b(?:float|vec3|mat3|void)\s+(\w+)\s*\(([^)]*)\)\s*\{/g, (_, f, a) => `function ${f}(${a.replace(/\b(float|vec3|mat3)\s+/g, '')}){`).replace(/\b(?:float|vec3|mat3)\s+(?=\w)/g, 'let ');
const LIB = `const vec3=(x,y,z)=>({x,y,z}),m3=(...a)=>a,add=(a,b)=>vec3(a.x+b.x,a.y+b.y,a.z+b.z),sub=(a,b)=>vec3(a.x-b.x,a.y-b.y,a.z-b.z),mul=(a,k)=>vec3(a.x*k,a.y*k,a.z*k),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,cross=(a,b)=>vec3(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x),length=a=>Math.hypot(a.x,a.y,a.z),normalize=a=>mul(a,1/(length(a)||1)),
mv=(m,v)=>vec3(m[0]*v.x+m[3]*v.y+m[6]*v.z,m[1]*v.x+m[4]*v.y+m[7]*v.z,m[2]*v.x+m[5]*v.y+m[8]*v.z),mm=(a,b)=>{const o=[];for(let c=0;c<3;c++)for(let r=0;r<3;r++)o.push(a[r]*b[c*3]+a[r+3]*b[c*3+1]+a[r+6]*b[c*3+2]);return o;},
{sin,cos,sqrt,abs,floor,pow,min,max}=Math,clamp=(x,a,b)=>min(max(x,a),b),fract=x=>x-floor(x),mix=(a,b,k)=>typeof a==='number'?a+(b-a)*k:add(mul(a,1-k),mul(b,k));`;
const run = new Function(LIB + js + 'return (p,n,c,A,B)=>{pose(p,n,c,A[0],A[1],A[2],A[3],B[0],B[1],B[2],B[3]);return [gP,gN];};')();

/* ================= SMOOTH SHAPES ================= */
const TEAM = [0x3568a4, 0xa83626], TEAMD = [0x274d7c, 0x74241a], GUN = 0x2e3337, STEEL = 0x9aa3a8, CY = 0x62f0ff, WOOD = 0x7a4e2a, VEST = 0x4a4636, BOOT = 0x2b2622, GLOVE = 0x38342d;
const SKINS = [0xd9a77c, 0xc68e63, 0x9a6844, 0xe3b48d];
const CAMO = { usa: [0xb89c6c, 0x9f8355, 0xcdb687], russia: [0x5f6b3b, 0x465230, 0x7a8349], china: [0x76868c, 0x57666e, 0x97a5a8] }, DEEP = { usa: 0x75603f, russia: 0x353e25, china: 0x3f4c54 };
const SUIT = { worker: 0xb8732f, medic: 0xc3bda6, hacker: 0x3d4450, engineer: 0xc07028 };
const STYLE = { rifle: 0, rocket: 1, grenadier: 0, shield: 3, medic: 5, sniper: 0, flamer: 2, engineer: 4, worker: 4, caller: 7, gunner: 2, hacker: 6, jump: 0, rail: 2 };
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = q => q * q * (3 - 2 * q), a = f(x - i), b = f(y - j), c = f(z - k), L = (p, q, t) => p + (q - p) * t; return L(L(L(h3(i, j, k), h3(i + 1, j, k), a), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), a), b), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), a), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), a), b), c); };
function roundBox(w, h, d, r, full) { // box with rolled edges and smooth normals
  if (!full) { const g = new T.BoxGeometry(w, h, d), P = g.attributes.position, N = g.attributes.normal, v = new T.Vector3(); for (let i = 0; i < P.count; i++) { v.set(Math.sign(P.getX(i)), Math.sign(P.getY(i)), Math.sign(P.getZ(i))).multiplyScalar(.3); v.x += N.getX(i); v.y += N.getY(i); v.z += N.getZ(i); v.normalize(); N.setXYZ(i, v.x, v.y, v.z); } return g; } // small parts: plain box, softened shading
  r = Math.min(r, w / 2, h / 2, d / 2); const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3), P = g.attributes.position, N = g.attributes.normal, H = [w / 2, h / 2, d / 2], v = [0, 0, 0], n = [0, 0, 0];
  for (let i = 0; i < P.count; i++) { let L = 0; for (let a = 0; a < 3; a++) { const s = Math.round((P.getComponent(i, a) + .5) * 3), q = [-H[a], -(H[a] - r), H[a] - r, H[a]][s], c = Math.max(-(H[a] - r), Math.min(H[a] - r, q)); v[a] = c; n[a] = q - c; L += n[a] * n[a]; } L = Math.sqrt(L) || 1; for (let a = 0; a < 3; a++) { P.setComponent(i, a, v[a] + n[a] / L * r); N.setComponent(i, a, n[a] / L); } }
  return g; }
class Body {
  constructor(sty) { this.P = []; this.N = []; this.C = []; this.G = []; this.M = []; this.B = []; this.K = []; this.sty = sty * 16; this.b = 0; }
  on(b) { this.b = b; return this; }
  add(geo, col, o = {}) { const g = geo.index ? geo.toNonIndexed() : geo, m = new T.Matrix4().compose(new T.Vector3(o.x || 0, o.y || 0, o.z || 0), o.q || new T.Quaternion().setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new T.Vector3(o.sx || 1, o.sy || 1, o.sz || 1)), nm = new T.Matrix3().getNormalMatrix(m), P = g.attributes.position, N = g.attributes.normal, v = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), c = new T.Color(), cam = Array.isArray(col), gl = o.glow || (o.metal ? -1 : 0), mt = o.metal ? 3 : o.mat != null ? o.mat : cam ? 5 : 0;
    for (let t = 0; t < P.count; t += 3) { v.fromBufferAttribute(P, t); v2.fromBufferAttribute(P, t + 1); v3.fromBufferAttribute(P, t + 2); if (v2.sub(v).cross(v3.sub(v)).lengthSq() < 1e-13) continue; if (cam) { let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, t + k).applyMatrix4(m); x += v.x / 3; y += v.y / 3; z += v.z / 3; } const q = vn(x * 21 + this.b * 5, y * 17 + 9, z * 21 + this.b * 3); c.set(col[0]); } else c.set(col);
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, t + k).applyMatrix4(m); this.P.push(v.x, v.y, v.z); v.fromBufferAttribute(N, t + k).applyMatrix3(nm).normalize(); this.N.push(v.x, v.y, v.z); this.C.push(c.r, c.g, c.b); this.G.push(gl); this.M.push(mt); this.B.push(this.sty + this.b); this.K.push(cam ? 1 : 0); } } return this; }
  rb(w, h, d, r, x, y, z, col, o = {}) { return this.add(roundBox(w, h, d, r, o.full), col, { ...o, x, y, z }); }
  bx(w, h, d, x, y, z, col, o = {}) { return this.add(new T.BoxGeometry(w, h, d), col, { ...o, x, y, z }); }
  sp(r, x, y, z, col, o = {}) { return this.add(new T.SphereGeometry(r, o.seg || 8, o.ring || 6), col, { ...o, x, y, z }); }
  lathe(pts, col, o = {}) { return this.add(new T.LatheGeometry(pts.map(q => new T.Vector2(Math.max(q[0], .0005), q[1])), o.seg || 7), col, o); }   // [radius, y]
  tube(r, a, b, col, o = {}) { const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), L = d.length(); return this.add(new T.CylinderGeometry(o.r2 == null ? r : o.r2, r, L, o.seg || 7, 1, !!o.open), col, { ...o, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, q: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()) }); }
  geo(keepBone) { // soft occlusion from the soldier's own body, then share equal corners
    const n = this.P.length / 3, A = [0, 0, 0, 0], B = [0, 0, 0, .5], W = [], WN = []; for (let i = 0; i < n; i++) { const r = run({ x: this.P[i * 3], y: this.P[i * 3 + 1], z: this.P[i * 3 + 2] }, { x: this.N[i * 3], y: this.N[i * 3 + 1], z: this.N[i * 3 + 2] }, this.B[i], A, B); W.push(r[0]); WN.push(r[1]); }
    const balls = [[1, 0, .02, 0, .1], [1, 0, .14, 0, .12], [1, 0, .19, .06, .08], [1, 0, .19, -.06, .08], [2, .01, .1, 0, .085], [0, 0, 0, 0, .1], [3, 0, -.06, 0, .06], [3, 0, -.17, 0, .055], [4, 0, -.08, 0, .05], [6, 0, -.06, 0, .06], [6, 0, -.17, 0, .055], [7, 0, -.08, 0, .05], [9, 0, -.08, 0, .042], [10, 0, -.08, 0, .036], [11, 0, -.08, 0, .042], [12, 0, -.08, 0, .036]].map(q => { const c = run({ x: q[1], y: q[2], z: q[3] }, { x: 0, y: 1, z: 0 }, this.sty + q[0], A, B)[0]; return [q[0], c.x, c.y, c.z, q[4]]; });
    const map = new Map(), P = [], N = [], C = [], G = [], M = [], Bo = [], Ko = [], I = [];
    for (let i = 0; i < n; i++) { const p = W[i], q = WN[i], bo = this.B[i] - this.sty; let occ = 0; for (const [bb, x, y, z, r] of balls) { if (bb === bo) continue; const dx = x - p.x, dy = y - p.y, dz = z - p.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || .01, c = (dx * q.x + dy * q.y + dz * q.z) / d; occ += Math.max(0, c + .15) * Math.min(1, r * r / d2) * .75; }
      const gl = this.G[i], ao = gl > 0 ? 1 : Math.max(.36, 1 - occ * .8) * (.8 + .2 * (q.y * .5 + .5)) * (.86 + .14 * Math.min(1, Math.max(0, p.y / .4))), o = i * 3, c = [this.C[o] * ao, this.C[o + 1] * ao, this.C[o + 2] * ao];
      const src = keepBone ? [this.P[o], this.P[o + 1], this.P[o + 2], this.N[o], this.N[o + 1], this.N[o + 2]] : null, k = src ? src.map(v => v.toFixed(4)).join() + c.map(v => v.toFixed(2)).join() + this.B[i] + gl + this.K[i] + this.M[i] : i; let id = map.get(k);
      if (id == null) { id = P.length / 3; map.set(k, id); P.push(...(src ? src.slice(0, 3) : [p.x, p.y, p.z])); N.push(...(src ? src.slice(3) : [q.x, q.y, q.z])); C.push(...c); G.push(gl); M.push(this.M[i]); Bo.push(this.B[i]); Ko.push(this.K[i]); } I.push(id); }
    const g = new T.BufferGeometry(), F = (k, a, s) => g.setAttribute(k, new T.Float32BufferAttribute(a, s)); F('position', P, 3); F('normal', N, 3); F('color', C, 3); F('aGlow', G, 1); F('aMat', M, 1); F('aBone', Bo, 1); F('aCamo', Ko, 1); g.setIndex(I); g.boundingBox = new T.Box3(new T.Vector3(-.6, 0, -.6), new T.Vector3(.9, 1.6, .6)); g.boundingSphere = new T.Sphere(new T.Vector3(0, .6, 0), 1.2); return g; }
}

/* ================= THE SOLDIERS ================= */
function make(k, p, cn, age) {
  const T0 = TEAM[p], TD = TEAMD[p], CV = DEEP[cn], f3 = age > 2, sty = STYLE[k], b = new Body(sty), solid = SUIT[k], cam = solid ? solid : CAMO[cn], dp = solid ? VEST : DEEP[cn], big = k === 'gunner' || k === 'shield' ? 1.1 : 1, armour = f3 ? 0x98a4a8 : dp, cl = { mat: 5 }, skin = SKINS[(k.length * 7 + k.charCodeAt(1)) % 4], glove = k === 'medic' ? 0x2fa84f : GLOVE;
  const vest = k !== 'worker' && k !== 'medic' && k !== 'hacker' && k !== 'engineer';
  // hips and belt
  b.on(0).add(new T.SphereGeometry(.098, 9, 6), cam, { y: .005, sx: .9, sy: .82, sz: 1.12 * big, ...cl }).lathe([[.09, .035], [.095, .05], [.088, .078]], BOOT, { sx: .92, sz: 1.14 * big, seg: 9 });
  if (vest || k === 'engineer') for (const s of [-1, 1]) b.rb(.05, .065, .05, .014, .015, .03, s * .118 * big, VEST, cl);
  // legs: thigh, shin, boot. y runs down the limb from 0
  for (const [q, s] of [[3, -1], [6, 1]]) {
    b.on(q).lathe([[.03, -.28], [.048, -.24], [.057, -.16], [.067, -.06], [.06, .01], [.004, .05]], cam, { sx: 1.04, seg: 8, ...cl }); if (vest) b.rb(.05, .07, .024, .01, .0, -.115, s * .064, VEST, cl); if (vest) b.add(new T.SphereGeometry(.043, 6, 3, 0, 6.2832, 0, 1.35), f3 ? armour : VEST, { x: .012, y: -.258, rz: -1.45, sy: 1.1, sx: 1.25, mat: 0 });
    b.on(q + 1).lathe([[.03, -.23], [.05, -.19], [.045, -.165], [.051, -.08], [.045, 0], [.004, .04]], cam, { x: -.004, sx: 1.08, seg: 7, ...cl }).lathe([[.04, -.25], [.041, -.175]], BOOT, { seg: 6 }); if (f3 && vest) b.rb(.022, .13, .068, .01, .044, -.1, 0, armour);
    b.on(q + 2).add(roundBox(.165, .062, .078, .028, 1), BOOT, { x: .035, y: -.028 }).add(new T.SphereGeometry(.045, 6, 3), BOOT, { x: -.004, y: .004, sy: 1.05 }).rb(.176, .018, .086, .008, .036, -.053, 0, 0x1a1714); }
  // chest
  b.on(1).lathe([[.07, -.03], [.089, .01], [.1, .09], [.112, .155], [.103, .205], [.078, .238], [.034, .27]], cam, { sx: .8, sz: 1.17 * big, seg: 10, ...cl });
  if (vest) { b.lathe([[.099, .02], [.11, .03], [.121, .145], [.109, .195], [.092, .212]], armour, { sx: .86, sz: 1.08 * big, seg: 10, mat: f3 ? 0 : 5 }); for (const s of [-1, 1]) b.rb(.1, .022, .038, .01, 0, .243, s * .072, armour, { rx: s * .32, mat: 5 }); for (const z of [-.062, 0, .062]) b.rb(.034, .06, .052, .011, .1, .06, z * big, VEST, cl); b.rb(.026, .135, .135, .012, .104, .135, 0, f3 ? armour : dp, { mat: f3 ? 3 : 5 }).rb(.026, .15, .14, .012, -.104, .13, 0, f3 ? armour : dp, { mat: f3 ? 3 : 5 }); if (!f3) for (let i = 0; i < 3; i++) b.rb(.006, .01, .128, .002, .119, .105 + i * .034, 0, 0x2f2c22, cl); b.rb(.03, .07, .034, .008, .094, .16, .083, 0x24272a).tube(.0035, [.098, .19, .083], [.094, .31, .098], 0x1d1a16, { seg: 4 }).rb(.032, .05, .04, .009, .096, .05, -.1, VEST, cl); for (const s of [-1, 1]) b.rb(.075, .09, .022, .008, 0, .1, s * .122 * big, f3 ? armour : dp, cl); if (f3) b.rb(.012, .02, .11, .005, .122, .165, 0, CY, { glow: 1.8 }); }
  if (k === 'worker') { b.lathe([[.1, .055], [.108, .06], [.112, .095], [.106, .1]], 0xf4ec7a, { sx: .84, sz: 1.17, seg: 10, glow: .22 }); for (const s of [-1, 1]) b.rb(.206, .012, .026, .005, 0, .252, s * .062, 0x8a4a12, { rx: s * .3 }).rb(.012, .15, .026, .005, .092, .165, s * .055, 0x8a4a12).rb(.012, .15, .026, .005, -.092, .165, s * .055, 0x8a4a12); b.rb(.05, .15, .17, .02, -.115, .12, 0, T0, cl); }
  if (k === 'medic') b.rb(.012, .1, .032, .004, .095, .13, 0, 0x25a24a).rb(.012, .032, .1, .004, .096, .13, 0, 0x25a24a);
  if (k === 'engineer') { b.lathe([[.1, .08], [.108, .085], [.112, .115], [.106, .12]], 0xf2e8cf, { sx: .84, sz: 1.17, seg: 10, glow: .15 }); for (const s of [-1, 1]) b.rb(.03, .1, .045, .008, .09, .06, s * .05, 0x4a3a26, cl); }
  if (k === 'hacker') b.rb(.03, .1, .13, .012, .088, .14, 0, 0x2a3038, cl).rb(.008, .012, .1, .003, .106, .17, 0, 0x55f0c8, { glow: 1.6 });
  // shoulders, arms, hands
  for (const [q, s] of [[11, -1], [9, 1]]) {
    b.on(q).lathe([[.022, -.18], [.036, -.15], [.042, -.09], [.049, -.02], [.004, .045]], cam, { seg: 7, ...cl }).add(new T.SphereGeometry(.054, 8, 3, 0, 6.2832, 0, 1.62), T0, { y: -.006, sy: 1.02, sz: 1.05 * big, sx: 1.02 * big, mat: f3 ? 0 : 5 }); b.lathe([[.0415, -.1], [.0475, -.094], [.0475, -.058], [.042, -.054]], vest ? T0 : TD, { seg: 7, ...cl });
    b.on(q + 1).lathe([[.022, -.152], [.032, -.138], [.039, -.05], [.036, 0], [.004, .032]], cam, { seg: 7, ...cl }).lathe([[.022, -.162], [.03, -.156], [.032, -.135], [.028, -.128]], glove, { seg: 6, ...cl }).add(roundBox(.048, .056, .038, .016), glove, { x: .006, y: -.186, mat: 5 }).add(roundBox(.02, .036, .018, .008), glove, { x: .028, y: -.178, z: -s * .02, rz: .4 }); }
  if (vest) { b.on(1); for (const z of [-.05, .05]) b.rb(.03, .036, .036, .008, .108, .115, z, 0x5b5a45, cl); b.sp(.017, .112, .165, -.05, 0x4a5236, { seg: 6, ring: 4 }).tube(.006, [.085, .225, -.05], [.1, .06, .06], 0x201d18, { seg: 4 }); }
  // neck, head, face
  b.on(2).lathe([[.05, -.03], [.038, -.005], [.036, .03], [.03, .05]], skin, { seg: 8, sx: 1.05 }).add(new T.SphereGeometry(.071, 9, 7), skin, { x: .004, y: .098, sx: 1.03, sy: 1.16, sz: .9 }).add(roundBox(.05, .036, .064, .018), skin, { x: .036, y: .043 }).add(new T.ConeGeometry(.012, .034, 4), skin, { x: .078, y: .088, rz: -.25 });
  for (const s of [-1, 1]) { b.bx(.008, .013, .015, .068, .106, s * .025, 0x1d1712).bx(.008, .006, .024, .07, .119, s * .026, 0x3a2719); }
  b.bx(.006, .005, .026, .067, .056, 0, 0x7a4234);
  const helm = (c, band, o = {}) => { b.lathe([[.095, .11], [.092, .152], [.076, .186], [.045, .208], [0, .215]], c, { x: -.004, sx: 1.1, seg: 10, mat: o.mat == null ? 5 : o.mat }).lathe([[.09, .1], [.0985, .108], [.094, .13]], band, { x: -.004, sx: 1.1, seg: 10, mat: 5 }).add(roundBox(.05, .012, .13, .006), band, { x: .098, y: .115, rz: -.18 }); if (!o.plain) { for (const s of [-1, 1]) b.rb(.052, .05, .02, .009, -.012, .085, s * .082, band); b.lathe([[.06, .066], [.096, .08], [.09, .106]], c, { x: -.03, sx: .9, sz: .86, seg: 8, mat: 5 }); for (const s of [-1, 1]) b.tube(.0045, [.02, .1, s * .078], [.036, .034, s * .026], 0x1d1a16, { seg: 4 }); } };
  if (k === 'worker') { helm(0xf6cf2e, 0xe0a818, { plain: 1, mat: 0 }); b.rb(.15, .018, .026, .008, -.004, .212, 0, T0); }
  else if (k === 'medic') { helm(0xe9e5d8, T0); b.rb(.1, .012, .03, .004, -.004, .214, 0, 0x25a24a).rb(.03, .012, .1, .004, -.004, .215, 0, 0x25a24a); }
  else if (k === 'hacker') { b.lathe([[.066, .02], [.088, .05], [.092, .1], [.087, .15], [.066, .183], [.03, .198], [.004, .2]], T0, { x: -.022, sx: .98, seg: 11, mat: 5 }).add(roundBox(.03, .036, .14, .014), 0x20262c, { x: .066, y: .106 }).rb(.012, .02, .12, .006, .08, .106, 0, 0x55f0c8, { glow: 1.8 }); for (const s of [-1, 1]) b.add(new T.CylinderGeometry(.026, .026, .022, 9), GUN, { y: .095, z: s * .083, rx: 1.571 }); }
  else if (k === 'engineer') { helm(0xf2efe4, T0, { mat: 0 }); b.add(new T.SphereGeometry(.052, 9, 4, 0, 6.283, 0, 1.2), T0, { x: -.004, y: .17 }).add(roundBox(.026, .032, .125, .012), 0x30353a, { x: .098, y: .148, rz: .2 }).rb(.01, .02, .105, .005, .11, .15, 0, 0xffd98a, { glow: .5, rz: .2 }); }
  else if (k === 'sniper') { const gh = cn === 'usa' ? [0x9c8a55, 0x7f7040, 0xb7a468] : cn === 'russia' ? [0x5d6b35, 0x475229, 0x788546] : [0x6f7d70, 0x54635a, 0x8b9886]; b.lathe([[.085, -.03], [.092, .04], [.09, .1], [.083, .145], [.06, .175], [.004, .19]], gh, { x: -.026, sx: 1, seg: 10 }); b.lathe([[.084, .13], [.09, .137], [.081, .16], [.072, .158]], T0, { x: -.026, seg: 10, ...cl }); for (let i = 0; i < 9; i++) { const a = .9 + i * .55; b.add(new T.ConeGeometry(.02, .09, 3), gh[i % 3], { x: -.022 + Math.cos(a) * .085, y: .1 + (i % 3) * .035, z: Math.sin(a) * .085, rz: -Math.cos(a) * 2.5, rx: Math.sin(a) * 2.5, mat: 5 }); } b.on(1); for (let i = 0; i < 16; i++) { const a = .7 + i * .33 * 1.0, r = .118; b.add(new T.ConeGeometry(.026, .13, 3), gh[(i * 2) % 3], { x: Math.cos(a) * r * .85, y: .2 - (i % 3) * .06, z: Math.sin(a) * r * 1.15, rz: -Math.cos(a) * 2.7, rx: Math.sin(a) * 2.7, mat: 5 }); } }
  else { helm(f3 ? armour : cam, CV, { mat: f3 ? 3 : 5 }); b.rb(.03, .026, .05, .006, -.105, .165, 0, T0, cl).tube(.012, [.06, .19, .05], [.105, .175, .05], 0x23262a, { metal: 1 }).lathe([[.052, .2045], [.03, .2135], [0, .2185]], T0, { x: -.004, sx: 1.1, seg: 9, mat: 5 }).rb(.02, .034, .05, .008, .1, .15, 0, 0x23282c).rb(.03, .05, .06, .012, -.106, .13, 0, dp, cl); if (!f3) { b.add(roundBox(.026, .03, .13, .012), 0x1c1f22, { x: .092, y: .168, rz: .3 }).rb(.008, .02, .112, .004, .105, .17, 0, 0x6f5a34, { metal: 1, rz: .3 }); b.lathe([[.0985, .142], [.1, .148], [.096, .156]], 0x2b2a22, { x: -.004, sx: 1.08, seg: 10, mat: 5 }); } if (f3) b.add(new T.SphereGeometry(.08, 9, 4, -.95 + Math.PI, 1.9, 1.35, .55), CY, { x: .008, y: .112, sx: 1.12, glow: 1.3 }); else if (age > 1) b.add(roundBox(.022, .03, .1, .01), 0x23282c, { x: .098, y: .142, rz: .2 }).rb(.008, .018, .084, .004, .109, .145, 0, 0x8a6a30, { metal: 1, rz: .2 }); }
  if (k === 'flamer') b.rb(.05, .05, .07, .02, .06, .055, 0, GUN).add(new T.CylinderGeometry(.018, .018, .03, 8), STEEL, { x: .086, y: .045, z: .02, rz: 1.3, metal: 1 });
  b.mark = b.B.length; // packs
  b.on(1); const pack = (c, flap) => { b.rb(.085, .165, .165, .026, -.142, .125, 0, c, { ...cl, full: 1 }).rb(.094, .06, .172, .024, -.142, .205, 0, flap, { ...cl, full: 1 }).add(new T.CylinderGeometry(.026, .026, .18, 8), DEEP[cn], { x: -.14, y: .248, rx: 1.571, mat: 5 }); for (const s of [-1, 1]) b.rb(.05, .08, .03, .012, -.14, .08, s * .092, c, cl); };
  if (['rifle', 'rocket', 'grenadier', 'shield', 'gunner'].includes(k)) { pack(dp, CV); b.rb(.012, .06, .08, .004, -.188, .13, 0, T0, cl).add(new T.CylinderGeometry(.03, .03, .2, 9), 0x6a6a4c, { x: -.15, y: .03, rx: 1.571, mat: 5 }).tube(.004, [-.15, .2, -.07], [-.19, .44, -.08], 0x1d1a16, { seg: 4 }); }
  if (k === 'medic') { pack(0xe4e0d2, T0); b.rb(.012, .09, .03, .004, -.188, .12, 0, 0x25a24a).rb(.012, .03, .09, .004, -.189, .12, 0, 0x25a24a); }
  if (k === 'engineer') { pack(0x5a4a30, T0); b.tube(.011, [-.18, .08, .06], [-.2, .42, .07], WOOD, { seg: 6 }).rb(.02, .07, .055, .008, -.2, .43, .07, STEEL, { metal: 1 }); }
  if (k === 'sniper') b.rb(.05, .12, .13, .02, -.125, .12, 0, T0, cl);
  if (k === 'hacker') { b.rb(.09, .2, .18, .024, -.145, .13, 0, 0x22282e, { full: 1 }).rb(.01, .016, .12, .004, -.191, .19, 0, 0x55f0c8, { glow: 1.7 }).rb(.01, .016, .12, .004, -.191, .14, 0, 0x55f0c8, { glow: 1.2 }).rb(.03, .05, .17, .01, -.18, .075, 0, T0).tube(.005, [-.15, .22, .06], [-.17, .52, .07], STEEL, { seg: 5, metal: 1 }).sp(.014, -.17, .525, .07, 0x55f0c8, { glow: 2.4, seg: 6, ring: 4 }).add(new T.SphereGeometry(.07, 10, 4, 0, 6.283, 0, 1.1), 0xdcdacd, { x: -.17, y: .3, z: -.07, rx: -.5, rz: 2.2 }); }
  if (k === 'caller') { b.rb(.1, .21, .18, .02, -.148, .13, 0, 0x4f5638, { full: 1 }).rb(.104, .04, .186, .016, -.148, .222, 0, T0, cl).rb(.008, .045, .09, .004, -.201, .15, 0, 0xffb02e, { glow: 1.2 }).tube(.005, [-.16, .22, .065], [-.24, .74, .085], STEEL, { seg: 5, metal: 1 }).sp(.014, -.24, .745, .085, 0xff4030, { glow: 2.6, seg: 6, ring: 4 }).tube(.007, [-.11, .2, .07], [-.03, .27, .085], 0x1d1a16, { seg: 5 }); }
  if (k === 'flamer') { for (const s of [-1, 1]) b.add(new T.CapsuleGeometry(.047, .15, 2, 8), f3 ? 0xd9dedc : 0xc9551f, { x: -.15, y: .13, z: s * .053 }).add(new T.CylinderGeometry(.05, .05, .018, 9), STEEL, { x: -.15, y: .16, z: s * .053, metal: 1 }); b.rb(.05, .03, .13, .01, -.15, .245, 0, GUN).rb(.03, .1, .16, .01, -.105, .12, 0, T0, cl).tube(.012, [-.16, .03, .06], [-.06, -.05, .15], 0x1d1a16, { seg: 6 }).tube(.012, [-.06, -.05, .15], [.04, .02, .165], 0x1d1a16, { seg: 6 }); }
  if (k === 'jump') { b.rb(.06, .16, .1, .02, -.125, .12, 0, GUN).rb(.05, .03, .27, .012, -.13, .2, 0, T0); for (const s of [-1, 1]) b.add(new T.CapsuleGeometry(.043, .13, 2, 8), 0xd9dedc, { x: -.16, y: .13, z: s * .085 }).add(new T.ConeGeometry(.044, .06, 10), T0, { x: -.16, y: .255, z: s * .085 }).add(new T.CylinderGeometry(.03, .05, .05, 10, 1), GUN, { x: -.16, y: .005, z: s * .085, metal: 1 }).add(new T.CylinderGeometry(.036, .036, .012, 9), 0x7fd8ff, { x: -.16, y: -.018, z: s * .085, glow: 2.6 }).rb(.1, .01, .11, .005, -.17, .17, s * .17, T0, { rx: s * .15 }); }
  if (k === 'rail') { b.rb(.1, .2, .17, .022, -.145, .125, 0, 0x39434c, { full: 1 }).rb(.106, .03, .176, .012, -.145, .22, 0, T0); for (const s of [-1, 1]) b.add(new T.CapsuleGeometry(.022, .1, 2, 6), 0x5aa8ff, { x: -.2, y: .12, z: s * .045, glow: 1.7 }); b.tube(.011, [-.14, .03, .08], [-.02, -.04, .15], 0x5aa8ff, { seg: 6, glow: .7 }); }
  // weapons: right grip at the origin, barrel along +x
  b.on(13); const mt = { metal: 1 }, pistol = () => b.rb(.02, .05, .022, .007, 0, -.01, 0, GUN).rb(.105, .026, .022, .007, .04, .028, 0, GUN, mt).tube(.007, [.08, .03, 0], [.115, .03, 0], STEEL, { seg: 6, metal: 1 });
  if (k === 'rifle') { if (age < 2) b.rb(.15, .042, .028, .012, -.075, .008, 0, WOOD, { rz: .16 }).rb(.24, .032, .03, .012, .12, .024, 0, WOOD).tube(.0085, [.0, .044, 0], [.43, .044, 0], GUN, mt).tube(.011, [.4, .044, 0], [.44, .044, 0], STEEL, mt).rb(.07, .024, .026, .008, .03, .042, 0, GUN, mt).tube(.005, [.03, .046, 0], [.03, .05, .04], STEEL, { seg: 5, metal: 1 }).bx(.006, .02, .006, .42, .06, 0, GUN);
    else { const m3 = f3 ? 0xd9dedc : GUN; b.rb(.12, .045, .026, .01, -.1, .02, 0, m3).rb(.17, .05, .034, .01, .055, .035, 0, m3, mt).rb(.02, .06, .024, .008, -.002, -.012, 0, GUN).rb(.13, .036, .036, .012, .2, .036, 0, f3 ? T0 : dp).tube(.0085, [.26, .042, 0], [.4, .042, 0], GUN, mt).tube(.012, [.37, .042, 0], [.42, .042, 0], GUN, mt).rb(.036, .09, .022, .008, .075, -.025, 0, f3 ? CY : GUN, { rz: .2, glow: f3 ? 1.6 : 0 }).tube(.014, [.0, .08, 0], [.09, .08, 0], GUN, mt).sp(.012, .092, .08, 0, f3 ? CY : 0x9fd8ee, { glow: f3 ? 2.2 : .4, seg: 6, ring: 4 }); if (f3) b.rb(.2, .008, .037, .003, .2, .058, 0, CY, { glow: 2.2 }); } }
  if (k === 'jump') b.rb(.17, .05, .034, .01, .05, .035, 0, 0xd9dedc).rb(.02, .06, .024, .008, 0, -.012, 0, GUN).rb(.1, .035, .035, .012, .17, .034, 0, GUN).tube(.009, [.2, .04, 0], [.29, .04, 0], GUN, mt).rb(.03, .11, .02, .008, .07, -.03, 0, GUN).rb(.17, .008, .036, .003, .08, .063, 0, CY, { glow: 2.2 }).rb(.09, .03, .022, .008, -.08, .03, 0, GUN);
  if (k === 'grenadier') { const c = f3 ? 0xd9dedc : 0x5c6440; b.rb(.13, .045, .03, .012, -.095, .015, 0, age < 2 ? WOOD : GUN).rb(.02, .06, .026, .008, 0, -.012, 0, GUN).add(new T.CylinderGeometry(.052, .052, .075, 11), c, { x: .075, y: .03, rz: 1.571 }).tube(.03, [.1, .042, 0], [.32, .042, 0], GUN, { seg: 10, metal: 1 }).tube(.036, [.29, .042, 0], [.33, .042, 0], STEEL, { seg: 10, metal: 1 }).rb(.07, .03, .03, .01, .18, .006, 0, GUN).on(1); for (let i = 0; i < 6; i++) b.sp(.019, .068 + .038 * Math.sin((i + .5) / 6 * 3.14), .22 - i * .034, -.085 + i * .034, f3 ? CY : 0xd8a03a, { glow: f3 ? 1.4 : 0, seg: 5, ring: 3 }); }
  if (k === 'sniper') { b.rb(.15, .048, .03, .012, -.085, .008, 0, f3 ? 0xd9dedc : WOOD, { rz: .1 }).rb(.26, .036, .032, .01, .12, .026, 0, f3 ? 0xd9dedc : dp).tube(.0095, [.2, .042, 0], [.62, .042, 0], GUN, mt).rb(.05, .024, .03, .008, .63, .042, 0, GUN, mt).tube(.017, [-.01, .086, 0], [.13, .086, 0], GUN, { seg: 9, metal: 1 }).tube(.022, [.11, .086, 0], [.15, .086, 0], GUN, { seg: 9, metal: 1 }).sp(.018, .147, .086, 0, f3 ? CY : 0x9fd8ee, { glow: f3 ? 2.4 : .5, seg: 7, ring: 5 }); for (const s of [-1, 1]) b.tube(.005, [.28, .03, 0], [.42, .012, s * .02], STEEL, { seg: 5, metal: 1 }); }
  if (k === 'rocket') { b.tube(.045, [-.27, .125, 0], [.36, .125, 0], f3 ? 0xd9dedc : 0x59634a, { seg: 9 }).tube(.06, [-.36, .125, 0], [-.26, .125, 0], GUN, { r2: .046, seg: 9 }).tube(.054, [.32, .125, 0], [.37, .125, 0], GUN, { seg: 9 }).tube(.049, [-.03, .125, 0], [.02, .125, 0], T0, { seg: 9 }).add(new T.ConeGeometry(.036, .09, 10), 0xc9352a, { x: .4, y: .125, rz: -1.571 }).rb(.024, .09, .024, .008, 0, .035, 0, GUN).rb(.024, .09, .024, .008, .15, .04, -.02, GUN).rb(.07, .045, .035, .01, .1, .17, -.055, GUN).sp(.015, .137, .17, -.055, f3 ? CY : 0x9fd8ee, { glow: f3 ? 2.2 : .5, seg: 6, ring: 4 }); if (f3) b.tube(.05, [.2, .125, 0], [.215, .125, 0], CY, { glow: 2, seg: 9 }); }
  if (k === 'flamer') b.rb(.16, .055, .045, .014, .02, .035, 0, GUN).rb(.022, .06, .026, .008, 0, -.012, 0, GUN).tube(.017, [.08, .035, 0], [.42, .035, 0], GUN, mt).tube(.026, [.38, .035, 0], [.47, .035, 0], STEEL, { r2: .036, seg: 10, metal: 1 }).rb(.03, .05, .024, .008, .2, .05, -.02, GUN).tube(.009, [.12, .005, 0], [.44, .008, 0], STEEL, { seg: 5, metal: 1 }).sp(.02, .475, .02, 0, 0xff8a2a, { glow: 2.8, seg: 6, ring: 4 });
  if (k === 'gunner') { b.rb(.25, .075, .055, .014, .02, .035, 0, GUN, mt).rb(.1, .05, .035, .012, -.13, .02, 0, GUN).rb(.022, .06, .026, .008, 0, -.018, 0, GUN).tube(.022, [.14, .045, 0], [.4, .045, 0], GUN, { seg: 10, metal: 1 }).tube(.011, [.38, .045, 0], [.52, .045, 0], GUN, mt).tube(.018, [.5, .045, 0], [.55, .045, 0], STEEL, mt).rb(.095, .09, .075, .014, .07, -.045, .0, 0x5f6840).rb(.1, .016, .035, .005, .05, .018, .045, 0xd9a93a, { rx: .6, metal: 1 }).tube(.007, [.17, .06, -.02], [.23, .1, -.02], GUN, { seg: 5 }).tube(.007, [.23, .1, -.02], [.26, .06, -.02], GUN, { seg: 5 }); for (let i = 0; i < 4; i++) b.add(new T.CylinderGeometry(.027, .027, .01, 10), STEEL, { x: .2 + i * .05, y: .045, rz: 1.571, metal: 1 }); if (f3) b.rb(.2, .01, .057, .004, .02, .068, 0, CY, { glow: 2 }); }
  if (k === 'rail') { b.rb(.2, .1, .07, .018, .02, .03, 0, 0xd9dedc, { full: 1 }).rb(.024, .06, .028, .008, 0, -.03, 0, GUN).rb(.56, .022, .03, .007, .38, .075, 0, GUN, mt).rb(.56, .022, .03, .007, .38, .015, 0, GUN, mt).rb(.52, .018, .014, .005, .37, .045, 0, 0x5aa8ff, { glow: 2.8 }).rb(.03, .05, .026, .008, .2, .08, -.02, GUN); for (let i = 0; i < 4; i++) b.rb(.028, .095, .05, .01, .2 + i * .14, .045, 0, STEEL, mt); b.rb(.07, .012, .072, .004, .0, .083, 0, T0); }
  if (k === 'shield' || k === 'medic') { if (k === 'shield') pistol(); }
  if (k === 'worker') b.tube(.0135, [-.17, 0, 0], [.3, 0, 0], WOOD, { seg: 7 }).add(new T.ConeGeometry(.022, .17, 6), STEEL, { x: .3, y: -.09, rz: 3.1, metal: 1 }).add(new T.ConeGeometry(.022, .15, 6), STEEL, { x: .295, y: .08, rz: .1, metal: 1 }).rb(.045, .05, .04, .01, .298, 0, 0, STEEL, mt);
  if (k === 'engineer') b.tube(.0135, [-.17, 0, 0], [.24, 0, 0], T0, { seg: 7 }).rb(.055, .12, .055, .014, .26, 0, 0, STEEL, mt).rb(.057, .03, .058, .008, .26, -.05, 0, GUN, mt).rb(.07, .02, .03, .006, -.12, 0, 0, GUN);
  if (k === 'caller') { b.rb(.09, .05, .12, .016, .045, 0, -.055, GUN); for (const z of [-.085, -.025]) b.tube(.024, [.07, 0, z], [.125, 0, z], GUN, { seg: 9 }); b.add(new T.CylinderGeometry(.02, .02, .01, 9), 0xff4030, { x: .127, z: -.025, rz: 1.571, glow: 2.4 }).add(new T.CylinderGeometry(.02, .02, .01, 9), 0x9fd8ee, { x: .127, z: -.085, rz: 1.571, glow: .5 }).rb(.04, .012, .1, .005, .03, .03, -.055, T0); }
  // left hand items
  b.on(14);
  if (k === 'shield') { const g = roundBox(.032, .6, .42, .014, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setX(i, P.getX(i) - P.getZ(i) * P.getZ(i) * 1.1); const e = f3 ? 0x8feaff : 0x9fc4d4; b.add(g, 0x3d444a, { x: .06, y: -.05, mat: 3 }).rb(.012, .09, .34, .005, .07, -.04, 0, T0); for (const y of [-.2, -.14]) b.rb(.012, .028, .33, .005, .072, y, 0, 0xf2e8cf); b.rb(.045, .035, .44, .012, .052, .25, 0, STEEL, mt).rb(.045, .035, .44, .012, .052, -.345, 0, STEEL, mt).rb(.02, .07, .22, .008, .07, .16, 0, e, { glow: f3 ? 1.5 : .12 }).add(new T.SphereGeometry(.035, 9, 5), STEEL, { x: .074, y: .0, sx: .6, metal: 1 }).rb(.02, .02, .12, .006, .012, 0, 0, GUN); }
  if (k === 'medic') b.rb(.17, .12, .07, .018, .0, -.085, 0, 0xf4f1e8, { full: 1 }).rb(.03, .075, .074, .004, 0, -.085, 0, 0x25a24a).rb(.075, .03, .074, .004, 0, -.085, 0, 0x25a24a).rb(.07, .014, .02, .006, 0, -.005, 0, GUN).rb(.174, .012, .074, .004, 0, -.045, 0, T0);
  if (k === 'hacker') b.rb(.15, .016, .2, .006, .06, .0, .05, 0x22282e).rb(.12, .006, .16, .002, .06, .011, .05, 0x55f0c8, { glow: 1.1 });
  for (let i = 0; i < b.B.length; i++) if (Math.abs(b.B[i] - b.sty - 2) < .1) { const o = i * 3; b.P[o] *= .87; b.P[o + 1] *= .87; b.P[o + 2] *= .87; } // heads in proportion
  return b;
}
// four small numbers travel as one, because phones only allow 16 per point
function pack(g) { const n = g.attributes.position.count, a = new Float32Array(n * 4); ['aGlow', 'aMat', 'aCamo', 'aBone'].forEach((k, j) => { const q = g.attributes[k].array; for (let i = 0; i < n; i++) a[i * 4 + j] = q[i]; g.deleteAttribute(k); }); g.setAttribute('aPk', new T.BufferAttribute(a, 4)); return g; }
// the detailed soldier (by britdawgmasterfunk, CC BY 4.0), moved by the same poses, carrying our own weapons and special kit
const REALT = new Set(['rifle', 'rocket', 'grenadier', 'shield', 'gunner', 'sniper', 'flamer', 'caller', 'jump', 'rail', 'worker', 'medic', 'engineer', 'hacker']), KITTED = new Set(['flamer', 'caller', 'jump', 'rail', 'medic', 'engineer', 'hacker']), SUITED = { worker: [0xd07a22, 0xf2c53a], medic: [0xb9b49c, 0xf1ede0], engineer: [0xb8622a, 0xf1ede0], hacker: [0x3f4856, 0x232a33] }, CLOTH = { usa: 0xc0a679, russia: 0x74804e, china: 0x82929a };
// working clothes: vest, shirt sleeves, trousers, boots, forearms, helmet
const WORK = { worker: [0xe8801c, 0x5d6f86, 0x3c4658, 0x33291f, 0x6d7f94, 0xf2c53a], engineer: [0xc9c23a, 0x4d5a4a, 0x39443a, 0x2c251d, 0x56644f, 0xf1ede0] };
function realMan(type, p, cn, age) { const b = make(type, p, cn, age), R = window.REALMAN, e = new Body(0); e.sty = b.sty; for (let i = 0; i < b.B.length; i++) { const q = b.B[i] - b.sty; if (q > 12.5 || KITTED.has(type) && i >= b.mark && Math.abs(q - 1) < .1 || type === 'medic' && Math.abs(q - 1) < .1 && b.C[i * 3 + 1] > b.C[i * 3] * 3) { for (const k of ['P', 'N', 'C']) e[k].push(b[k][i * 3], b[k][i * 3 + 1], b[k][i * 3 + 2]); for (const k of ['G', 'M', 'B', 'K']) e[k].push(b[k][i]); } }
  const g = e.geo(true), n = g.attributes.position.count, m = R.n, N = n + m, o = new T.BufferGeometry(), su = SUITED[type], c = new T.Color(su ? su[0] : CLOTH[cn]), hc = new T.Color(su ? su[1] : CLOTH[cn]), fl = (p ? .01 : 0) + (su ? .02 : 0), cc = [c.r, c.g, c.b], hh = [hc.r, hc.g, hc.b], F = (k, s, real) => { const a = new Float32Array(N * s); if (g.attributes[k]) a.set(g.attributes[k].array); for (let i = 0; i < m; i++) for (let j = 0; j < s; j++) a[(n + i) * s + j] = real(i, j); o.setAttribute(k, new T.BufferAttribute(a, s)); };
  F('position', 3, (i, j) => R.P[i * 3 + j]); F('normal', 3, (i, j) => R.N[i * 3 + j] / 127); const wk = WORK[type], wc = wk && wk.map(v => { const q = new T.Color(v); return [q.r, q.g, q.b]; }), part = b => b === 2 ? 5 : b === 1 ? 0 : b === 5 || b === 8 ? 3 : b === 9 || b === 11 ? 1 : b > 9 ? 4 : 2; F('color', 3, (i, j) => wk ? wc[part(R.B[i])][j] : (R.B[i] === 2 ? hh : cc)[j]); F('aGlow', 1, () => fl); F('aMat', 1, () => 20); F('aBone', 1, i => R.B[i] + b.sty); F('aCamo', 1, i => R.r[i]); F('aUv', 2, (i, j) => R.U[i * 2 + j]); F('aP2', 4, (i, j) => R.p2[i * 4 + j]);
  const I = new Uint32Array(g.index.count + R.I.length); I.set(g.index.array); for (let i = 0; i < R.I.length; i++) I[g.index.count + i] = R.I[i] + n; o.setIndex(new T.BufferAttribute(I, 1)); o.boundingBox = g.boundingBox; o.boundingSphere = g.boundingSphere; return o; }
const POSES = { // [iA, iB]
  parade: () => [[0, 0, 0, 0], [0, 0, 0, .42]], aim: () => [[0, 0, 1, 1], [0, 0, 0, .42]], work: () => [[0, 0, 2, .12], [0, 0, 0, .42]], run: () => [[.9, 1, 0, 0], [0, 0, 0, .42]], treat: () => [[0, 0, 5, .2], [0, 0, 0, .42]], fly: () => [[0, 0, 6, .4], [0, 0, 0, .42]], dead: () => [[0, 0, 3, 1.3], [0, 0, 0, .3]], throw: () => [[0, 0, 4, .4], [0, 0, 0, .42]] };
const BEST = { worker: 'parade', engineer: 'parade', medic: 'parade', hacker: 'parade', jump: 'fly' };
const types = Object.keys(CFG.UNITS).filter(t => STYLE[t] != null && CFG.UNITS[t].cls === 'inf');
function freeze(g, A, B) { const s = new T.BufferGeometry(), P = g.attributes.position, N = g.attributes.normal, b = g.attributes.aBone, p = [], n = []; for (let i = 0; i < P.count; i++) { const r = run({ x: P.getX(i), y: P.getY(i), z: P.getZ(i) }, { x: N.getX(i), y: N.getY(i), z: N.getZ(i) }, b.getX(i), A, B); p.push(r[0].x, r[0].y, r[0].z); n.push(r[1].x, r[1].y, r[1].z); } s.setAttribute('position', new T.Float32BufferAttribute(p, 3)); s.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); for (const k of ['color', 'aGlow', 'aMat']) s.setAttribute(k, g.attributes[k].clone()); s.setIndex(g.index.clone()); s.computeBoundingBox(); s.computeBoundingSphere(); return s; }
window.PEOPLE = { types, DECL, POSE, POSES: Object.keys(POSES),
  build: (type, p, cn, age) => window.REALMAN && REALT.has(type) ? pack(realMan(type, p, cn, age)) : pack(make(type, p, cn, age).geo(true)),
  still(type, p, cn, age, pose) { const q = (POSES[pose || BEST[type] || 'aim'])(); return freeze(make(type, p, cn, age).geo(true), q[0], q[1]); },
  freeze, STRIDE: { walk: .8, run: 1.45, at: m => .8 + .65 * Math.max(0, Math.min(1, (m - .35) / .65)) } };
})();
