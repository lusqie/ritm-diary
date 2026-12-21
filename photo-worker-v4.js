importScripts('./photo-labels-v4.js','./ai/ort.wasm.min.js');
let session, vectors;
const aiBase=new URL('./ai/',self.location.href).href;
ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=aiBase;
function similarity(a,b){
  let n=0,d=0;
  for(let i=0;i<a.length;i++){n+=a[i]*b[i];d+=a[i]*a[i]}
  return n/Math.sqrt(d||1);
}
async function loadModel(){
  if(session)return;
  const response=await fetch('./photo-embeddings.json?v=4');
  if(!response.ok)throw Error('Не удалось загрузить список продуктов');
  vectors=(await response.json()).map(v=>Float32Array.from(v));
  if(vectors.length!==foodLabels.length)throw Error('Несовместимый список продуктов');
  let cache;
  try{cache=await caches.open('ritm-model-v4')}catch{}
  const url=aiBase+'vision.onnx';
  let model;
  try{model=await cache?.match(url)}catch{}
  if(!model){
    const download=await fetch(url);
    if(!download.ok)throw Error('Не удалось скачать модель');
    const total=Number(download.headers.get('content-length'))||0;
    if(download.body&&total){
      const reader=download.body.getReader(),chunks=[];
      let received=0;
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        chunks.push(value);received+=value.length;
        self.postMessage({type:'status',text:'Загрузка модели: '+Math.min(100,Math.round(received/total*100))+'%'});
      }
      const blob=new Blob(chunks,{type:'application/octet-stream'});
      model=new Response(blob);
    }else model=download;
    try{if(cache)await cache.put(url,model.clone())}catch(e){console.warn('Не удалось сохранить модель для офлайн-режима',e)}
  }
  self.postMessage({type:'status',text:'Подготовка модели…'});
  session=await ort.InferenceSession.create(await model.arrayBuffer(),{executionProviders:['wasm']});
}
self.onmessage=async({data})=>{
  if(data.type!=='classify')return;
  try{
    self.postMessage({type:'status',text:'Загрузка модели…'});
    await loadModel();
    const scores=[];
    for(let i=0;i<data.views.length;i++){
      self.postMessage({type:'status',text:'Анализ части фото '+(i+1)+' из '+data.views.length+'…'});
      const input=new ort.Tensor('float32',data.views[i], [1,3,224,224]);
      const output=await session.run({[session.inputNames[0]]:input});
      const image=output[session.outputNames[0]].data;
      if(image.length!==512)throw Error('Неожиданный размер результата модели');
      scores.push(vectors.map(v=>similarity(image,v)));
    }
    const ranked=foodLabels.map(([key],i)=>({
      key,score:Math.max(...scores.slice(1).map(s=>s[i]),scores[0][i])+0.25*scores[0][i]
    })).sort((a,b)=>b.score-a.score);
    const groups=Object.entries(foodGroups).map(([name,keys])=>({
      name,items:ranked.filter(r=>keys.includes(r.key))
    })).filter(g=>g.items.length).sort((a,b)=>b.items[0].score-a.items[0].score);
    const results=groups.slice(0,2).flatMap(g=>{
      const ordered=[...g.items.slice(0,2).map(r=>r.key),...foodGroups[g.name]];
      return [...new Set(ordered)].slice(0,5).map(key=>({key,group:g.name}));
    });
    self.postMessage({type:'results',results});
  }catch(error){
    self.postMessage({type:'error',message:String(error?.message||error)});
  }
};
