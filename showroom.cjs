// Bundle the Android models and renderer as a portable, offline 3D viewer.
const fs=require('node:fs'),path=require('node:path');
const read=(file,encoding='utf8')=>fs.readFileSync(path.join(__dirname,'app/src/main/assets',file),encoding);
const target=process.argv[2]||'Garage-3D.html';
const inline=s=>s.replace(/<\/script/gi,'<\\/script');
const viewer=read('viewer.js').replace(/'(polo|kia)\.jpg'/g,(_,name)=>"'data:image/jpeg;base64,"+read(name+'.jpg','base64')+"'");
const sheets={};
for(const model of ['polo','kia'])for(const kind of ['stock','gt','rs','cabin']){
  const key=model+'-'+kind;
  sheets[key]='data:image/png;base64,'+read(key+'.png','base64');
}
const page=`<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Бортовой · Polo Sedan и Cerato IV BD</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;color:#f8f9fa;background:#0e1114;--accent:#cafa60;font:15px/1.35 Arial,sans-serif}
main{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column}
header,.tools,footer,.brand,.models,.control,.angles,.zooms,.paint{display:flex;align-items:center;gap:8px}
header,.tools,footer{width:min(100%,1280px);padding:17px 4%;margin:0 auto;justify-content:space-between}
header{padding-top:20px;padding-bottom:20px}
.brand{font-weight:bold;font-size:23px;letter-spacing:-.7px}.brand svg{width:37px;fill:var(--accent)}
.brand span{letter-spacing:1px;font-size:11px;color:#c5cdd1;border-left:1px solid #44494d;padding:4px 0 4px 15px;margin-left:10px}
.models{gap:10px}
button{cursor:pointer;border:none;background:#23282d;color:#e3e7ea;padding:11px 16px;border-radius:26px;font:inherit;font-weight:600;white-space:nowrap;min-height:40px}
button:hover{background:#333a42}button:active{transform:scale(.97)}
button[aria-pressed=true]{color:#111610;background:var(--accent)}
.models button{display:flex;align-items:center;gap:12px}
.models small{font-size:13px;font-weight:400;opacity:.73}
.stage{position:relative;flex:1;background:#11181c;min-height:340px;overflow:hidden}
#viewport{position:absolute;inset:0}
.zooms{position:absolute;top:50%;right:3.5%;transform:translateY(-50%);flex-direction:column}
.zooms button{background:#101418af;box-shadow:0 0 0 1px #ffffff20;width:44px;height:44px;padding:0;font:24px/1 Arial}
.zooms button:hover{background:#101418}
.angles button{min-width:52px;font-weight:400;font-size:14px}
#frame{position:absolute;inset:0;background:#141719;display:grid;place-items:center;container-type:size}
#picture{position:relative;overflow:hidden;aspect-ratio:16/9;width:min(100%,177.777cqh);touch-action:pan-y}
#cover{position:absolute;width:202%;height:202%;user-select:none;pointer-events:none}
#types{display:flex;gap:7px;flex-wrap:wrap}
#types button{font-size:14px}
.studio .zooms,.studio .angles [data-view=hero],.studio [data-tab=rims]{display:none}
.stage{min-height:320px}
.interiors .angles [data-view=front],.interiors .angles [data-view=side],.interiors .angles [data-view=back]{display:none}
.control{flex-wrap:wrap}
.tools{flex-wrap:wrap}
.help{font-size:13px}
footer{flex-wrap:wrap;justify-content:space-evenly}
#studio{border:1px solid #485157}
.angles .selected{color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.tools{gap:16px;border-bottom:1px solid #ffffff17}
.help,footer{color:#a7b3b8;font-size:14px}
footer{color:#eef2f4;gap:20px;padding-top:21px;padding-bottom:28px}
.control,.paint{gap:8px}.paint{gap:13px}
.group>span{display:block;color:#a7b3b8;margin-bottom:11px;font-size:13px}
.paint button{height:36px;width:36px;min-height:0;padding:0;border-radius:50%;background:linear-gradient(155deg,#fffc,transparent 50%,#0009),var(--swatch);box-shadow:inset 0 0 0 1px #ffffff38}
.paint button[aria-pressed=true]{outline:2px solid var(--accent);outline-offset:3px}
.control button{font-size:14px}
[hidden]{display:none!important}
@media(max-width:980px){
  header,.tools,footer{padding-inline:18px}.brand span{display:none}
  .paint{gap:10px}.control button{padding:10px 12px}
  footer{flex-wrap:wrap}.stage{min-height:38vw}
}
@media(max-width:820px){
  header{flex-direction:column;align-items:flex-start;gap:15px;padding-block:14px}.brand span{display:block}
  .models{width:100%}.models button{justify-content:center;flex:1;font-size:14px;gap:7px;padding:10px 8px}
  .stage{min-height:max(220px,64vw)}
  .tools{flex-direction:column;gap:12px;align-items:stretch;padding-block:13px}
  .angles button{flex:1;min-width:0;font-size:13px;padding:8px}.help{font-size:13px;text-align:center}
  .angles{gap:4px;flex-wrap:wrap}
  .zooms{position:static;transform:none;flex-direction:row;justify-content:center}
  .zooms button{flex:1;height:38px;min-height:38px;background:#1f2429;font-size:21px}
  footer{justify-content:space-around;gap:15px;padding-block:12px 20px}
  .group{width:100%}.group>span{margin-bottom:7px}.control,.paint{justify-content:space-between}
  .paint{margin:11px 4px 0}.control button{flex:1}
}
@media(max-width:490px){
  .models button{flex-direction:column;gap:1px;border-radius:14px;font-size:13px;padding-inline:3px}
  .models small{font-size:12px}header,.tools,footer{padding-inline:12px}
  .control button{font-size:13px;padding-inline:7px}.brand{font-size:20px}
}
@media(max-width:370px){.angles button{padding-inline:3px;font-size:12px}.angles{gap:3px}}
</style></head>
<body><main class="immersive">
<header>
 <div class="brand"><svg viewBox="0 0 24 24"><path d="M2 18L9 6h3L5 18zM9 18l7-12h7l-2 3h-3l-3 6h6l-2 3z"/></svg>Бортовой<span>3D-ГАРАЖ</span></div>
 <div class="models">
  <button data-model="polo">Volkswagen Polo Sedan <small>2012</small></button>
  <button data-model="kia">Kia Cerato IV BD <small>2018</small></button>
 </div>
</header>
<div class="stage"><div id="viewport"></div><div id="frame"><div id="picture"><img id="cover" alt="Фотопримерка"></div></div><div class="zooms"><button data-zoom="1.2" aria-label="Приблизить">+</button><button data-zoom="0.83333" aria-label="Отдалить">−</button><button id="reset" title="Исходный вид" aria-label="Исходный вид">↺</button></div></div>
<div class="tools">
<div id="types"><button data-tab="body">Кузов</button><button data-tab="cabin">Салон</button><button data-tab="rims">Диски</button></div>
<div class="angles">
 <button data-view="hero">¾</button><button data-view="front">Спереди</button>
 <button data-view="side">Сбоку</button><button data-view="back">Сзади</button><button id="studio">Студия</button>
</div><div class="help">Вращайте машину пальцем или мышью</div></div>
<footer>
 <div class="group" data-group="body"><span>Обвес</span><div class="control">
  <button data-kit="stock">Заводской</button><button data-kit="gt">GT</button><button data-kit="rs">RS</button></div></div>
 <div class="group" data-group="body"><span>Багажник</span><div class="control"><button id="spoiler">Лип-спойлер</button></div></div>
 <div class="group" data-group="body" id="paintgroup"><span>Цвет кузова</span><div class="paint"></div></div>
 <div class="group" data-group="cabin"><span>Обивка салона</span><div class="control">
  <button data-trim="stock">Графит</button><button data-trim="sport">Спорт</button><button data-trim="tan">Коньяк</button><button data-trim="ivory">Слоновая кость</button></div></div>
 <div class="group" data-group="rims"><span>Дизайн дисков</span><div class="control">
  <button data-design="0">Штатные</button><button data-design="1">Турбина</button><button data-design="2">Сетка</button>
 </div></div>
 <div class="group" data-group="rims"><span>Отделка дисков</span><div class="control">
  <button data-color="0">Серебро</button><button data-color="1">Графит</button><button data-color="2">Бронза</button>
 </div></div>
</footer></main>
<!-- ${read('THREE-LICENSE.txt')} -->
<script>${inline(read('three.min.js'))}</script>
<script>${inline(read('models.js'))}</script>
<script>${inline(read('cabin.js'))}</script>
<script>${inline(viewer)}</script>
<script>
 const find=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
 const palette={'#858b92':'Серый металлик','#103366':'Тёмно-синий','#e3e3de':'Белый','#181b21':'Чёрный','#a11922':'Красный','#266453':'Зелёный'};
 for(const [hex,label] of Object.entries(palette)){
   const button=document.createElement('button');
   button.dataset.paint=hex;button.title=label;button.setAttribute('aria-label',label);
   button.style.setProperty('--swatch',hex);find('.paint').append(button);
 }
 const original=model=>({model,design:0,color:0,kit:'stock',spoiler:false,trim:'stock',paint:model==='polo'?'#858b92':'#103366'});
 const cars={polo:original('polo'),kia:original('kia')};
 const viewport=find('#viewport');
 let current=cars.polo,api,still=true,tab='body',view='front';
 const pictures=${JSON.stringify(sheets)};
 function photo(){
   const img=find('#cover'),cabin=tab==='cabin';
   const key=current.model+'-'+(cabin?'cabin':current.kit);
   if(img.dataset.key!==key){img.src=pictures[key];img.dataset.key=key}
   const panel=cabin?['stock','sport','tan','ivory'].indexOf(current.trim):
     view==='side'?1:view==='back'?(current.spoiler?3:2):0;
   img.style.left=panel%2?'-101.5%':'-.5%';
   img.style.top=panel>1?'-101.5%':'-.5%';
 }
 function mark(){
   for(const prop of ['model','paint','design','color','kit','trim']){
     for(const button of all('button[data-'+prop+']')){
       button.setAttribute('aria-pressed',String(button.dataset[prop]===String(current[prop])));
     }
   }
   find('#spoiler').setAttribute('aria-pressed',String(current.spoiler));
   for(const b of all('[data-tab]'))b.setAttribute('aria-pressed',String(tab===b.dataset.tab));
   for(const e of all('[data-group]'))e.hidden=e.dataset.group!==tab||(e.id==='paintgroup'&&still);
   find('#studio').textContent=still?'В 3D':'Фото';
   find('#studio').setAttribute('aria-pressed',String(still));
   document.body.classList.toggle('studio',still);
   document.body.classList.toggle('interiors',still&&tab==='cabin');
   find('#frame').hidden=!still;
   find('.help').textContent=still?'Фотопримерка · иллюстрации':'Вращайте пальцем или мышью';
   find('[data-view=front]').textContent=tab==='cabin'?'Панель':'Спереди';
   find('[data-view=back]').textContent=tab==='cabin'?'Сверху':'Сзади';
   if(still)photo();
 }
 function angle(name){for(const b of all('[data-view]'))b.classList.toggle('selected',b.dataset.view===name)}
 function select(){
   if(api){api.dispose();api=null}
   if(!still)api=Studio.mount(viewport,{...current,cabin:tab==='cabin'});
   mark();angle(view);
 }
 viewport.addEventListener('studiounavailable',()=>{
    setTimeout(()=>{still=true;tab='body';view='front';select();find('#studio').hidden=true;
      find('.help').textContent='Для 3D нужен браузер с WebGL.'},0)
 });
 viewport.addEventListener('pointermove',e=>{if(e.buttons)angle('')});
 document.addEventListener('click',e=>{
   const b=e.target.closest('button');if(!b)return;
   const d=b.dataset;
   if(b.id==='studio'){still=!still;if(still&&tab==='rims')tab='body';view=still?'front':'hero';select();return}
   if(d.model){current=cars[d.model];if(!still)view='hero';select();return}
   if(d.tab){tab=d.tab;if(!still)view='hero';select();return}
   if(d.view){view=d.view;api?.view(view);angle(view)}
   if(d.zoom)api?.zoom(+d.zoom);
   if(b.id==='reset'){current=cars[current.model]=original(current.model);view='hero';select();return}
   if(b.id==='spoiler'){
     current.spoiler=!current.spoiler;view=still?'back':'rear';
     api?.update(current);api?.view(view);angle('back')
   }
   for(const k of ['paint','design','color','kit','trim'])if(d[k]!==undefined){
     current[k]=['design','color'].includes(k)?+d[k]:d[k];api?.update(current);
   }
   mark();
 });
 const resize=()=>{const z=find('.zooms');if(innerWidth<=820)find('.tools').insertBefore(z,find('.help'));else find('.stage').append(z)};
 select();resize();window.addEventListener('resize',resize);
</script></body></html>`;
fs.writeFileSync(target,page);
