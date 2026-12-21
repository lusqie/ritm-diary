let photoState=null;
function disposePhoto(){
  if(!photoState)return;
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
    <img id="photoPreview" class="photoPreview hidden" alt="Выбранное блюдо">
    <p class="note">При первом распознавании браузер скачает модель около 93 МБ. Фото обрабатывается на устройстве.</p>
    <div class="actions"><button id="photoAnalyze" class="primary" type="button" disabled>Распознать</button>
      <button id="photoManual" type="button">Выбрать вручную</button></div>
    <p id="photoStatus" class="note" role="status"></p>
    <form id="photoForm" class="hidden">
      <hr class="divider">
      <p class="muted">Проверьте название и значения на 100 г. Укажите фактический вес порции. Масло и соусы можно добавить отдельно.</p>
      <div class="fields section">
        <label class="span">Продукт или блюдо<select id="photoChoice"></select></label>
        ${field('Вес порции, г','grams','number','','min="0.1" max="100000" step="any"')}
        ${selectField('Приём пищи','meal',meals.map(m=>[m,m]),meals[0])}
        ${field('Ккал / 100 г','k','number',0,'min="0" max="1000" step="any" required')}
        ${field('Белки / 100 г','p','number',0,'min="0" max="100" step="any" required')}
        ${field('Жиры / 100 г','f','number',0,'min="0" max="100" step="any" required')}
        ${field('Углеводы / 100 г','c','number',0,'min="0" max="100" step="any" required')}
      </div>
      <div class="actions"><button id="photoAdd" type="button">+ Добавить ингредиент</button></div>
      <div id="photoLines"></div><p id="photoTotal" class="note"></p>
      <div class="actions"><button class="primary" type="submit">Добавить в дневник</button></div>
    </form>`);
  for(const id of ['photoCamera','photoGallery'])$(id).addEventListener('change',e=>selectPhoto(e.target.files[0]));
  $('photoAnalyze').onclick=analyzePhoto;
  $('photoManual').onclick=()=>showPhotoChoices([]);
}
function selectPhoto(file){
  if(!file||!photoState)return;
  if(!file.type.startsWith('image/')){$('photoStatus').textContent='Выберите изображение.';return}
  photoState.worker?.terminate();photoState.worker=null;
  photoState.lines=[];
  $('photoForm').classList.add('hidden');
  if(photoState.url)URL.revokeObjectURL(photoState.url);
  photoState.file=file;photoState.url=URL.createObjectURL(file);
  $('photoPreview').src=photoState.url;$('photoPreview').classList.remove('hidden');
  $('photoAnalyze').disabled=false;$('photoStatus').textContent='Фото готово.';
}
function analyzePhoto(){
  if(!photoState?.file)return;
  photoState.worker?.terminate();
  const worker=new Worker('./photo-worker.js',{type:'module'});
  photoState.worker=worker;$('photoAnalyze').disabled=true;
  const failed=message=>{
    if(!photoState||photoState.worker!==worker)return;
    $('photoStatus').textContent='Распознавание недоступно. Проверьте интернет и попробуйте ещё раз или выберите продукт вручную.';
    console.warn('Photo recognition:',message);
    $('photoAnalyze').disabled=false;worker.terminate();photoState.worker=null;
  };
  worker.onerror=e=>failed(e.message);
  worker.onmessage=({data})=>{
    if(!photoState||photoState.worker!==worker)return;
    if(data.type==='status')$('photoStatus').textContent=data.text;
    if(data.type==='error')failed(data.message);
    if(data.type==='results'){
      $('photoStatus').textContent='Проверьте предложенное блюдо. Модель определяет основной тип блюда, вес нужно указать самостоятельно.';
      $('photoAnalyze').disabled=false;showPhotoChoices(data.results);
    }
  };
  worker.postMessage({type:'classify',file:photoState.file});
}
function photoItem(key){
  if(key.startsWith('photo:'))return photoFoods.find(f=>f.label===key.slice(6));
  if(key.startsWith('food:'))return findFood(key.slice(5));
}
function showPhotoChoices(results){
  const select=$('photoChoice'),suggestions=results.map(r=>photoFoods.find(f=>f.label===r.label)).filter(Boolean);
  const option=(key,name)=>'<option value="'+esc(key)+'">'+esc(name)+'</option>';
  select.innerHTML=(suggestions.length?'<optgroup label="Предложения ИИ">'+suggestions.map(f=>option('photo:'+f.label,f.name)).join('')+'</optgroup>':'')+
    '<optgroup label="Типовые блюда">'+photoFoods.map(f=>option('photo:'+f.label,f.name)).join('')+'</optgroup>'+
    '<optgroup label="Продукты дневника">'+allFoods().map(f=>option('food:'+f.id,f.name)).join('')+'</optgroup>';
  $('photoForm').classList.remove('hidden');
  select.onchange=fillPhotoMacros;fillPhotoMacros();
  $('photoAdd').onclick=()=>addPhotoLine();
  $('photoForm').onsubmit=e=>{
    e.preventDefault();e.stopPropagation();
    if(num($('photoForm').elements.grams.value)>0&&!addPhotoLine())return;
    if(!photoState.lines.length){$('photoStatus').textContent='Укажите вес и добавьте хотя бы один продукт.';return}
    const meal=$('photoForm').elements.meal.value;
    for(const line of photoState.lines)day().food.push({id:uid(),name:line.name,meal,grams:line.grams,snapshot:line.snapshot});
    closeModal();commit();toast('Еда добавлена в дневник');
  };
}
function fillPhotoMacros(){
  const item=photoItem($('photoChoice').value),form=$('photoForm');
  if(item)for(const k of ['k','p','f','c'])form.elements[k].value=item[k];
}
function addPhotoLine(){
  const form=$('photoForm'),grams=num(form.elements.grams.value),item=photoItem($('photoChoice').value);
  if(!item||grams<.1||!form.reportValidity()){
    $('photoStatus').textContent='Укажите вес порции и проверьте значения КБЖУ.';return false;
  }
  const snapshot=Object.fromEntries(['k','p','f','c'].map(k=>[k,num(form.elements[k].value)]));
  photoState.lines.push({name:item.name,grams,snapshot});
  form.elements.grams.value='';renderPhotoLines();return true;
}
function renderPhotoLines(){
  $('photoLines').innerHTML=photoState.lines.map((line,i)=>'<div class="item"><span>'+esc(line.name)+' · '+fmt(line.grams)+' г</span><button type="button" class="small" data-photo-remove="'+i+'">×</button></div>').join('');
  $('photoLines').querySelectorAll('[data-photo-remove]').forEach(b=>b.onclick=()=>{photoState.lines.splice(+b.dataset.photoRemove,1);renderPhotoLines()});
  const total=sum(photoState.lines.map(l=>scale(l.snapshot,l.grams)));
  $('photoTotal').textContent='Добавлено: '+foodInfo(total);
}
document.addEventListener('click',e=>{if(e.target.closest('[data-photo-open]'))openPhoto()});
