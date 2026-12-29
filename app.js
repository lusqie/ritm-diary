
'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0, round=(v,n=1)=>Number(v.toFixed(n)), fmt=v=>round(v).toLocaleString(appLanguage==='en'?'en-US':appLanguage==='uk'?'uk-UA':'ru-RU',{maximumFractionDigits:1});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
function dateKey(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function shiftDate(s,n){let d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return dateKey(d)}
const meals=['Завтрак','Обед','Ужин','Перекус'];
// Typical values per 100 g. Raw foods unless preparation is specified.
const seed=[
['Куриная грудка, сырая',113,23.6,1.9,0],['Индейка, филе',114,23.7,1.5,0],
['Яйцо куриное',157,12.7,10.9,0.7],['Белок яйца',48,10.9,0.2,0.7],
['Гречка, сухая',308,12.6,3.3,57.1],['Рис белый, сухой',344,6.7,0.7,78.9],
['Овсяные хлопья, сухие',366,12.3,6.1,59.5],['Макароны, сухие',350,12,1.5,72],
['Картофель сырой',77,2,0.1,16.3],['Хлеб ржаной',210,6,1.2,43],
['Хлеб пшеничный',250,8.5,3.2,49],['Творог 5%',121,17.2,5,1.8],
['Творог 0%',80,16.5,0.3,1.3],['Йогурт натуральный 2%',60,4.3,2,5.5],
['Молоко 2,5%',52,2.8,2.5,4.7],['Сыр твёрдый',350,25,27,0],
['Кефир 2,5%',53,2.9,2.5,4],['Говядина постная, сырая',158,20,8,0],
['Свинина постная, сырая',143,21,6,0],['Лосось, сырой',208,20.4,13.4,0],
['Тунец в собственном соку',116,25.5,0.8,0],['Треска, сырая',82,18,0.7,0],
['Банан',89,1.1,0.3,22.8],['Яблоко',52,0.3,0.2,13.8],
['Апельсин',47,0.9,0.1,11.8],['Груша',57,0.4,0.1,15.2],
['Авокадо',160,2,14.7,8.5],['Помидор',18,0.9,0.2,3.9],
['Огурец',15,0.7,0.1,3.6],['Брокколи',34,2.8,0.4,6.6],
['Морковь',41,0.9,0.2,9.6],['Шпинат',23,2.9,0.4,3.6],
['Масло оливковое',884,0,100,0],['Масло сливочное',717,0.9,81.1,0.1],
['Миндаль',579,21.2,49.9,21.6],['Чечевица, сухая',352,24.6,1.1,63.4],
['Протеин сывороточный',390,75,6,8],['Фасоль варёная',127,8.7,0.5,22.8]
].map((a,i)=>({id:'b'+i,name:a[0],k:a[1],p:a[2],f:a[3],c:a[4],kind:'base'}));
const initial=()=>({version:1,profile:{sex:'m',age:30,height:175,weight:75,activity:1.375,goal:'maintain',macroMode:'kg',p:1.6,f:0.8,c:0,waterRate:33,waterExtra:0,waterGoal:0,eatBack:false},foods:[],days:{},templates:[],prs:[]});
const KEY='ritm-local-v2';
let storageOK=true,db=initial();
try{let raw=localStorage.getItem(KEY);if(raw){let x=JSON.parse(raw);if(x.version===1&&x.profile&&x.days)db={...initial(),...x,profile:{...initial().profile,...x.profile}}}}catch(e){storageOK=false}
function save(){try{localStorage.setItem(KEY,JSON.stringify(db));storageOK=true}catch(e){storageOK=false;toast('Не удалось сохранить данные в браузере. Сделайте экспорт.')}} 
let selected=dateKey(),tab=0,toastHandle;
function toast(s){$('toast').textContent=tr(s);$('toast').classList.remove('hidden');clearTimeout(toastHandle);toastHandle=setTimeout(()=>$('toast').classList.add('hidden'),3200)}
function day(){return db.days[selected]??(db.days[selected]={food:[],water:[],activity:[],workouts:[]})}
function peek(){return db.days[selected]||{food:[],water:[],activity:[],workouts:[]}}
const allFoods=()=>[...NUTRITION_CATALOG.products,...NUTRITION_CATALOG.recipes,...seed.filter(f=>['b11','b12','b14','b15','b16','b26','b36','b37'].includes(f.id)),...db.foods];
const findFood=id=>allFoods().find(f=>f.id===id)||seed.find(f=>f.id===id);
const zero=()=>({k:0,p:0,f:0,c:0});
function scale(f,g){return Object.fromEntries(['k','p','f','c'].map(k=>[k,num(f[k])*g/100]))}
function sum(arr){return arr.reduce((a,b)=>{for(let k of Object.keys(a))a[k]+=num(b[k]);return a},zero())}
function totals(){return sum(peek().food.map(e=>scale(e.snapshot,e.grams)))}
const goals={fast:-.20,slow:-.125,maintain:0,gain:.125,bulk:.20};
function calc(){let p=db.profile,bmr=10*p.weight+6.25*p.height-5*p.age+(p.sex==='m'?5:-161),tdee=bmr*p.activity,target=Math.round(tdee*(1+goals[p.goal]));
let protein,fat,carb;if(p.macroMode==='percent'){protein=target*p.p/400;fat=target*p.f/900;carb=target*p.c/400}else{protein=p.weight*p.p;fat=p.weight*p.f;carb=Math.max(0,(target-protein*4-fat*9)/4)}
let extra=p.eatBack?activityCalories():0;
if(extra){if(p.macroMode==='percent'){protein+=extra*p.p/400;fat+=extra*p.f/900;carb+=extra*p.c/400}else carb+=extra/4}
return {bmr,tdee,target:target+extra,p:protein,f:fat,c:carb,water:p.waterGoal||Math.round(p.weight*p.waterRate+p.waterExtra),delta:target-tdee}}
const icons=['<path d="M3 10l9-7 9 7v11h-6v-7H9v7H3z"/>','<path d="M5 3v8m-2-8v5q0 3 4 3V3m-2 8v10M17 3q-4 5-4 11h4v7m0-18v11"/>','<path d="M2 12h5l3-8 4 16 3-8h5"/>','<path d="M3 12h18q-1 8-9 8T3 12zm4-3q-2-2 0-5m5 5q-2-2 0-5m5 5q-2-2 0-5"/>','<circle cx="12" cy="8" r="4"/><path d="M4 21q0-8 8-8t8 8"/>'];
const names=['Сегодня','Добавить еду','Активность и зал','Мои блюда','Профиль и расчёты'];
function renderNav(){$('nav').innerHTML=names.map((n,i)=>'<button data-tab="'+i+'" class="'+(tab===i?'active':'')+'" '+(tab===i?'aria-current="page"':'')+'><svg viewBox="0 0 24 24">'+icons[i]+'</svg>'+n+'</button>').join('')}
const button=(label,act,id='',cls='small')=>'<button type="button" class="'+cls+'" data-act="'+act+'" data-id="'+esc(id)+'">'+label+'</button>';
function card(title,body,cls='full'){return '<section class="card '+cls+'"><div class="cardhead"><h2>'+title+'</h2></div>'+body+'</section>'}
function bar(label,v,max,color,unit='г'){let pct=max>0?v/max*100:0;return '<div class="metric"><div class="between"><strong>'+label+'</strong><small>'+fmt(v)+' / '+fmt(max)+' '+unit+'</small></div><div class="bar" style="--accent:'+(pct>100?'var(--orange)':color)+';--pct:'+Math.min(100,Math.max(0,pct))+'%"><i></i></div></div>'}
function render(){renderNav();$('title').textContent=names[tab];$('date').value=selected;
$('view').innerHTML=[dashboard,foodPage,activityPage,recipesPage,profilePage][tab]();localizeTree($('view'));localizeTree($('nav'));if(!storageOK)toast('Хранение недоступно. Используйте экспорт.')}
function dashboard(){let t=totals(),g=calc(),w=peek().water.reduce((a,b)=>a+num(b),0),left=g.target-t.k,pct=t.k/g.target*100;
let hero='<section class="card full hero"><div class="ring" style="--accent:'+(left<0?'var(--orange)':'var(--green)')+';--pct:'+Math.min(100,Math.max(0,pct))+'%"><div class="ringinner"><span class="big">'+fmt(t.k)+'</span><small>ккал</small></div></div><div class="heroInfo"><div class="eyebrow">Питание за день</div><h2>'+(left<0?'Превышение':'Осталось')+' '+fmt(Math.abs(left))+' ккал</h2><small>Цель '+fmt(g.target)+' ккал</small><div class="stats"><div class="stat"><small>Белки</small><strong>'+fmt(t.p)+' г</strong></div><div class="stat"><small>Жиры</small><strong>'+fmt(t.f)+' г</strong></div><div class="stat"><small>Углеводы</small><strong>'+fmt(t.c)+' г</strong></div></div></div></section>';
let macros=card('Баланс КБЖУ',bar('Калории',t.k,g.target,'var(--green)','ккал')+bar('Белки',t.p,g.p,'var(--blue)')+bar('Жиры',t.f,g.f,'#bb96ff')+bar('Углеводы',t.c,g.c,'var(--green)'),'half');
let water=card('Вода',bar('Выпито',w,g.water,'var(--blue)','мл')+'<p class="muted">Осталось '+fmt(Math.max(0,g.water-w))+' мл</p><div class="waterbuttons">'+[200,250,500].map(n=>button('+'+n+' мл','water',n)).join('')+button('Свой объём','waterCustom')+button('Отменить','waterUndo')+'</div><div class="section"><details><summary>История воды</summary>'+Object.keys(db.days).sort().reverse().filter(d=>db.days[d].water.length).map(d=>'<div class="item"><span>'+esc(d)+'</span><strong>'+fmt(db.days[d].water.reduce((a,b)=>a+num(b),0))+' мл</strong></div>').join('')+'</details></div>','half');
let food=card('Приёмы пищи',meals.map(m=>{let entries=peek().food.filter(e=>e.meal===m);return '<div class="subpanel"><div class="between"><h3>'+m+'</h3><span class="pill">'+fmt(entries.reduce((a,e)=>a+scale(e.snapshot,e.grams).k,0))+' ккал</span></div>'+ (entries.length?entries.map(e=>'<div class="item"><div>'+esc(e.name)+'<br><small>'+fmt(e.grams)+' г · '+fmt(scale(e.snapshot,e.grams).k)+' ккал</small></div><div class="actions">'+button('Изменить','editFood',e.id)+button('×','removeFood',e.id)+'</div></div>').join(''):'<p class="note">Пока пусто</p>')+'</div>'}).join('')+'<div class="actions">'+button('+ Добавить еду','goFood','','primary')+'</div>');
let acts=activityCalories();
return '<div class="grid">'+hero+macros+water+card('Активность','<div class="between"><span>Расход на активность</span><strong>'+fmt(acts)+' ккал</strong></div><p class="note">Тренировок в журнале: '+peek().workouts.length+'</p><div class="actions">'+button('Открыть журнал','goActivity')+'</div>','full')+food+'</div>'}
function field(label,name,type='number',value='',attrs=''){return '<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>'}
function selectField(label,name,options,value){return '<label>'+label+'<select name="'+name+'">'+options.map(([v,t])=>'<option value="'+esc(v)+'" '+(String(v)===String(value)?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'}
function foodInfo(f){return fmt(f.k)+' '+tr('ккал')+' · '+tr('Б')+' '+fmt(f.p)+' · '+tr('Ж')+' '+fmt(f.f)+' · '+tr('У')+' '+fmt(f.c)}
function foodRows(query=''){let locale=appLanguage==='uk'?'uk-UA':appLanguage==='en'?'en-US':'ru-RU',q=query.trim().toLocaleLowerCase(locale);let items=allFoods().filter(f=>tr(f.name).toLocaleLowerCase(locale).includes(q)||f.name.toLocaleLowerCase(locale).includes(q));return items.length?items.map(f=>'<div class="item"><div><strong>'+esc(tr(f.name))+'</strong><br><small>'+foodInfo(f)+' / 100 г</small></div>'+button('Добавить','pickFood',f.id)+'</div>').join(''):'<p class="empty">Ничего не найдено</p>'}
function foodPage(){return '<div class="grid">'+card('Добавить по фото','<p class="muted">Распознайте блюдо на фотографии и проверьте вес и КБЖУ перед добавлением.</p><div class="actions"><button type="button" class="primary" data-photo-open>📷 Распознать еду</button></div>')+card('Поиск продуктов','<input id="foodSearch" class="search" placeholder="Например, гречка" aria-label="Поиск продукта"><div id="foodResults" class="foodlist">'+foodRows()+'</div><div class="actions">'+button('Создать продукт','newProduct')+button('Создать рецепт','newRecipe')+'</div><p class="note">Значения базовых продуктов ориентировочные. Для точного учёта создайте продукт по этикетке.</p>')+'</div>'}
const activityTypes=[['Силовая тренировка',5],['Бег',8],['Быстрая ходьба',4.3],['Велосипед',6],['Плавание',6],['Домашняя тренировка',5],['Шаги',3.3],['Своя активность',0]];
function estimatedRecords(){
let best=new Map();
for(let [date,d] of Object.entries(db.days))for(let w of d.workouts)for(let e of w.exercises){
let value=estimate(e),key=e.name.toLocaleLowerCase('ru');
if(value>0&&(!best.has(key)||value>best.get(key).value))best.set(key,{name:e.name,value,date});
}
return card('Расчётные максимумы · 1ПМ',best.size?[...best.values()].sort((a,b)=>b.value-a.value).map(r=>'<div class="item"><div>'+esc(r.name)+'<br><small>'+esc(r.date)+'</small></div><strong>'+fmt(r.value)+' кг</strong></div>').join(''):'<p class="empty">Отметьте выполненный подход, чтобы увидеть расчёт по формуле Эпли.</p>','half');
}
function estimate(e){return Math.max(0,...e.sets.filter(s=>s.done&&s.type!=='Разминка').map(s=>num(s.reps)===1?num(s.weight):num(s.weight)*(1+num(s.reps)/30)))}
function previousExercise(name,exclude){
let same=peek().workouts,idx=same.findIndex(w=>w.id===exclude);
let dates=Object.keys(db.days).filter(d=>d<selected).sort().reverse();
let groups=[same.slice(0,Math.max(0,idx)).reverse(),...dates.map(d=>[...db.days[d].workouts].reverse())];
for(let group of groups)for(let w of group){let e=w.exercises.find(x=>x.name.toLowerCase()===name.toLowerCase());if(e&&e.sets.some(s=>s.done))return estimate(e)}
return null
}
function recipesPage(){return '<div class="grid">'+card('Каталог рецептов · '+NUTRITION_CATALOG.recipes.length,'<div class="fields"><label>Поиск<input id="catalogSearch" placeholder="Название блюда"></label><label>Фильтр<select id="catalogFilter"><option value="">Все рецепты</option>'+['быстрый','высокобелковый','вегетарианский','растительный','завтрак','обед','ужин','перекус'].map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('')+'</select></label></div><div id="catalogResults" class="section">'+catalogRows()+'</div>')+card('Мои продукты и рецепты','<div class="actions">'+button('+ Продукт','newProduct','','primary')+button('+ Рецепт','newRecipe')+'</div><div class="section list">'+(db.foods.length?db.foods.map(f=>'<div class="item"><div><strong>'+esc(f.name)+'</strong><br><small>'+ (f.kind==='recipe'?'Рецепт':'Продукт')+' · '+foodInfo(f)+' / 100 г'+(f.kind==='recipe'?' · порция '+fmt(f.serving)+' г':'')+'</small></div><div class="actions">'+button('В дневник','pickFood',f.id)+button('Изменить','editProduct',f.id)+button('×','removeProduct',f.id)+'</div></div>').join(''):'<p class="empty">Создайте первый продукт или рецепт.</p>')+'</div>')+'</div>'}
function catalogRows(){
  const q=($('catalogSearch')?.value||'').trim().toLocaleLowerCase(appLanguage==='en'?'en-US':appLanguage==='uk'?'uk-UA':'ru-RU'),filter=$('catalogFilter')?.value||'';
  const rows=NUTRITION_CATALOG.recipes.filter(r=>(tr(r.name).toLocaleLowerCase(appLanguage==='en'?'en-US':appLanguage==='uk'?'uk-UA':'ru-RU').includes(q)||r.name.toLocaleLowerCase('ru').includes(q))&&(!filter||r.mealType===filter||r.tags.includes(filter)));
  return rows.length?rows.map(r=>'<div class="item"><div><strong>'+esc(tr(r.name))+'</strong><br><small>'+esc(r.mealType)+' · '+r.minutes+' мин · '+fmt(r.totals.k/r.portions)+' ккал / порция</small></div><div class="actions">'+button('Рецепт','catalogDetail',r.id)+button('Добавить','pickFood',r.id)+'</div></div>').join(''):'<p class="empty">Ничего не найдено</p>';
}
function catalogDetail(id){
  const r=NUTRITION_CATALOG.recipes.find(x=>x.id===id);if(!r)return;
  modal(r.name,'<p class="muted">'+esc(r.tags.join(' · '))+' · '+r.minutes+' мин · '+r.portions+' порц.</p><h3 class="section">Ингредиенты</h3>'+r.ingredients.map(i=>'<div class="item"><span>'+esc(i.name)+'</span><strong>'+fmt(i.grams)+' г</strong></div>').join('')+'<h3 class="section">Приготовление</h3><ol>'+r.steps.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol><p>'+foodInfo({k:r.totals.k/r.portions,p:r.totals.p/r.portions,f:r.totals.f/r.portions,c:r.totals.c/r.portions})+' / порция</p><p class="note">Вес готового блюда и КБЖУ на 100 г приблизительные. При добавлении укажите фактический вес.</p><div class="actions">'+button('Добавить в дневник','pickFood',r.id,'primary')+'</div>');
}
const goalNames=[['fast','Быстрое похудение · −20%'],['slow','Плавное похудение · −12,5%'],['maintain','Поддержание веса'],['gain','Набор массы · +12,5%'],['bulk','Интенсивный набор · +20%']];
const activityLevels=[[1.2,'Сидячий'],[1.375,'Лёгкая активность'],[1.55,'Умеренная активность'],[1.725,'Высокая активность'],[1.9,'Ежедневные интенсивные тренировки']];
function profilePage(){let p=db.profile,g=calc(),week=g.delta*7/7700,month=g.delta*30/7700;
return '<div class="grid">'+card('Язык / Language / Мова','<label>'+tr('Язык / Language / Мова')+'<select id="languageSelect" aria-label="'+tr('Язык / Language / Мова')+'">'+Object.entries(LANGUAGE_NAMES).map(([code,label])=>'<option value="'+code+'" '+(code===appLanguage?'selected':'')+'>'+label+'</option>').join('')+'</select></label>')+card('Профиль','<form id="profileForm"><div class="fields">'+selectField('Пол','sex',[['m','Мужской'],['f','Женский']],p.sex)+field('Возраст','age','number',p.age,'min="18" max="100" required')+field('Рост, см','height','number',p.height,'min="100" max="250" required')+field('Вес, кг','weight','number',p.weight,'min="30" max="350" step="0.1" required')+selectField('Базовая активность','activity',activityLevels,p.activity)+selectField('Цель','goal',goalNames,p.goal)+'</div><hr class="divider"><h3>Целевые макронутриенты</h3><div class="fields section">'+selectField('Способ расчёта','macroMode',[['kg','Граммы на кг веса'],['percent','Проценты калорий']],p.macroMode)+field('Белки','p','number',p.p,'min="0" max="100" step="0.1" required')+field('Жиры','f','number',p.f,'min="0" max="100" step="0.1" required')+field('Углеводы (%)','c','number',p.c,'min="0" max="100" step="0.1" required')+'</div><p class="note">В режиме г/кг углеводы рассчитываются из оставшихся калорий. В режиме процентов сумма Б/Ж/У должна быть 100%.</p><hr class="divider"><h3>Вода и тренировки</h3><div class="fields section">'+field('Вода, мл на кг','waterRate','number',p.waterRate,'min="20" max="60" required')+field('Надбавка за тренировки, мл','waterExtra','number',p.waterExtra,'min="0" max="5000" required')+field('Цель воды вручную, мл (0 — авто)','waterGoal','number',p.waterGoal,'min="0" max="10000" required')+'</div><label class="check section"><input type="checkbox" name="eatBack" '+(p.eatBack?'checked':'')+'> Прибавлять сожжённые калории к дневной норме еды</label><div class="actions"><button class="primary">Сохранить профиль</button></div></form>','half')+
card('Расчёты','<div class="list">'+[['BMR',fmt(g.bmr)+' ккал'],['TDEE',fmt(g.tdee)+' ккал'],['Цель без тренировок',fmt(Math.round(g.tdee*(1+goals[p.goal])))+' ккал'],['Белки / жиры / углеводы',fmt(g.p)+' / '+fmt(g.f)+' / '+fmt(g.c)+' г'],['Вода',fmt(g.water)+' мл'],['Прогноз за неделю',(week>0?'+':'')+fmt(week)+' кг'],['Прогноз за 30 дней',(month>0?'+':'')+fmt(month)+' кг']].map(a=>'<div class="item"><span>'+a[0]+'</span><strong>'+a[1]+'</strong></div>').join('')+'</div><p class="note">Формула Миффлина — Сан Жеора. Прогноз приблизительный, из расчёта 7700 ккал на кг. Реальный вес меняется иначе. Для несовершеннолетних и при заболеваниях нормы стоит обсудить со специалистом.</p>','half')+
card('Экспорт / Импорт данных (JSON)','<p class="muted">Сохраните резервную копию или перенесите дневник на другое устройство. Импорт заменит текущие данные.</p><div class="actions section">'+button('Экспорт JSON','export','','primary')+button('Импорт JSON','import')+'<input id="importFile" type="file" accept=".json,application/json" class="hidden"></div>')+'</div>'}
function modal(title,body){$('modalTitle').textContent=tr(title);$('modalBody').innerHTML=body;$('modal').classList.remove('hidden');localizeTree($('modal'));$('modalBody').querySelector('input,select,button')?.focus()}
function closeModal(){if(typeof disposePhoto==='function')disposePhoto();$('modal').classList.add('hidden');$('modalBody').innerHTML=''}
const submit=label=>'<div class="actions"><button class="primary" type="submit">'+label+'</button>'+button('Отмена','close')+'</div>';
function pickFood(id){let f=findFood(id);if(!f)return;
modal(f.name,'<form id="pickForm" data-id="'+esc(id)+'"><p class="muted">'+foodInfo(f)+' / 100 г</p><div class="fields section">'+selectField('Приём пищи','meal',meals.map(m=>[m,m]),meals[0])+field('Вес, г','grams','number',f.serving||100,'min="0.1" max="100000" step="any" required')+field('Вес одной штуки / порции, г','unitWeight','number',f.serving||100,'min="0.1" max="100000" step="any" required')+field('Количество штук / порций','units','number',1,'min="0.01" max="10000" step="any" required')+'</div><p id="pickPreview" class="note"></p>'+submit('Добавить в дневник')+'</form>');updatePick()}
function updatePick(){let form=$('pickForm');if(!form)return;let f=findFood(form.dataset.id);$('pickPreview').textContent=foodInfo(scale(f,num(form.elements.grams.value)))}
function editFood(id){let e=peek().food.find(x=>x.id===id);if(!e)return;
modal('Изменить запись','<form id="editFoodForm" data-id="'+esc(id)+'"><p>'+esc(e.name)+'</p><div class="fields section">'+selectField('Приём пищи','meal',meals.map(m=>[m,m]),e.meal)+field('Вес, г','grams','number',e.grams,'min="0.1" max="100000" step="any" required')+'</div>'+submit('Сохранить')+'</form>')}
function productForm(id=''){let f=db.foods.find(x=>x.id===id);if(f?.kind==='recipe'){recipeForm(id);return}
modal(f?'Изменить продукт':'Новый продукт','<form id="productForm" data-id="'+esc(id)+'"><div class="fields">'+field('Название','name','text',f?.name||'','maxlength="100" required')+field('Ккал / 100 г','k','number',f?.k??0,'min="0" max="1000" step="any" required')+field('Белки / 100 г','p','number',f?.p??0,'min="0" max="100" step="any" required')+field('Жиры / 100 г','f','number',f?.f??0,'min="0" max="100" step="any" required')+field('Углеводы / 100 г','c','number',f?.c??0,'min="0" max="100" step="any" required')+'</div>'+submit('Сохранить')+'</form>')}
let recipeDraft=[];
function recipeForm(id=''){let f=db.foods.find(x=>x.id===id);recipeDraft=f?.ingredients?f.ingredients.map(x=>({...x})):[];
modal(f?'Изменить рецепт':'Новый рецепт','<form id="recipeForm" data-id="'+esc(id)+'"><div class="fields">'+field('Название','name','text',f?.name||'','maxlength="100" required')+field('Вес готового блюда, г','yield','number',f?.yield||'','min="0.1" max="100000" step="any" required')+field('Количество порций','portions','number',f?.portions||1,'min="1" max="1000" step="1" required')+'</div><div class="section"><h3>Ингредиенты</h3><div class="fields">'+selectField('Продукт','ingredient',allFoods().filter(x=>x.id!==id&&x.kind!=='recipe'&&x.kind!=='catalogRecipe').map(x=>[x.id,x.name]),'b0')+field('Вес, г','ingredientGrams','number',100,'min="0.1" max="100000" step="any"')+'</div><div class="actions">'+button('+ Добавить ингредиент','addIngredient')+'</div><div id="ingredientList"></div><p id="recipePreview" class="note"></p></div>'+submit('Сохранить рецепт')+'</form>');renderIngredients()}
function recipeTotal(){return sum(recipeDraft.map(x=>scale(x.snapshot,x.grams)))}
function renderIngredients(){let el=$('ingredientList');if(!el)return;el.innerHTML=recipeDraft.map((x,i)=>'<div class="item"><span>'+esc(x.name)+' · '+fmt(x.grams)+' г</span>'+button('×','removeIngredient',i)+'</div>').join('');updateRecipe()}
function updateRecipe(){let form=$('recipeForm');if(!form)return;let y=num(form.elements.yield.value),n=num(form.elements.portions.value),t=recipeTotal();$('recipePreview').textContent=y>0&&n>0? 'На 100 г: '+foodInfo(scale(t,10000/y))+' · На порцию: '+foodInfo(scale(t,100/n)):'Укажите вес готового блюда и число порций.'}
function nameForm(kind){let isTemplate=kind==='template',isPR=kind==='pr';
let title=isTemplate?'Шаблон тренировки':isPR?'Личный максимум':kind==='exercise'?'Добавить упражнение':'Новая тренировка';
modal(title,'<form id="nameForm" data-kind="'+kind+'"><div class="fields">'+field(isPR?'Упражнение':'Название','name','text','','maxlength="100" required')+(isPR?field('Вес, кг','weight','number',100,'min="0.1" max="1000" step="0.1" required')+field('Дата','date','date',selected,'required'):isTemplate?field('Упражнения через запятую','exercises','text','','maxlength="500" required'):'')+'</div>'+submit('Сохранить')+'</form>')}
function makeWorkout(name,exercises=[]){let w={id:uid(),name,exercises:exercises.map(n=>({name:n,sets:[{weight:0,reps:8,done:false}]}))};day().workouts.push(w);return w}
let exerciseTarget='';
function workoutById(id){return day().workouts.find(w=>w.id===id)}
let timerEnd=0,timerInterval;
function startTimer(){timerEnd=Date.now()+90000;$('timer').classList.remove('hidden');clearInterval(timerInterval);tick();timerInterval=setInterval(tick,250)}
function tick(){let s=Math.max(0,Math.ceil((timerEnd-Date.now())/1000));$('clock').textContent=String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');if(!s){stopTimer();toast('Отдых завершён')}}
function stopTimer(){clearInterval(timerInterval);$('timer').classList.add('hidden')}
function commit(){save();render()}
function removeFrom(arr,id){let i=arr.findIndex(x=>x.id===id);if(i>=0)arr.splice(i,1)}
function exportData(){let blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='ritm-'+dateKey()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function recordPR(w){for(let e of w.exercises){let weight=Math.max(0,...e.sets.filter(s=>s.done&&s.reps>0&&s.type!=='Разминка').map(s=>num(s.weight)));if(!weight)continue;let old=db.prs.find(r=>r.name.toLowerCase()===e.name.toLowerCase());if(!old||weight>old.weight){if(old){old.weight=weight;old.date=selected}else db.prs.push({id:uid(),name:e.name,weight,date:selected})}}}
function onAction(act,id){
switch(act){
case 'weightMinus':
case 'weightPlus':{
let [w,i,j]=id.split('|'),work=workoutById(w),s=work?.exercises[+i]?.sets[+j];
if(s){s.weight=Math.max(0,Math.min(1000,round(num(s.weight)+(act==='weightPlus'?2.5:-2.5))));if(s.done)recordPR(work);commit()}break
}
case 'prev':selected=shiftDate(selected,-1);render();break;
case 'next':selected=shiftDate(selected,1);render();break;
case 'today':selected=dateKey();render();break;
case 'goFood':tab=1;render();break;
case 'goActivity':tab=2;render();break;
case 'close':closeModal();break;
case 'water':day().water.push(num(id));commit();break;
case 'waterCustom':modal('Добавить воду','<form id="waterForm">'+field('Объём, мл','amount','number',300,'min="1" max="10000" required')+submit('Добавить')+'</form>');break;
case 'waterUndo':if(peek().water.length){day().water.pop();commit()}else toast('Нет записи для отмены');break;
case 'pickFood':pickFood(id);break;
case 'catalogDetail':catalogDetail(id);break;
case 'editFood':editFood(id);break;
case 'removeFood':removeFrom(day().food,id);commit();break;
case 'newProduct':productForm();break;
case 'newRecipe':recipeForm();break;
case 'editProduct':productForm(id);break;
case 'removeProduct':if(confirm(tr('Удалить продукт из вашей базы? Записи дневника сохранятся.'))){removeFrom(db.foods,id);commit()}break;
case 'addIngredient':{let f=$('recipeForm'),g=num(f.elements.ingredientGrams.value),item=findFood(f.elements.ingredient.value);if(!item||g<=0||!f.elements.ingredientGrams.reportValidity())break;recipeDraft.push({id:item.id,name:item.name,grams:g,snapshot:{k:item.k,p:item.p,f:item.f,c:item.c}});renderIngredients();break}
case 'removeIngredient':recipeDraft.splice(num(id),1);renderIngredients();break;
case 'newWorkout':nameForm('workout');break;
case 'newTemplate':nameForm('template');break;
case 'newPR':nameForm('pr');break;
case 'startTemplate':{let t=db.templates.find(x=>x.id===id);if(t){makeWorkout(t.name,t.exercises);commit()}break}
case 'removeTemplate':removeFrom(db.templates,id);commit();break;
case 'removePR':removeFrom(db.prs,id);commit();break;
case 'removeActivity':removeFrom(day().activity,id);commit();break;
case 'removeWorkout':if(confirm(tr('Удалить тренировку за выбранный день?'))){removeFrom(day().workouts,id);commit()}break;
case 'addExercise':exerciseTarget=id;nameForm('exercise');break;
case 'addSet':{let [w,i]=id.split('|'),e=workoutById(w)?.exercises[+i];if(e){let s=e.sets.at(-1)||{weight:0,reps:8};e.sets.push({weight:s.weight,reps:s.reps,done:false});commit()}break}
case 'removeSet':{let [w,i,j]=id.split('|'),e=workoutById(w)?.exercises[+i];if(e){e.sets.splice(+j,1);commit()}break}
case 'rest':startTimer();break;
case 'timerAdd':if(timerEnd){timerEnd+=30000;tick()}break;
case 'timerStop':stopTimer();timerEnd=0;break;
case 'export':exportData();break;
case 'import':$('importFile').click();break;
}}
document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.tab!==undefined){tab=+b.dataset.tab;render();return}if(b.dataset.act)onAction(b.dataset.act,b.dataset.id||'')});
$('date').addEventListener('change',e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){selected=e.target.value;render()}});
document.addEventListener('input',e=>{let t=e.target;if(t.id==='catalogSearch')$('catalogResults').innerHTML=catalogRows();if(t.id==='foodSearch')$('foodResults').innerHTML=foodRows(t.value);
let f=t.closest('form');if(f?.id==='pickForm'){if(t.name==='unitWeight'||t.name==='units')f.elements.grams.value=round(num(f.elements.unitWeight.value)*num(f.elements.units.value),3);updatePick()}
if(f?.id==='recipeForm')updateRecipe();
});
document.addEventListener('change',async e=>{let t=e.target;if(t.id==='languageSelect'){setLanguage(t.value);$('languageSelect')?.focus();return}if(t.id==='catalogFilter')$('catalogResults').innerHTML=catalogRows();
if(t.dataset.workMinutes){let w=workoutById(t.dataset.workMinutes);if(w&&t.checkValidity()&&t.value){w.minutes=num(t.value);commit()}else if(w)t.value=w.minutes??45;return}
if(t.dataset.set?.endsWith('|type')){let [w,i,j]=t.dataset.set.split('|'),s=workoutById(w)?.exercises[+i]?.sets[+j];if(s&&setKinds.includes(t.value)){s.type=t.value;commit()}return}
if(t.dataset.set){let [w,i,j,k]=t.dataset.set.split('|'),work=workoutById(w),s=work?.exercises[+i]?.sets[+j];if(!s)return;if(k==='done'){s.done=t.checked;if(s.done)recordPR(work)}else{if(!t.checkValidity()||t.value===''){t.value=s[k];return}s[k]=num(t.value);if(s.done)recordPR(work)}save();if(k==='done')render();return}
if(t.closest('form')?.id==='profileForm'&&t.name==='macroMode'){let f=t.form;if(t.value==='percent'){f.elements.p.value=30;f.elements.f.value=25;f.elements.c.value=45}else{f.elements.p.value=1.6;f.elements.f.value=0.8;f.elements.c.value=0}}
if(t.id==='importFile'&&t.files[0]){try{let x=JSON.parse(await t.files[0].text());validateImport(x);if(!confirm(tr('Заменить текущие данные импортированной копией?'))){t.value='';return}db=x;save();render();toast('Данные импортированы')}catch(err){toast(tr('Не удалось импортировать файл: ')+tr(err.message));t.value=''}}
});
document.addEventListener('submit',e=>{let f=e.target;if(!f.id)return;e.preventDefault();let v=Object.fromEntries(new FormData(f)),id=f.dataset.id||'';
switch(f.id){
case 'walkForm':day().walk={steps:num(v.steps),km:v.km===''?null:num(v.km),k:v.k===''?null:num(v.k)};break;
case 'cardioForm':{
let kind=cardioKinds.find(a=>a[0]===v.type),factor={light:.75,medium:1,hard:1.25}[v.intensity];
if(!kind||!factor)return;
if(v.type==='Другое'&&!v.custom.trim()){toast('Укажите название кардио');return}
let minutes=num(v.minutes),k=kind[1]*factor*3.5*db.profile.weight/200*minutes;
day().activity.push({id:uid(),name:v.custom.trim()||v.type,minutes,k:round(k),km:v.km===''?null:num(v.km),pulse:num(v.pulse),speed:num(v.speed),intensity:v.intensity});break
}
case 'pickForm':{let item=findFood(id);if(!item)return;day().food.push({id:uid(),name:item.name,meal:v.meal,grams:num(v.grams),snapshot:{k:item.k,p:item.p,f:item.f,c:item.c}});break}
case 'editFoodForm':{let item=day().food.find(x=>x.id===id);if(item){item.grams=num(v.grams);item.meal=v.meal}break}
case 'waterForm':day().water.push(num(v.amount));break;
case 'productForm':{let item={id:id||uid(),kind:'custom',name:v.name.trim(),k:num(v.k),p:num(v.p),f:num(v.f),c:num(v.c)};if(!item.name){toast('Введите название');return}if(id)db.foods=db.foods.map(x=>x.id===id?item:x);else db.foods.push(item);break}
case 'recipeForm':{if(!recipeDraft.length){toast('Добавьте ингредиенты');return}let y=num(v.yield),n=num(v.portions),t=recipeTotal(),item={id:id||uid(),kind:'recipe',name:v.name.trim(),...scale(t,10000/y),yield:y,portions:n,serving:y/n,ingredients:recipeDraft.map(x=>({...x}))};if(!item.name)return;if(id)db.foods=db.foods.map(x=>x.id===id?item:x);else db.foods.push(item);break}
case 'activityForm':{let a=activityTypes.find(x=>x[0]===v.type);if(v.type==='Своя активность'&&(v.k===''||!v.custom.trim())){toast('Укажите название и калории своей активности');return}let k=v.k===''?a[1]*3.5*db.profile.weight/200*num(v.minutes):num(v.k);day().activity.push({id:uid(),name:v.custom.trim()||v.type,minutes:num(v.minutes),k:round(k)});save();render();toast('Активность добавлена');return}
case 'profileForm':{if(v.macroMode==='percent'&&Math.abs(num(v.p)+num(v.f)+num(v.c)-100)>0.01){toast('Сумма процентов должна быть 100%');return}
let p={...db.profile,sex:v.sex,age:num(v.age),height:num(v.height),weight:num(v.weight),activity:num(v.activity),goal:v.goal,macroMode:v.macroMode,p:num(v.p),f:num(v.f),c:num(v.c),waterRate:num(v.waterRate),waterExtra:num(v.waterExtra),waterGoal:num(v.waterGoal),eatBack:!!v.eatBack};
if(p.macroMode==='kg'){let bmr=10*p.weight+6.25*p.height-5*p.age+(p.sex==='m'?5:-161),target=bmr*p.activity*(1+goals[p.goal]);if(p.weight*(p.p*4+p.f*9)>target){toast('Белки и жиры превышают целевую калорийность');return}}
db.profile=p;save();render();toast('Профиль сохранён');return}
case 'nameForm':{let name=v.name.trim(),kind=f.dataset.kind;if(!name){toast('Введите название');return}if(kind==='workout')makeWorkout(name);if(kind==='exercise'){let w=workoutById(exerciseTarget);if(w)w.exercises.push({name,sets:[{weight:0,reps:8,done:false}]})}if(kind==='template'){let ex=v.exercises.split(',').map(x=>x.trim()).filter(Boolean);if(!ex.length){toast('Укажите упражнения');return}db.templates.push({id:uid(),name,exercises:ex})}if(kind==='pr'){let r=db.prs.find(x=>x.name.toLowerCase()===name.toLowerCase());let data={id:r?.id||uid(),name,weight:num(v.weight),date:v.date};if(r)Object.assign(r,data);else db.prs.push(data)}break}
default:return;
}
closeModal();commit();toast('Сохранено');
});
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal()});
function validateImport(x){
const fail=()=>{throw Error('Неверный формат резервной копии')};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const str=v=>typeof v==='string'&&v.length>0&&v.length<=1000;
const number=(v,min=0,max=1000000)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const id=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(new Date(v+'T12:00:00').getTime());
const arr=(v,fn)=>Array.isArray(v)&&v.length<=100000&&v.every(fn);
const macros=v=>obj(v)&&['k','p','f','c'].every(k=>number(v[k]));
if(!obj(x)||x.version!==1||!obj(x.profile)||!obj(x.days)||!Array.isArray(x.foods)||!Array.isArray(x.templates)||!Array.isArray(x.prs))fail();
let p=x.profile;
if(!['m','f'].includes(p.sex)||!number(p.age,18,100)||!number(p.height,100,250)||!number(p.weight,30,350)||!activityLevels.some(a=>a[0]===p.activity)||!Object.hasOwn(goals,p.goal)||!['kg','percent'].includes(p.macroMode)||!['p','f','c'].every(k=>number(p[k],0,100))||!number(p.waterRate,20,60)||!number(p.waterExtra,0,5000)||!number(p.waterGoal,0,10000)||typeof p.eatBack!=='boolean')fail();
if(p.macroMode==='percent'&&Math.abs(p.p+p.f+p.c-100)>.01)fail();
if(!arr(x.foods,f=>obj(f)&&id(f.id)&&str(f.name)&&macros(f)&&['custom','recipe'].includes(f.kind)&&(f.kind!=='recipe'||(number(f.yield,.1)&&number(f.portions,1)&&number(f.serving,.0001)&&arr(f.ingredients,i=>obj(i)&&id(i.id)&&str(i.name)&&number(i.grams,.1)&&macros(i.snapshot))))))fail();
if(!arr(x.templates,t=>obj(t)&&id(t.id)&&str(t.name)&&arr(t.exercises,str)))fail();
if(!arr(x.prs,r=>obj(r)&&id(r.id)&&str(r.name)&&number(r.weight,.1,1000)&&date(r.date)))fail();
for(let [d,v] of Object.entries(x.days)){
if(!date(d)||!obj(v)||!arr(v.food,e=>obj(e)&&id(e.id)&&str(e.name)&&meals.includes(e.meal)&&number(e.grams,.1)&&macros(e.snapshot))||!arr(v.water,n=>number(n,1,10000))||!arr(v.activity,a=>obj(a)&&id(a.id)&&str(a.name)&&number(a.minutes,1,1440)&&number(a.k))||!arr(v.workouts,w=>obj(w)&&id(w.id)&&str(w.name)&&arr(w.exercises,e=>obj(e)&&str(e.name)&&arr(e.sets,s=>obj(s)&&number(s.weight,0,1000)&&number(s.reps,1,1000)&&typeof s.done==='boolean'))))fail();
}
}
const cardioKinds=[['Бег',8],['Быстрая ходьба',4.3],['Велосипед',6],['Гребля',7],['Плавание',6],['Эллипсоид',5],['Скакалка',10],['Другое',4]];
const setKinds=['Разминка','Рабочий','Дропсет','До отказа'];
function walkStats(d=peek()){
let s=d.walk||{},steps=num(s.steps),km=s.km==null?steps*db.profile.height*.415/100000:num(s.km);
return {steps,km,k:s.k==null ? .5*db.profile.weight*km : num(s.k)};
}
function strengthStats(w){
let sets=w.exercises.flatMap(e=>e.sets).filter(s=>s.done);
return {tonnage:sets.reduce((a,s)=>a+num(s.weight)*num(s.reps),0),k:sets.length?5*3.5*db.profile.weight/200*num(w.minutes??45):0};
}
function activityCalories(d=peek()){
return walkStats(d).k+d.activity.reduce((a,b)=>a+num(b.k),0)+d.workouts.reduce((a,w)=>a+strengthStats(w).k,0);
}
function activityPage(){
let d=peek(),walk=walkStats(d),saved=d.walk||{},total=activityCalories(d);
let walking=card('Ходьба за день','<form id="walkForm"><div class="fields">'+
field('Шаги','steps','number',walk.steps,'min="0" max="200000" required')+
field('Дистанция, км (пусто — авто)','km','number',saved.km??'','min="0" max="200" step="any"')+
field('Ккал (пусто — авто)','k','number',saved.k??'','min="0" max="20000" step="any"')+
'</div><div class="actions"><button class="primary">Сохранить ходьбу</button></div></form><p class="note">Оценка: '+fmt(walk.km)+' км · '+fmt(walk.k)+' ккал. Длина шага рассчитывается по росту.</p>','half');
let cardio=card('Кардио','<form id="cardioForm"><div class="fields">'+
selectField('Тип','type',cardioKinds.map(a=>[a[0],a[0]]),cardioKinds[0][0])+
field('Минуты','minutes','number',30,'min="1" max="1440" required')+
field('Дистанция, км','km','number','','min="0" max="500" step="any"')+
selectField('Интенсивность','intensity',[['light','Лёгкая'],['medium','Средняя'],['hard','Высокая']],'medium')+
field('Средний пульс, уд/мин','pulse','number','','min="30" max="250"')+
field('Средняя скорость, км/ч','speed','number','','min="0" max="100" step="any"')+
field('Название для «Другое»','custom','text','','maxlength="80"')+
'</div><div class="actions"><button class="primary">Добавить кардио</button></div></form>'+
(d.activity.length?d.activity.map(a=>'<div class="item"><div><strong>'+esc(a.name)+'</strong><br><small>'+fmt(a.minutes)+' мин · '+fmt(a.k)+' ккал'+(a.km!=null?' · '+fmt(a.km)+' км':'')+(a.pulse?' · '+fmt(a.pulse)+' уд/мин':'')+(a.speed?' · '+fmt(a.speed)+' км/ч':'')+'</small></div>'+button('Удалить','removeActivity',a.id)+'</div>').join(''):'<p class="empty">Кардио за день нет</p>'),'half');
let training=card('Силовые тренировки','<div class="actions">'+button('+ Тренировка','newWorkout','','primary')+button('+ Шаблон','newTemplate')+'</div>'+
db.templates.map(t=>'<div class="item"><div>'+esc(t.name)+'<br><small>'+esc(t.exercises.join(', '))+'</small></div><div class="actions">'+button('Начать','startTemplate',t.id)+button('×','removeTemplate',t.id)+'</div></div>').join('')+
d.workouts.map(workoutHTML).join(''));
let records=card('Личные рекорды','<div class="actions">'+button('+ Записать PR','newPR')+'</div>'+
db.prs.map(r=>'<div class="item"><div>'+esc(r.name)+'<br><small>'+esc(r.date)+'</small></div><div class="actions"><strong>'+fmt(r.weight)+' кг</strong>'+button('×','removePR',r.id)+'</div></div>').join(''),'half');
return '<div class="grid">'+card('Расход за день','<strong class="big">'+fmt(total)+' ккал</strong><p class="note">Оценка по ходьбе, кардио и силовым тренировкам.</p>')+walking+cardio+training+records+estimatedRecords()+'</div>';
}
function workoutHTML(w){
let stats=strengthStats(w);
return '<div class="subpanel"><div class="between"><h3>'+esc(w.name)+'</h3>'+button('Удалить','removeWorkout',w.id)+'</div>'+
'<p class="note">Тоннаж: '+fmt(stats.tonnage)+' кг · '+fmt(stats.k)+' ккал</p>'+
'<label>Длительность, мин<input type="number" min="1" max="600" value="'+num(w.minutes??45)+'" data-work-minutes="'+esc(w.id)+'"></label>'+
w.exercises.map((e,i)=>'<div class="section"><div class="between"><strong>'+esc(e.name)+'</strong>'+button('+ Подход','addSet',w.id+'|'+i)+'</div>'+
'<small>1ПМ: '+fmt(estimate(e))+' кг'+(previousExercise(e.name,w.id)!==null?' · ранее '+fmt(previousExercise(e.name,w.id))+' кг':'')+'</small>'+
e.sets.map((s,j)=>{let key=w.id+'|'+i+'|'+j;return '<div class="setrow"><small>'+(j+1)+'</small>'+
'<input aria-label="Вес" type="number" min="0" max="1000" step="0.1" value="'+num(s.weight)+'" data-set="'+esc(key+'|weight')+'">'+
'<input aria-label="Повторения" type="number" min="1" max="1000" value="'+num(s.reps)+'" data-set="'+esc(key+'|reps')+'">'+
'<input aria-label="Выполнено" type="checkbox" '+(s.done?'checked':'')+' data-set="'+esc(key+'|done')+'">'+button('◷','rest')+button('×','removeSet',key)+'</div>'+
'<div class="setdetail"><select aria-label="Тип подхода" data-set="'+esc(key+'|type')+'">'+setKinds.map(k=>'<option value="'+esc(k)+'" '+(k===(s.type||'Рабочий')?'selected':'')+'>'+esc(k)+'</option>').join('')+'</select>'+
'<div class="actions">'+button('−2,5','weightMinus',key)+button('+2,5','weightPlus',key)+'</div></div>'}).join('')+'</div>').join('')+
'<div class="actions">'+button('+ Упражнение','addExercise',w.id)+'</div></div>';
}
render();
document.documentElement.lang=appLanguage;
document.title=tr('Ритм — дневник питания и тренировок');
const initialManifest=document.querySelector('link[rel="manifest"]');if(initialManifest&&appLanguage!=='ru')initialManifest.href='manifest-'+appLanguage+'.webmanifest';
localizeTree(document.body);
let installPrompt=null;
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installPrompt=event;
});
window.addEventListener('appinstalled',()=>{
  installPrompt=null;
  $('installApp').classList.add('hidden');
  toast('Ритм установлен');
});
$('installApp').addEventListener('click',async()=>{
  if(installPrompt){
    const prompt=installPrompt;
    installPrompt=null;
    await prompt.prompt();
    return;
  }
  modal('Установка приложения','<p>На Android откройте меню Chrome и выберите «Установить приложение» или «Добавить на главный экран».</p><p class="section">На iPhone откройте сайт в Safari, нажмите «Поделиться» и выберите «На экран Домой».</p><div class="actions">'+button('Понятно','close','','primary')+'</div>');
});
if('serviceWorker' in navigator && window.isSecureContext && location.protocol!=='file:'){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./sw.js?v=7').catch(error=>console.warn('Не удалось включить офлайн-режим',error));
  });
}
