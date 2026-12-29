'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const main=$('main'), sheet=$('#sheet'), modal=$('aside');
const safe=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=n=>Number(n).toLocaleString('ru-RU'), money=n=>num(n)+' ₽';
const today=()=>{let d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const date=s=>s.split('-').reverse().join('.');
const paths={
 logo:'M2 18L9 6h3L5 18zM9 18l7-12h7l-2 3h-3l-3 6h6l-2 3z',
 garage:'M2 20V9l10-6 10 6v11M6 20V10h12v10M6 14h12M6 18h12',
 book:'M6 3h14v18H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM3 18q0-3 3-3h14M8 7h7M8 11h4',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
 wheel:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M12 9V2M9 11L3 9M15 11l6-2M10 15l-4 5M14 15l4 5',
 chat:'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',
 add:'M12 4v16M4 12h16',close:'M5 5l14 14M19 5L5 19',next:'M9 5l7 7-7 7',out:'M6 18L18 6M6 6h12v12',
 edit:'M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4',
 car:'M3 18V11L6 5H18L21 11V18H3ZM3 11H21M6 14H8M16 14H18M5 18V20M19 18V20',
 wrench:'M21 5a6 6 0 0 1-7 8L6 21a2 2 0 0 1-3-3l8-8a6 6 0 0 1 8-7l-4 4 2 2z'
};
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="${k==='logo'?'currentColor':'none'}" stroke="currentColor" stroke-width="${k==='logo'?0:1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
function action(k,title,note,id,price=''){
 const link=id.startsWith('https://'),tag=link?'a':'button';
 return `<${tag} class="action" ${link?'href="'+safe(id)+'"':'data-act="'+id+'"'}><span class="tile">${icon(k)}</span><span><b>${safe(title)}</b><small>${safe(note)}</small></span>${price?'<b class="sum">'+price+'</b>':icon(link?'out':'next')}</${tag}>`
}

const factory={
 polo:{make:'Volkswagen',model:'Polo Sedan',year:'2012'},
 kia:{make:'Kia',model:'Cerato IV BD',year:'2018'}
};
const paints={polo:'#858b92',kia:'#103366'};
function matchCar(car){
 const make=(car.make||'').trim().toLowerCase(),model=(car.model||'').trim().toLowerCase();
 if(/^(vw|volkswagen|фольксваген)$/.test(make)&&/^(polo|поло)( sedan| седан)?$/.test(model)&&(!car.year||+car.year===2012))return 'polo';
 if(/^(kia|киа|кия)$/.test(make)&&/^(cerato|церато|серато)( (iv|4|bd|бд|седан|sedan))*$/.test(model)&&(!car.year||+car.year===2018))return 'kia';
 return '';
}
const store=window.GarageStore;
let readFailed=false,migrationPending=false;
function upgradeGarage(stored){
 if(stored?.version===2)return stored;
 if(stored?.version!=null&&stored.version!==1)throw Error('Unknown garage version');
 const profiles={polo:{car:factory.polo,log:[]},kia:{car:factory.kia,log:[]}};
 let active='polo';
 if(stored){
  active=matchCar(stored.car)||'legacy';
  profiles[active]=stored;
 }
 return {version:2,profiles,active}
}
function commitGarage(value){
 const data=JSON.stringify(value);
 if(!store)localStorage.setItem('garage',data);
 else if(store.commit(data)!==true)throw Error('Snapshot not saved')
}
function loadGarage(){
 try{
   // Only an absent native file permits importing browser storage. A failed
   // read must never fall back to a potentially stale copy of the journal.
   const snapshot=store?store.read():'';
   if(typeof snapshot!=='string')throw Error('Cannot read snapshot');
   const raw=snapshot||localStorage.getItem('garage');
   if(raw===null)return upgradeGarage(null);
   const data=JSON.parse(raw);
   if(!data||typeof data!=='object')throw Error('Invalid garage');
   const value=upgradeGarage(data);
   if(!value.profiles?.[value.active]||!Object.entries(value.profiles).every(([id,p])=>
     ['polo','kia','legacy'].includes(id)&&p?.car&&Array.isArray(p.log)))throw Error('Invalid profiles');
   if(store&&!snapshot){
     try{commitGarage(value)}catch{migrationPending=true}
   }
   return value
 }catch{
   readFailed=true;
   return upgradeGarage(null)
 }
}
let garage=loadGarage(),db=garage.profiles[garage.active],tab=0,timer;
function persist(active,next){
 if(readFailed)return false;
 const value={version:2,active,profiles:{...garage.profiles,[active]:next}};
 try{commitGarage(value)}
 catch{message('Не удалось сохранить. Проверьте свободное место и повторите попытку.');return false}
 garage=value;db=next;return true
}
function switcher(){
 return '<div class="fleet">'+Object.entries(garage.profiles).map(([id,{car}])=>
 `<button data-profile="${id}" aria-pressed="${garage.active===id}">
 <i style="background:${paints[id]||'#888'}"></i><span>${safe(car.model||car.make||'Из архива')}<small>${safe(car.year||'Год не указан')}</small></span></button>`).join('')+'</div>'
}
function changeProfile(id){
 if(!modal.hidden||id===garage.active||!persist(id,garage.profiles[id]))return;
 query=topic='';withCar=true;clearPhoto();loadLook();navigate(tab,tab===3&&tool==='mine'?'mine':'studio')
}
const tabs=['Гараж','Журнал','Запчасти','Тюнинг','Форумы'];
const name=()=>[db.car.make,db.car.model].filter(Boolean).join(' ');
const vehicle=()=>[name(),db.car.year,db.car.engine].filter(Boolean).join(' · ');
const total=()=>money(db.log.reduce((n,r)=>n+Math.round(r.cost*100),0)/100);
const last=()=>db.log.find(r=>r.kind==='ТО');
const add=`<button class="primary" data-act="add">${icon('add')}Добавить запись</button>`;
const list=rows=>`<div class="panel list">${rows.map(r=>action('wrench',r.work,r.kind+' · '+date(r.date)+' · '+num(r.km)+' км','record-'+r.id,money(r.cost))).join('')}</div>`;
function home(){
 let c=db.car,r=last();
 return `<section class="hero"><div class="between"><div><h1>${safe(name()||'Мой автомобиль')}</h1>
 <small>${safe([c.year,c.engine].filter(Boolean).join(' · ')||'Профиль автомобиля')}</small></div>
 <button class="circle" aria-label="Изменить автомобиль" data-act="car">${icon('edit')}</button></div>
 ${modelId()?preview():'<div class="stage"><img src="garage.png" alt="Иллюстрация купе"></div>'}
 ${name()?`<div class="stats"><div><small>Пробег</small><strong>${c.km?num(c.km)+' км':'—'}</strong></div><div><small>Последнее ТО</small><strong>${r?date(r.date):'—'}</strong></div></div>`:
 `<button class="primary" data-act="car">${icon('add')}Добавить автомобиль</button>`}</section>
 ${name()?add:''}
 <div class="between"><h2>Обслуживание</h2><button class="accent" data-act="tab-1">Журнал →</button></div>
 ${db.log.length?list(db.log.slice(0,3)):`<div class="panel list">${action('wrench','Первое ТО','Дата, работы и стоимость','add')}</div>`}
 <h2>Инструменты</h2><div class="panel list">${action('search','Подбор запчастей','По названию или артикулу','tab-2')}${action('wheel','Тюнинг на своих фото','Обвесы, диски и спойлеры','ownfit')}${action('car','Расшифровка VIN','Данные автомобиля из NHTSA','car')}</div>`
}
function journal(){
 const r=last();
 return `<section class="panel ledger"><small>Расходы за всё время</small><h1>${total()}</h1>
 <p>${r?'Последнее ТО · '+date(r.date)+' · '+num(r.km)+' км · '+money(r.cost):'Пока нет записей о ТО'}</p>${add}</section>
 <h2>Все записи · ${db.log.length}</h2>${db.log.length?list(db.log):'<p>Добавьте обслуживание или ремонт. Здесь появится история расходов.</p>'}`
}
function message(text){
 const box=$('[role=status]');box.textContent=text;box.hidden=false;
 clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,3200)
}
let formTrigger=null;
function syncForm(){
 main.inert=$('nav').inert=!modal.hidden
}
function closeForm(refresh=false){
 modal.hidden=true;syncForm();
 sheet.replaceChildren();
 if(refresh)render();
 const key=formTrigger?.dataset.act;
 const trigger=formTrigger?.isConnected?formTrigger:key&&$$('[data-act]').find(b=>b.dataset.act===key);
 (trigger||$('nav .active'))?.focus({preventScroll:true});
 formTrigger=null
}
sheet.addEventListener('keydown',e=>{
 if(e.key!=='Tab')return;
 const controls=$$('#sheet :is(button,input,select,textarea):enabled');
 const first=controls[0],last=controls[controls.length-1];
 if(e.target===(e.shiftKey?first:last)){
   e.preventDefault();(e.shiftKey?last:first).focus()
 }
});
function openForm(title,fields,submit){
 formTrigger=document.activeElement;
 sheet.setAttribute('role','dialog');
 sheet.setAttribute('aria-modal','true');
 sheet.setAttribute('aria-label',title);
 sheet.innerHTML=`<div class="between"><h1>${title}</h1><button class="circle" data-act="close" aria-label="Закрыть">${icon('close')}</button></div><form>${fields}<button class="primary">Сохранить</button></form>`;
 modal.hidden=false;syncForm();sheet.scrollTop=0;
 $('#sheet [data-act=close]').focus({preventScroll:true});
 $('form').onsubmit=e=>{e.preventDefault();submit(Object.fromEntries(new FormData(e.target)))}
}
function save(next){
 if(!persist(garage.active,next))return;closeForm(true);message('Сохранено')
}
const field=(key,title,val='',attrs='')=>`<label>${title}<input name="${key}" value="${safe(val)}" ${attrs}></label>`;
const kmAttrs='type="number" min="0" max="9999999" step="1" inputmode="numeric"';
function profile(){
 const c=db.car;
 openForm('Автомобиль',`
 ${field('vin','VIN · необязательно',c.vin,'autocapitalize="characters" maxlength="17" autocorrect="off" placeholder="17 символов"')}
 <button type="button" class="secondary" data-act="decode">Проверить VIN</button>
 <p id="result">При проверке VIN отправится в NHTSA (США). Данные могут быть неполными. Можно заполнить всё вручную.</p>
 ${field('make','Марка',c.make,'required maxlength="45" placeholder="Toyota"')}
 ${field('model','Модель',c.model,'required maxlength="60" placeholder="Camry"')}
 <div class="row">${field('year','Год',c.year,'type="number" min="1886" max="'+(new Date().getFullYear()+2)+'" inputmode="numeric"')}
 ${field('km','Пробег, км',c.km,kmAttrs)}</div>
 ${field('engine','Двигатель',c.engine,'maxlength="55" placeholder="2.5 л, бензин"')}
 <p>Изменения затронут только выбранную карточку. Журнал сохранится. Фотопримерка и 3D доступны для Polo Sedan 2012 и Cerato IV BD 2018.</p>`,
 data=>{
 for(let k in data)data[k]=data[k].trim();
 data.vin=data.vin.toUpperCase();
 if(data.vin&&!valid(data.vin))return message('В VIN нужно 17 цифр или латинских букв без I, O и Q');
 if(!data.make||!data.model)return message('Заполните марку и модель');
 if(db.log.some(r=>+r.km>+data.km))return message('Пробег меньше значения в журнале');
 if(matchCar(data)!==matchCar(c)||(c.vin&&data.vin&&data.vin!==c.vin)){
   const next={...db,car:data};delete next.look;
   if(!persist(garage.active,next))return;
   clearPhoto();loadLook();tool='studio';shot='front';section='body';closeForm(true);message('Сохранено');return
 }
 save({...db,car:data})
 })
}
const valid=vin=>/^[A-HJ-NPR-Z0-9]{17}$/.test(vin);
async function decode(){
 const form=$('form'),fields=form.elements,vin=fields.vin.value.trim().toUpperCase(),result=$('#result');
 if(!valid(vin)){result.textContent='Укажите 17 цифр или латинских букв без I, O и Q';return}
 result.textContent='Запрашиваем информацию…';
 const btn=$('[data-act=decode]');btn.disabled=true;
 try{
 const res=await fetch('/vin/'+vin,{cache:'no-store'});
 if(!res.ok)throw Error();
 const v=(await res.json()).Results[0];
 if(fields.vin.value.trim().toUpperCase()!==vin){result.textContent='VIN изменён. Повторите проверку.';return}
 if(!v.Make&&!v.Model){result.textContent='Машина не найдена. Введите данные вручную.';return}
 const liter=Number(v.DisplacementL);
 const found={make:v.Make,model:v.Model,year:v.ModelYear,engine:[liter?liter.toFixed(1)+' л':'',v.FuelTypePrimary].filter(Boolean).join(', ')};
 result.textContent=[...Object.values(found),v.BodyClass,v.PlantCountry,v.DriveType].filter(Boolean).join(' · ')+
 (v.ErrorCode!=='0'?' · Есть предупреждения NHTSA. Проверьте VIN и характеристики.':' · Проверьте характеристики перед сохранением.');
 for(const [k,val] of Object.entries(found)){
   fields[k].value=String(val||'').slice(0,55)
 }
 if(Object.values(found).some(v=>!v))result.textContent+=' Недостающие поля очищены. Заполните их вручную.';
 }catch{result.textContent='NHTSA недоступна. Проверьте интернет или заполните поля вручную.'}
 finally{btn.disabled=false}
}
function record(id){
 const r=db.log.find(row=>row.id===id)||{};
 openForm(id?'Запись':'Новая запись',`
 <label>Категория<select name="kind">${['ТО','Ремонт','Тюнинг','Другое'].map(k=>`<option ${r.kind===k?'selected':''}>${k}</option>`).join('')}</select></label>
 ${field('date','Дата',r.date||today(),'type="date" required min="1886-01-01" max="'+today()+'"')}
 <label>Что сделали<textarea required rows="3" maxlength="600" name="work" placeholder="Замена масла и фильтров">${safe(r.work)}</textarea></label>
 ${field('km','Пробег, км',r.km??db.car.km,kmAttrs+' required')}
 ${field('cost','Стоимость, ₽',r.cost,'inputmode="decimal" required placeholder="0,00" maxlength="12"')}`,
 data=>{
 data.work=data.work.trim();data.cost=data.cost.replace(',','.');
 if(!data.work)return message('Опишите работы');
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(data.cost))return message('Укажите сумму, например 2500,50');
 data.id=id||String(Date.now());
 const log=[data,...db.log.filter(row=>row.id!==id)].sort((a,b)=>b.date.localeCompare(a.date)||+b.km-+a.km||+b.id-+a.id);
 save({...db,car:{...db.car,km:String(Math.max(+db.car.km||0,+data.km))},log})
 });
 if(id){
 let del=document.createElement('button');del.className='danger';del.textContent='Удалить запись';sheet.append(del);
 del.onclick=()=>{del.textContent='Подтвердить удаление';del.onclick=()=>save({...db,log:db.log.filter(row=>row.id!==id)})}
 }
}
let query='',withCar=true,topic='';
function parts(){
 return `<img class="parts-art" src="parts.png" alt="">
 <label>Название или артикул<input id="query" maxlength="100" placeholder="Например, масляный фильтр" value="${safe(query)}"></label>
 <div class="chips">${['Фильтр','Колодки','Свечи','Диски'].map(t=>`<button data-part="${t}">${t}</button>`).join('')}</div>
 ${name()?`<label class="row"><input type="checkbox" id="attach" style="flex:none;width:20px;margin:0;accent-color:var(--acid)" ${withCar?'checked':''}>Добавлять ${safe(vehicle())} к запросу</label>`:'<button class="accent" data-act="car">Указать автомобиль →</button>'}
 <h2>Где искать</h2><section class="panel list" id="stores"></section><p>Откроется поиск в магазине. До покупки сверьте артикул, двигатель и совместимость с продавцом.</p>`
}
function stores(){
 const term=query.trim()||'Автозапчасти';
 const q=encodeURIComponent([term,withCar?vehicle().replaceAll(' · ',' '):''].filter(Boolean).join(' '));
 $('#stores').innerHTML=[['Яндекс Маркет','https://market.yandex.ru/search?text='],['Ozon','https://www.ozon.ru/search/?text='],['Авито','https://www.avito.ru/rossiya/zapchasti_i_aksessuary?q=']].map(([title,url])=>action('search',title,term,url+q)).join('')
}
const yandex=text=>'https://yandex.ru/search/?text='+encodeURIComponent(text);
function forums(){
 return `<label>Тема обсуждения<input id="topic" maxlength="100" value="${safe(topic)}" placeholder="Например, расход масла"></label>
 <p>${safe(name()?'Ищем обсуждения про '+name():'Добавьте марку и модель в гараже для точного поиска.')}</p>
 <div class="panel list" id="communities"></div><h2>Сообщества</h2>
 <div class="panel list">${action('chat','Форумы Дром','Перейти на сайт','https://forums.drom.ru/')}${action('book','DRIVE2','Бортжурналы владельцев','https://www.drive2.ru/')}</div>`
}
function communities(){
 const q=[name(),topic.trim()||'опыт владельцев'].join(' ');
 $('#communities').innerHTML=['forums.drom.ru','drive2.ru'].map(site=>action('search','Искать на '+site,'Через Яндекс',yandex('site:'+site+' '+q))).join('')
}

