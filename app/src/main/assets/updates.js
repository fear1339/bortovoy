// Only this header button starts a release check. No background polling.
(()=>{
  const main=document.querySelector('main');
  const dialog=document.createElement('dialog');
  dialog.id='updateSheet';
  dialog.setAttribute('aria-labelledby','updateTitle');
  dialog.innerHTML=`
    <div class="between"><h2 id="updateTitle">Обновления</h2>
      <button class="circle" data-dismiss-update aria-label="Закрыть">×</button></div>
    <p aria-live="polite"></p>
    <a class="primary" href="https://github.com/fear1339/bortovoy/releases/latest">Открыть выпуск на GitHub ↗</a>`;
  document.body.append(dialog);
  const state=dialog.querySelector('p');
  const link=dialog.querySelector('a');
  let request=null;

  window.dismissUpdate=()=>{
    if(!dialog.open)return false;
    request?.abort();
    dialog.close();
    return true;
  };
  dialog.querySelector('button').onclick=window.dismissUpdate;
  dialog.addEventListener('cancel',e=>{e.preventDefault();window.dismissUpdate()});

  function newer(current,latest){
    const format=/^\d{1,6}(\.\d{1,6}){1,2}$/;
    if(!format.test(current)||!format.test(latest))throw Error();
    const a=current.split('.').map(Number),b=latest.split('.').map(Number);
    for(let i=0;i<3;i++){
      const difference=(b[i]||0)-(a[i]||0);
      if(difference!==0)return difference>0;
    }
    return false;
  }
  async function check(){
    if(dialog.open)return;
    dialog.showModal();
    state.textContent='Проверяем последний выпуск на GitHub…';
    link.hidden=true;
    const controller=request=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),21000);
    try {
      const response=await fetch('/release',{cache:'no-store',signal:controller.signal});
      if(request!==controller)return;
      if(response.status===403||response.status===429){
        state.textContent='GitHub ограничил число запросов. Повторите проверку позже.';
      }else if(response.status===404){
        state.textContent='GitHub пока не показывает доступных выпусков.';
      }else{
        if(!response.ok)throw Error();
        const {current,latest}=await response.json();
        if(request!==controller)return;
        if(newer(current,latest)){
          state.textContent='Доступна версия '+latest+'. Установлена '+current+
            '. Скачайте Bortovoy-'+latest+'.apk и установите поверх текущей версии, чтобы сохранить журнал.';
        }else{
          state.textContent='У вас версия '+current+'. Новых выпусков нет.';
        }
      }
    }catch{
      if(request===controller)state.textContent='Не удалось проверить версию. Проверьте подключение или откройте GitHub в браузере.';
    }finally{
      clearTimeout(timeout);
      if(request===controller){request=null;link.hidden=false}
    }
  }
  function button(){
    const header=main.querySelector('header');
    if(!header||header.querySelector('[data-update-check]'))return;
    const el=document.createElement('button');
    el.className='circle';
    el.dataset.updateCheck='';
    el.title='Проверить обновления';
    el.setAttribute('aria-label',el.title);
    el.setAttribute('aria-haspopup','dialog');
    el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v3a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-3"/></svg>';
    el.onclick=check;
    header.insertBefore(el,header.lastElementChild);
  }
  new MutationObserver(button).observe(main,{childList:true});
  button();
})();
