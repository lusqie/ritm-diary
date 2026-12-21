let classifier;
self.onmessage=async({data})=>{
  try{
    if(data.type!=='classify')return;
    self.postMessage({type:'status',text:'Загрузка модели. Первый запуск может занять несколько минут.'});
    if(!classifier){
      const {pipeline,env}=await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js');
      env.allowLocalModels=false;
      env.backends.onnx.wasm.numThreads=1;
      classifier=await pipeline('image-classification','onnx-community/swin-finetuned-food101-ONNX',{
        device:'wasm',dtype:'q8',
        progress_callback:p=>{
          if(p.status==='progress'&&p.file?.endsWith('.onnx')&&p.total){
            self.postMessage({type:'status',text:'Загрузка модели: '+Math.round(100*p.loaded/p.total)+'%'});
          }
        }
      });
    }
    self.postMessage({type:'status',text:'Распознаём блюдо…'});
    const url=URL.createObjectURL(data.file);
    try{
      const results=await classifier(url,{top_k:5});
      self.postMessage({type:'results',results});
    }finally{URL.revokeObjectURL(url)}
  }catch(error){
    self.postMessage({type:'error',message:String(error?.message||error)});
  }
};