let photo='',design=0,color=0,selected=0,paint,scene=null,expanded=false,photoRequest=0;
const stockMods={kit:'stock',spoiler:false,trim:'stock'};
let mods={...stockMods},section='body';
const inCabin=()=>section==='cabin'&&(expanded||tab===3);
const modelId=()=>matchCar(db.car);
function loadLook(){
 homeMode=null;
 const look=db.look||{};
 mods={kit:kits.some(([id])=>id===look.kit)?look.kit:'stock',spoiler:!!look.spoiler,trim:trims.some(([id])=>id===look.trim)?look.trim:'stock'};
 paint=look.paint||paints[modelId()]||paints.polo;
 design=look.design??0;color=look.color??0
}
function clearPhoto(){
 photoRequest++;
 if(photo)URL.revokeObjectURL(photo);
 photo='';wheels=defaults();selected=0
}
let homeMode=null,tool='studio',shot='front';
function preview(){
 if(tab===0){
  const model=modelId(),live=homeMode??(design!==0||color!==0||paint!==paints[model]);
  const portrait=mods.kit!=='stock'||mods.spoiler?crop(mods.spoiler?'rear':'front'):
    `<img src="${model}.png" alt="${safe(name())}">`;
  return `<div class="preview showcase">
    ${live?`<div class="viewport" data-model="${model}"></div>`:
     `<button class="portrait" data-act="live" data-model="${model}" aria-label="Вращать в 3D">${portrait}</button>`}
    <div class="between"><div class="modes">
     <button data-act="still" aria-pressed="${!live}">Студия</button>
     <button data-act="live" aria-pressed="${live}">3D</button>
    </div><button class="try-photo" data-act="photofit">Фотопримерка ${icon('next')}</button></div>
    <div class="between tray"><small class="gesture">${live?'Вращайте пальцем':kitTitle()+(mods.spoiler?' · Лип-спойлер':'')}</small>
    <button class="expand" data-act="expand">Развернуть 3D ${icon('out')}</button></div>
  </div>`
 }
 return `<div class="preview">
 <div class="viewport" data-model="${modelId()}"></div>
 <div class="between"><small class="gesture">Вращайте пальцем</small>
 <button class="expand" data-act="expand">3D · Развернуть ${icon('out')}</button></div></div>`
}
function startScene(){
 const el=$('.viewport');
 if(!el)return;
 el.addEventListener('studiounavailable',()=>{
   if(!el.isConnected)return;
   $('.gesture').textContent='Для 3D обновите WebView';
   $$('.expand,.camera,.finish,.immersive [data-act=reset]').forEach(e=>e.hidden=true)
 },{once:true});
 el.dataset.cabin=String(inCabin());
 scene=window.Studio.mount(el,{model:modelId(),paint,design,color,...mods,cabin:inCabin()});
}
function stopScene(){
 scene?.dispose();scene=null
}
const trims=[['stock','Графит','#484d51'],['sport','Спорт','#b51e2d'],['tan','Коньяк','#b66a36'],['ivory','Слоновая кость','#e9d8bd']];
const kits=[['stock','Заводской'],['gt','GT'],['rs','RS']];
const kitTitle=()=>mods.kit==='stock'?'Заводской вид':'Обвес '+mods.kit.toUpperCase();
const bodyControls=()=>`<small>Обвес</small><div class="kitrow">${kits.map(([key,label])=>
  `<button data-kit="${key}" aria-pressed="${mods.kit===key}">${label}</button>`).join('')}</div>
 <button class="lip" data-act="lip" role="switch" aria-checked="${mods.spoiler}">Лип-спойлер на багажник<i></i></button>`;
