// Conform the RS fascia to the RF-DETR silhouette. The stored descriptor is
// independent of zoom, resolution and the lifetime of the inference session.
(() => {
 'use strict';
 const atlas=new Image();
 let ready;
 function load(){
   if(!ready){
     atlas.src='rs-body.png';
     ready=atlas.decode().catch(()=>{ready=null;throw Error('Не удалось открыть комплект RS.')})
   }
   return ready
 }
 const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
 const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
 const lerp=(a,b,t)=>a+(b-a)*t;
 const sample=(values,u)=>{
   const at=clamp(u)*(values.length-1),i=Math.floor(at);
   return lerp(values[i],values[Math.min(values.length-1,i+1)],at-i)
 };
 const table=(n,fn)=>Array.from({length:n},(_,i)=>+fn(i/(n-1)).toFixed(5));
 const smooth=a=>a.map((v,i)=>(2*v+(a[i-1]??v)+(a[i+1]??v))/4);
 const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
 // Some display plates have no recognised text and get missed. Check for a
 // contrasting rectangular holder just below the grille in that case.
 function holder(lum,face,axis,top,bottom){
   const h=bottom-top;
   if(h<30)return;
   const width=face.w,center=top+h*.29;
   // Inspect complete columns so that light lettering inside the holder
   // cannot be mistaken for the edge of a plate.
   const span=sign=>{
     let gap=0;
     for(let i=1;i<=29;i++){
       const x=axis+sign*i*width/100;
       const samples=Array.from({length:13},(_,j)=>lum(x,center+(j-6)*h*.021));
       if(samples.filter(v=>v<48).length>=4)gap=0;
       else if(++gap===3)return i-2
     }
     return 27
   };
   const a=span(-1),b=span(1);
   if(a+b<16||a+b>43||Math.min(a,b)<4||Math.max(a,b)>25)return;
   return {x:axis+(b-a)*width/200,y:center,w:width*(a+b)/100,h:h*.31}
 }
 function paintSamples(img,cols,plate){
   const W=img.naturalWidth,H=img.naturalHeight,s=Math.min(1,768/W,768/H);
   const c=canvas(Math.round(W*s),Math.round(H*s)),ctx=c.getContext('2d');
   ctx.drawImage(img,0,0,c.width,c.height);
   const rgba=ctx.getImageData(0,0,c.width,c.height).data;
   const colors=[];
   for(const p of cols){
     if(plate&&Math.abs(p.x-plate.x)<plate.w*.58)continue;
     for(const f of [.06,.12,.17,.22,.28]){
       const ix=4*(Math.floor(lerp(p.top,p.bottom,f)*s)*c.width+Math.floor(p.x*s));
       const r=rgba[ix],g=rgba[ix+1],b=rgba[ix+2],l=(r+2*g+b)/4;
       if(l>12&&l<241)colors.push({r,g,b,l})
     }
   }
   c.width=c.height=1;
   if(!colors.length)return [89,90,94];
   colors.sort((a,b)=>a.l-b.l);
   const mid=colors.slice(Math.floor(colors.length*.39),Math.ceil(colors.length*.83));
   return ['r','g','b'].map(k=>Math.round(median(mid.map(p=>p[k]))))
 }
 function map(img,face,{parts,side,facing,line,lum,step}){
   if(!face||face.score<.54||face.cols.length<5)return;
   const W=img.naturalWidth,H=img.naturalHeight,front=face.label==='front_bumper';
   if(face.w<W*(side?.065:.16)||face.h<H*.042||(!side&&face.w<face.h*1.04))return;
   const get=(kind,min=.45)=>parts.find(p=>p.label===kind&&p.score>=min);
   const cols=face.cols.filter(p=>p.bottom-p.top>face.h*.29);
   if(cols.length<4)return;
   const central=cols.filter(p=>Math.abs(p.x-face.x)<face.w*.34);
   if(central.length<3)return;
   const floor=line(central,'bottom',.52);
   const use=cols.filter(p=>p.bottom>=floor(p.x)-face.h*.18);
   if(use.length<4)return;
   const x0=Math.max(0,use[0].x-step*.39),x1=Math.min(W,use.at(-1).x+step*.39);
   const width=x1-x0;
   if(width<32||width<face.w*.48)return;
   const grille=get(front?'grille':'trunk'),badge=get('license_plate',.36);
   let plate=badge&&badge.x>x0&&badge.x<x1&&badge.y>face.top&&badge.y<face.bottom?badge:null;
   const axis=clamp((plate||grille||face).x,x0+width*.19,x1-width*.19);
   const roof=line(central,'top',.43);
   const lights=parts.filter(p=>p.label===(front?'headlight':'tail_light')&&p.score>.42);
   const glass=grille&&grille.bottom<face.bottom&&grille.bottom>=face.top-face.h*.2?grille:null;
   const topAt=x=>{
     let top=roof(x);
     for(const light of lights)if(Math.abs(x-light.x)<light.w*.46)
       top=Math.max(top,light.bottom-face.h*.02);
     if(glass&&Math.abs(x-glass.x)<glass.w*.51){
       const nearest=glass.cols.reduce((p,c)=>Math.abs(c.x-x)<Math.abs(p.x-x)?c:p);
       top=Math.max(top,nearest.bottom-face.h*.014)
     }
     return Math.min(top,floor(x)-face.h*.38)
   };
   const endCols=use.slice(0,2).concat(use.slice(-2));
   const chord=line(endCols,'bottom',.52);
   const bottomAt=x=>{
     const t=(x-x0)/width,curve=4*t*(1-t);
     const low=lerp(chord(x),floor(x),curve);
     return low+face.h*(front?.105:.084)
   };
   if(front&&!side&&!plate)plate=holder(lum,face,axis,topAt(axis),floor(axis));
   const tops=smooth(table(33,t=>topAt(x0+width*t))),bottoms=table(33,t=>bottomAt(x0+width*t));
   const y0=Math.max(0,Math.min(...tops)),y1=Math.min(H,Math.max(...bottoms)+face.h*.035);
   const height=y1-y0;
   if(height<15||width*height/(W*H)<.0025)return;
   const rel=y=>(y-y0)/height;
   const rig={
     center:((plate?.x??axis)-x0)/width,side,paint:paintSamples(img,use,plate),
     top:tops.map(rel),bottom:bottoms.map(rel),
     // Lock the plate to its photographed position. It is an opening in
     // the new bumper, not a re-rendered or guessed registration number.
     plate:plate?[(plate.x-x0)/width,rel(plate.y),plate.w/width,plate.h/height]:null
   };
   const q=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(([x,y])=>({x:x/W,y:y/H}));
   return {kind:front?'front':'rear',q,body:rig,alpha:100,light:100,auto:true,mirror:side&&facing<0}
 }
 function draw(c,l){
   const front=l.kind==='front',rig=l.body;
   const src=front?[104,54,1966,352]:[78,452,2016,261];
   const w=c.width,h=c.height,ctx=c.getContext('2d');
   ctx.imageSmoothingQuality='high';
   ctx.drawImage(atlas,...src,0,0,w,h);
   const tex=ctx.getImageData(0,0,w,h).data,output=ctx.createImageData(w,h),pixels=output.data;
   const paint=rig.paint,plate=rig.plate;
   const reference=(paint[0]+2*paint[1]+paint[2])/4;
   const mid=clamp(rig.center,.19,.81);
   for(let x=0;x<w;x++){
     const t=(x+.5)/w,at=l.mirror?1-t:t;
     const top=sample(rig.top,at),bottom=sample(rig.bottom,at),height=bottom-top;
     if(height<=0)continue;
     // A nonlinear horizontal projection compresses the far intake.
     const u=rig.side?(front?.904+t*.094:.006+t*.154):t*(1-mid)/(mid+t*(1-2*mid));
     const ix=Math.round(u*(w-1));
     for(let y=0;y<h;y++){
       const z=(y+.5)/h,v=(z-top)/height;
       if(v<=0||v>=1)continue;
       const sy=front?(v<.5?v*.67:.335+(v-.5)*1.33):
         v<.64?v*.59:.3776+(v-.64)*.6224/.36;
       const i=(Math.round(sy*(h-1))*w+ix)*4,j=(y*w+x)*4;
       let blend=(front?clamp(v*6.6):clamp((v-.30)*3.2))*clamp((1-v)*60)*clamp(Math.min(t,1-t)*90);
       if(plate){
         const [cx,cy,pw,ph]=plate;
         const slope=sample(rig.top,cx+pw*.5)-sample(rig.top,cx-pw*.5);
         const d=Math.max(Math.abs(at-cx)/pw,Math.abs(z-cy-slope*(at-cx)/pw)/ph);
         blend*=clamp((d-.50)*10)
       }
       const r=tex[i],g=tex[i+1],b=tex[i+2],lum=(r+2*g+b)/4;
       const red=r>g*1.6&&r>b*1.45;
       // Shade the painted shell in the sampled body colour, preserving
       // the atlas specular highlights, exposed carbon and chrome.
       const shell=front?clamp((.84-sy)*14):
         clamp((.91-sy)*14)*(1-clamp((sy-.33)*15)*clamp((Math.min(u,1-u)-.135)*23));
       const amount=red?0:shell*clamp((lum-26)/36)*clamp((221-lum)/60);
       const accent=red&&l.finish!==1&&(front||sy<.61||sy>.79);
       const peak=reference>130?.52:.83;
       const lit=clamp(.84+reference/570,.8,1.18);
       for(let channel=0;channel<3;channel++){
         const original=tex[i+channel];
         const shaded=paint[channel]*Math.pow(lum/85,peak)+Math.max(0,lum-130)*.25;
         pixels[j+channel]=accent?r*(l.finish===2?.86:.13):lerp(original*lit,shaded,amount)
       }
       pixels[j+3]=tex[i+3]*blend
     }
   }
   ctx.putImageData(output,0,0)
 }
 window.RSBody=Object.freeze({map,draw,load})
})();
