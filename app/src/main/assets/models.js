// Original exterior studies. Units are metres. X runs from nose to tail.
window.buildSedan = function buildSedan(model, paintHex, design = 0, color = 0, options = {}) {
  const T = THREE, car = new T.Group(), kia = model === 'kia';
  const rs=options.kit==='rs', kit=rs||options.kit==='gt', sport=options.trim==='sport';
  const L = kia ? 2.32 : 2.192, W = kia ? .9 : .85, H = kia ? 1.45 : 1.465;
  const axles = kia ? [-1.415, 1.285] : [-1.38, 1.172];
  const R = kia ? .319 : .301, track = W - .113, arch = R + .047;
  const mix = (a,b,t)=>a+(b-a)*t, clamp=t=>Math.max(0,Math.min(1,t));
  const sq=x=>x*x, smooth=t=>sq(clamp(t))*(3-2*clamp(t));
  const {sin,cos,abs,sqrt,PI,pow} = Math, tau=2*PI;
  const mat = (c,m=0,r=.5,e=0)=>new T.MeshStandardMaterial({
    color:c, metalness:m, roughness:r, side:T.DoubleSide, emissive:e
  });
  const paint=mat(paintHex,.58,.205), glass=mat(0x1f292e,.33,.173);
  paint.name='paint';glass.name='glass';
  glass.transparent=true;glass.opacity=.635;glass.depthWrite=false;glass.forceSinglePass=true;
  const smoked=glass.clone();
  smoked.transparent=false;smoked.opacity=1;smoked.color.setHex(0x10161b);
  const trim=mat(0x101215,.19,.38), seam=mat(0x080a0c,.04,.68);
  const tire=mat(0x18181a,.04,.72), tread=mat(0x0b0b0b,.05,.85);
  const chrome=mat(0xdce3ec,.86,.165), satin=mat(0x8e9196,.78,.26);
  const alloy=mat([0xd4d7da,0x535961,0xb4804b][color],.75,.23);
  const light=mat(0xeeeeea,.53,.18,0x555752), orange=mat(0xb9540b,.39,.2,0x381302);
  const red=mat(0x9b0509,.4,.21,0x3c0102), led=mat(0xd80c13,.29,.21,0x800808);
  const lens=mat(0x373f48,.57,.135), plate=mat(0x171719,.08,.28);
  const leather=options.trim==='ivory'?0xead8bb:options.trim==='tan'?0xab5427:sport?0x292a30:0x141619;
  const seats=mat(leather,.01,.81), lacquer=mat(0x101115,.57,.145);
  const racing=mat(0xc41320,.28,.28,0x310004);
  const glazed=mat(0x667488,.31,.15);
  glazed.transparent=true;glazed.opacity=.27;glazed.depthWrite=false;glazed.forceSinglePass=true;
  car.name=kia?'Kia Cerato IV BD':'Volkswagen Polo Sedan';

  // Buffer one indexed mesh per finish to keep mobile draw calls low.
  const batches=new Map();
  function grid(material,n,m,point){
    if(!batches.has(material)) batches.set(material,{p:[],i:[]});
    const {p,i}=batches.get(material), base=p.length/3;
    for(let j=0;j<=m;j++) for(let k=0;k<=n;k++){
      p.push(...point(k/n,j/m,k,j));
      if(k<n && j<m){
        const a=base+j*(n+1)+k, b=a+n+1;
        i.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  function tube(material,r,n,path,sides=5){
    const points=Array.from({length:n+1},(_,i)=>v(...path(i/n,i)));
    let up;
    const rings=points.map((p,i)=>{
      const d=points[Math.min(n,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      if(!up)up=abs(d.y)>.95?v(0,0,1):v(0,1,0);
      const right=d.clone().cross(up).normalize();
      up=right.clone().cross(d).normalize();
      return [p,up,right];
    });
    grid(material,n,sides,(u,w,k)=>{
      const [p,a,b]=rings[k];
      return p.clone().addScaledVector(a,r*cos(tau*w)).addScaledVector(b,r*sin(tau*w)).toArray();
    });
  }
  function oval(material,x,y,z,a,b,c,n=14,m=8){
    grid(material,n,m,(u,w)=>[x+a*cos(tau*u)*sin(PI*w),y+b*cos(PI*w),z+c*sin(tau*u)*sin(PI*w)]);
  }
  const base=.158;
  const bell=(x,c,w)=>Math.exp(-sq((x-c)/w));
  // The cutline rises over the front axle and sweeps into the C pillar.
  function belt(x){
    const nose=clamp((-x-.8)/(L-.8)), tail=clamp((x-1.42)/(L-1.42));
    return (kia?.937:.953)+x*(kia?.044:.025)
       - (kia?.032:.087)*smooth(nose)-.027*pow(nose,3)
       + (kia?.016:.024)*bell(x,-1.47,.38)
       - (kia?.028:.049)*smooth(tail)-.018*tail*tail;
  }
  function width(x){
    const q=abs(x)/L;
    return W-.029*pow(q,7)-.01*sq(cos(PI*x/(axles[1]-axles[0])));
  }
  function shape(x,y){
    const h=belt(x)-y, waist=kia?.112:.126;
    const door=smooth((x-axles[0]-.17)/.32)*smooth((axles[1]-.14-x)/.30);
    const z=width(x)-.051*pow(clamp(1-h/.122),2.65)-.008*smooth((h-waist)/.018)
       -.037*smooth((h-.206)/.38)+.021*smooth((.31-y)/.072)-.022*smooth((.205-y)/.055);
    const flute=-.017*smooth((h-.173)/.17)+.019*smooth((h-.366)/.161)
      -.019*smooth((.426-y+.032*x)/.11)+.017*smooth((.356-y+.031*x)/.09);
    return z+door*flute-.026*pow(abs(x)/L,12)*smooth((.39-y)/.22);
  }
  // Body corners are parameterized by distance along the curved bumper. The
  // same mapping is used for the grilles, lenses, hatch seams and badges.
  function inset(e,y,t){
    const a=abs(t),top=belt(e*L);
    const wrap=(kia?.118:.091)*a*a+.187*pow(a,7.1);
    const roll=.033*smooth((.291-y)/.132)+.017*bell(y,.23,.043);
    if(e<0) return wrap+roll+.047*smooth((y-.55)/.18)+.049*smooth((y-.665)/.163)
      +.032*bell(y,.319,.097)*(1-.83*smooth((a-.50)/.35))
      +.011*bell(y,.67,.085)*(1-.66*smooth((a-.45)/.45));
    return wrap+roll+.055*smooth((y-.463)/.102)+.026*bell(y,.612,.083)
       +.024*smooth((y-.724)/.28)+.019*smooth((y-top+.045)/.045)
       -.025*bell(y,top-.072,.036);
  }
  const warped=t=>t+.1345*(t*t-pow(t,8));
  function faceBase(e,y,t){
    return [e*(L-inset(e,y,t)),y,Math.sign(t)*shape(e*L,y)*warped(abs(t))];
  }
  function side(x,y,s,extra=0){
    const e=Math.sign(x),a=Math.max(0,abs(x)-(L-.448))/.448;
    const z=shape(x,y)-.006*smooth(a)+.006*pow(a,3);
    const shift=a*(inset(e,y,1)-.047*(1-a));
    return [x-e*shift,y,s*(z+extra)];
  }
  function deck(x,z){
    const t=z/shape(x,belt(x)),u=abs(t),e=Math.sign(x);
    const a=clamp((abs(x)-L+.448)/.448);
    const ridgeline=.62+.18*clamp((x+L)/1.21);
    const crease=(.016*bell(u,ridgeline,.092)-.005*bell(u,ridgeline-.1,.076))*smooth(-x-.29);
    const frontRise=.05+.042*bell(x,-1.06,.685);
    const h=(x<0?frontRise:.062)*(1-pow(u,2.4))+crease;
    const depth=inset(e,belt(x),u)-.047*(1-a);
    return [x-e*a*depth,belt(x)+h,mix(z,shape(x,belt(x))*Math.sign(t)*warped(u),a)];
  }
  function lower(x){
    const d=Math.min(...axles.map(c=>abs(x-c)));
    return d<arch ? R+sqrt(Math.max(0,arch*arch-d*d)):base;
  }
  const sections=[-L];
  function span(end,n){const p=sections.at(-1);for(let i=1;i<=n;i++)sections.push(mix(p,end,i/n))}
  for(const a of axles){
    span(a-arch-.012,16);
    for(let i=0;i<=26;i++) sections.push(a-arch*cos(PI*i/26));
    sections.push(a+arch+.012);
  }
  span(L,16);
  const depths=[0,.014,.032,.06,.089,.111,.119,.135,.14,.17,.204,.244,.29,.327,.38,.433,.497,.531,.57,.60,.63,.663,.704,.73,.756,.786,.813,.867,.92];
  for(const s of [-1,1]){
    grid(paint,sections.length-1,depths.length-1,(u,t,i,j)=>{
      const x=sections[i];
      return side(x,Math.max(lower(x),belt(x)-depths[j]),s);
    });
    for(const a of axles){
      const ring=(t,w)=>[a-(arch+w)*cos(PI*t),R+(arch+w)*sin(PI*t)];
      grid(paint,36,4,(t,d)=>{
        const [x,y]=ring(t,d*.048);
        return side(x,y,s,.002+.015*sin((d*.69+.29)*PI));
      });
      grid(tread,36,1,(t,d)=>{
        const [x,y]=ring(t,0);
        return side(x,y,s,.014-.32*d);
      });
      grid(tread,32,1,(t,d)=>[a+arch*mix(-1,1,t),mix(.16,R+arch,d),s*(W-.27)]);
    }
    tube(trim,.019,12,t=>side(mix(axles[0]+arch,axles[1]-arch,t),.18,s,-.009));
    tube(paint,.011,14,t=>side(mix(axles[0]+arch,axles[1]-arch,t),.219,s,.003));
    tube(seam,.0038,24,t=>deck(mix(-L,-.84,t),s*mix(.417,.64,t)));
    tube(seam,.0035,16,t=>deck(mix(1.34,L,t),s*mix(.65,.535,t)));
  }
  grid(paint,110,56,(t,u)=>{const x=mix(-L,L,t);return deck(x,(2*u-1)*shape(x,belt(x)))});
  grid(tread,1,1,(u,t)=>[mix(-L+.12,L-.12,u),base,mix(-W+.18,W-.18,t)]);
  for(const e of [-1,1]){
    const x=e*L;
    grid(paint,64,6,(u,t)=>{
      const z=(2*u-1)*shape(x,belt(x)), p=deck(x,z);
      return [p[0]+e*(.015*sin(PI*t*.985)-.003*t),mix(belt(x)-.001,p[1],t),p[2]];
    });
    grid(paint,64,40,(u,t)=>faceBase(e,mix(base,belt(x),t),u*2-1));
  }

  // Real apertures around transparent glazing. The centre of the cabin is
  // darkened below the sill to suggest the depth of a door liner and dashboard.
  grid(seam,30,30,(u,t)=>{
    const x=mix(-.925,1.41,t),z=(2*u-1)*.74;
    const p=deck(x,z);
    return [p[0],p[1]+.014+.021*(1-sq(2*u-1)),p[2]];
  });
  const sqArc=x=>Math.sign(x)*pow(abs(x),.65);
  function headrest(x,y,z,w){
    grid(seats,20,10,(a,t)=>{
      const r=sqArc(sin(PI*t)), v=sqArc(cos(PI*t));
      return [x+.066*sqArc(cos(tau*a))*r+.015*v,y+.093*v,z+w*sqArc(sin(tau*a))*r];
    });
  }
  const fa=kia?-.956:-1.005,fc=kia?1.69:1.518;
  const ra=kia?-.144:-.34,rc=kia?.718:.819;
  const start=t=>mix(fa,ra,t)-.047*sin(PI*t);
  const end=t=>mix(fc,rc,t)+.12*sin(PI*t);
  const roofW=W-(kia?.241:.213);
  function cabin(x,t,s,offset=0){
    const w=shape(x,belt(x))-.04;
    const z=mix(w,roofW,t)+.043*sin(PI*t)+offset;
    const k=clamp((x-start(t))/(end(t)-start(t)));
    const y=mix(deck(x,w)[1]-.004,H-.081,t)
       +.034*sin(PI*t)+.052*sin(PI*k)*t*t;
    return [x,y,s*z];
  }
  function screen(front,u,t,rise=0){
    const edge=cabin(front?start(t):end(t),t,1), k=1-u*u;
    const x=edge[0]+(front?-1:1)*k*mix(.113,.091,t);
    const z=u*edge[2];
    const y0=deck(x,z)[1]-.004;
    return [x,mix(y0,H-.081+.046*k,t)+.036*sin(PI*t)+rise,z];
  }
  for(const front of [true,false]){
    const part=(material,l,r,a,b,d=0)=>grid(material,22,10,(u,w)=>screen(front,mix(l,r,u),mix(a,b,w),d));
    part(front?glass:smoked,-.923,.923,.057,.944);
    part(trim,-.94,.94,0,.057);
    part(trim,-.94,.94,.944,.966);
    part(paint,-1,1,.966,1);
    for(const s of [-1,1]){
      part(paint,.94*s,1*s,0,.966);
      part(trim,.923*s,.94*s,.057,.944);
      tube(trim,.006,19,t=>screen(front,s*.922,t*.89+.056,.001));
    }
  }
  for(const s of [-1,1]){
    tube(trim,.007,12,u=>screen(true,s*.411+(u-.5)*.695,.068+u*.026,.011));
    tube(trim,.006,8,u=>screen(true,s*.419+.22*u,.018+u*.076,.012));
  }
  grid(paint,36,26,(v,t)=>{
    const a=screen(true,2*v-1,1),b=screen(false,2*v-1,1);
    return [mix(a[0],b[0],t),mix(a[1],b[1],t)+.052*sin(PI*t),mix(a[2],b[2],t)];
  });
  const bP=kia?.168:.222;
  const glassA=t=>start(t)+.060+.107*pow(t,7);
  const glassC=t=>end(t)-(kia?.246:.194)-.153*pow(t,5)-.067*pow(1-t,6);
  for(const s of [-1,1]){
    const area=(material,left,right,from,to,offset=0)=>grid(material,20,16,(u,v)=>{
      const t=mix(from,to,v);
      return cabin(mix(left(t),right(t),u),t,s,offset);
    });
    const ga=t=>glassA(t)+.029,gc=t=>glassC(t)-.029;
    const bl=t=>bP-.038+.025*t,br=t=>bP+.045+.025*t;
    area(paint,start,glassA,0,1);
    tube(paint,.006,22,t=>cabin(start(t),t,s,0));
    tube(paint,.006,22,t=>cabin(end(t),t,s,0));
    area(paint,glassC,end,0,1);
    area(paint,glassA,glassC,0,.034);
    area(paint,glassA,glassC,.939,1);
    area(trim,glassA,glassC,.034,.078);
    area(trim,glassA,glassC,.888,.939);
    area(trim,glassA,ga,.078,.888);
    area(trim,gc,glassC,.078,.888);
    area(trim,bl,br,.078,.888);
    area(glass,ga,bl,.078,.888);
    area(glass,br,gc,.078,.888);
    tube(trim,.013,12,u=>cabin(mix(kia?1.11:.952,kia?.868:.818,u),.076+.611*u,s,.004));
    tube(kia?chrome:trim,.006,26,u=>cabin(mix(glassA(.04),glassC(.04),u),.045,s,.006));
    tube(kia?chrome:trim,.005,25,t=>cabin(glassC(t*.868+.047),t*.868+.047,s,.006));
    tube(trim,.006,24,t=>cabin(glassA(t*.878+.045),t*.878+.045,s,.004));
    const c0=.362*s;
    // Seat backs, head rests, interior posts and rear bench.
    for(const [x,y,w] of [[.046,1.20,.128],[.889,1.176,.12]]){
      headrest(x+.02,y,c0,w);
      grid(seats,24,10,(a,t)=>{
        const r=sqArc(sin(PI*t)),v=sqArc(cos(PI*t));
        return [x+.09*sqArc(cos(tau*a))*r+.025*v,y-.227+.146*v,c0+.218*sqArc(sin(tau*a))*r];
      });
      if(sport){
        for(const dir of [-1,1]){
          oval(racing,x-.034,y-.223,c0+dir*.168,.076,.133,.038);
          tube(racing,.005,15,t=>[x-.04+.012*sin(PI*t),y-.058+.116*t,c0+dir*w*.69]);
        }
      }
    }
    oval(seam,-.746,.979,c0,.167,.044,.299);
    if(s===1){
      tube(trim,.014,32,t=>[-.581+.075*cos(t*tau),1.037+.124*cos(t*tau),c0+.177*sin(t*tau)],8);
      oval(trim,-.348,1.306,0,.028,.034,.105);
      tube(trim,.009,3,t=>[-.35+.021*t,1.32+.054*t,0]);
    }
    tube(trim,.014,20,u=>cabin(mix(start(.912),end(.912),u),.912,s,-.061));
    tube(trim,.011,24,u=>cabin(bP+.025*u,u*.87+.033,s,-.019));
    // Doors and sheet metal joints.
    for(const p of [fa+.112,bP,fc-.187]){
      tube(seam,.004,24,u=>{
        let x=p;
        if(p<0)x-=.023*sin(PI*u);
        if(p===bP)x-=.045*u;
        if(p>.7)x-=.657*smooth(u*1.22);
        const y=mix(belt(x),.213,u);
        return side(x,Math.max(y,lower(x)),s,.002);
      });
    }
    for(const x of [bP-.178,fc-.418]){
      const y=belt(x)-.142,z=shape(x,y);
      oval(trim,x,y,s*(z+.004),.098,.021,.009);
      oval(paint,x,y+.002,s*(z+.015),.095,.018,.02);
    }
    const mx=fa+.16, my=belt(mx)+.104;
    tube(trim,.03,7,t=>[mx+.045*t,my-.065+.045*t,s*(W-.085+.158*t)],8);
    oval(trim,mx+.037,my,s*(W+.073),.074,.054,.118);
    oval(kia||kit?lacquer:paint,mx+.033,my+.019,s*(W+.074),.074,.052,.118);
    oval(lens,mx+.089,my+.008,s*(W+.074),.026,.041,.096);
    tube(kia?light:trim,.006,15,t=>[mx+.032-.076*cos((t-.5)*2.8),my,s*(W+.074+.118*sin((t-.5)*2.8))]);
    if(!kia){
      oval(chrome,-.972,.785,s*(shape(-.972,.785)+.004),.032,.016,.005);
      oval(orange,-.978,.785,s*(shape(-.978,.785)+.009),.011,.008,.003);
    }
  }
  if(!kia)tube(trim,.003,7,t=>[.751+.296*t,1.421+.378*t,0]);
  else oval(paint,.736,1.408,0,.065,.044,.017);

  function face(sign,z,y,d=.007){
    const t=abs(z)/(W-.042),s=Math.sign(z);
    if(t>1)return side(sign*(L-(t-1)*1.61),y,s,d);
    const p=faceBase(sign,y,t*s);
    const dz=(1+.269*t-1.076*pow(t,7))*shape(sign*L,y);
    const dx=(kia?.236:.182)*t+1.328*pow(t,6.1);
    const l=Math.hypot(dz,dx);
    return [p[0]+sign*d*dz/l,y,p[2]+s*d*dx/l];
  }
  function strip(material,sign,z0,z1,bottom,top,d=.008,n=24){
    grid(material,n,5,(t,w)=>{
      const z=mix(z0,z1,t),y=mix(bottom(t),top(t),w);
      return face(sign,z,y,d);
    });
  }
  function edge(material,r,sign,z0,z1,height,d=.012,n=24){
    tube(material,r,n,t=>face(sign,mix(z0,z1,t),height(t),d));
  }
  // Rounded upper grille. Cerato's central pinch, lower scoop and
  // outboard brake duct use independent black inserts.
  const upper=t=>kia?.678+.014*bell(t,.5,.4)-.016*bell(t,.5,.082)-.057*pow(abs(t*2-1),9):.719;
  const lowerGrill=t=>kia?.524+.026*bell(t,.5,.099)+.087*pow(abs(t*2-1),7):.581;
  const gw=kia?.387:.372;
  strip(seam,-1,-gw,gw,lowerGrill,upper,.007,48);
  edge(kia?lacquer:trim,.011,-1,-gw,gw,upper,.017,48);
  edge(kia?lacquer:trim,.011,-1,-gw,gw,lowerGrill,.015,48);
  if(kia){
    edge(satin,.004,-1,-gw,gw,t=>lowerGrill(t)+.01,.021,48);
    for(let i=0;i<5;i++){
      const w=.342-.018*abs(i-2);
      edge(lacquer,.006,-1,-w,w,t=>.56+i*.025+.008*sin(2*PI*16*t),.013,128);
      edge(lens,.0025,-1,-w,w,t=>.561+i*.025+.008*sin(2*PI*16*t),.019,128);
    }
  }else{
    for(let i=0;i<2;i++)edge(chrome,.0058,-1,-gw,gw,()=>.626+i*.047,.019);
  }
  if(!kit){
  const intW=kia?.691:.729;
  const inHi=t=>.405-(kia?.194:.088)*pow(abs(t*2-1),kia?6:15);
  const inLo=t=>.226+(kia?-.011:.036)*pow(abs(t*2-1),3);
  strip(kia?seam:trim,-1,-intW,intW,inLo,inHi,.009,54);
  edge(trim,.011,-1,-intW,intW,inHi,.016,54);
  edge(lacquer,.01,-1,-intW,intW,inLo,.018,54);
  if(!kia)strip(seam,-1,-.432,.432,t=>.225+.169*pow(abs(2*t-1),19),()=>.397,.014,40);
  for(let i=0;i<5;i++){
    const w=kia?.509-.018*i:.384+i*.007;
    edge(trim,.007,-1,-w,w,()=>.245+i*.032,.022);
    edge(lens,.003,-1,-w,w,()=>.25+i*.032,.026);
  }
  edge(trim,.012,-1,-.684,.684,t=>.188+.011*pow(t*2-1,2),.016);
  edge(trim,.023,1,-.666,.666,t=>.202+.022*pow(2*t-1,2),.011);
  }
  edge(seam,.005,1,-.702,.702,t=>.548+.048*pow(2*t-1,4),.01);
  function reflector(z,y,w,h,depth,tinted){
    const layer=(m,a,b,front,back)=>{
      grid(m,24,3,(u,k)=>face(-1,z+w*cos(tau*u)*mix(a,b,k),y+h*sin(tau*u)*mix(a,b,k),mix(front,back,k)));
    };
    layer(satin,1,.92,depth,depth+.005);
    layer(tinted?lens:chrome,.92,.44,depth+.006,depth-.001);
    layer(tinted?satin:chrome,.44,.28,depth+.002,depth+.008);
    layer(tinted?lacquer:trim,.29,0,depth+.009,depth+.012);
    for(let i=0;i<14;i++){
      const q=tau*i/14;
      if(tinted&&i%3!==0)continue;
      grid(tinted?chrome:lens,1,1,(t,k)=>{
      const a=q+t*.038,r=.53+.363*k;
        return face(-1,z+w*cos(a)*r,y+h*sin(a)*r,depth+.005*k+.002);
      });
    }
  }
  for(const s of [-1,1]){
    const a=(kia?.412:.357)*s, b=(kia?.998:.838)*s;
    const lo=t=>kia?.581+.14*pow(t,1.26)+.052*pow(1-t,14)+.087*pow(t,4)
        :.574+.042*t+.021*pow(1-t,7)+.062*pow(t,8);
    const hi=t=>kia?.64+.131*t+.057*pow(t,2)+.033*sin(t*PI)+.028*smooth(t/.12)
        :.721+.065*t-.038*pow(t,11);
    strip(trim,-1,a,b,lo,hi,.008,50);
    edge(kia?trim:chrome,.0045,-1,a,b,hi,.013,44);
    strip(kia?lens:satin,-1,mix(a,b,.023),mix(a,b,.973),t=>lo(t)+.009,t=>hi(t)-.009,.013,50);
    if(kia){
      strip(lacquer,-1,mix(a,b,.063),mix(a,b,.894),t=>lo(.063+.831*t)+.018,t=>hi(.063+.831*t)-.017,.015,38);
      reflector(mix(a,b,.334),.693,.062,.047,.022,true);
      reflector(mix(a,b,.174),.651,.034,.029,.021,true);
      edge(satin,.005,-1,mix(a,b,.049),mix(a,b,.663),t=>.627+.09*t+.042*t*t,.028,24);
      edge(chrome,.004,-1,mix(a,b,.053),mix(a,b,.831),t=>.651+.115*t+.051*t*t,.028,26);
    }else{
      reflector(mix(a,b,.591),.68,.083,.061,.021,false);
      reflector(mix(a,b,.242),.664,.053,.041,.021,false);
      edge(chrome,.006,-1,a,mix(a,b,.763),t=>.609-.006*t+.044*t*t,.024,24);
      edge(orange,.008,-1,mix(a,b,.114),mix(a,b,.225),t=>.603+.003*t,.026,10);
    }
    strip(glazed,-1,a,b,lo,hi,.039,42);
    edge(trim,.004,-1,a,b,lo,.016,44);
    if(!kit&&kia){
      // Triangular, layered black vents and slim light bars.
      const ductLow=t=>.272+.132*pow(1-t,2)+.023*pow(t,10);
      const ductHigh=t=>.47+.042*t-.026*pow(1-t,5)-.021*pow(t,8);
      strip(lacquer,-1,.49*s,.755*s,ductLow,ductHigh,.012,21);
      edge(trim,.008,-1,.49*s,.755*s,ductHigh,.02,21);
      edge(satin,.012,-1,.51*s,.721*s,t=>.44+.035*t,.021,18);
      edge(light,.006,-1,.518*s,.715*s,t=>.44+.035*t,.032,18);
      edge(trim,.009,-1,.506*s,.734*s,t=>.39+.015*t,.027,18);
      strip(seam,-1,.41*s,.53*s,t=>.251-.012*t,t=>.326+.029*t,.026);
      reflector(s*.463,.295,.042,.044,.035,true);
    }else if(!kit){
      reflector(s*.592,.32,.052,.054,.026,false);
    }
    // Rear lamps and the Cerato's connecting strip.
    const za=s*(kia?.354:.454),zb=s*(kia?.993:.927);
    const tailLo=t=>kia?.741+.039*t+.094*pow(t,7):.682+.011*t+.036*pow(t,4);
    const tailHi=t=>kia?.829+.098*t:.887+.032*t;
    strip(seam,1,za,zb,tailLo,tailHi,.004,40);
    strip(red,1,za,zb,t=>tailLo(t)+.005,t=>tailHi(t)-.005,.008,40);
    edge(led,.009,1,za,zb,t=>tailHi(t)-.027,.012,38);
    edge(led,.007,1,za,zb,t=>tailLo(t)+.019,.012,38);
    if(!kia){
      for(const gap of [.079,.102])edge(led,.005,1,za,zb,t=>tailHi(t)-gap,.014,38);
    }
    edge(light,.012,1,mix(za,zb,.132),mix(za,zb,.606),t=>tailLo(t*.474+.132)+.047,.016,15);
    edge(red,.014,1,.501*s,.71*s,t=>.337+.023*t,.02);
  }
  if(kia)edge(red,.013,1,-.355,.355,()=>.80,.018,22);

  // Independent trunk lip, lofted from the deck contour. Its root follows the
  // crowned sheet metal and its outer tips taper flush into the lid.
  if(options.spoiler){
    const profile=[[-.142,-.006],[-.135,.006],[-.085,.024],[-.014,.059],
      [.018,.067],[.026,.061],[.015,.035],[-.012,.003],[-.024,-.007],[-.142,-.006]];
    const lip=(u,j)=>{
      const a=2*u-1, span=abs(a), [dx,dy]=profile[j];
      const k=.14+.86*(1-smooth((span-.76)/.24));
      const z=(kia?.716:.686)*a;
      const [x,y,w]=deck(L+Math.min(0,dx)*k-.01-.022*span*span,z);
      return [x+Math.max(0,dx)*k,y+dy*k,w];
    };
    grid(lacquer,52,profile.length-1,(u,t,i,j)=>lip(u,j));
    for(const end of [0,1])grid(trim,profile.length-1,1,(u,t,i)=>{
      const root=lip(end,1);
      return lip(end,i).map((v,k)=>mix(v,root[k],t));
    });
  }
  if(kit){
    // Both kits share the body datum surfaces. Each section is closed back
    // into the underlying panel to avoid open seams under oblique lighting.
    const w=W-.042;
    function extrusion(profile,point,n=34){
      for(let j=0;j<profile.length-1;j++){
        const [h,o,m]=profile[j], [hh,oo]=profile[j+1];
        grid(m,n,1,(u,t)=>point(u,mix(h,hh,t),mix(o,oo,t)));
      }
      for(const end of [0,1]){
        const root=point(end,profile[0][0],profile[0][1]);
        grid(trim,profile.length-1,1,(u,t,i)=>{
          const [h,o]=profile[i];
          return point(end,h,o).map((v,k)=>mix(v,root[k],t));
        });
      }
    }
    const front=(u,h,o)=>{
      const a=2*u-1, k=abs(a);
      const flare=bell(k,.77,.21);
      return face(-1,a*w*1.038,h+.032*pow(k,9)+.013*flare,
        o*(1-.64*smooth((k-.84)/.2))+(rs?.036:.017)*flare);
    };
    extrusion(rs?[
      [.224,-.019,paint],[.203,.053,paint],[.159,.083,lacquer],
      [.15,.132,racing],[.14,.135,trim],[.106,.108,trim],
      [.105,-.050,trim],[.224,-.019]
    ]:[
      [.227,-.015,paint],[.197,.038,paint],[.167,.052,lacquer],
      [.162,.086,trim],[.138,.085,trim],[.127,-.043,trim],[.227,-.015]
    ],front,60);
    // Deep lower grille with three-dimensional intake border and woven inserts.
    const top=kia?.353:.407, span=rs?.48:.45;
    const inlet=(u,t,depth)=>{
      const z=(2*u-1)*(span-.085*t);
      const y=mix(rs?.165:.19,top,t)+.019*pow(abs(2*u-1),10)*(1-2*t);
      return face(-1,z,y,depth+.025*(1-t));
    };
    grid(seam,40,9,(u,t)=>inlet(u,t,.018));
    for(let i=0;i<6;i++)tube(trim,.005,96,u=>inlet(u,(.5+i+.25*sin(PI*36*u))/6,.027),4);
    for(const t of [0,1])tube(lacquer,.012,42,u=>inlet(u,t,.034),8);
    for(const s of [-1,1]){
      tube(rs?racing:chrome,.0045,17,t=>inlet((s+1)/2,t,.041));
      tube(lacquer,.014,17,t=>inlet((s+1)/2,t,.032));
      edge(racing,.008,-1,s*.09,s*(gw-.009),t=>kia?.548+.049*pow(t,6):.626,.029,24);
      // Brake cooling ducts. The RS uses a wider mouth and projecting vanes.
      const duct=(u,t,d)=>{
        const z=mix(mix(rs?.504:.535,.452,t),w*.92,u);
        const y=mix(.204+.028*u+.039*pow(u,7),
          (kia?.437:.396)+(rs?.076:.029)*u-.04*pow(u,12),t);
        return face(-1,s*z,y,d+.019*(1-t));
      };
      grid(seam,20,10,(u,t)=>duct(u,t,.014));
      for(const end of [0,1]){
        tube(lacquer,.011,20,u=>duct(u,end,.026));
        tube(lacquer,.011,16,t=>duct(end,t,.026));
      }
      for(const t of (rs?[.19,.43,.68]:[.27,.52])){
        grid(lacquer,18,3,(u,v)=>duct(u,t+.16*v,(rs?.082:.057)*(1-v)+.014*v));
        tube(rs?satin:lens,.005,16,u=>duct(u,t,rs?.085:.06));
      }
      tube(light,.008,18,u=>duct(.08+.78*u,.844,.04));
      if(rs)tube(racing,.006,17,t=>duct(.985,t,.043));

      // Rocker mouldings sweep upward into each wheel arch.
      const sill=(u,h,d)=>{
        const x=mix(axles[0]+arch+.012,axles[1]-arch-.012,u);
        const end=pow(abs(2*u-1),5);
        const y=h+(rs?.052:.025)*end;
        return side(x,y,s,d+.015*end);
      };
      extrusion(rs?[
        [.232,-.014,paint],[.191,.046,trim],[.161,.082,lacquer],
        [.146,.109,racing],[.136,.11,trim],[.1,.092,trim],
        [.101,-.035,trim],[.232,-.014]
      ]:[
        [.227,-.01,paint],[.169,.049,paint],[.141,.053,lacquer],
        [.136,.076,trim],[.12,.071,trim],[.12,-.033,trim],[.227,-.01]
      ],sill);
      if(rs){
        // Flared carbon end pieces at the leading edge of each rear arch.
        grid(lacquer,20,4,(u,t)=>sill(.77+.226*u,.144+t*.105*u*u,.104-.062*t));
        tube(satin,.0034,18,u=>sill(.77+.226*u,.144+.105*u*u,.042));
      }
    }
    // Rear valance. A contoured recessed centre and individual diffuser strakes
    // share one perimeter with the outer bumper extensions.
    const rear=(u,h,d)=>{
      const a=2*u-1, k=abs(a);
      return face(1,a*w*1.02,h+.036*pow(k,7)+.031*bell(k,0,.49),d*(1-.44*pow(k,6)));
    };
    extrusion([
      [.289,-.012,paint],[.273,.015,lacquer],[.258,.033,trim],
      [.192,.039,trim],[rs?.106:.13,.011,trim],
      [.13,-.045,trim],[.289,-.012]
    ],rear,56);
    tube(rs?racing:satin,.005,42,u=>rear(.085+.83*u,.253,.034));
    const n=rs?7:4;
    for(let j=0;j<n;j++){
      const x=mix(.26,.74,j/(n-1));
      extrusion([
        [.217,.031,trim],[.169,.069,lacquer],[rs?.07:.097,.075,trim],
        [.099,-.063,trim],[.217,.031]
      ],(u,h,d)=>rear(x+.008*(u-.5),h,d),2);
    }
    // Rolled metal exhaust tips, with inner bore, paired on the RS.
    for(const s of [-1,1])for(const offset of (rs?[-.056,.056]:[0])){
      const z=s*((kia?.574:.543)+offset);
      const p=face(1,z,.193,.055),r=rs?.049:.058;
      const tip=(m,ra,rb,a,b)=>grid(m,32,1,(u,t)=>{
        const radius=mix(ra,rb,t);
        return [p[0]+mix(a,b,t),.194+radius*sin(tau*u),p[2]+radius*cos(tau*u)];
      });
      tip(satin,r,r,-.105,.041);
      tip(chrome,r,r-.005,.041,.046);
      tip(chrome,r-.005,r-.009,.046,.039);
      tip(seam,r-.009,r-.009,.039,.022);
      tip(seam,r-.009,0,.022,.021);
    }
  }

  // Badges and model plates use real raised strokes, no font dependency.
  const alphabet={
    P:[[0,0,0,1,.76,1,1,.87,1,.64,.76,.53,0,.53]],
    O:[[.23,0,0,.19,0,.82,.22,1,.79,1,1,.82,1,.19,.78,0,.23,0]],
    L:[[0,1,0,0,1,0]], C:[[1,.85,.82,1,.2,1,0,.79,0,.2,.2,0,.82,0,1,.15]],
    E:[[1,1,0,1,0,0,1,0],[0,.54,.87,.54]],
    R:[[0,0,0,1,.8,1,1,.81,1,.64,.78,.49,0,.49],[.49,.49,1,0]],
    A:[[0,0,.5,1,1,0],[.22,.42,.78,.42]], T:[[0,1,1,1],[.5,1,.5,0]],
    K:[[0,1,0,0],[1,1,0,.48,1,0]], I:[[.5,1,.5,0]]
  };
  function word(label,e,y,w,h,d,r){
    [...label].forEach((letter,i)=>{
      for(const path of alphabet[letter]){
        const n=path.length/2-1;
        tube(label==='KIA'?chrome:light,r,n,(_,k)=>[
          e*(L+d),y+(path[2*k+1]-.5)*h,-e*w*((i+(.19+.62*path[2*k]))/label.length-.5)
        ]);
      }
    });
  }
  for(const e of [-1,1]){
    const cy=e<0?(kia?.414:.476):.618,depth=.009-inset(e,e<0?.477:.556,0);
    const baseX=e*(L+depth);
    grid(trim,1,1,(u,t)=>[baseX,mix(cy-.066,cy+.066,t),mix(-.27,.27,u)]);
    for (const dir of [-1,1]){
      grid(trim,1,1,(u,t)=>[baseX-e*t*.033,mix(cy-.066,cy+.066,u),dir*.27]);
      grid(trim,1,1,(u,t)=>[baseX-e*t*.033,cy+dir*.066,mix(-.27,.27,u)]);
    }
    grid(plate,1,1,(u,t)=>[baseX+e*.004,mix(cy-.056,cy+.056,t),mix(-.259,.259,u)]);
    word(kia?'CERATO':'POLO',e,cy,kia?.392:.307,.061,depth+.008,.0064);
    const y=e<0?(kia?.737:.654):(kia?.891:.805);
    const x=e*(L-inset(e,y,0)+.009);
    if(kia){
      oval(trim,x,y,0,.021,.036,.076);
      tube(chrome,.0048,34,t=>[x+e*.012,y+.034*sin(t*tau),.074*cos(t*tau)]);
      word('KIA',e,y,.112,.037,x*e-L+.025,.004);
    }else{
      oval(trim,x,y,0,.024,.083,.083,24);
      tube(chrome,.008,36,t=>[x+e*.016,y+.074*sin(t*tau),.074*cos(t*tau)]);
      const strokes=[[-.034,.062,0,.002,.034,.062],[-.064,.026,-.031,-.059,0,-.004,.031,-.059,.064,.026]];
      for(const p of strokes)tube(chrome,.007,p.length/2-1,(_,k)=>[x+e*.025,y+p[2*k+1],p[2*k]],7);
    }
  }

  // Wheel barrels, tread grooves, tyre shoulder, separate rotors and spokes.
  const rim=kia?.218:.195;
  for(const s of [-1,1]) for(const x of axles){
    const pos=(a,r,d)=>[x+r*cos(a),R+r*sin(a),s*(track+d)];
    const ring=(m,r,d,r2,d2,n=36)=>grid(m,n,1,(t,w)=>pos(t*tau,mix(r,r2,w),mix(d,d2,w)));
    const profile=[[rim,-.089],[R-.033,-.099],[R-.009,-.092],[R,-.073],[R,.073],
        [R-.008,.09],[R-.026,.099],[rim+.024,.103],[rim-.004,.094]];
    grid(tire,48,profile.length-1,(t,u,k,j)=>pos(t*tau,...profile[j]));
    for(const d of [-.045,0,.045])ring(tread,R+.001,d-.004,R+.001,d+.004);
    ring(tread,R-.022,.099,R-.019,.099);
    ring(tread,rim+.008,.101,rim+.013,.101);
    ring(tread,rim+.032,.104,rim+.034,.104);
    ring(tire,rim+.037,.103,rim+.043,.105);
    ring(tread,0,.054,rim,.054);
    ring(lens,.055,.062,rim*.79,.062);
    ring(satin,rim*.745,.063,rim*.773,.064);
    ring(satin,rim*.55,.063,rim*.567,.064);
    for(let i=0;i<20;i++){
      const a=i/20*tau;
      grid(tread,5,1,(u,t)=>{
        const p=pos(a,rim*.66,.065);
        p[0]+=.004*cos(tau*u)*t;p[1]+=.004*sin(tau*u)*t;
        return p;
      });
    }
    ring(lens,.04,.063,rim*.43,.063);
    ring(alloy,rim-.02,.067,rim-.014,.089);
    ring(alloy,rim-.014,.089,rim-.007,.099);
    ring(chrome,rim-.007,.099,rim,.097);
    oval(kit?racing:satin,x+.128,R,s*(track+.067),.034,.078,.013);
    const n=[kia?5:10,14,9][design];
    for(let j=0;j<n;j++){
      const a=tau*j/n;
      for(const delta of (design===2||(kia&&design===0)?[-1,1]:[0])){
        const spoke=(u,t,d=0)=>{
          const angle=a+(design===1?.29*u:design===0?delta*(.075+.05*smooth(u)) :delta*.185*smooth((u-.39)/.61));
          const w=(2*t-1)*(design===0?(kia?.017:.023)-.004*sin(u*PI):design===1?.011:.009);
          const [px,py,pz]=pos(angle,mix(.032,rim-.006,u),.089+.015*sin((u+.24)*PI)+d);
          return [px-w*sin(angle),py+w*cos(angle),pz];
        };
        grid(alloy,6,4,(u,t)=>spoke(u,t,.008*sin(PI*t)+.002*cos(4*PI*t)));
        if(design===0&&kia)grid(lacquer,6,2,(u,t)=>spoke(u,.23+.54*t,.013));
        if(design===0)grid(chrome,6,1,(u,t)=>spoke(u,.003+.051*t,.004));
        for(const t of [0,1])grid(satin,6,1,(u,d)=>spoke(u,t,-.014*d));
      }
    }
    ring(alloy,0,.106,.056,.095,24);
    ring(trim,0,.11,.022,.107,16);
    for(let i=0;i<5;i++)oval(trim,...pos(tau*i/5,.037,.104),.006,.006,.004,6,3);
  }
  for(const [material,{p,i}] of batches){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setIndex(i);geo.computeVertexNormals();
    car.add(new T.Mesh(geo,material));
  }
  return car;
};