const cabinControls=()=>`<small>Обивка салона</small><div class="trims">
 ${trims.map(([key,label,hex])=>`<button data-trim="${key}" style="--leather:${hex}" aria-pressed="${mods.trim===key}"><i></i>${label}</button>`).join('')}
 </div>`;
function finishes(){
 const palette=[[paints.polo,'Серый металлик'],[paints.kia,'Тёмно-синий'],['#e3e3de','Белый'],['#181b21','Чёрный'],['#a11922','Красный'],['#266453','Зелёный']];
 return `<div class="finish">
 <div class="sections">${[['body','Кузов'],['rims','Диски'],['cabin','Салон']].map(([key,title])=>
  `<button data-section="${key}" aria-pressed="${section===key}">${title}</button>`).join('')}</div>
 <div data-panel="body" ${section==='body'?'':'hidden'}>
 ${bodyControls()}
 <small>Цвет кузова</small><div class="paints">${palette.map(([hex,title])=>`<button data-paint="${hex}" aria-label="${title}" aria-pressed="${paint===hex}" style="--paint:${hex}"></button>`).join('')}</div>
 <small>GT и RS — эскизы обвесов. Перед покупкой проверьте совместимость.</small></div>
 <div data-panel="rims" ${section==='rims'?'':'hidden'}><small>Дизайн дисков</small>${chips(['Штатные','Турбина','Сетка'],'design',design)}
 <small>Отделка</small>${chips(colors,'color',color)}</div>
 <div data-panel="cabin" ${section==='cabin'?'':'hidden'}>${cabinControls()}<small>Салон показан без кузова, чтобы можно было рассмотреть отделку со всех сторон.</small></div>
 </div>`
}
function chooseSection(next){
 section=next;
 const cabin=inCabin();
 const viewport=$('.viewport');
 if(!viewport)return;
 viewport.dataset.cabin=String(cabin);
 scene?.update({cabin});
 $$('[data-panel]').forEach(p=>p.hidden=p.dataset.panel!==section);
 $$('[data-section]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.section===section)));
 const titles=cabin?['¾','Панель','Сбоку','Сверху']:['¾','Спереди','Сбоку','Сзади'];
 $$('[data-view]').forEach((b,i)=>b.textContent=titles[i]);
 if(viewport.getBoundingClientRect().top<0)viewport.scrollIntoView({block:'start'});
}
function changeLook(next){
 const look={paint,color,design,...mods,...next};
 if(!persist(garage.active,{...db,look}))return;
 homeMode=null;
 loadLook();scene?.update(look);
 for(const key of ['kit','trim'])$$('[data-'+key+']').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset[key]===mods[key])));
 $('[data-act=lip]')?.setAttribute('aria-checked',String(mods.spoiler));
 $$('[data-paint]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.paint===paint)));
 for(const key of ['design','color'])$$('[data-'+key+']').forEach(b=>b.classList.toggle('on',+b.dataset[key]===look[key]));
 $$('.rim').forEach((el,i)=>el.innerHTML=rim(i))
}
function fullView(){
 return `<div class="between"><div><small>${safe(db.car.year)}</small><strong>${safe(name())}</strong></div>
 <button class="circle" aria-label="Закрыть 3D" data-act="collapse">${icon('close')}</button></div>
 <div class="viewport" data-model="${modelId()}"></div>
 <div class="between"><small class="gesture">Вращайте и приближайте</small><button class="accent" data-act="reset">Сбросить</button></div>
 <div class="camera"><button aria-label="Отдалить" data-zoom="0.833333">−</button>
 <button data-view="hero">¾</button><button data-view="front">${inCabin()?'Панель':'Спереди'}</button><button data-view="side">Сбоку</button><button data-view="back">${inCabin()?'Сверху':'Сзади'}</button>
 <button aria-label="Приблизить" data-zoom="1.2">+</button></div>${finishes()}`
}
function toggleFull(){
 if(tab===0)section='body';
 expanded=!expanded;render();window.scrollTo(0,0)
}

