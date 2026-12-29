// The photo editor has its own document per profile and angle. Coordinates
// are fractions of the original photo, independent of screen size and zoom.
(() => {
 'use strict';
 const slots=['front','front3','side','back3','rear','extra'];
 const angles=['Спереди','¾ спереди','Сбоку','¾ сзади','Сзади','Другой'];
 const names={rim:'Диск',front:'Бампер',side:'Порог',rear:'Диффузор',spoiler:'Спойлер',custom:'Своя деталь'};
 const memory=new Map(), key=(p,s)=>p+'/'+s;
 const storage=window.PhotoStore||{
   has:(p,s)=>memory.has(key(p,s)),
   read:(p,s)=>memory.get(key(p,s))||'',
   commit(p,s,data){memory.set(key(p,s),data);return true},
   remove(p,s){memory.delete(key(p,s));return true}
 };
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
 const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
 const decode=async url=>{
   const img=new Image();img.src=url;
   await img.decode();
   if(!img.naturalWidth||!img.naturalHeight)throw Error('Фото не открылось');
   return img
 };
 async function convert(file,part){
   if(!file||!/^image\/(png|jpeg|webp)$/i.test(file.type)||file.size>25000000)
     throw Error('Выберите JPG, PNG или WebP до 25 МБ');
   const url=URL.createObjectURL(file);
   try{
     const img=await decode(url);
     const width=img.naturalWidth,height=img.naturalHeight;
     if(width*height>66000000||Math.min(width,height)<8)throw Error('Неподходящий размер снимка');
     const scale=Math.min(1,(part?1024:2048)/Math.max(width,height));
     const c=canvas(Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale)));
     const ctx=c.getContext('2d');
     ctx.imageSmoothingQuality='high';
     if(!part){ctx.fillStyle='#161a1c';ctx.fillRect(0,0,c.width,c.height)}
     ctx.drawImage(img,0,0,c.width,c.height);
     if(part)return {image:c.toDataURL('image/png'),ratio:c.width/c.height};
     const thumb=canvas(128,88);
     thumb.getContext('2d').drawImage(c,0,0,128,88);
     return {version:1,image:c.toDataURL('image/jpeg',.91),thumb:thumb.toDataURL('image/jpeg',.78),layers:[],facing:1}
   }finally{URL.revokeObjectURL(url)}
 }
 const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
 const valid=q=>q.length===4&&q.every((p,i)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&cross(p,q[(i+1)%4],q[(i+2)%4])>.000016);
 const center=q=>q.reduce((t,p)=>({x:t.x+p.x/4,y:t.y+p.y/4}),{x:0,y:0});
 function box(x,y,w,h){
   return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>({x:x+w*u/2,y:y+h*v/2}))
 }
 const flip=q=>[1,0,3,2].map(i=>({x:1-q[i].x,y:q[i].y}));
 const inside=(q,p)=>q.every((a,i)=>cross(a,q[(i+1)%4],p)>=0);
 const transforms={rim:[800,800],front:[1260,280],rear:[1260,280],side:[1260,90],spoiler:[1260,140]};
 function defaultPoints(kind,doc,ratio,index,style,customRatio){
   // Default positions are starting points, never an inferred vehicle outline.
   const angle=doc.view;
   const three=angle==='front3'||angle==='back3',rear=angle==='back3';
   let q;
   if(kind==='rim'){
     const near=(index%2===0)!==rear;
     const size=three?(near?.157:.111):.132;
     const x=three?(rear?(near?.59:.17):(near?.41:.83)):(index%2?.784:.214);
     const y=three?(near?.72:.64):.695;
     const h=Math.min(.57,size*ratio);
     q=box(x,y,h/ratio*(three?(near?.82:.61):1),h);
   }else if(kind==='custom'){
     q=box(.5,.53,.36,Math.min(.5,.36*ratio/customRatio));
   }else{
     let [x,y,w]=({front:[.5,.762,.58],rear:[.5,.777,.59],side:[.5,.777,.43],spoiler:[.5,.377,.49]})[kind];
     if(three){
       if(kind==='front'||kind==='rear'){x=rear?.788:.212;w=.33;y=.794}
       if(kind==='side'){x=rear?.378:.622;w=.29;y=.764}
       if(kind==='spoiler'){x=rear?.775:.897;w=rear?.34:.105;y=.36}
     }else if(angle==='side'){
       if(kind==='front'){x=.087;w=.11}
       if(kind==='rear'||kind==='spoiler'){x=.904;w=.11}
     }
     let h=Math.min(.35,w*ratio/(kind==='spoiler'&&style?5:transforms[kind][0]/transforms[kind][1]));
     if(kind==='side'&&three)h*=1.35;
     q=box(x,y,w,Math.max(h,.018));
     if(three){
       const skew=(kind==='side'?-1:1)*(rear?-1:1)*(kind==='side'?.043:.021);
       q=q.map((p,i)=>({x:p.x,y:p.y+([1,2].includes(i)?skew:-skew)}))
     }
   }
   return doc.facing<0?flip(q):q
 }
 function paintTexture(layer,custom,level){
   let c;
   if(layer.kind==='custom'){
     c=canvas(custom.naturalWidth,custom.naturalHeight);
     c.getContext('2d').drawImage(custom,0,0)
   }else if(layer.body&&layer.style===1){
     c=canvas(1200,layer.body.side?650:358);
     RSBody.draw(c,layer)
   }else{
     const size=layer.kind==='spoiler'&&layer.style?[1260,252]:transforms[layer.kind];
     c=canvas(...size);
     PartArt.draw(c.getContext('2d'),layer.kind,layer.style,layer.finish,c.width,c.height,layer)
   }
   // Downsample before projection to keep thin spokes and reflections smooth.
   if(level>1){
     const small=canvas(Math.round(c.width/level),Math.round(c.height/level));
     const ctx=small.getContext('2d');ctx.imageSmoothingQuality='high';
     ctx.drawImage(c,0,0,small.width,small.height);
     c.width=c.height=1;c=small
   }
   const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height);
   c.width=c.height=1;
   return pixels
 }
 // Unit square -> quadrilateral. Invert once, then walk the target pixels
 // in reverse so skewed edges have no gaps and transparency stays intact.
 function inverse([a,b,c,d]){
   const X=a.x-b.x+c.x-d.x,Y=a.y-b.y+c.y-d.y;
   const u=b.x-c.x,v=d.x-c.x,s=b.y-c.y,t=d.y-c.y,det=u*t-v*s;
   const g=(X*t-v*Y)/det,h=(u*Y-X*s)/det;
   const A=b.x*(1+g)-a.x,B=d.x*(1+h)-a.x,C=a.x;
   const D=b.y*(1+g)-a.y,E=d.y*(1+h)-a.y,F=a.y;
   return [E-F*h,C*h-B,B*F-C*E,F*g-D,A-C*g,C*D-A*F,D*h-E*g,B*g-A*h,A*E-B*D]
 }
 function warp(ctx,tex,q,layer){
   const {width:w,height:h,data}=tex;
   const minX=Math.max(0,Math.floor(Math.min(...q.map(p=>p.x))));
   const minY=Math.max(0,Math.floor(Math.min(...q.map(p=>p.y))));
   const width=Math.min(ctx.canvas.width,Math.ceil(Math.max(...q.map(p=>p.x))))-minX;
   const bow=layer.bow||0;
   const extension=bow*Math.max(q[3].y-q[0].y,q[2].y-q[1].y)*1.25;
   const height=Math.min(ctx.canvas.height,Math.ceil(Math.max(...q.map(p=>p.y))+extension))-minY;
   if(width<1||height<1)return;
   const [a,b,c,d,e,f,g,j,k]=inverse(q);
   const patch=canvas(width,height),dest=patch.getContext('2d');
   const out=dest.createImageData(width,height),bytes=out.data;
   const light=layer.light/100;
   for(let row=0;row<height;row++){
     const y=row+minY+.5;
     let i=row*width*4;
     for(let col=0;col<width;col++,i+=4){
       const x=col+minX+.5,r=1/(g*x+j*y+k);
       let U=(a*x+b*y+c)*r,V=(d*x+e*y+f)*r;
       if(bow)V-=4*bow*U*(1-U);
       if(U<0||V<0||U>=1||V>=1)continue;
       let opacity=1;
       if(layer.clip){
         const v=V*(layer.clip.length-1),index=v|0;
         const cut=layer.clip[index]+(layer.clip[index+1]-layer.clip[index])*(v-index);
         opacity=clamp(((layer.clipRight?1-U:U)-cut)*width+.5,0,1);
         if(!opacity)continue
       }
       if(layer.mirror)U=1-U;
       const sx=U*(w-1),sy=V*(h-1),ix=sx|0,iy=sy|0;
       const px=(iy*w+ix)*4,py=px+w*4;
       const dx=sx-ix,dy=sy-iy;
       const l=(1-dx)*(1-dy),m=dx*(1-dy),n=(1-dx)*dy,o=dx*dy;
       for(let channel=0;channel<4;channel++){
         const p=px+channel,z=py+channel;
         bytes[i+channel]=(data[p]*l+data[p+4]*m+data[z]*n+data[z+4]*o)*(channel===3?opacity:light);
       }
     }
   }
   dest.putImageData(out,0,0);
   ctx.globalAlpha=layer.alpha/100;
   ctx.drawImage(patch,minX,minY);
   ctx.globalAlpha=1;
   patch.width=patch.height=1
 }
 const cache=new Map(), thumbs=new Map(), recent=new Map();
 function metadata(doc){
   const fit=doc.fit?.note?'warning':doc.layers.some(l=>l.auto)?'done':'manual';
   return {view:doc.view,thumb:doc.thumb,fit}
 }
 function read(profile,slot){
   const raw=storage.read(profile,slot);
   if(raw==='')return null;
   const obj=JSON.parse(raw);
   if(!obj||obj.version!==1||!slots.includes(obj.view)||!Array.isArray(obj.layers)||
      !obj.image?.startsWith('data:image/jpeg;base64,')||
      !obj.layers.every(l=>Object.hasOwn(names,l.kind)&&valid(l.q)&&
        (l.kind!=='custom'||l.source?.startsWith('data:image/png;base64,'))))throw Error('Не удалось прочитать фото');
   return obj
 }
 function write(profile,slot,obj){
   const raw=JSON.stringify(obj);
   if(raw.length>9*1024*1024||!storage.commit(profile,slot,raw))throw Error('Не сохранено. Проверьте свободное место или используйте меньшую деталь.');
   thumbs.set(key(profile,slot),metadata(obj))
 }
 const label=angle=>angles[slots.indexOf(angle)];
 const mark=(a,b)=>'aria-pressed="'+(a===b)+'"';
 const strip=(attr,items,sel)=>items.map((s,i)=>`<button data-${attr}="${i}" ${mark(i,sel)}>${s}</button>`).join('');
 const panelIcons={
   cloud:'M10 3c0 6 3 9 9 9-6 0-9 3-9 9 0-6-3-9-8-9 5 0 8-3 8-9ZM19 2v6m-3-3h6',
   fit:'M8 3H4a1 1 0 0 0-1 1v4m13-5h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4M2 12h20M6 12l2-4h8l2 4M7 16h10',
   album:'M5 5h14a2 2 0 0 1 2 2v12H3V7a2 2 0 0 1 2-2ZM3 17l5-5 4 4 5-6 4 5M8 9h.1',
   more:'M12 5v14M5 12h14',undo:'M9 5l-6 6 6 6M4 11h10q6 0 6 7',
   save:'M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6',expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
   close:'M5 5l14 14M19 5 5 19',trash:'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7',
   eye:'M2 12Q12 -3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
   zoom:'M4 10a6 6 0 1 0 12 0 6 6 0 1 0-12 0m11 5 6 6M7 10h6m-3-3v6'
 };
 const svg=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${panelIcons[n]}"/></svg>`;
 const quick=()=>`<button class="quick-return" data-tool="wheels">Быстрая примерка двух дисков →</button>`;
 let current=null;
 function mount(root,profile,message,model){
   let active=true,loading=false,doc=null,base=null,picked=-1,original=false,big=false,zoom=1;
   let pan={x:0,y:0},drag=null,history=[],before=null,partImages=new Map(),frame=0;
   const auto=window.AutoFit?.available?.()===true,issues=new Map();
   let look={kit:1,rim:0,spoiler:0},progress=null;
   const cloud=auto&&window.CarCloud?.available?.();
   let rendered=null,creating=false,temporary=false;
   const onCloud=()=>Boolean(rendered&&doc?.showCloud);
   const fitName=look=>[ ['GT','RS'][look?.kit], ['Спицы','Турбина','Сетка'][look?.rim],
     ['Лип','Антикрыло'][look?.spoiler] ].filter(Boolean).join(' · ');
   let slot=recent.get(profile);
   const get=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
   const exists=s=>storage.has(profile,s);
   const filled=()=>slots.filter(exists);
   const free=()=>slots.filter(s=>!exists(s));
   const focused=()=>doc?.layers[picked];
   const layerState=()=>({layers:doc.layers.map(l=>({...l,q:l.q.map(p=>({...p}))})),facing:doc.facing,view:doc.view,fit:doc.fit,picked});
   const restore=s=>{doc.layers=s.layers;doc.facing=s.facing;doc.view=s.view;doc.fit=s.fit;picked=s.picked};
   const remember=old=>{history.push(old);if(history.length>14)history.shift()};
   function save(old,record=true){
     try{
       write(profile,slot,doc);
       if(record)remember(old);
       const btn=get('[data-ed=undo]');if(btn)btn.disabled=!history.length;
       return true
     }catch(err){
       restore(old);message(err.message);refresh();return false
     }
   }
   function commit(fn){
     stopGesture();
     const old=layerState();
     fn();original=false;
     save(old);refresh()
   }
   function cancelSize(){
     if(before){const old=before;before=null;save(old)}
   }
   function setBusy(b){
     loading=b;
     root.setAttribute('aria-busy',String(b));
     root.inert=b;
     if(!b&&progress){
       progress.remove();progress=null;
       document.querySelector('main').inert=false;
       document.querySelector('nav').inert=big
     }
   }
   function showProgress(index,total){
     if(!progress){
       document.querySelector('main').inert=true;
       document.querySelector('nav').inert=true;
       progress=document.createElement('div');
       progress.className='ed-fit-progress';
       progress.setAttribute('aria-live','polite');
       document.body.append(progress)
     }
     progress.textContent='Автопримерка · Фото '+index+' из '+total
   }
   function destroy(){
     stopGesture();
     if(!active)return;
     active=false;cancelAnimationFrame(frame);
     if(creating)CarCloud.cancel();
     if(progress)document.querySelector('main').inert=false;
     progress?.remove();
     document.body.classList.remove('fitting-open');
     document.querySelector('nav').inert=false;
     observer.disconnect();cache.clear();partImages.clear();
     root.onclick=root.onchange=root.oninput=null
   }
   function back(){
     if(creating){stopCloud();return true}
     if(loading)return true;
     if(big){toggleSize();return true}
     if(original){original=false;refresh();return true}
     if(picked>=0){picked=-1;refresh();return true}
     return false
   }
   current={destroy,back};
   function gallery(){
     const first=filled().length===0;
     return `<div class="ed-gallery ${first?'is-empty':''}">${slots.map((s,i)=>{
       const meta=thumbs.get(key(profile,s)),has=exists(s);
       const src=meta?.thumb;
       const caption=auto&&!has?'Добавить':label(meta?.view||s);
       const status=auto&&has?'data-fit="'+fitStatus(s)+'"':'';
       return `<button data-slot="${s}" ${mark(s,slot)} ${status} aria-label="Фото ${i+1}, ${caption}">
         <span>${has&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(src)?'<img alt="" src="'+src+'">':has?'!':svg('more')}</span>
         ${caption}</button>`
     }).join('')}</div>`
   }
   function inputs(){
     return `<input type="file" id="ownPhotos" accept="image/jpeg,image/png,image/webp" multiple hidden>
       <input type="file" id="replacePhoto" accept="image/jpeg,image/png,image/webp" hidden>
       <input type="file" id="partFile" accept="image/png,image/webp,image/jpeg" hidden>`
   }
   const hasLook=()=>Object.values(look).some(v=>v!=null);
   const fitStatus=s=>issues.has(s)?'warning':thumbs.get(key(profile,s))?.fit||'manual';
   const fitButton=()=>hasLook()?'Примерить на все фото':'Снять автотюнинг со всех фото';
   function fitPanel(){
     const select=(k,title,options)=>`<label>${title}<select data-fit-part="${k}" id="fit${k[0].toUpperCase()+k.slice(1)}">
       ${options.map((name,i)=>`<option value="${i}" ${look[k]===i?'selected':''}>${name}</option>`).join('')}
       <option value="" ${look[k]==null?'selected':''}>Нет</option></select></label>`;
     return `<div class="ed-fit">
       <strong>${svg('fit')}Автопримерка${doc&&cloud?'<small>На телефоне · бесплатно</small>':''}</strong>
       ${doc?'<small class="ed-fit-result" aria-live="polite"></small>':
         '<p>Загрузите до 6 фото в любом порядке. Нейросеть определит ракурс машины и подгонит видимые детали.</p>'}
       <div class="ed-look">${select('kit','Обвес',['GT','RS'])}${select('rim','Диски',['Спицы','Турбина','Сетка'])}${select('spoiler','Спойлер',['Лип','Антикрыло'])}</div>
       ${doc?`<button class="primary" data-ed="fit-all">${fitButton()}</button>
         ${cloud?`<button class="secondary ed-generate" data-ed="cloud">${svg('cloud')}Создать фото с ИИ</button>
           <small class="ed-cloud-note">OpenAI · 1 фото · платно по ключу API. Отправка только после подтверждения.</small>`:''}`:
         `<button class="primary" data-ed="add">${svg('album')}Выбрать фотографии</button>`}
     </div>`
   }
   function showFitResult(){
     const panel=get('.ed-fit'),result=get('.ed-fit-result'),status=fitStatus(slot);
     panel.hidden=original||picked>=0;
     const layers=doc.layers.filter(l=>l.auto);
     const parts=[...new Set(layers.map(l=>l.body?'Бампер RS':l.kind==='rim'?'Диски':names[l.kind]))];
     const note=issues.get(slot)||doc.fit?.note;
     result.dataset.fit=status;
     result.textContent=note||(parts.length?parts.join(' · '):hasLook()?'Автоматически подгоним видимые детали.':'Автопримерка отключена.');
     if(doc.layers.length>layers.length)result.textContent+=(parts.length&&!note?'. ':' ')+'Ручные правки сохранятся.';
     if(cloud){
       get('[data-ed=cloud]').disabled=!hasLook();
       if(onCloud()){
         result.dataset.fit='done';
         result.textContent=temporary?'Сохраните JPG. Для этого результата нет места в карточке.':
           'На экране фото ИИ · '+fitName(doc.render.look)
       }
     }
     get('[data-slot="'+slot+'"]').dataset.fit=status
   }
   function empty(){
     if(auto){
       root.innerHTML=`<div class="panel ed-empty">${fitPanel()}
         <small>JPG, PNG или WebP до 25 МБ. Для точной примерки снимайте весь кузов с уровня фар.</small>
         ${inputs()}</div>${quick()}`;
       return
     }
     root.innerHTML=`<div class="panel ed-empty">
       <div class="between"><strong>Ваш автомобиль</strong><small>0 / 6</small></div>
       <p>Добавьте несколько снимков сразу или нажмите на нужный ракурс.</p>
       ${gallery()}
       <button class="primary" data-ed="add">${svg('album')}Выбрать фотографии</button>
       <small>JPG, PNG или WebP до 25 МБ. Для точной примерки снимайте весь кузов с уровня фар.</small>
       <div class="ed-info">Обвесы GT и RS · Диски · Спойлеры · Свои детали</div>
       ${inputs()}</div>${quick()}`
   }
   function layout(){
     const direction=`<div class="ed-direction">
       <select aria-label="Ракурс снимка" id="orientation">${slots.map(s=>`<option value="${s}">${label(s)}</option>`).join('')}</select>
       <button data-ed="facing" aria-label="Поменять направление разметки автомобиля"><span></span></button>
     </div>`;
     root.innerHTML=`<div class="ed-album"><div class="between"><strong>Мои ракурсы <small>${filled().length} / 6</small></strong>
       ${free().length?'<button data-ed="add" class="accent">＋ Добавить</button>':''}</div>
       ${gallery()}
       ${auto?'':direction}</div>
       <div class="ed-board">
       <div class="ed-bar">
         <button data-ed="undo" aria-label="Отменить действие" ${history.length?'':'disabled'}>${svg('undo')}</button>
         <button data-ed="before">${svg('eye')}<span>До</span></button>
         <button data-ed="zoom" aria-label="Изменить масштаб">${svg('zoom')}<span>1×</span></button>
         <button data-ed="expand"></button>
         <button data-ed="export" aria-label="Сохранить в JPEG">${svg('save')}<span>JPG</span></button>
       </div>
       <div class="ed-area"><canvas aria-label="Фото для примерки. Перетащите деталь или её углы."></canvas></div>
       <div class="ed-duo ed-modes" hidden><button data-ed="local-view">На телефоне</button>
         <button data-ed="cloud-view">${svg('cloud')}Фото ИИ</button></div>
       </div>
       ${auto?fitPanel():''}<div class="ed-tools"></div>
       <details class="ed-settings"><summary>Управление фото</summary>
         <small>${auto?'Ракурс для ручной примерки.':'Сверху выберите ракурс для новых деталей.'} Стрелка задаёт направление передней части автомобиля и разворачивает разметку без изменения снимка.</small>
         ${auto?direction:''}
         <div class="ed-duo"><button data-ed="replace">Заменить фото</button><button data-ed="delete" class="ed-red">Удалить фото</button></div>
       </details>
       <small class="ed-storage">${window.PhotoStore?'Фото и примерки сохраняются на устройстве в карточке машины.':'В демо фото доступны до перезагрузки страницы.'}${auto?'':' Подгонка выполняется вручную.'}</small>
       ${quick()}${inputs()}`;
     const c=get('canvas');
     c.style.aspectRatio=base.naturalWidth+'/'+base.naturalHeight;
     c.style.setProperty('--photo-ratio',base.naturalWidth/base.naturalHeight);
     c.onpointerdown=down;c.onpointermove=move;
     c.onlostpointercapture=c.onpointerup=c.onpointercancel=stopGesture;
     observer.disconnect();observer.observe(c);
     syncFullButton();
     refresh();
     const b=get('[data-slot="'+slot+'"]'),g=get('.ed-gallery');
     g.scrollLeft=b.offsetLeft-g.offsetLeft-(g.clientWidth-b.clientWidth)/2;
   }
   function refresh(){
     if(!doc||!get('.ed-tools'))return;
     const l=focused(),layers=doc.layers;
     const buttons=Object.entries(names).map(([k,n])=>`<button data-add-part="${k}"><span>${k==='custom'?svg('more'):'<canvas width="142" height="70" data-art="'+k+'"></canvas>'}</span>${n}</button>`).join('');
     const choices=l?.kind==='rim'?['Спицы','Турбина','Сетка']:l?.kind==='spoiler'?['Лип','Антикрыло']:['GT','RS'];
     const finish=l?.kind==='rim'?['Серебро','Графит','Бронза']:l?.body&&l.style===1?
       ['Чёрная полоса','Красная','Серебро']:['Чёрный','Карбон','Серебро'];
     const adjust=(id,name,a,b,v,s='')=>`<label class="ed-range">${name}<input data-adjust="${id}" type="range" min="${a}" max="${b}" value="${v}"><output>${v}${s}</output></label>`;
     let tools='';
     if(original){
       tools='<p class="ed-hint">Исходный снимок. Нажмите «После», чтобы вернуться к примерке.</p>'
     }else if(onCloud()){
       tools=`<p class="ed-hint">${temporary?'Не хватило места для сохранения. Скачайте JPG до выхода из снимка.':
         'ИИ может изменить мелкие детали. Проверьте номер и оптику. Кнопка «До» покажет оригинал.'}</p>
         <button class="secondary ed-red" data-ed="cloud-remove">Удалить результат ИИ</button>`
     }else{
       tools=layers.length?`<div class="ed-layers"><button data-ed="deselect" ${mark(picked,-1)}>＋ Деталь</button>${layers.map((obj,i)=>`<button data-layer="${i}" ${mark(i,picked)}>${names[obj.kind]} ${i+1}</button>`).join('')}</div>`:'';
       if(!l){
         const others=filled().filter(s=>s!==slot);
         tools+=`<div class="between ed-sub"><strong>${auto?'Добавить вручную':'Добавить деталь'}</strong><small>${layers.length} / 10</small></div>
           <div class="ed-parts">${buttons}</div>
           <p class="ed-hint">Добавьте деталь и перетащите её на кузов. Для своей детали лучше выбрать PNG с прозрачным фоном.</p>
           ${others.length?`<label>Взять тюнинг с другого снимка<select id="copyFrom"><option value="">Выберите фото</option>${others.map(s=>`<option value="${s}">Фото ${slots.indexOf(s)+1} · ${label(thumbs.get(key(profile,s))?.view||s)}</option>`).join('')}</select></label>`:''}`
       }else{
         tools+=`<div class="between ed-sub"><strong>${names[l.kind]}</strong>
           <button class="ed-red" data-ed="remove" aria-label="Убрать деталь">${svg('trash')}Убрать</button></div>
           <div class="ed-config">${l.kind==='custom'?'':`<div>${strip('variant',choices,l.style)}</div><div>${strip('finish',finish,l.finish)}</div>`}
           ${adjust('scale','Размер',20,260,l.scale||100,'%')}${adjust('angle','Поворот',-180,180,l.angle||0,'°')}
           <details><summary>Свет и прозрачность</summary>
           ${adjust('light','Яркость',30,170,l.light,'%')}${adjust('alpha','Видимость',10,100,l.alpha,'%')}</details>
           <div><button data-ed="flip">Отразить</button><button data-ed="duplicate">Копия</button><button data-ed="top">Наверх</button></div>
           </div><p class="ed-hint">Потяните за центр для перемещения или за угол для подгонки перспективы. Масштаб 2× и 3× помогает попасть точнее.</p>
           <button class="secondary" data-ed="deselect">Готово</button>`
       }
     }
     get('.ed-tools').innerHTML=tools;
     const selected=get('[data-layer][aria-pressed=true]'),row=get('.ed-layers');
     if(selected)row.scrollLeft=selected.offsetLeft-row.offsetLeft-(row.clientWidth-selected.clientWidth)/2;
     get('[data-ed=before] span').textContent=original?'После':'До';
     get('[data-ed=before]').setAttribute('aria-pressed',String(original));
     get('[data-ed=zoom] span').textContent=zoom+'×';
     get('[data-ed=undo]').disabled=!history.length||original||onCloud();
     get('.ed-modes').hidden=!rendered||original||picked>=0;
     get('[data-ed=local-view]').setAttribute('aria-pressed',String(!onCloud()));
     get('[data-ed=cloud-view]').setAttribute('aria-pressed',String(onCloud()));
     get('.ed-direction').hidden=onCloud();
     const current=displayImage();
     get('.ed-area canvas').style.aspectRatio=current.naturalWidth+'/'+current.naturalHeight;
     get('.ed-area canvas').style.setProperty('--photo-ratio',current.naturalWidth/current.naturalHeight);
     get('[data-ed=export]').disabled=original;
     get('#orientation').value=doc.view;
     const activeThumb=get('[data-slot="'+slot+'"]');
     activeThumb.lastChild.textContent=label(doc.view);
     activeThumb.setAttribute('aria-label','Фото '+(slots.indexOf(slot)+1)+', '+label(doc.view));
     if(auto)showFitResult();
     get('[data-ed=facing] span').textContent=doc.facing<0?'Нос вправо →':'← Нос влево';
     for(const c of all('[data-art]')){
       const k=c.dataset.art,[w,h]=transforms[k],scale=Math.min(136/w,66/h);
       const ctx=c.getContext('2d');
       ctx.translate((c.width-scale*w)/2,(c.height-scale*h)/2);
       ctx.scale(scale,scale);
       PartArt.draw(ctx,k,0,k==='rim'?0:2,w,h)
     }
     queue()
   }
   function syncFullButton(){
     get('[data-ed=expand]').innerHTML=svg(big?'close':'expand');
     get('[data-ed=expand]').setAttribute('aria-label',big?'Закрыть полный экран':'Развернуть редактор')
   }
   function toggleSize(){
     big=!big;
     root.classList.toggle('ed-open',big);
     document.body.classList.toggle('fitting-open',big);
     document.querySelector('nav').inert=big;
     syncFullButton();
     root.scrollTop=0;queue()
   }
   function texture(l,quad){
     const span=Math.max(...quad.map((a,i)=>Math.hypot(a.x-quad[(i+1)%4].x,a.y-quad[(i+1)%4].y)));
     const level=l.kind==='custom'?1:clamp(2**Math.floor(Math.log2(transforms[l.kind][0]/span)),1,16);
     const key=l.kind==='custom'?l.source:[l.kind,l.style,l.finish,l.profile,l.splitter,l.rimDepth,
       l.body?JSON.stringify(l.body):'',l.body&&l.mirror,level].join('/');
     if(!cache.has(key)){
       if(cache.size>=8)cache.delete(cache.keys().next().value);
       cache.set(key,paintTexture(l,partImages.get(l.source),level))
     }
     return cache.get(key)
   }
   function project(p){return {x:(p.x-.5)*zoom+.5+pan.x,y:(p.y-.5)*zoom+.5+pan.y}}
   function displayImage(){return !original&&onCloud()?rendered:base}
   function draw(c,output=false){
     const w=c.width,h=c.height,ctx=c.getContext('2d');
     const toPx=p=>({x:p.x*w,y:p.y*h});
     const mapPoint=p=>toPx(output?p:project(p));
     const origin=mapPoint({x:0,y:0}),z=output?1:zoom;
     ctx.drawImage(displayImage(),origin.x,origin.y,w*z,h*z);
     if(original||onCloud())return;
     for(const layer of doc.layers){
       const quad=layer.q.map(mapPoint);
       warp(ctx,texture(layer,quad),quad,layer)
     }
     if(output||!focused())return;
     const pts=focused().q.map(mapPoint),dpr=w/c.clientWidth;
     ctx.save();ctx.beginPath();
     pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
     ctx.closePath();ctx.strokeStyle='#0009';ctx.lineWidth=2*dpr;ctx.stroke();
     ctx.strokeStyle='#ceff70';ctx.lineWidth=1*dpr;ctx.stroke();
     ctx.fillStyle='#ccff60';ctx.strokeStyle='#0c1618';ctx.lineWidth=dpr*1.6;
     for(const p of pts){ctx.beginPath();ctx.arc(p.x,p.y,5*dpr,0,Math.PI*2);ctx.fill();ctx.stroke()}
     const mid=center(pts);
     ctx.beginPath();ctx.arc(mid.x,mid.y,dpr*3,0,2*Math.PI);ctx.fillStyle='white';ctx.fill();ctx.stroke();ctx.restore()
   }
   function queue(){
     if(frame||!active)return;
     frame=requestAnimationFrame(()=>{
       frame=0;const c=get('.ed-area canvas');
       if(!active||!c?.clientWidth||!doc||!base)return;
       const ratio=Math.min(2,window.devicePixelRatio||1,1200/Math.max(c.clientWidth,c.clientHeight));
       const w=Math.round(c.clientWidth*ratio),h=Math.round(c.clientHeight*ratio);
       if(w!==c.width||h!==c.height){c.width=w;c.height=h}
       draw(c)
     })
   }
   const observer=new ResizeObserver(queue);
   function limitPan(){
     const p=(zoom-1)/2;
     pan={x:clamp(pan.x,-p,p),y:clamp(pan.y,-p,p)}
   }
   function down(e){
     if(!e.isPrimary||loading||!doc||drag)return;
     const canvas=e.currentTarget,rect=canvas.getBoundingClientRect();
     const pt={x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height};
     const p={x:(pt.x-.5-pan.x)/zoom+.5,y:(pt.y-.5-pan.y)/zoom+.5};
     const distance=a=>Math.hypot((a.x-p.x)*rect.width,(a.y-p.y)*rect.height)*zoom;
     let corner=-1,target=-1;
     const l=focused();
     if(!original&&!onCloud()&&l){
       const mid=distance(center(l.q));
       const near=l.q.map(distance);
       const closest=Math.min(...near);
       if(closest<18&&closest<mid)corner=near.indexOf(closest);
       if(corner>=0||mid<14||inside(l.q,p))target=picked
     }
     if(!original&&!onCloud()&&target<0){
       for(let i=doc.layers.length-1;i>=0;i--)if(inside(doc.layers[i].q,p)){target=i;break}
     }
     if(target<0&&zoom===1){
       if(!original&&picked>=0){picked=-1;refresh()}
       return
     }
     if(target>=0&&target!==picked){picked=target;refresh()}
     drag={id:e.pointerId,x:e.clientX,y:e.clientY,old:layerState(),target,corner,rect,pan};
     canvas.setPointerCapture(e.pointerId);
     e.preventDefault()
   }
   function move(e){
     if(!drag||drag.id!==e.pointerId)return;
     const {x,y,target,corner,rect,old}=drag;
     const dx=(e.clientX-x)/rect.width,dy=(e.clientY-y)/rect.height;
     if(target<0){
       pan={x:drag.pan.x+dx,y:drag.pan.y+dy};limitPan()
     }else{
       const points=old.layers[target].q;
       let q;
       if(corner<0){
         const mid=center(points);
         const shiftX=clamp(dx/zoom,-mid.x,1-mid.x),shiftY=clamp(dy/zoom,-mid.y,1-mid.y);
         q=points.map(p=>({x:p.x+shiftX,y:p.y+shiftY}))
       }else{
         q=points.map((p,i)=>corner===i?{x:clamp(p.x+dx/zoom,-.15,1.15),y:clamp(p.y+dy/zoom,-.15,1.15)}:p)
       }
       if(valid(q)){
         doc.layers[target].q=q;
         delete doc.layers[target].auto;
         delete doc.layers[target].clip;
         drag.changed=true
       }
     }
     queue()
   }
   function stopGesture(e){
     if(drag&&(!e||e.pointerId===drag.id)){
       const last=drag;drag=null;
       if(last.changed)save(last.old)
     }
     cancelSize()
   }
   function resize(q,scale,deg){
     const mid=center(q),ratio=base.naturalWidth/base.naturalHeight;
     const cos=Math.cos(Math.PI*deg/180)*scale,sin=Math.sin(Math.PI*deg/180)*scale;
     return q.map(p=>{
       const dx=p.x-mid.x,dy=p.y-mid.y;
       return {x:mid.x+dx*cos-dy*sin/ratio,y:mid.y+dx*sin*ratio+dy*cos}
     })
   }
   function adjust(input){
     const l=focused();if(!l||drag)return;
     const k=input.dataset.adjust,v=+input.value;
     if(!before)before=layerState();
     const old=before.layers[picked];
     if(k==='angle'||k==='scale'){
       const q=resize(old.q,k==='scale'?v/(old.scale||100):1,k==='angle'?v-(old.angle||0):0);
       if(!valid(q)||!q.every(p=>p.x> -2&&p.y> -2&&p.x<3&&p.y<3)){
         input.value=l[k]??(k==='scale'?100:0);return
       }
       l.q=q;l[k]=v;delete l.clip
     }else l[k]=v;
     delete l.auto;
     input.nextElementSibling.textContent=v+(k==='angle'?'°':'%');
     queue()
   }
   function make(kind,part){
     const previous=doc.layers.find(l=>l.kind===kind);
     const style=previous?.style||0,finish=previous?.finish||0;
     const count=doc.layers.filter(l=>l.kind===kind).length;
     const q=defaultPoints(kind,doc,base.naturalWidth/base.naturalHeight,count,style,part?.ratio);
     return {kind,style,finish,q,alpha:100,light:100,mirror:doc.facing<0,...(part?{source:part.image,ratio:part.ratio}:{})}
   }
   function add(kind,part){
     if(doc.layers.length>=10)return message('До 10 деталей на каждом снимке.');
     if(kind==='custom'&&!part)return get('#partFile').click();
     commit(()=>{doc.layers.push(make(kind,part));picked=doc.layers.length-1})
   }
   function variant(style){
     commit(()=>{
       const l=focused();
       if(l.kind==='spoiler'&&l.style!==style){
         const factor=style?1.8:1/1.8;
         const [a,b,c,d]=l.q;
         const stretch=(p,q)=>({x:q.x+(p.x-q.x)*factor,y:q.y+(p.y-q.y)*factor});
         const next=[stretch(a,d),stretch(b,c),c,d];
         if(valid(next))l.q=next
       }
       l.style=style;delete l.auto
     })
   }
   async function loadParts(layers,map){
     if(layers.some(l=>l.body))await RSBody.load();
     for(const l of layers)if(l.kind==='custom'&&!map.has(l.source))map.set(l.source,await decode(l.source))
   }
   async function copyFrom(source){
     if(!source)return;
     const from=read(profile,source);
     if(!from?.layers.length)return message('На этом фото пока нет деталей.');
     if(doc.layers.length&&!window.confirm('Заменить детали на текущем снимке? Действие можно отменить.'))return;
     setBusy(true);
     try{
       await loadParts(from.layers,partImages);if(!active)return;
       commit(()=>{
         const counts={};
         doc.layers=from.layers.map(l=>{
           const i=counts[l.kind]||0;counts[l.kind]=i+1;
           return {...l,auto:false,clip:undefined,bow:undefined,body:undefined,rimDepth:0,
             angle:0,scale:100,mirror:from.facing!==doc.facing?!l.mirror:l.mirror,
             profile:l.kind==='spoiler'&&doc.view==='side',
             q:defaultPoints(l.kind,doc,base.naturalWidth/base.naturalHeight,i,l.style,l.ratio)}
         });
         delete doc.fit;
         picked=-1
       });
     }finally{setBusy(false)}
   }
   function changeMode(useCloud){
     if(!rendered||onCloud()===useCloud)return;
     const next={...doc,showCloud:useCloud};
     if(!temporary){
       try{write(profile,slot,next)}
       catch{message('Не удалось запомнить режим. Просмотр и экспорт JPG доступны.')}
     }
     doc=next;original=false;picked=-1;refresh()
   }
   function stopCloud(){
     if(window.confirm('Прервать ожидание? За уже отправленное фото может списаться оплата.'))
       CarCloud.cancel()
   }
   async function generate(){
     if(!hasLook()||creating)return;
     if(rendered&&!window.confirm('Новый результат заменит предыдущее фото ИИ. Продолжить?'))return;
     const opts={...look};
     creating=true;setBusy(true);showProgress(1,1);
     progress.classList.add('ed-cloud-progress');
     progress.innerHTML='Фото ИИ · один ракурс <button type="button">Отменить</button>';
     progress.querySelector('button').onclick=stopCloud;
     try{
       const image=await CarCloud.edit(doc,model,opts);
       if(!active||!image)return;
       const img=await decode(image);
       if(!active)return;
       const next={...doc,render:{image,look:opts},showCloud:true};
       try{
         write(profile,slot,next);doc=next;temporary=false
       }catch{
         // Keep the paid result exportable even if the device is full.
         if(!temporary)temporary={prior:rendered,showCloud:doc.showCloud};
         doc.showCloud=true;
         message('Сохраните фото ИИ через JPG до выхода из снимка.')
       }
       rendered=img;original=false;picked=-1;
       zoom=1;pan={x:0,y:0};refresh();
       get('.ed-board')?.scrollIntoView({block:'center'})
     }catch(err){
       if(active)message(err instanceof DOMException?'Не удалось открыть ответ ИИ.':err.message)
     }finally{creating=false;setBusy(false)}
   }
   function jpeg(){
     if(!doc||!base||original)return;
     const img=displayImage(),out=canvas(img.naturalWidth,img.naturalHeight);draw(out,true);
     const data=out.toDataURL('image/jpeg',.94);
     out.width=out.height=1;
     if(!data.startsWith('data:image/jpeg;base64,'))throw Error('Не удалось создать JPEG');
     if(window.PhotoStore){
       if(!storage.exportJpeg(data))message('Не удалось начать экспорт файла.');
     }else{
       const a=document.createElement('a');a.href=data;a.download='Bortovoy-'+profile+'-'+slot+'.jpg';a.click()
     }
   }
   async function open(s){
     stopGesture();setBusy(true);
     try{
       const value=read(profile,s);
       if(!value)throw Error('Файл недоступен');
       const img=await decode(value.image),map=new Map();await loadParts(value.layers,map);
       if(!active)return;
       let generated=null;
       if(value.render?.image?.startsWith('data:image/jpeg;base64,/9j')){
         try{generated=await decode(value.render.image)}catch{message('Не удалось открыть результат ИИ. Оригинал сохранён.')}
       }
       if(!active)return;
       rendered=generated;temporary=false;
       if(!generated)value.showCloud=false;
       if(auto&&!doc&&value.fit?.look)look={...(value.showCloud?value.render.look:value.fit.look)};
       recent.set(profile,s);slot=s;base=img;doc=value;partImages=map;cache.clear();
       original=false;picked=-1;zoom=1;pan={x:0,y:0};history=[];layout()
     }catch{
       if(!active)return;
       slot=s;doc=base=null;picked=-1;
       root.innerHTML=`<div class="panel ed-empty">${gallery()}<p>Снимок не удалось прочитать. Остальные фото и журнал доступны.</p>
         <div class="ed-duo"><button data-ed="retry">Повторить</button><button class="ed-red" data-ed="delete">Удалить фото</button></div>${inputs()}</div>`
     }finally{setBusy(false)}
   }
   // Keep the user's layers above the inferred parts. Match edited rims to
   // their nearest wheel so the opposite wheel can still be fitted.
   function mergeFit(item,detected){
     const kept=item.layers.filter(l=>!l.auto||l.kind==='custom');
     const blocked=new Set();
     for(const layer of kept){
       const p=center(layer.q);
       let closest=null,min=Infinity;
       for(const l of detected)if(l.kind===layer.kind){
         const q=center(l.q),distance=Math.hypot(p.x-q.x,p.y-q.y);
         if(distance<min){closest=l;min=distance}
       }
       if(closest)blocked.add(closest)
     }
     const additions=detected.filter(l=>!blocked.has(l));
     const room=Math.max(0,10-kept.length);
     const note=additions.length>room?'Не всё поместилось. На фото можно добавить до 10 деталей.':
       blocked.size&&!additions.length?'Эти детали уже добавлены вручную.':'';
     const layers=additions.slice(0,room).map(l=>({...l,auto:true})).concat(kept);
     return {layers,fit:{look:{...look},note}}
   }
   async function fitted(item){
     if(!hasLook())return {...item,...mergeFit(item,[])};
     const result=await window.AutoFit.fit(item.image,{...look});
     if(!result.layers.length&&(!result.view||result.view==='extra'))
       throw Error(result.reason||'Не удалось распознать машину. Попробуйте другой снимок.');
     if(!slots.includes(result.view)||![1,-1].includes(result.facing)||
       !result.layers.every(l=>l.kind!=='custom'&&Object.hasOwn(names,l.kind)&&valid(l.q)))
       throw Error('Не удалось определить положение деталей.');
     const next={...item,view:result.view,facing:result.facing,...mergeFit(item,result.layers)};
     if(!result.layers.length)next.fit.note=result.reason||'На этом ракурсе выбранные детали не видны.';
     return next
   }
   async function fitAll(){
     const targets=filled();
     setBusy(true);
     try{
       let warnings=0;
       for(const [i,s] of targets.entries()){
         showProgress(i+1,targets.length);
         try{
           const value=s===slot?doc:read(profile,s);
           if(!value)throw Error('Не удалось прочитать фото.');
           const next=await fitted(value);
           next.showCloud=false;
           if(!active)return;
           write(profile,s,next);
           issues.delete(s);
           if(s===slot){
             remember(layerState());doc=next;picked=-1;original=false
           }
         }catch(err){
           if(!active)return;
           issues.set(s,err.message||'Не удалось выполнить примерку.')
         }
         if(fitStatus(s)==='warning')warnings++
       }
       layout();
       if(warnings)message('Проверьте фото с отметкой «!» · '+warnings+' из '+targets.length)
     }finally{setBusy(false)}
   }
   let requested=null;
   async function importFiles(input){
     const files=[...input.files];input.value='';if(!files.length)return;
     const isPart=input.id==='partFile',replace=input.id==='replacePhoto';
     if(replace&&!window.confirm('Заменить этот снимок и убрать с него все детали?'))return;
     const targets=replace?[slot]:[...new Set([requested,...free()].filter(s=>s&&!exists(s)))];
     requested=null;
     setBusy(true);
     try{
       if(isPart){
         const part=await convert(files[0],true);
         const im=await decode(part.image);
         if(active){partImages.set(part.image,im);add('custom',part)}
         return
       }
       let first=null,errors='',count=0,warnings=0;
       for(const file of files){
         if(count>=targets.length)break;
         try{
           if(auto)showProgress(count+1,Math.min(files.length,targets.length));
           let item=await convert(file,false);if(!active)return;
           const id=targets[count];
           item.view=auto?'extra':replace?doc.view:id;
           if(auto){
             try{item=await fitted(item)}
             catch(err){item.fit={look:{...look},note:err.message||'Не удалось выполнить примерку.'}}
             if(!active)return
           }
           write(profile,id,item);
           issues.delete(id);
           if(item.fit?.note)warnings++;
           if(!first)first=id;count++
         }catch(err){if(!active)return;errors=err.message}
       }
       if(!active)return;
       if(first){
         await open(first);
         if(active&&!big)get('.ed-album')?.scrollIntoView({block:'start'})
       }
       if(active&&count!==files.length)message('Добавлено '+count+' из '+files.length+'. '+(errors||'Нет свободных ракурсов.'));
       else if(active&&warnings&&count>1)message('Проверьте фото с отметкой «!» · '+warnings+' из '+count)
     }finally{setBusy(false)}
   }
   function choose(s=null){
     requested=s;
     if(!free().length)return message('Все шесть мест заняты. Можно заменить снимок.');
     get('#ownPhotos').click()
   }
   async function removePhoto(){
     if(!window.confirm('Удалить фото и все его детали из приложения? Исходный файл в галерее сохранится.'))return;
     if(!storage.remove(profile,slot))return message('Не удалось удалить снимок.');
     thumbs.delete(key(profile,slot));recent.delete(profile);issues.delete(slot);
     if(big)toggleSize();
     if(filled().length)await open(filled()[0]);
     else{
       observer.disconnect();base=doc=rendered=null;slot=null;picked=-1;temporary=false;
       cache.clear();partImages.clear();history=[];empty()
     }
   }
   function action(button){
     if(!active||loading)return;
     stopGesture();
     const {ed,slot:s,addPart,layer,variant:v,finish}=button.dataset;
     if(s)return exists(s)?open(s):choose(s);
     if(ed==='retry')return open(slot);
     if(ed==='delete')return removePhoto();
     if(ed==='add')return choose();
     if(!doc)return;
     if(auto&&ed==='fit-all')return fitAll();
     if(cloud&&ed==='cloud')return generate();
     if(ed==='local-view'||ed==='cloud-view')return changeMode(ed==='cloud-view');
     if(ed==='cloud-remove'&&temporary){
       if(window.confirm('Закрыть несохранённый результат? Скачайте его через JPG, если хотите оставить.')){
         rendered=temporary.prior;doc.showCloud=temporary.showCloud;temporary=false;refresh()
       }
       return
     }
     if(ed==='cloud-remove'&&window.confirm('Удалить результат ИИ? Оригинал и локальная примерка останутся.')){
       const next={...doc,showCloud:false};delete next.render;
       write(profile,slot,next);doc=next;rendered=null;temporary=false;refresh();return
     }
     if(addPart)return add(addPart);
     if(layer!=null){picked=+layer;refresh();return}
     if(v!=null)return variant(+v);
     if(finish!=null)return commit(()=>{focused().finish=+finish;delete focused().auto});
     switch(ed){
       case 'before':original=!original;refresh();break;
       case 'zoom':{
         const next=zoom%3+1;
         const focus=focused()&&!original?center(focused().q):{x:.5-pan.x/zoom,y:.5-pan.y/zoom};
         zoom=next;pan={x:(.5-focus.x)*zoom,y:(.5-focus.y)*zoom};limitPan();refresh();break
       }
       case 'expand':toggleSize();break;
       case 'export':jpeg();break;
       case 'replace':get('#replacePhoto').click();break;
       case 'deselect':picked=-1;refresh();break;
       case 'undo':if(history.length){
         const old=layerState(),last=history.pop();
         restore(last);if(!save(old,false))history.push(last);
         refresh()
       }break;
       case 'remove':commit(()=>{doc.layers.splice(picked,1);picked=-1});break;
       case 'top':commit(()=>{delete focused().auto;doc.layers.push(doc.layers.splice(picked,1)[0]);picked=doc.layers.length-1});break;
       case 'flip':commit(()=>{focused().mirror=!focused().mirror;delete focused().auto});break;
       case 'duplicate':
         if(doc.layers.length>=10)return message('Допускается до 10 деталей.');
         commit(()=>{
           const c=focused(),delta=center(c.q).x>.5?-.13:.13;
           doc.layers.push({...c,auto:false,clip:undefined,q:c.q.map(p=>({x:p.x+delta,y:p.y}))});picked=doc.layers.length-1
         });break;
       case 'facing':commit(()=>{
         doc.facing*=-1;
         for(const l of doc.layers){l.q=flip(l.q);l.mirror=!l.mirror;l.angle=-(l.angle||0);delete l.auto;delete l.clip}
       });break
     }
   }
   async function handle(fn){
     try{await fn()}catch(err){if(active)message('Не удалось выполнить действие. Проверьте снимок и доступное место.')}
   }
   root.onclick=e=>{
     const button=e.target.closest('button');
     if(button&&!button.dataset.tool)handle(()=>action(button))
   };
   root.oninput=e=>{if(e.target.dataset.adjust)adjust(e.target)};
   root.onchange=e=>handle(async()=>{
     if(!active||loading)return;
     const target=e.target;
     if(auto&&target.dataset.fitPart){
       look[target.dataset.fitPart]=target.value===''?null:+target.value;
       if(doc){get('[data-ed=fit-all]').textContent=fitButton();showFitResult()}
       return
     }
     if(target.type==='file')return importFiles(target);
     if(target.id==='orientation')commit(()=>{doc.view=target.value});
     if(target.id==='copyFrom'){const source=target.value;target.value='';return copyFrom(source)}
     if(target.dataset.adjust)cancelSize()
   });
   const stored=filled();
   if(!stored.length){empty();return}
   for(const s of stored)if(!thumbs.has(key(profile,s))){
     try{thumbs.set(key(profile,s),metadata(read(profile,s)))}catch{}
   }
   open(stored.includes(slot)?slot:stored[0])
 }
 window.Fitting={mount,back:()=>current?.back()||false,unmount(){current?.destroy();current=null}};
})();
