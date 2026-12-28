// Run from the repository root. Only the native WebView bridge is adapted.
// infer-check.py executes the exact ONNX model packaged in the APK.
const {chromium}=require('playwright-core');
const {spawn}=require('node:child_process');
const readline=require('node:readline');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'msedge'});
 const proc=spawn(process.env.PYTHON||'python',['-u','infer-check.py'],{stdio:['pipe','pipe','inherit']});
 const replies=readline.createInterface({input:proc.stdout})[Symbol.asyncIterator]();
 let calls=0;
 try{
   const root=path.join(__dirname,'app/src/main/assets');
   const p=await browser.newPage({viewport:{width:390,height:844}});
   const errors=[],remote=[];
   p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
   p.on('dialog',dlg=>dlg.accept());
   await p.route('**/*',route=>{
     const url=new URL(route.request().url()),file=url.pathname.slice(1);
     if(url.origin!=='https://garage.invalid'||!/^[a-z0-9.-]+$/.test(file)){remote.push(url.origin);return route.abort()}
     return route.fulfill({path:path.join(root,file)})
   });
   await p.exposeFunction('infer',async data=>{
     calls++;
     proc.stdin.write(data+'\n');
     const {value}=await replies.next();
     if(!value)throw Error('Inference stopped');
     return JSON.parse(value)
   });
   await p.addInitScript(()=>{
     window.CarVision={detect(id,data){
       if(window.rejected)return false;
       window.infer(data).then(result=>AutoFit.receive(id,result));
       return true
     }};
     window.documents={};
     window.PhotoStore={
       has:(v,s)=>!!documents[v+'/'+s],
       read:(v,s)=>documents[v+'/'+s]||'',
       commit(v,s,d){documents[v+'/'+s]=d;return true},
       remove(v,s){delete documents[v+'/'+s];return true},
       exportJpeg(url){window.result=url;return true}
     }
   });
   const click=sel=>p.click(sel),ed=action=>click('[data-ed='+action+']');
   const board=()=>p.waitForSelector('#editor[aria-busy=false] .ed-area canvas');
   const state=()=>p.evaluate(()=>Object.entries(documents).map(([k,raw])=>{
     const {view,facing,layers,fit}=JSON.parse(raw);
     return {k,view,facing,layers,fit}
   }));
   await p.goto('https://garage.invalid/index.html');
   await click('[data-act=tab-3]');
   const files=await p.evaluate(async()=>{
     async function frame(model,i,flip,pad){
       const img=new Image();img.src=model+'-stock.png';await img.decode();
       const c=document.createElement('canvas'),ctx=c.getContext('2d');
       c.width=836+pad;c.height=470+pad;
       ctx.fillStyle='#404448';ctx.fillRect(0,0,c.width,c.height);
       if(flip){ctx.translate(c.width,0);ctx.scale(-1,1)}
       if(i!==-1)ctx.drawImage(img,i%2*836,i>1?470:0,836,470,pad*.25,pad*.75,836,470);
       return c.toDataURL('image/png').split(',')[1]
     }
     return Promise.all([frame('kia',2,false,0),frame('polo',1,false,0),
       frame('kia',0,false,0),frame('polo',2,true,100),frame('kia',-1,false,0),frame('kia',0,true,120)])
   });
   const privateSource=process.env.AI_SAMPLE;
   if(privateSource)files[5]=fs.readFileSync(privateSource).toString('base64');
   const file=(data,i)=>({name:'angle-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')});
   await p.setInputFiles('#ownPhotos',files.map(file));
   await p.waitForSelector('.ed-fit-progress');
   assert(await p.evaluate(()=>document.querySelector('main').inert&&document.querySelector('nav').inert&&goBack()));
   await board();
   assert(await p.evaluate(()=>!document.querySelector('main').inert&&!document.querySelector('nav').inert));
   await p.waitForTimeout(500);
   const docs=await state();
   for(const {k,view,facing,layers,fit} of docs)console.log(k,view,facing,layers.map(l=>l.kind).join(','),fit?.note||'');
   const shots=process.env.AI_SHOTS;
   if(shots){
     fs.writeFileSync(path.join(shots,'geometry.json'),JSON.stringify(docs));
     for(const [i,d] of docs.entries()){
       await click('[data-slot="'+d.k.split('/')[1]+'"]');await board();
       await ed('export');
       const data=await p.evaluate(()=>window.result);
       fs.writeFileSync(path.join(shots,'photo-'+i+'.jpg'),Buffer.from(data.split(',')[1],'base64'));
       if(i===5||i===0)await p.screenshot({path:path.join(shots,'screen-'+i+'.png')})
     }
   }
   assert.equal(docs.length,6);
   assert.deepEqual(docs.map(d=>d.view),['back3','side','front3','back3','extra','front3']);
   for(const i of [0,1,2,3,5]){
     assert.equal(docs[i].layers.filter(l=>l.kind==='rim').length,2);
     assert(docs[i].layers.some(l=>l.kind==='side'));
     assert(docs[i].layers.every(l=>l.auto));
   }
   assert.equal(docs[4].layers.length,0);
   assert(docs[4].fit.note);
   for(const i of [0,3])assert(['rear','spoiler'].every(k=>docs[i].layers.some(l=>l.kind===k)));
   for(const i of [2,5])assert(docs[i].layers.some(l=>l.kind==='front')&&!docs[i].layers.some(l=>l.kind==='spoiler'));
   const centers=i=>docs[i].layers.filter(l=>l.kind==='rim').map(l=>l.q.reduce((x,p)=>x+p.x/4,0)).sort((a,b)=>a-b);
   if(!privateSource){
     assert.equal(docs[5].facing,-docs[2].facing);
     for(const [i,x] of centers(2).entries())assert(Math.abs(956*(1-centers(5)[1-i])-30-836*x)<12)
   }
   const uploadCalls=calls;
   assert.equal(uploadCalls,6);
   await p.selectOption('#fitKit','1');await p.selectOption('#fitRim','2');await p.selectOption('#fitSpoiler','1');
   await ed('fit-all');await board();
   const changed=await state();
   assert.equal(calls,uploadCalls);
   for(const [i,d] of changed.entries()){
     assert.equal(d.layers.length,docs[i].layers.length);
     assert(d.layers.every(l=>l.style===(l.kind==='rim'?2:1)))
   }
   await p.selectOption('#fitKit','');await p.selectOption('#fitRim','');await p.selectOption('#fitSpoiler','');
   await ed('fit-all');await board();
   assert((await state()).every(d=>!d.layers.length));
   await ed('undo');
   assert((await state()).some(d=>d.layers.length));
   await click('[data-act=tab-0]');await click('[data-act=tab-3]');await board();
   assert((await state()).some(d=>d.layers.length));
   assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
   console.log('PASS multi-view, blank, geometry, shared styles, cache, busy navigation guard, reset, undo, reopen, offline')
 }finally{
   proc.stdin.end();proc.kill();await browser.close()
 }
})().catch(err=>{console.error(err);process.exitCode=1});