const defaults=()=>[21.67,78.95].map(x=>({x,y:66.65,w:12.6}));
let wheels=defaults();
const styles=['Пять спиц','Турбина','Сетка'],colors=['Серебро','Графит','Бронза'];
function rim(i){
 const [light,mid,dark]=[
  ['#fbffff','#9fa5a9','#3a3f46'],
  ['#aab0b5','#4a5057','#141519'],
  ['#fbda9f','#ba8758','#4b2e1f']
 ][color];
 const n=[5,14,9][design],d=[
  'M-8 0L-13 -44Q-7 -47 11 -44L6 -34L4 -11L9 0Z',
  'M-5 0L-19 -42L-10 -45Q-12 -30 4 0Z',
  'M-4 0L-15 -44L-9 -45L0 -16L9 -45L15 -44L4 0Z'
 ][design];
 const repeat=(count,shape)=>Array.from({length:count},(_,j)=>`<g transform="rotate(${j*360/count})">${shape}</g>`).join('');
 const metal=`url(#metal${i})`,lip=`url(#lip${i})`;
 return `<svg viewBox="-50 -50 100 100" aria-hidden="true">
 <defs>
 <linearGradient id="metal${i}" x2="1" y2="0.05">
 <stop stop-color="${dark}"/><stop offset=".18" stop-color="${light}"/><stop offset=".33" stop-color="${mid}"/>
 <stop offset=".72" stop-color="${mid}"/><stop offset=".84" stop-color="${dark}"/><stop offset="1" stop-color="${light}"/>
 </linearGradient>
 <linearGradient id="lip${i}" x2=".28" y2="1">
 <stop stop-color="${light}"/><stop offset=".25" stop-color="${dark}"/><stop offset=".56" stop-color="${mid}"/>
 <stop offset=".9" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
 <linearGradient id="rotor${i}" x2="1" y2=".6"><stop stop-color="#161615"/><stop offset=".45" stop-color="#96948b"/><stop offset=".6" stop-color="#44433e"/><stop offset="1" stop-color="#1b1b1a"/></linearGradient>
 <linearGradient id="shade${i}" x2=".03" y2="1"><stop stop-color="#000" stop-opacity=".54"/><stop offset=".56" stop-color="#000" stop-opacity="0"/></linearGradient>
 </defs>
 <circle r="50" fill="#060708"/><circle r="42" stroke="#26282a" stroke-width="3"/>
 <circle r="36" fill="url(#rotor${i})"/><circle r="22" fill="#191a1b" stroke="#111"/>
 ${repeat(24,'<circle cy="-33" r="1.25" fill="#18181a"/><circle cx="2" cy="-28" r="1" fill="#151618"/>')}
 <g transform="scale(${i?-1:1} 1)"><path d="M29 -19L36 -15Q43 1 36 17L28 21L23 14L24 -14Z" fill="#a2c726" stroke="#62790e" stroke-width="2"/><path d="M28 -13V12" stroke="#ecffab" stroke-width="2"/></g>
 ${repeat(n,`<path d="${d}" fill="${metal}" stroke="#0a0a0b" stroke-width=".8"/>`)}
 <circle r="46.5" stroke="${lip}" stroke-width="4" fill="none"/><circle r="49" stroke="${mid}" fill="none"/>
 <circle r="13" fill="${lip}"/><circle r="6" fill="#191c20" stroke="${light}"/>
 ${repeat(5,'<circle cy="-9" r="2.35" fill="#181819"/><circle cy="-9" r="1.3" fill="'+mid+'"/>')}
 <circle r="50" fill="url(#shade${i})"/></svg>`
}
const chips=(arr,key,pick)=>`<div class="chips">${arr.map((t,i)=>`<button class="${pick===i?'on':''}" data-${key}="${i}">${t}</button>`).join('')}</div>`;
const shots=[['front','Спереди'],['side','Сбоку'],['rear','Сзади'],['cabin','Салон']];
function crop(view){
 // Each local image contains four equal photographs. Never stretch a single view.
 const cabin=view==='cabin';
 const trim=trims.findIndex(([id])=>id===mods.trim);
 const index=cabin?trim:view==='rear'?2+Number(mods.spoiler):view==='side'?1:0;
 const src=modelId()+'-'+(cabin?'cabin':mods.kit)+'.png';
 const alt=cabin?'Салон · '+trims[trim][1]:kitTitle()+' · '+shots.find(([key])=>key===view)[1];
 return `<span class="cut" data-frame="${index}"><img src="${src}" draggable="false" alt="${safe(name()+' · '+alt)}"></span>`
}
function catalog(){
 return `<section class="catalog panel">
  <div class="between"><strong>Фотопримерка</strong><button class="accent" data-act="reset">Сбросить</button></div>
  <div class="gallery">
   <div class="between gallery-title"><strong>${safe(name())}</strong>
    <button class="circle" data-act="detail" aria-pressed="false" aria-label="Увеличить вдвое">2×</button>
    <button class="circle" data-act="unzoom" aria-label="Закрыть фото">${icon('close')}</button></div>
   <button class="hero-shot" data-act="zoom" aria-label="Увеличить фото">${crop(shot)}<i>${icon('out')}</i></button>
   <div class="shots">${shots.map(([key,title])=>`<button data-shot="${key}" aria-pressed="${shot===key}">${title}</button>`).join('')}</div>
  </div>
  <div class="photo-controls"><div class="body-fit" ${shot==='cabin'?'hidden':''}>${bodyControls()}</div>
  <div class="cabin-fit" ${shot!=='cabin'?'hidden':''}>${cabinControls()}</div></div>
  <small>Листайте ракурсы или нажмите на фото, чтобы увеличить. GT и RS показаны для примера. Спойлер виден сзади. Цвет кузова и диски меняются в 3D.</small>
 </section>`
}
function showShot(next){
 const box=$('.catalog');
 if(!box)return;
 shot=next;
 box.querySelector('.cut').outerHTML=crop(shot);
 box.querySelector('.body-fit').hidden=shot==='cabin';
 box.querySelector('.cabin-fit').hidden=shot!=='cabin';
 for(const b of $$('[data-shot]'))b.setAttribute('aria-pressed',String(b.dataset.shot===shot))
}
function detail(active){
 $('.gallery').classList.toggle('detail',active);
 $('[data-act=detail]').setAttribute('aria-pressed',String(active));
 $('.hero-shot').setAttribute('aria-label',active?'Вернуть исходный масштаб':'Свернуть фото');
 $('.cut').style.transform=''
}
function lightbox(open){
 const gallery=$('.gallery');
 if(!gallery)return;
 detail(false);
 gallery.classList.toggle('lightbox',open);
 if(open){
   gallery.setAttribute('role','dialog');
   gallery.setAttribute('aria-modal','true');
   gallery.setAttribute('aria-label','Просмотр фото')
 }else{
   for(const name of ['role','aria-modal','aria-label'])gallery.removeAttribute(name)
 }
 for(const sibling of $$('main > :not(.catalog), .catalog > :not(.gallery), nav'))sibling.inert=open;
 document.body.classList.toggle('view-photo',open);
 const hero=$('.hero-shot');
 hero.setAttribute('aria-label',open?'Свернуть фото':'Увеличить фото');
 (open?$('[data-act=unzoom]'):hero).focus({preventScroll:true})
}
function enableSwipe(){
 const hero=$('.hero-shot');
 let start=null,skip=false;
 hero.onpointerdown=e=>{
   skip=false;
   if(!e.isPrimary)return;
   const cut=hero.querySelector('.cut');
   start={x:e.clientX,y:e.clientY,cut};
   if($('.detail')){
     const box=hero.getBoundingClientRect(),photo=cut.getBoundingClientRect();
     start.pan={left:photo.left-box.left,top:photo.top-box.top,
       minX:box.width-photo.width,minY:box.height-photo.height}
   }
   hero.setPointerCapture(e.pointerId)
 };
 hero.onpointermove=e=>{
   if(!e.isPrimary||!start?.pan)return;
   const {x,y,pan,cut}=start;
   const bound=(v,min)=>Math.min(0,Math.max(min,v));
   const dx=bound(pan.left+e.clientX-x,pan.minX),dy=bound(pan.top+e.clientY-y,pan.minY);
   cut.style.transform='translate('+dx+'px,'+dy+'px)';
   if(Math.hypot(e.clientX-x,e.clientY-y)>5)skip=true
 };
 hero.onpointercancel=()=>{start=null};
 hero.onpointerup=e=>{
   if(!start||!e.isPrimary)return;
   if(start.pan){start=null;return}
   const dx=e.clientX-start.x,dy=e.clientY-start.y;
   start=null;
   if(Math.abs(dx)<34||Math.abs(dx)<Math.abs(dy))return;
   const index=shots.findIndex(([key])=>key===shot);
   showShot(shots[(index+(dx<0?1:-1)+shots.length)%shots.length][0]);
   skip=true
 };
 hero.onclick=e=>{if(skip&&e.detail)e.stopPropagation();skip=false}
}
function studioMode(){
 if(!modelId()&&tool!=='wheels')return 'mine';
 return tool
}
function wheelFit(){
 return `<section class="panel studio"><div class="between"><strong>Примерка дисков</strong><button class="accent" data-act="reset">Сбросить</button></div>
 <div class="stage ${photo?'photo':''}"><img src="${photo||'garage.png'}" alt="Вид сбоку">
 ${wheels.map((w,i)=>`<div class="rim" style="left:${w.x}%;top:${w.y}%;width:${w.w}%">${rim(i)}</div>`).join('')}</div>
 ${chips(styles,'design',design)}${chips(colors,'color',color)}
 <input id="photo" type="file" accept="image/*" hidden><button class="secondary" data-act="photo">${photo?'Заменить фото':'Примерить диски на фото'}</button>
 <p>Возьмите фото сбоку. Перетащите диски на колёса. Фото остаётся на устройстве до закрытия приложения.</p>
 ${chips(['Левое колесо','Правое колесо'],'wheel',selected)}
 <label>Размер диска<input type="range" min="3" max="40" step="0.1" value="${wheels[selected].w}" id="size"></label>
 <button class="accent" data-act="equal">Выровнять размеры</button></section>`
}
function tuning(){
 const tools=[['mine','Мои фото'],['studio','Студия'],['live','3D']];
 const mode=studioMode();
 const row=modelId()?`<div class="sections tune-tabs">${tools.map(([key,label])=>
   `<button data-tool="${key}" aria-pressed="${(mode==='wheels'?'mine':mode)===key}">${label}</button>`).join('')}</div>`:'';
 const panel=mode==='mine'?'<section id="editor"></section>':mode==='studio'?catalog():mode==='wheels'?'<button class="accent quick-return" data-tool="mine">← Мои фото</button>'+wheelFit():
 `<section class="panel studio"><div class="between"><strong>3D-тюнинг</strong><button class="accent" data-act="reset">Сбросить</button></div>
 ${preview()}${finishes()}</section>`;
 return `${row}${panel}
 <h2>Варианты тюнинга</h2><p>Примерка показывает внешний вид. Совместимость и необходимость регистрации изменений уточните в профильном сервисе.</p>
 ${[['Диски и шины','Сверьте допустимый размер по руководству, разболтовку PCD, центральное отверстие DIA, вылет ET и нагрузку. Проверьте зазор до суппорта.'],['Подвеска','Подбирайте пружины и амортизаторы комплектом под нагрузку на оси. Проверьте ход подвески и углы установки колёс.'],['Внешний вид','Начните с плёнки или накладок под ваш кузов и год. Убедитесь, что они не закрывают свет, номер и датчики.'],['Салон и звук','Уточните тип штатного усилителя, разъёмы и размеры динамиков. Не перекрывайте зоны раскрытия подушек безопасности.']].map(([title,desc])=>`<details><summary>${title}</summary><p>${desc}</p><a class="accent" href="${safe(yandex('site:drive2.ru '+vehicle()+' тюнинг '+title))}">Опыт владельцев ↗</a></details>`).join('')}`
}
function fit(){
 $('#photo').onchange=e=>{
 const file=e.target.files[0];if(!file)return;
 if(file.size>25000000||!/^image\/(jpeg|png|webp)$/i.test(file.type))return message('Выберите JPG, PNG или WebP до 25 МБ');
 const request=++photoRequest,image=new Image(),url=URL.createObjectURL(file);
 image.onload=()=>{if(request!==photoRequest){URL.revokeObjectURL(url);return}if(photo)URL.revokeObjectURL(photo);photo=url;wheels=defaults();render()};
 image.onerror=()=>{URL.revokeObjectURL(url);message('Не удалось открыть фото')};image.src=url
 };
 if(!$('#size'))return;
 const rims=$$('.rim');
 rims.forEach((el,i)=>{
 el.onpointerdown=e=>{
 e.preventDefault();el.setPointerCapture(e.pointerId);selected=i;
 $('#size').value=wheels[i].w;
 $$('[data-wheel]').forEach((b,j)=>b.classList.toggle('on',j===i));
 el.classList.add('selected');
 };
 el.onpointermove=e=>{
 if(!el.hasPointerCapture(e.pointerId))return;
 const r=$('.stage').getBoundingClientRect(),w=wheels[i];
 const pct=n=>Math.min(100,Math.max(0,n*100));
 w.x=pct((e.clientX-r.left)/r.width);w.y=pct((e.clientY-r.top)/r.height);
 el.style.left=w.x+'%';el.style.top=w.y+'%'
 };
 el.onlostpointercapture=()=>el.classList.remove('selected')
 });
 $('#size').oninput=e=>{wheels[selected].w=+e.target.value;rims[selected].style.width=e.target.value+'%'}
}
function render(){
 Fitting.unmount();
 stopScene();
 document.body.classList.remove('view-photo');
 syncForm();
 main.classList.toggle('immersive',expanded);$('nav').hidden=expanded;
 if(expanded){main.innerHTML=fullView();startScene();return}
 main.innerHTML=`<header>${tab?'<h1>'+tabs[tab]+'</h1>':'<div class="brand">'+icon('logo')+'Бортовой</div>'}<button class="circle" aria-label="Профиль машины" data-act="car">${icon('car')}</button></header>`+switcher()+[home,journal,parts,tuning,forums][tab]();
 $('nav').innerHTML=['garage','book','search','wheel','chat'].map((k,i)=>`<button data-act="tab-${i}" class="${i===tab?'active':''}">${icon(k)}${tabs[i]}</button>`).join('');
 if(tab===2){
 stores();$('#query').oninput=e=>{query=e.target.value;stores()};
 if($('#attach'))$('#attach').onchange=e=>{withCar=e.target.checked;stores()}
 }
 const fleet=$('.fleet'),selectedProfile=$('.fleet [aria-pressed=true]');
 fleet.scrollLeft=selectedProfile.offsetLeft-fleet.offsetLeft-(fleet.clientWidth-selectedProfile.clientWidth)/2;
 startScene();
 if($('#editor'))Fitting.mount($('#editor'),garage.active,message,modelId());
 if(tab===3&&$('#photo'))fit();
 if($('.hero-shot'))enableSwipe();
 if(tab===4){communities();$('#topic').oninput=e=>{topic=e.target.value;communities()}}
}
function navigate(i,mode='mine'){tab=i;section='body';tool=mode;shot='front';render();window.scrollTo(0,0)}
function goBack(){
 if($('.lightbox')){lightbox(false);return true}
 if(!modal.hidden){closeForm();return true}
 if(Fitting.back())return true;
 if(expanded){toggleFull();return true}
 if(tab){navigate(0);return true}
 return false
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(!button||(!modal.hidden&&!sheet.contains(button)))return;
 const {act='',part,design:d,color:c,wheel:w}=button.dataset;
 const opts=button.dataset;
 if(opts.profile)changeProfile(opts.profile);
 if(act==='photofit')navigate(3,'studio');
 if(act==='ownfit')navigate(3,'mine');
 if(opts.tool){tool=opts.tool;section=shot==='cabin'?'cabin':'body';render()}
 if(opts.shot)showShot(opts.shot);
 if(act==='detail')detail(!$('.detail'));
 if(act==='unzoom')lightbox(false);
 if(act==='zoom')$('.detail')?detail(false):lightbox(!$('.lightbox'));
 if(act==='live'||act==='still'){homeMode=act==='live';render()}
 if(act==='expand'||act==='collapse')toggleFull();
 if(opts.view)scene?.view(opts.view);
 if(opts.zoom)scene?.zoom(+opts.zoom);
 if(opts.paint)changeLook({paint:opts.paint});
 if(opts.section)chooseSection(opts.section);
 if(opts.kit){changeLook({kit:opts.kit});scene?.view('hero');showShot(shot)}
 if(opts.trim){changeLook({trim:opts.trim});showShot('cabin')}
 if(act==='lip'){changeLook({spoiler:!mods.spoiler});scene?.view('rear');showShot('rear')}
 if(act.startsWith('tab-'))navigate(+act.slice(4));
 if(act==='car')profile();
 if(act==='close')closeForm();
 if(act==='add')record();
 if(act.startsWith('record-'))record(act.slice(7));
 if(act==='decode')decode();
 if(part){query=part;$('#query').value=part;stores()}
 if(act==='photo')$('#photo').click();
 if(act==='reset'){
   photoRequest++;
   if(!expanded&&tab===3&&studioMode()==='wheels'){
     changeLook({design:0,color:0});clearPhoto();render()
   }else if($('.catalog')){
     changeLook(stockMods);showShot(shot)
   }else{
     changeLook({design:0,color:0,paint:paints[modelId()]||paints.polo,...stockMods});scene?.reset()
   }
 }
 if(act==='equal'){wheels[1-selected].w=wheels[selected].w;render()}
 if(w!==undefined){selected=+w;render()}
 if(d!==undefined||c!==undefined)changeLook({design:+(d??design),color:+(c??color)})
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(!modal.hidden||$('.lightbox')))goBack()});
window.addEventListener('resize',()=>{if($('.detail'))$('.cut').style.transform=''});
if(readFailed){
 $('nav').hidden=true;
 main.innerHTML='<section class="panel"><h1>Не удалось открыть гараж</h1><p>Данные не изменены. Повторите попытку. Не удаляйте приложение и не очищайте его хранилище.</p><button class="primary">Повторить</button></section>';
 $('main button').onclick=()=>location.reload()
}else{
 loadLook();render();
 if(migrationPending)message('Не удалось перенести журнал. Исходные данные сохранены. Проверьте свободное место.')
}
