let photoState=null;
function disposePhoto(){
  if(!photoState)return;
  clearTimeout(photoState.timeout);
  photoState.worker?.terminate();
  if(photoState.url)URL.revokeObjectURL(photoState.url);
  photoState=null;
}
function openPhoto(){
  disposePhoto();
  photoState={file:null,url:'',worker:null,lines:[]};
  modal('Распознать еду по фото',`
    <div class="actions">
      <label class="photoFile">📷 Камера<input id="photoCamera" type="file" accept="image/*" capture="environment"></label>
      <label class="photoFile">Галерея<input id="photoGallery" type="file" accept="image/*"></label>
    </div>
    <div id="photoStage" class="photoStage hidden">
      <img id="photoPreview" class="photoPreview" alt="Выбранное блюдо">
      <svg id="plateOverlay" aria-hidden="true"><ellipse id="plateEllipse" fill="none" stroke="#48d6aa" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>
    </div>
    <div id="plateSettings" class="hidden">
      <label>Диаметр тарелки, см<input id="plateDiameter" type="number" min="12" max="45" step="0.5" value="26" required></label>
      <details class="section"><summary>Поправить контур тарелки</summary>
        <p class="note">Зелёная линия должна совпадать с краем тарелки.</p>
        <label>Размер контура<input id="plateSize" type="range" min="15" max="55" step="0.5"></label>
        <label>Форма контура<input id="plateAspect" type="range" min="40" max="100" step="1"></label>
        <label>Положение по горизонтали<input id="plateX" type="range" min="10" max="90" step="1"></label>
        <label>Положение по вертикали<input id="plateY" type="range" min="10" max="90" step="1"></label>
      </details>
      <p class="note">Диаметр и предполагаемая толщина еды влияют на оценку веса.</p>
    </div>
    <p class="note">При первом распознавании браузер скачает модель около 89 МБ. Фото обрабатывается на устройстве.</p>
    <div class="actions"><button id="photoAnalyze" class="primary" type="button" disabled>Распознать</button>
      <button id="photoManual" type="button">Выбрать вручную</button></div>
    <p id="photoStatus" class="note" role="status"></p>
    <form id="photoForm" class="hidden">
      <hr class="divider">
      <p class="muted">Проверьте название, приблизительный вес и значения на 100 г. Вес можно изменить вручную.</p>
      <div id="photoSuggestions" class="photoSuggestions"></div>
      <div class="fields section">
        <label class="span">Продукт или блюдо<select id="photoChoice"></select></label>
        ${field('Вес порции, г','grams','number','','min="0.1" max="100000" step="any"')}
        ${selectField('Приём пищи','meal',meals.map(m=>[m,m]),meals[0])}
        ${field('Ккал / 100 г','k','number',0,'min="0" max="1000" step="any" required')}
        ${field('Белки / 100 г','p','number',0,'min="0" max="100" step="any" required')}
        ${field('Жиры / 100 г','f','number',0,'min="0" max="100" step="any" required')}
        ${field('Углеводы / 100 г','c','number',0,'min="0" max="100" step="any" required')}
      </div>
      <p id="portionHint" class="note" role="status"></p>
      <div class="actions"><button id="photoAdd" type="button">+ Добавить ингредиент</button></div>
      <div id="photoLines"></div><p id="photoTotal" class="note"></p>
      <div class="actions"><button class="primary" type="submit">Добавить в дневник</button></div>
    </form>`);
  for(const id of ['photoCamera','photoGallery'])$(id).addEventListener('change',e=>selectPhoto(e.target.files[0]));
  $('photoAnalyze').onclick=analyzePhoto;
  $('photoManual').onclick=()=>showPhotoChoices([]);
  for(const id of ['plateSize','plateAspect','plateX','plateY'])$(id).oninput=()=>{
    if(!photoState?.plate)return;
    adjustPlate(photoState.plate);refreshPortions();
  };
  try{let saved=localStorage.getItem('ritm-plate-cm');if(saved&&num(saved)>=12&&num(saved)<=45)$('plateDiameter').value=saved}catch{}
  $('plateDiameter').oninput=()=>{
    const input=$('plateDiameter');
    if(input.checkValidity())try{localStorage.setItem('ritm-plate-cm',input.value)}catch{}
    refreshPortions();
  };
  $('photoForm').elements.grams.oninput=()=>{if(photoState)photoState.gramsEdited=true};
}
async function selectPhoto(file){
  if(!file||!photoState)return;
  if(!file.type.startsWith('image/')){$('photoStatus').textContent='Выберите изображение.';return}
  clearTimeout(photoState.timeout);
  photoState.worker?.terminate();photoState.worker=null;
  photoState.lines=[];photoState.grid=null;photoState.plate=null;
  $('photoForm').classList.add('hidden');
  if(photoState.url)URL.revokeObjectURL(photoState.url);
  photoState.file=file;photoState.url=URL.createObjectURL(file);
  const state=photoState,image=$('photoPreview');
  image.src=state.url;$('photoStage').classList.remove('hidden');$('plateSettings').classList.add('hidden');
  $('photoAnalyze').disabled=true;$('photoStatus').textContent='Подготовка фото…';
  try{
    await image.decode();
    if(photoState!==state||state.file!==file)return;
    state.plate=locatePlate(image);
    plateControls(state.plate);$('plateSettings').classList.remove('hidden');
    $('photoAnalyze').disabled=false;
    $('photoStatus').textContent=state.plate.found?'Контур найден. Проверьте диаметр тарелки.':'Контур задан приблизительно. При необходимости поправьте его.';
  }catch(e){
    if(photoState===state){$('photoStatus').textContent='Не удалось прочитать фото. Попробуйте JPG или PNG.'}
  }
}
function photoTensor(image,x,y,w,h){
  const side=Math.min(w,h),canvas=document.createElement('canvas');
  canvas.width=224;canvas.height=224;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#fff';ctx.fillRect(0,0,224,224);
  ctx.drawImage(image,x+(w-side)/2,y+(h-side)/2,side,side,0,0,224,224);
  const rgba=ctx.getImageData(0,0,224,224).data,n=224*224,out=new Float32Array(3*n);
  const mean=[0.48145466,0.4578275,0.40821073],std=[0.26862954,0.26130258,0.27577711];
  for(let i=0;i<n;i++)for(let c=0;c<3;c++)out[c*n+i]=(rgba[4*i+c]/255-mean[c])/std[c];
  return out;
}
async function photoViews(){
  const image=new Image();
  image.src=photoState.url;
  await image.decode();
  const w=image.naturalWidth,h=image.naturalHeight;
  if(!w||!h)throw Error('Не удалось прочитать фото');
  const boxes=[[0,0,1,1],[0,0,.62,.62],[.38,0,.62,.62],[0,.38,.62,.62],[.38,.38,.62,.62]];
  return [...boxes.map(([x,y,bw,bh])=>photoTensor(image,w*x,h*y,w*bw,h*bh)),...portionTiles(image,photoTensor)];
}
async function analyzePhoto(){
  if(!photoState?.file)return;
  photoState.worker?.terminate();
  $('photoAnalyze').disabled=true;
  const state=photoState,file=photoState.file;
  let views;
  try{views=await photoViews()}catch(e){
    if(photoState===state){$('photoStatus').textContent='Не удалось прочитать фото. Попробуйте JPG или PNG.';$('photoAnalyze').disabled=false}
    return;
  }
  if(photoState!==state||photoState.file!==file)return;
  let worker;
  try{worker=new Worker('./photo-worker-v5.js?v=5')}catch(e){
    $('photoStatus').textContent='Этот браузер не смог запустить распознавание. Попробуйте открыть сайт в Chrome или Safari.';
    $('photoAnalyze').disabled=false;return;
  }
  photoState.worker=worker;
  const failed=message=>{
    if(!photoState||photoState.worker!==worker)return;
    clearTimeout(photoState.timeout);
    const detail=String(message||'');
    const reason=/memory|allocation|out of bounds/i.test(detail)?'Недостаточно памяти устройства.':
      /fetch|download|network|загруз/i.test(detail)?'Не удалось загрузить модель.':
      'Не удалось запустить модель в этом браузере.';
    $('photoStatus').textContent=reason+' Попробуйте ещё раз или выберите продукт вручную.';
    console.warn('Photo recognition:',message);
    $('photoAnalyze').disabled=false;worker.terminate();photoState.worker=null;
  };
  const watchdog=()=>{clearTimeout(photoState.timeout);photoState.timeout=setTimeout(()=>failed('timeout'),120000)};
  watchdog();
  worker.onerror=e=>failed(e.message);
  worker.onmessage=({data})=>{
    if(!photoState||photoState.worker!==worker)return;
    if(data.type==='status'){watchdog();$('photoStatus').textContent=data.text}
    if(data.type==='error')failed(data.message);
    if(data.type==='results'){
      clearTimeout(photoState.timeout);worker.terminate();photoState.worker=null;
      photoState.grid=data.grid;
      $('photoStatus').textContent='Выберите продукты по очереди. Вес будет предложен автоматически.';
      $('photoAnalyze').disabled=false;showPhotoChoices(data.results);
    }
  };
  worker.postMessage({type:'classify',views},views.map(v=>v.buffer));
}
function photoItem(key){
  if(key.startsWith('photo:'))return photoFoods.find(f=>f.label===key.slice(6));
  if(key.startsWith('food:'))return findFood(key.slice(5));
}
function showPhotoChoices(results){
  const select=$('photoChoice'),suggestions=results.map(r=>({key:r.key,group:r.group,item:photoItem(r.key)})).filter(r=>r.item);
  const option=(key,name)=>'<option value="'+esc(key)+'">'+esc(name)+'</option>';
  select.innerHTML='<option value="">Выберите продукт</option>'+(suggestions.length?'<optgroup label="Предложения ИИ">'+suggestions.map(r=>option(r.key,r.item.name)).join('')+'</optgroup>':'')+
    '<optgroup label="Типовые блюда">'+photoFoods.map(f=>option('photo:'+f.label,f.name)).join('')+'</optgroup>'+
    '<optgroup label="Продукты дневника">'+allFoods().map(f=>option('food:'+f.id,f.name)).join('')+'</optgroup>';
  const groupNames=[...new Set(suggestions.map(r=>r.group))];
  $('photoSuggestions').innerHTML=suggestions.length?'<p class="note">Возможные варианты. Выберите подходящие продукты.</p>'+groupNames.map(group=>'<p class="note">'+esc(group)+'</p><div class="actions">'+suggestions.map((r,i)=>r.group===group?'<button type="button" class="small" data-suggestion="'+i+'">'+esc(r.item.name)+'</button>':'').join('')+'</div>').join(''):'';
  $('photoSuggestions').querySelectorAll('[data-suggestion]').forEach(b=>b.onclick=()=>{
    select.value=suggestions[+b.dataset.suggestion].key;fillPhotoMacros();
  });
  $('photoForm').classList.remove('hidden');
  select.onchange=fillPhotoMacros;fillPhotoMacros();
  $('photoAdd').onclick=()=>addPhotoLine();
  $('photoForm').onsubmit=e=>{
    e.preventDefault();e.stopPropagation();
    if(photoState.grid&&!$('plateDiameter').reportValidity())return;
    if(num($('photoForm').elements.grams.value)>0&&!addPhotoLine())return;
    if(!photoState.lines.length){$('photoStatus').textContent='Укажите вес и добавьте хотя бы один продукт.';return}
    const meal=$('photoForm').elements.meal.value;
    for(const line of photoState.lines)day().food.push({id:uid(),name:line.name,meal,grams:line.grams,snapshot:line.snapshot});
    closeModal();commit();toast('Еда добавлена в дневник');
  };
}
function fillPhotoMacros(){
  const item=photoItem($('photoChoice').value),form=$('photoForm');
  for(const k of ['k','p','f','c'])form.elements[k].value=item?item[k]:0;
  if(photoState){photoState.gramsEdited=false;refreshPortions()}
}
function refreshPortions(){
  if(!photoState?.grid||!photoState.plate||!$('photoForm'))return;
  const form=$('photoForm'),key=$('photoChoice').value;
  const keys=[...photoState.lines.map(l=>l.key),key].filter(Boolean);
  const estimates=estimatePortions(photoState,keys);
  for(const line of photoState.lines)if(line.auto&&estimates[line.key])line.grams=estimates[line.key];
  if(photoState.lines.length)renderPhotoLines();
  if(!photoState.gramsEdited){
    form.elements.grams.value=estimates[key]||'';
    const g=estimates[key];
    $('portionHint').textContent=g?'Оценка около '+fmt(g)+' г. Проверьте и при необходимости измените вес.':
      key?'Не удалось оценить вес этого продукта. Введите его вручную.':'';
  }
}
function addPhotoLine(){
  const form=$('photoForm'),grams=num(form.elements.grams.value),item=photoItem($('photoChoice').value);
  if(!item||grams<.1||!form.reportValidity()){
    $('photoStatus').textContent='Укажите вес порции и проверьте значения КБЖУ.';return false;
  }
  const snapshot=Object.fromEntries(['k','p','f','c'].map(k=>[k,num(form.elements[k].value)]));
  const key=$('photoChoice').value;
  photoState.lines.push({key,name:item.name,grams,snapshot,auto:!photoState.gramsEdited&&!!photoState.grid});
  form.elements.grams.value='';$('photoChoice').value='';photoState.gramsEdited=false;
  fillPhotoMacros();renderPhotoLines();return true;
}
function renderPhotoLines(){
  $('photoLines').innerHTML=photoState.lines.map((line,i)=>'<div class="item"><span>'+esc(line.name)+' · '+fmt(line.grams)+' г</span><button type="button" class="small" data-photo-remove="'+i+'">×</button></div>').join('');
  $('photoLines').querySelectorAll('[data-photo-remove]').forEach(b=>b.onclick=()=>{photoState.lines.splice(+b.dataset.photoRemove,1);refreshPortions();renderPhotoLines()});
  const total=sum(photoState.lines.map(l=>scale(l.snapshot,l.grams)));
  $('photoTotal').textContent='Добавлено: '+foodInfo(total);
}
document.addEventListener('click',e=>{if(e.target.closest('[data-photo-open]'))openPhoto()});
