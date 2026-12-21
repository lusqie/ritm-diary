import {foodLabels,foodGroups} from './photo-labels.js';
let vision,processor,vectors;
const model='Xenova/clip-vit-base-patch32';
function normalize(data){
  const norm=Math.hypot(...data);
  return Float32Array.from(data,x=>x/norm);
}
async function initialize(){
  if(vision)return;
  const {CLIPVisionModelWithProjection,AutoProcessor,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js');
  env.allowLocalModels=false;
  env.backends.onnx.wasm.numThreads=1;
  const response=await fetch('./photo-embeddings.json');
  if(!response.ok)throw Error('Не удалось загрузить признаки продуктов');
  vectors=(await response.json()).map(row=>Float32Array.from(row));
  if(vectors.length!==foodLabels.length)throw Error('Несовместимая версия списка продуктов');
  processor=await AutoProcessor.from_pretrained(model);
  vision=await CLIPVisionModelWithProjection.from_pretrained(model,{
    device:'wasm',dtype:'q8',
    progress_callback:p=>{
      if(p.status==='progress'&&p.file?.endsWith('.onnx')&&p.total)
        self.postMessage({type:'status',text:'Загрузка модели: '+Math.round(100*p.loaded/p.total)+'%'});
    }
  });
}
function similarity(image,text){
  let score=0;
  for(let i=0;i<image.length;i++)score+=image[i]*text[i];
  return score;
}
self.onmessage=async({data})=>{
  if(data.type!=='classify')return;
  try{
    self.postMessage({type:'status',text:'Загрузка модели распознавания…'});
    await initialize();
    const scores=[];
    for(let i=0;i<data.views.length;i++){
      self.postMessage({type:'status',text:'Анализ части фото '+(i+1)+' из '+data.views.length+'…'});
      const url=URL.createObjectURL(data.views[i]);
      try{
        const {RawImage}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js');
        const image=await RawImage.read(url);
        const input=await processor(image);
        const {image_embeds}=await vision(input);
        const normalized=normalize(image_embeds.data);
        scores.push(vectors.map(v=>similarity(normalized,v)));
      }finally{URL.revokeObjectURL(url)}
    }
    // A food may occupy only one part of the plate. Include local views in the ranking.
    const ranked=foodLabels.map(([key],i)=>({
      key,score:Math.max(...scores.slice(1).map(s=>s[i]),scores[0][i])+0.25*scores[0][i]
    })).sort((a,b)=>b.score-a.score);
    const groups=Object.entries(foodGroups).map(([name,keys])=>({
      name,items:ranked.filter(r=>keys.includes(r.key))
    })).filter(g=>g.items.length).sort((a,b)=>b.items[0].score-a.items[0].score);
    // Show alternatives from two likely categories without committing a guess.
    const results=groups.slice(0,2).flatMap(g=>{
      const keys=foodGroups[g.name];
      const ordered=[...g.items.slice(0,2).map(r=>r.key),...keys];
      return [...new Set(ordered)].slice(0,5).map(key=>({key,group:g.name}));
    });
    self.postMessage({type:'results',results});
  }catch(error){
    self.postMessage({type:'error',message:String(error?.message||error)});
  }
};
