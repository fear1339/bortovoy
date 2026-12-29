const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.setDefaultTimeout(15000);
 await page.route('https://garage.invalid/**',route=>{
 const file=new URL(route.request().url()).pathname.slice(1);
 if(file.startsWith('vin/'))return route.fulfill({json:{Results:[file.endsWith('353')?{Make:'TEST',ErrorCode:'1'}:{Make:'HONDA',Model:'Accord',ModelYear:'2003',ErrorCode:'0'}]}});
 if(file==='release')return route.fulfill({json:{current:'1.2',latest:'1.3'}});
 if(!/^(polo|kia)-(stock|gt|rs|cabin)\.png$/.test(file)&&
    !['index.html','garage.png','parts.png','style.css','updates.css','updates.js','app.js','three.min.js','viewer.js','models.js','cabin.js','polo.jpg','kia.jpg','polo.png','kia.png','editor.js','autofit.js','editor.css','part-art.js','body.js','rs-body.png','cloud.js'].includes(file))return route.abort();
 return route.fulfill({path:path.join(__dirname,'app/src/main/assets',file)});
 });
 await page.goto('https://garage.invalid/index.html');
 const click=key=>page.locator('[data-act="'+key+'"]').first().click();
 const fill=(k,v)=>page.fill('[name="'+k+'"]',v);
 const save=()=>page.click('form .primary');
 const state=()=>page.evaluate(()=>{const g=JSON.parse(localStorage.garage);return g.profiles[g.active]});
 const switchTo=id=>page.click('[data-profile="'+id+'"]');
 const formClosed=async()=>assert(await page.evaluate(()=>document.querySelector('aside').hidden&&
   !document.querySelector('main').inert&&!document.querySelector('nav').inert),'garage stayed locked after closing form');
 async function studioImage(id,suffix=''){
 const img=page.locator('.portrait[data-model="'+id+'"] img');
 assert.equal(await img.getAttribute('src'),id+suffix+'.png');
 assert(await img.evaluate(img=>img.decode().then(()=>img.naturalWidth>800)));
 assert.equal(await page.locator('.viewport canvas').count(),0)
 }
 async function frame(sheet,index){
 const shot=page.locator('.catalog .cut');
 assert.equal(await shot.getAttribute('data-frame'),String(index));
 const img=shot.locator('img');
 assert.equal(await img.getAttribute('src'),sheet+'.png');
 assert(await img.evaluate(async img=>{await img.decode();return img.naturalWidth>1200}));
 const outer=await shot.boundingBox(),inner=await img.boundingBox();
 assert(inner.width>outer.width*2&&inner.height>outer.height*2,'adjacent frame edge visible');
 for(const [axis,size,part] of [['x','width',index%2],['y','height',Math.floor(index/2)]]){
   const edge=inner[axis]+part*inner[size]/2;
   assert(edge<outer[axis]&&edge+inner[size]/2>outer[axis]+outer[size],'wrong crop '+axis+' '+sheet+' '+index)
 }
 }
 await studioImage('polo');
 if(process.env.SHOT)await page.screenshot({path:process.env.SHOT});
 await page.click('[data-update-check]');
 await page.waitForSelector('#updateSheet a[href="https://github.com/fear1339/bortovoy/releases/latest"]');
 assert.match(await page.innerText('#updateSheet p'),/Доступна версия 1\.3/);
 await page.click('#updateSheet [data-dismiss-update]');
 assert.equal(await page.locator('#updateSheet').isVisible(),false);
 console.log('PASS manual update check and GitHub release link');
 await click('add');
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'close');
 await fill('cost','8700');
 await page.evaluate(()=>{render();changeProfile('kia')});
 assert(await page.evaluate(()=>document.querySelector('main').inert&&document.querySelector('nav').inert&&
   !document.querySelector('[role=status]').closest('[inert]')));
 for(const key of ['Tab','Shift+Tab']){
   for(let i=0;i<16;i++){
     await page.keyboard.press(key);
     assert(await page.evaluate(()=>document.querySelector('#sheet').contains(document.activeElement)),key+' escaped form')
   }
 }
 await page.focus('[name=cost]');
 for(let i=0;i<6;i++)await page.keyboard.press('Tab');
 await page.keyboard.press('Enter');
 assert.equal(await page.evaluate(()=>garage.active),'polo');
 assert.equal(await page.inputValue('[name=cost]'),'8700');
 assert(await page.evaluate(()=>goBack()));await formClosed();
 assert.equal(await page.evaluate(()=>document.activeElement.dataset.act),'add');
 await click('car');await click('close');await formClosed();
 console.log('PASS form keyboard containment, active profile protection, close and Android back');
 await click('photofit');await frame('polo-stock',0);
 await page.click('[data-kit=gt]');await frame('polo-gt',0);
 if(process.env.PHOTO_UI)await page.screenshot({path:process.env.PHOTO_UI});
 const hero=await page.locator('.hero-shot').boundingBox();
 await page.mouse.move(hero.x+hero.width*.8,hero.y+hero.height*.5);await page.mouse.down();
 await page.mouse.move(hero.x+hero.width*.15,hero.y+hero.height*.5,{steps:5});await page.mouse.up();
 await frame('polo-gt',1);assert.equal(await page.locator('.lightbox').count(),0);
 await page.click('[data-shot=rear]');await frame('polo-gt',2);
 await page.click('[data-shot=front]');await click('lip');await frame('polo-gt',3);
 assert.equal((await state()).look.spoiler,true);
 await click('zoom');await page.waitForSelector('.lightbox');
 await page.click('[data-shot=side]');await frame('polo-gt',1);
 await click('detail');
 const zoomed=await page.locator('.detail .cut').boundingBox();
 assert(zoomed.width>hero.width*2);
 await page.mouse.move(150,420);await page.mouse.down();
 await page.mouse.move(275,420,{steps:5});await page.mouse.up();
 assert((await page.locator('.detail .cut').boundingBox()).x>zoomed.x+100);
 await frame('polo-gt',1);
 assert(await page.evaluate(()=>goBack()));assert.equal(await page.locator('.lightbox').count(),0);
 await click('zoom');await click('unzoom');
 await page.click('[data-shot=cabin]');
 for(const [index,trim] of ['stock','sport','tan','ivory'].entries()){
   await page.click('[data-trim='+trim+']');await frame('polo-cabin',index);
   assert.equal((await state()).look.trim,trim)
 }
 await click('reset');await frame('polo-cabin',0);
 await click('tab-0');await studioImage('polo');
 console.log('PASS photo fitting, angle swipe, spoiler, fullscreen, Android back and cabin trims');
 await click('expand');
 const canvas=page.locator('.viewport canvas');
 async function capture(){
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
 return (await canvas.screenshot()).toString('base64')
 }
 async function changed(a,b,step,min=.02){
 const fraction=await page.evaluate(async images=>{
 const pixels=await Promise.all(images.map(async text=>{
 const img=new Image();img.src='data:image/png;base64,'+text;await img.decode();
 const surface=document.createElement('canvas');surface.width=img.width;surface.height=img.height;
 const ctx=surface.getContext('2d');ctx.drawImage(img,0,0);
 return ctx.getImageData(0,0,img.width,img.height).data
 }));
 const [x,y]=pixels;let count=0;
 for(let i=0;i<x.length;i+=4)if(Math.abs(x[i]-y[i])+Math.abs(x[i+1]-y[i+1])+Math.abs(x[i+2]-y[i+2])>30)count++;
 return 4*count/x.length
 },[a,b]);
 assert(fraction>min,step+' did not change enough pixels: '+fraction);
 console.log('PASS '+step+' changed '+(fraction*100).toFixed(1)+'% of rendered pixels')
 }
 const start=await capture(),box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width*.3,box.y+box.height*.52);await page.mouse.down();
 await page.mouse.move(box.x+box.width*.68,box.y+box.height*.38,{steps:5});await page.mouse.up();
 const turned=await capture();await changed(start,turned,'3D drag');
 await page.click('[data-zoom="1.2"]');
 await changed(turned,await capture(),'3D zoom');
 await page.click('[data-view=hero]');
 const stock=await capture();
 await page.click('[data-kit=gt]');
 const gt=await capture();
 await changed(stock,gt,'GT body kit',.004);
 await page.click('[data-kit=rs]');
 await changed(gt,await capture(),'RS body kit',.004);
 await click('lip');
 const lip=await capture();
 await click('lip');
 await changed(lip,await capture(),'lip spoiler',.001);
 await click('lip');
 await page.click('[data-section=cabin]');
 const cabin=await capture();
 await page.click('[data-trim=tan]');
 await changed(cabin,await capture(),'cabin trim');
 await page.click('[data-view=front]');
 await page.click('[data-section=body]');
 await page.click('[data-view=side]');
 await page.click('[data-paint="#a11922"]');
 await page.click('[data-section=rims]');await page.click('[data-design="2"]');
 assert.equal((await state()).look.paint,'#a11922');
 await click('collapse');await page.waitForSelector('[data-model=polo][data-render="3d"] canvas');
 await click('still');await studioImage('polo','-rs');
 assert.equal(await page.getAttribute('.portrait .cut','data-frame'),'3');
 await switchTo('kia');await studioImage('kia');
 await page.click('.portrait');
 await page.waitForSelector('[data-model=kia][data-render="3d"] canvas');
 await click('still');await studioImage('kia');
 console.log('PASS home studio images, 3D switching and custom-look preference');
 assert.equal((await state()).car.year,'2018');
 assert.equal((await state()).look,undefined);
 await click('add');await fill('work','ТО Kia');await fill('km','52000');await fill('cost','12000');await save();
 await page.reload();assert.equal((await state()).log.length,1);
 await switchTo('polo');assert.equal((await state()).log.length,0);
 assert.equal((await state()).look.design,2);
 assert.equal((await state()).look.kit,'rs');
 assert.equal((await state()).look.spoiler,true);
 assert.equal((await state()).look.trim,'tan');
 const poloLook=(await state()).look;
 await click('add');await fill('work','ТО Polo');await fill('km','88000');await fill('cost','8700');await save();
 await formClosed();
 await page.reload();
 const added=await state();
 assert.equal(added.log.length,1);assert.equal(added.log[0].work,'ТО Polo');
 assert.deepEqual(added.look,poloLook,'adding service must preserve tuning');
 await page.click('[data-act^="record-"]');await fill('cost','8900');await save();
 await page.reload();
 const edited=await state();
 assert.equal(edited.log.length,1);assert.equal(edited.log[0].id,added.log[0].id);
 assert.equal(edited.log[0].cost,'8900');
 assert.deepEqual(edited.look,poloLook,'editing service must preserve tuning');
 console.log('PASS saved tuning survives journal creation, edit and reload');
 await click('expand');await click('reset');await click('collapse');
 assert.equal((await state()).look.kit,'stock');
 assert.equal((await state()).look.spoiler,false);
 assert.equal((await state()).look.trim,'stock');
 assert.equal((await state()).look.paint,'#858b92');
 console.log('PASS 3D mounts and controls, separate cars and logs');
 const migrate=async car=>{
 await page.evaluate(car=>localStorage.garage=JSON.stringify({car,log:[{work:'ТО',kind:'ТО',km:'1000',date:'2025-01-01',cost:'100',id:'1'}]}),car);
 await page.reload();
 };
 await migrate({make:'VW',model:'Polo',year:''});
 assert.equal(await page.innerText('[data-profile=polo] small'),'Год не указан');
 await switchTo('kia');assert.equal((await state()).log.length,0);
 await switchTo('polo');assert.equal((await state()).log.length,1);
 assert.equal((await state()).car.year,'');
 await migrate({make:'KIA',model:'Cerato',year:'2018'});
 await switchTo('polo');assert.equal((await state()).log.length,0);
 await switchTo('kia');assert.equal((await state()).log.length,1);
 await migrate({make:'Honda',model:'Accord',year:'2003'});
 await switchTo('polo');assert.equal((await state()).log.length,0);
 await switchTo('legacy');assert.equal((await state()).log.length,1);
 await page.click('[data-act^="record-"]');await page.click('.danger');await page.click('.danger');
 console.log('PASS migrations, two matched and one legacy profile');
 await click('car');await fill('vin','000');await click('decode');
 assert.match(await page.innerText('#result'),/17/);
 await fill('vin','1HGCM82633A004352');await click('decode');
 await page.waitForFunction(()=>document.querySelector('[name=model]').value==='Accord');
 await fill('km','41000');await fill('engine','3.0');await save();
 assert.equal((await state()).car.make,'HONDA');
 await click('car');await fill('vin','1HGCM82633A004353');await click('decode');
 await page.waitForFunction(()=>document.querySelector('[name=make]').value==='TEST');
 for(const key of ['engine','year','model'])assert.equal(await page.inputValue('[name="'+key+'"]'),'');
 await click('close');
 console.log('PASS partial VIN response clears stale vehicle fields');
 console.log('PASS profile and VIN validation, mocked lookup');
 await click('add');await fill('work','Масло и фильтр');await fill('cost','5420,25');await save();
 await page.reload();await click('tab-1');
 assert.equal((await state()).log[0].cost,'5420.25');
 await page.click('[data-act^="record-"]');await fill('cost','6000');await save();
 assert.equal((await state()).log[0].cost,'6000');
 await page.click('[data-act^="record-"]');await page.click('.danger');await page.click('.danger');
 assert.equal((await state()).log.length,0);
 console.log('PASS journal create, persist, edit, delete');
 await click('tab-2');await page.fill('#query','Фильтр');
 for(const url of await page.locator('#stores a').evaluateAll(a=>a.map(x=>x.href)))assert.match(decodeURIComponent(url),/Фильтр HONDA Accord/);
 await click('tab-4');await page.fill('#topic','Масло');
 assert.match(decodeURIComponent(await page.getAttribute('#communities a','href')),/site:forums.drom.ru HONDA Accord Масло/);
 console.log('PASS store and forum URLs');
 await switchTo('kia');
 assert.equal(await page.inputValue('#topic'),'');
 assert.match(decodeURIComponent(await page.getAttribute('#communities a','href')),/Kia Cerato/);
 await click('tab-2');
 assert.equal(await page.inputValue('#query'),'');
 assert.match(decodeURIComponent(await page.getAttribute('#stores a','href')),/Kia Cerato/);
 await click('tab-3');await page.click('[data-tool=studio]');await frame('kia-stock',0);
 await page.click('[data-kit=rs]');await frame('kia-rs',0);
 await page.click('[data-kit=gt]');await frame('kia-gt',0);
 await page.click('[data-shot=cabin]');await page.click('[data-trim=sport]');await frame('kia-cabin',1);
 await page.click('[data-tool=live]');await page.waitForSelector('[data-model=kia] canvas');
 assert.equal(await page.getAttribute('[data-kit=gt]','aria-pressed'),'true');
 assert.equal(await page.getAttribute('[data-trim=sport]','aria-pressed'),'true');
 await page.click('[data-section=cabin]');await page.click('[data-trim=ivory]');
 await page.click('[data-section=rims]');await page.click('[data-design="1"]');await page.click('[data-color="2"]');
 if(process.env.STUDIO)await page.screenshot({path:process.env.STUDIO});
 await page.click('[data-tool=mine]');await page.click('[data-tool=wheels]');
 await page.setInputFiles('#photo',{name:'example.png',mimeType:'image/png',buffer:await page.screenshot()});
 await page.waitForSelector('.stage.photo img');
 const before=await page.locator('.rim').first().boundingBox();
 await page.mouse.move(before.x+before.width/2,before.y+before.height/2);
 await page.mouse.down();await page.mouse.move(before.x+35,before.y-30);await page.mouse.up();
 assert.notEqual((await page.locator('.rim').first().boundingBox()).y,before.y);
 await page.focus('#size');await page.keyboard.press('ArrowRight');await click('equal');
 assert.equal(await page.evaluate(()=>wheels[0].w===wheels[1].w),true);
 await click('reset');
 await switchTo('polo');await frame('polo-stock',0);
 await switchTo('kia');await frame('kia-gt',0);
 await page.click('[data-shot=cabin]');await frame('kia-cabin',3);
 await page.click('[data-tool=mine]');await page.click('[data-tool=wheels]');
 assert.equal(await page.locator('.stage.photo').count(),0);
 await page.click('[data-tool=live]');await click('reset');
 console.log('PASS wheel photo import, drag and resize');
 for(const width of [320,390,600]){
 await page.setViewportSize({width,height:760});
 for(let i=0;i<5;i++){
 await click('tab-'+i);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width+' tab '+i)
 }}
 assert.deepEqual(errors,[]);
 console.log('PASS layouts, no JS exceptions');
 await page.addInitScript(()=>{
   const initial=window.requestAnimationFrame.bind(window);
   window.requestAnimationFrame=callback=>initial(now=>{
     if(window.THREE)THREE.PMREMGenerator.prototype.fromEquirectangular=()=>{throw Error('GPU unavailable')};
     callback(now)
   });
 });
 await page.reload();
 await studioImage('kia');
 await page.click('.modes [data-act=live]');
 await page.waitForSelector('.viewport[data-render=still] img');
 assert.equal(await page.locator('.expand').isVisible(),false);
 assert(await page.locator('.viewport img').evaluate(img=>img.decode().then(()=>img.naturalWidth>0)));
 assert.deepEqual(errors,[]);
 console.log('PASS asynchronous WebGL failure shows local fallback');

 // Simulate the synchronous Android interface across page reloads. Keep the
 // browser copy deliberately stale so any fallback after migration is visible.
 const legacy={car:{make:'VW',model:'Polo',year:'2012'},log:[
   {id:'1',kind:'ТО',work:'Старое ТО',km:'10000',date:'2025-01-01',cost:'6500'}]};
 await page.evaluate(old=>{
   localStorage.garage=JSON.stringify(old);
   sessionStorage.failWrite='yes'
 },legacy);
 await page.addInitScript(()=>{
   window.GarageStore={
     read(){return sessionStorage.failRead?null:sessionStorage.snapshot||''},
     commit(data){
       if(sessionStorage.failWrite)return false;
       sessionStorage.snapshot=data;
       return true
     }
   }
 });
 const snapshot=()=>page.evaluate(()=>JSON.parse(sessionStorage.snapshot||'null'));
 await page.reload();
 assert.equal(await snapshot(),null);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.garage)),legacy);
 assert.equal(await page.evaluate(()=>db.log[0].work),'Старое ТО');
 await page.evaluate(()=>sessionStorage.removeItem('failWrite'));
 await page.reload();
 const migrated=await snapshot();
 assert.equal(migrated.version,2);assert.equal(migrated.active,'polo');
 assert.deepEqual(migrated.profiles.polo,legacy);
 await switchTo('kia');await click('photofit');await page.click('[data-kit=gt]');await click('lip');
 await page.click('[data-shot=cabin]');await page.click('[data-trim=tan]');
 await click('tab-0');await click('add');
 await fill('work','ТО после переноса');await fill('km','73500');await fill('cost','5800');await save();
 const saved=await snapshot();
 assert.equal(saved.active,'kia');assert.equal(saved.profiles.kia.log[0].work,'ТО после переноса');
 assert.equal(saved.profiles.kia.look.kit,'gt');assert.equal(saved.profiles.kia.look.spoiler,true);
 assert.equal(saved.profiles.kia.look.trim,'tan');
 await page.reload();await studioImage('kia','-gt');
 assert.deepEqual(await page.evaluate(()=>garage),saved);
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.garage)),legacy);
 await page.evaluate(()=>sessionStorage.failWrite='yes');
 await switchTo('polo');
 assert.equal(await page.getAttribute('[data-profile=kia]','aria-pressed'),'true');
 await page.click('[data-act^="record-"]');await fill('cost','9900');await save();
 assert(await page.locator('aside').isVisible());
 assert.match(await page.innerText('[role=status]'),/Не удалось сохранить/);
 assert.deepEqual(await page.evaluate(()=>garage),saved);assert.deepEqual(await snapshot(),saved);
 await page.evaluate(()=>{sessionStorage.removeItem('failWrite');sessionStorage.failRead='yes'});
 await page.reload();
 assert.match(await page.innerText('main'),/Не удалось открыть гараж/);
 assert.equal(await page.locator('[data-profile]').count(),0);
 assert.deepEqual(await snapshot(),saved);
 await page.evaluate(()=>sessionStorage.removeItem('failRead'));
 await page.reload();assert.deepEqual(await page.evaluate(()=>garage),saved);
 await page.evaluate(data=>{
   sessionStorage.removeItem('snapshot');
   localStorage.garage=JSON.stringify(data)
 },saved);
 await page.reload();assert.deepEqual(await snapshot(),saved);
 assert.deepEqual(errors,[]);
 console.log('PASS simulated Android store, legacy and v2 migration, profile, tuning, journal, reload and failed I/O');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
