// RF-DETR supplies instance masks. Work in original photo pixels until the last
// step so portrait photos, camera roll and foreshortening survive projection.
(() => {
 'use strict';
 const available=()=>typeof window.CarVision?.detect==='function';
 let request=0, pending=null;
 function receive(id,data){
   if(pending?.id!==id)return;
   const {timer,resolve,reject}=pending;
   clearTimeout(timer);
   pending=null;
   if(data)resolve(data);
   else reject(Error('Не удалось запустить распознавание на телефоне. Повторите попытку.'))
 }
 function predict(url){
   return new Promise((resolve,reject)=>{
     if(pending)throw Error('Распознавание ещё занято. Повторите через несколько секунд.');
     const id=++request;
     pending={id,resolve,reject,timer:setTimeout(()=>receive(id,null),90000)};
     try{if(!window.CarVision.detect(id,url))receive(id,null)}
     catch{receive(id,null)}
   })
 }
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
 const absent=reason=>({view:'extra',facing:1,layers:[],reason});
 function instances({size,parts},W,H){
   const out=[];
   for(const {box,label,score,mask} of parts){
     const x=box[0]*W,y=box[1]*H,w=box[2]*W,h=box[3]*H;
     if(score<(label==='license_plate'?.36:.43)||w<6||h<5||out.some(p=>p.label===label&&
       Math.abs(p.x-x)<.42*Math.min(w,p.w)&&Math.abs(p.y-y)<.42*Math.min(h,p.h)))continue;
     const pixels=atob(mask),cols=[];
     // Keep the dominant run in each column, ignoring isolated mask noise.
     for(let i=0;i<size;i++){
       let top=0,bottom=0,start=0;
       for(let j=0;j<size;j++){
         if(!pixels.charCodeAt(j*size+i))start=j+1;
         else if(j+1-start>bottom-top){top=start;bottom=j+1}
       }
       const u=(i+.5)*W/size;
       if(bottom>top&&Math.abs(u-x)<.57*w&&Math.abs((top+bottom)*H/(2*size)-y)<.62*h)
         cols.push({x:u,top:top*H/size,bottom:bottom*H/size})
     }
     if(cols.length>=2)out.push({label,score,x,y,w,h,cols,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2})
   }
   return out
 }
 // Median pairwise slopes resist outliers at wheel arches, exhausts and shadows.
 function line(cols,key,limit=.55){
   const slopes=[];
   for(let i=0;i<cols.length;i++)for(let j=i+1;j<cols.length;j++){
     slopes.push((cols[j][key]-cols[i][key])/(cols[j].x-cols[i].x))
   }
   const k=clamp(median(slopes)||0,-limit,limit),b=median(cols.map(p=>p[key]-p.x*k));
   return x=>k*x+b
 }
 const angles=Array.from({length:48},(_,i)=>[Math.cos(i*Math.PI/24),Math.sin(i*Math.PI/24)]);
 function luminance(img){
   const c=document.createElement('canvas'),s=Math.min(1,1400/img.naturalWidth);
   const w=c.width=Math.round(img.naturalWidth*s),h=c.height=Math.round(img.naturalHeight*s);
   const ctx=c.getContext('2d');
   ctx.drawImage(img,0,0,w,h);
   const rgba=ctx.getImageData(0,0,w,h).data,gray=new Uint8Array(w*h);
   for(let i=0,j=0;i<gray.length;i++,j+=4)
     gray[i]=(rgba[j]*54+rgba[j+1]*183+rgba[j+2]*19)>>8;
   c.width=c.height=1;
   return (x,y)=>gray[Math.floor(y*s)*w+Math.floor(x*s)]||0
 }
 // The model labels the entire tyre. Fit the rim to the actual high-contrast
 // ellipse inside it, including wheels seen obliquely where tread is visible.
 function rimEllipse(p,lum,towards){
   const {x,y,w,h}=p,aspect=clamp(w/h,.32,1.05);
   const guess=[x+towards*w*(1-aspect)*.38,y+.019*h,w*(.18+.205*aspect),h*.372,0];
   let best=-Infinity,params=guess;
   const candidates=[];
   function tryEllipse(cx,cy,rx,ry,tilt){
     if(rx>ry*1.07||rx<w*.19||rx>w*.46||ry<h*.281||ry>h*.445||
       Math.abs(cx-x)+rx>w*.545||Math.abs(cy-y)+ry>h*.519||Math.abs(tilt)>.23)return;
     let edge=0,coverage=0;
     for(const [a,b] of angles){
       const u=a*rx+b*ry*tilt,v=b*ry;
       const sample=r=>lum(cx+u*r,cy+v*r);
       const outer=(sample(1.054)+sample(1.104))/2;
       const inner=Math.max(sample(.96),sample(.983),sample(1.002));
       const d=inner-outer;
       edge+=clamp(d,-12,88)+.42*clamp(inner-48,0,96);
       if(d>18)coverage++
     }
     const penalty=100*Math.abs((cx-guess[0])/w)+120*Math.abs((cy-guess[1])/h)
       +115*Math.abs((rx-guess[2])/w)+145*Math.abs((ry-guess[3])/h)+19*Math.abs(tilt);
     const score=(edge+coverage*63)/angles.length-penalty*.91;
     if(candidates.length<8||score>candidates.at(-1).score){
       candidates.push({score,p:[cx,cy,rx,ry,tilt]});
       candidates.sort((a,b)=>b.score-a.score);
       if(candidates.length>8)candidates.pop()
     }
     if(score>best){best=score;params=[cx,cy,rx,ry,tilt]}
   }
   for(let i=-4;i<=4;i++)for(let j=-2;j<=2;j++)
     for(let a=-3;a<=3;a++)for(let b=-2;b<=2;b++)for(const t of [-.08,0,.08])
       tryEllipse(guess[0]+i*w*.035,guess[1]+j*h*.024,guess[2]+a*w*.027,guess[3]+b*h*.021,t);
   for(const step of [.017,.008,.004])for(const {p:[cx,cy,rx,ry,t]} of candidates.slice(0,4)){
     for(const d of [-1,0,1])for(const i of [-1,0,1])for(const j of [-1,0,1])
       for(const a of [-1,0,1])for(const b of [-1,0,1])
         tryEllipse(cx+i*w*step,cy+j*h*step,rx+a*w*step,ry+b*h*step,t+d*step*4)
   }
   const [cx,cy,ax,ay,t]=params;
   const rx=ax*1.049,ry=ay*1.049;
   return [[cx-rx-ry*t,cy-ry],[cx+rx-ry*t,cy-ry],[cx+rx+ry*t,cy+ry],[cx-rx+ry*t,cy+ry]]
 }
 function geometry(img,prediction){
   const W=img.naturalWidth,H=img.naturalHeight,parts=instances(prediction,W,H);
   const find=(label,min=.52)=>parts.filter(p=>p.label===label&&p.score>=min);
   const first=(...args)=>find(...args)[0];
   const front=first('front_bumper'),rear=first('back_bumper'),sill=first('rocker_panel');
   const wheels=find('wheel',.57).filter(p=>p.h>H*.066&&p.w/p.h>.31&&p.w/p.h<1.24&&p.w>W*.029);
   const strong=parts.filter(p=>p.score>=.60);
   if(wheels.length>2||['windshield','back_windshield','front_bumper','back_bumper'].some(l=>find(l,.68).length>1))
     return absent('В кадре несколько машин. Выберите фото с одним автомобилем.');
   if(strong.length<4||(!wheels.length&&!front&&!rear)||
       !['windshield','back_windshield','front_door','grille','hood','trunk','headlight','tail_light'].some(l=>first(l)))
     return absent('Не вижу машину целиком. Попробуйте снимок с хорошим освещением.');
   const maxTyre=Math.max(...wheels.map(p=>p.h),0);
   const face=(front?.w||0)>=(rear?.w||0)?front:rear;
   const side=wheels.length===2&&(!face||face.w<maxTyre*1.32);
   if(!face&&!side)return absent('Снимите машину целиком, чтобы были видны бампер и колёса.');
   const back=face===rear;
   const oblique=!side&&(wheels.length>0||sill?.w>W*.08||first('front_door')?.w>W*.09);
   const view=side?'side':(back?'back':'front')+(oblique?'3':'');
   const nose=front||first('headlight')||first('hood'),tail=rear||first('tail_light')||first('trunk');
   const middle=sill?.x??(wheels.length?wheels.reduce((s,p)=>s+p.x,0)/wheels.length:W*.5);
   const facing=(nose?.x??middle)<(tail?.x??middle)?1:-1;
   const lum=luminance(img),layers=[];
   function add(kind,quad){
     const q=quad.map(([x,y])=>({x:x/W,y:y/H}));
     if(!q.every((a,i)=>{
       const b=q[(i+1)%4],c=q[(i+2)%4];
       return a.x>-.02&&a.x<1.02&&a.y>-.02&&a.y<1.02&&
         (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>.000016
     }))return;
     const values=[];
     for(let i=0;i<12;i++)for(let j=0;j<7;j++){
       const u=i/11,v=j/6;
       const coord=k=>(quad[0][k]*(1-u)+quad[1][k]*u)*(1-v)+(quad[3][k]*(1-u)+quad[2][k]*u)*v;
       values.push(lum(coord(0),coord(1)))
     }
     const light=Math.round(clamp(74+median(values)*.26,76,108));
     layers.push({kind,q,light,alpha:100,mirror:facing<0,auto:true,
       ...(kind==='front'?{splitter:true}:{}),...(kind==='spoiler'&&side?{profile:true}:{})})
   }
   function strip(kind,a,b,ya,yb,ha,hb){
     if(b-a<20||Math.abs(ya-yb)>(b-a)*.64)return;
     add(kind,[[a,ya-ha],[b,yb-hb],[b,yb],[a,ya]])
   }
   if(sill&&sill.w>W*.085&&sill.cols.length>=5){
     const bottom=line(sill.cols,'bottom');
     const nearest=x=>wheels.slice().sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x))[0]?.h||sill.w*.37;
     const a=sill.left,b=sill.right,ha=nearest(a)*.128,hb=nearest(b)*.128;
     strip('side',a,b,bottom(a)+ha*.31,bottom(b)+hb*.31,ha,hb)
   }
   if(face&&!side&&face.w>W*.17&&face.w>face.h*1.1&&face.cols.length>=9){
     // Only fit the visible lower fascia. Follow the actual edge below the plate.
     const bottom=line(face.cols.filter(p=>Math.abs(p.x-face.x)<face.w*.37),'bottom',.4);
     const cols=face.cols.filter(p=>p.bottom>=bottom(p.x)-face.h*.17);
     if(cols.length>=7){
       const a=cols[0].x,b=cols.at(-1).x;
       // Follow the curve around the corner of the bumper. The texture's
       // centre bows down from the chord between the two sample endpoints.
       const ends=cols.slice(0,2).concat(cols.slice(-2));
       const mount=x=>line(ends,'bottom',.42)(x)+.046*face.h;
       const plate=first('license_plate',.45);
       let h=Math.min(face.h*(back?.27:.22),(b-a)*.116);
       if(plate&&plate.x>a&&plate.x<b)
         h=Math.min(h,Math.max(face.h*.095,Math.min(mount(plate.left),mount(plate.right))-plate.bottom));
       const near=oblique?Math.sign(middle-face.x)*.13:0;
       if(b-a>face.w*.51){
         const n=layers.length;
         strip(back?'rear':'front',a,b,mount(a),mount(b),h*(1-near),h*(1+near));
         const mid=(a+b)/2;
         if(layers.length>n)layers[n].bow=clamp((bottom(mid)-mount(mid))/h,0,.64)
       }
     }
   }
   const trunk=first('trunk',.46);
   if(back&&!side&&trunk&&trunk.w>W*.105&&trunk.cols.length>=5&&rear&&
     Math.abs(rear.x-trunk.x)<rear.w*.45&&trunk.y<rear.y){
     const lights=find('tail_light',.53).filter(p=>Math.abs(p.x-trunk.x)<trunk.w*.72);
     const a=trunk.left+.044*trunk.w,b=trunk.right-.044*trunk.w;
     const top=line(trunk.cols,'top',.32);
     const edge=lights.length?line(lights,'top',.32):top;
     const base=x=>clamp(lights.length?edge(x)-trunk.h*.085:top(x)+trunk.h*.14,top(x),top(x)+.35*trunk.h);
     const h=(b-a)*.076;
     strip('spoiler',a,b,base(a)+h*.18,base(b)+h*.18,h,h)
   }
   if(side&&trunk&&tail&&trunk.w>W*.05&&trunk.x*facing>middle*facing){
     const top=line(trunk.cols,'top',.28),a=trunk.left,b=trunk.right,h=maxTyre*.089;
     strip('spoiler',a,b,top(a)+h*.31,top(b)+h*.31,h,h)
   }
   for(const p of wheels){
     if(p.left<1||p.right>=W-1||p.top<1||p.bottom>=H-1)continue;
     const towards=oblique&&face?Math.sign(p.x-face.x):0;
     const quad=rimEllipse(p,lum,towards),n=layers.length;
     add('rim',quad);
     if(layers.length>n)layers[n].rimDepth=-towards*facing*
       clamp((1-(quad[1][0]-quad[0][0])/(quad[3][1]-quad[0][1]))*1.9,0,1);
     if(!towards||layers.length===n)continue;
     // Store the bumper silhouette in local texture space, with sub-pixel
     // interpolation between rows. A 3/4 view can hide part of the near rim.
     const step=W/prediction.size;
     const [a,b,,d]=quad;
     const cut=Array.from({length:33},(_,i)=>{
       const y=a[1]+(d[1]-a[1])*i/32,x=a[0]+(d[0]-a[0])*i/32;
       const xs=face.cols.filter(c=>c.top<=y&&c.bottom>=y).map(c=>c.x);
       if(!xs.length)return 0;
       const edge=towards<0?Math.min(...xs)-step/2:Math.max(...xs)+step/2;
       const u=(edge-x)/(b[0]-a[0]);
       return clamp(towards<0?1-u:u,0,.25)
     });
     if(cut.some(c=>c>0)){
       const layer=layers[n];
       layer.clipRight=towards<0;
       layer.clip=cut.map((_,i)=>cut.slice(Math.max(i-2,0),i+3).reduce((s,c,_,a)=>s+c/a.length,0))
     }
   }
   const panels=(side?[front,rear]:[face]).filter(Boolean)
     .map(f=>RSBody.map(img,f,{parts,side,facing,line,lum,step:W/prediction.size})).filter(Boolean);
   return {view:view==='back'?'rear':view,facing,layers,panels}
 }
 // Cache geometry only, never album photos or masks. A new picture in the
 // same slot gets a new digest, so old coordinates cannot cross over.
 const cache=new Map();
 async function fit(url,styles){
   const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));
   const key=Array.from(new Uint8Array(hash)).join('.');
   let result=cache.get(key);
   if(!result){
     const img=new Image();
     img.src=url;
     await img.decode();
     result=geometry(img,await predict(url));
     if(cache.size>=12)cache.delete(cache.keys().next().value);
     cache.set(key,result)
   }
   const layers=[];
   const source=styles.kit===1?
     result.layers.filter(l=>l.kind!=='front'&&l.kind!=='rear').concat(result.panels||[]):result.layers;
   if(source.some(l=>l.body))await RSBody.load();
   for(const layer of source){
     const {kind}=layer;
     const style=kind==='rim'?styles.rim:kind==='spoiler'?styles.spoiler:styles.kit;
     if(style==null)continue;
     const q=layer.q.map(p=>({...p}));
     if(kind==='spoiler'&&style===1)for(let i=0;i<2;i++)
       q[i].y=Math.max(-.01,q[i].y-1.85*(q[3-i].y-q[i].y));
     const finish=kind==='rim'?0:styles.kit===1?1:0;
     layers.push({...layer,q,style,finish})
   }
   return {...result,layers,reason:result.reason||(!layers.length?'На этом ракурсе выбранные детали не видны.':'')}
 }
 window.AutoFit=Object.freeze({available,fit,receive})
})();
