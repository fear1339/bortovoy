// Run from the repository root with Node and Playwright Core.
// The bridge here persists in the test browser only. Native storage is also
// exercised manually by installing and restarting the signed APK on Android.
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER||'msedge'});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
  p.setDefaultTimeout(7500);
  const errors=[],requests=[];
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)});
  p.on('dialog',dlg=>dlg.accept());
  const root=path.join(__dirname,'app/src/main/assets');
  await p.route('**/*',route=>{
   const url=new URL(route.request().url()),file=url.pathname.slice(1);
   if(url.origin!=='https://garage.invalid'||!/^[a-z0-9.-]+$/.test(file)){requests.push(url.origin);return route.abort()}
   return route.fulfill({path:path.join(root,file)})
  });
  await p.addInitScript(()=>{
   window.PhotoStore={
    has:(p,s)=>!!localStorage.getItem(p+'/'+s),
    read:(p,s)=>localStorage.getItem(p+'/'+s)||'',
    commit(p,s,data){if(window.failWrite)return false;localStorage.setItem(p+'/'+s,data);return true},
    remove(p,s){localStorage.removeItem(p+'/'+s);return true},
    exportJpeg(url){window.result=url;return true}
   }
  });
  const click=sel=>p.click(sel),ed=action=>click('[data-ed='+action+']');
  const menu=()=>click('[data-act=tab-3]');
  const state=(slot='side',profile='polo')=>p.evaluate(([s,v])=>{
    const d=JSON.parse(localStorage.getItem(v+'/'+s));if(d){delete d.image;delete d.thumb}return d
  },[slot,profile]);
  const board=()=>p.waitForSelector('#editor[aria-busy=false] .ed-area canvas');
  const capture=async name=>{
   if(process.env.PHOTO_SHOTS)await p.screenshot({path:path.join(process.env.PHOTO_SHOTS,name+'.png')})
  };
  await p.goto('https://garage.invalid/index.html');
  await menu();await capture('empty');
  const files=await p.evaluate(()=>{
   const c=document.createElement('canvas'),ctx=c.getContext('2d');c.width=840;c.height=460;
   return ['#738086','#213148','#b4aca0'].map((col,i)=>{
    ctx.fillStyle=col;ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#192327';
    ctx.fillRect(70,170,700,140);ctx.fillStyle='white';ctx.fillText('view '+i,360,260);
    return c.toDataURL('image/png').split(',')[1]
   })
  });
  const input=(b,i=1)=>({name:'angle-'+i+'.png',mimeType:'image/png',buffer:Buffer.from(b,'base64')});
  await p.setInputFiles('#ownPhotos',files.map(input));await board();
  assert.equal(await p.locator('.ed-gallery img').count(),3);
  assert.equal((await state('front3')).view,'front3');
  await click('[data-slot=side]');await board();
  await click('[data-add-part=rim]');await click('[data-variant="2"]');await click('[data-finish="2"]');
  await click('header [data-act=car]');
  assert(await p.evaluate(()=>goBack()));
  assert(await p.locator('aside').isHidden());
  assert.equal(await p.getAttribute('[data-layer="0"]','aria-pressed'),'true');
  await ed('before');await click('header [data-act=car]');
  assert(await p.evaluate(()=>goBack()));assert(await p.locator('aside').isHidden());
  assert.equal(await p.getAttribute('[data-ed=before]','aria-pressed'),'true');
  await ed('before');await p.locator('.ed-album').evaluate(el=>el.scrollIntoView());
  console.log('PASS Back closes profile before changing selection or comparison');
  const c=p.locator('.ed-area canvas'),bound=await c.boundingBox();
  const drag=async (x,y,dx,dy)=>{
    await p.mouse.move(bound.x+x*bound.width,bound.y+y*bound.height);
    await p.mouse.down();await p.mouse.move(bound.x+x*bound.width+dx,bound.y+y*bound.height+dy,{steps:5});await p.mouse.up()
  };
  let l=(await state()).layers[0];
  const start=l.q[0];
  await drag(.214,.695,18,-16);
  l=(await state()).layers[0];assert(l.q[0].x>start.x+.03,'move rim');
  await drag(l.q[0].x,l.q[0].y,-14,8);
  const q=(await state()).layers[0].q;assert(q[0].x<l.q[0].x,'corner');assert.deepEqual(q[1],l.q[1]);
  await ed('undo');assert.deepEqual((await state()).layers[0].q,l.q);
  for(const k of ['angle','scale','light','alpha']){
    const e=p.locator('[data-adjust='+k+']');
    await e.evaluate((el,k)=>{el.value=k==='angle'?12:k==='scale'?104:77;for(const ev of ['input','change'])el.dispatchEvent(new Event(ev,{bubbles:true}))},k)
  }
  assert.equal((await state()).layers[0].alpha,77);assert.equal((await state()).layers[0].light,77);
  await ed('duplicate');assert.equal((await state()).layers.length,2);
  await ed('flip');await ed('top');await ed('remove');await ed('undo');await ed('deselect');
  console.log('PASS multiple pictures, texture, move, corners, undo, size, angle, brightness, opacity, duplicate and delete');
  for(const type of ['side','rear','front','spoiler']){
    await click('[data-add-part='+type+']');await click('[data-variant="1"]');await ed('deselect')
  }
  await p.setInputFiles('#partFile',input(files[0]));await p.waitForSelector('[data-layer="6"]');await ed('deselect');
  assert.equal((await state()).layers.length,7);
  const snapshot=async()=>{await p.waitForTimeout(100);return c.evaluate(c=>c.toDataURL())};
  const after=await snapshot();await ed('before');const before=await snapshot();assert.notEqual(before,after);
  await ed('before');assert.equal(await snapshot(),after);
  await ed('zoom');await ed('expand');await p.setViewportSize({width:840,height:390});
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert(await p.evaluate(()=>goBack()));assert.equal(await p.locator('.ed-open').count(),0);
  await p.setViewportSize({width:390,height:844});
  await ed('export');assert.deepEqual(await p.evaluate(async()=>{
    const img=new Image();img.src=window.result;await img.decode();
    return [window.result.startsWith('data:image/jpeg;base64,'),img.naturalWidth,img.naturalHeight]
  }),[true,840,460]);
  console.log('PASS GT / RS, custom image, before and after, zoom, landscape, back and full JPEG');
  await click('[data-slot=front3]');await board();await p.selectOption('#copyFrom','side');
  await p.waitForSelector('[data-layer="6"]');
  const copy=await state('front3');assert.equal(copy.layers.length,7);
  assert.notDeepEqual(copy.layers[0].q,(await state()).layers[0].q);
  await p.selectOption('#orientation','back3');await ed('facing');
  assert.equal((await state('front3')).view,'back3');assert.equal((await state('front3')).facing,-1);
  await click('[data-profile=kia]');await p.waitForSelector('.ed-empty');
  await p.setInputFiles('#ownPhotos',input(files[1]));await board();
  assert.equal(await p.locator('.ed-gallery img').count(),1);
  assert.equal((await state('front','kia')).layers.length,0);
  await p.reload();await menu();await board();await click('[data-profile=polo]');await board();
  await click('[data-slot=side]');await board();
  assert.equal(await p.locator('[data-layer]').count(),7);
  assert.equal(await snapshot(),after);
  await p.evaluate(()=>window.failWrite=true);await click('[data-add-part=side]');
  assert.equal(await p.locator('[data-layer]').count(),7);assert.equal((await state()).layers.length,7);
  await p.evaluate(()=>window.failWrite=false);
  await p.setInputFiles('#replacePhoto',{name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('bad')});
  await board();assert.equal((await state()).layers.length,7);
  await ed('expand');
  await p.setInputFiles('#replacePhoto',input(files[1]));await board();
  assert.equal(await p.getAttribute('.ed-open [data-ed=expand]','aria-label'),'Закрыть полный экран');
  await ed('expand');
  assert.equal(await p.getAttribute('[data-ed=expand]','aria-label'),'Развернуть редактор');
  console.log('PASS fullscreen controls after replacing a photo');
  assert.equal((await state()).layers.length,0);
  await p.click('.ed-settings summary');await ed('delete');await board();
  assert.equal(await state(),null);assert.equal((await state('front3')).layers.length,7);
  console.log('PASS copy fit, relabel, reverse, profile isolation, reload, failed save, invalid image, replace and delete');
  for(const width of [320,360,390,600]){
    await p.setViewportSize({width,height:760});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout '+width)
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log('PASS mobile widths, no external requests or JS errors')
 }finally{await browser.close()}
})().catch(err=>{console.error(err.message.slice(0,350),err.stack.slice(0,600));process.exit(1)});
