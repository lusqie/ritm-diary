// Approximate surface-based portions. The plate diameter and food depth are assumptions.
const portionFactors={
  'Крупы и бобовые':1.35,'Мясо и птица':1.85,'Рыба':1.7,
  'Яйца и молочные':1.55,'Овощи и салаты':0.85,'Фрукты':1.0,'Другие блюда':1.3
};
function locatePlate(image){
  const w=image.naturalWidth,h=image.naturalHeight,scale=Math.min(1,240/Math.max(w,h));
  const cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale));
  const canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,cw,ch);
  const rgba=ctx.getImageData(0,0,cw,ch).data,gray=new Float32Array(cw*ch);
  for(let i=0;i<gray.length;i++)gray[i]=.299*rgba[i*4]+.587*rgba[i*4+1]+.114*rgba[i*4+2];
  const sample=(x,y)=>gray[Math.max(0,Math.min(ch-1,Math.round(y)))*cw+Math.max(0,Math.min(cw-1,Math.round(x)))];
  const short=Math.min(cw,ch);
  let best=null;
  for(const cx of [.4,.45,.5,.55,.6])for(const cy of [.4,.45,.5,.55,.6])
    for(const size of [.25,.28,.31,.34,.37,.40,.43,.46,.49])
      for(const aspect of [.6,.75,.88,1]){
        const rx=short*size,ry=rx*aspect,x=cx*cw,y=cy*ch;
        if(x-rx<1||y-ry<1||x+rx>=cw-1||y+ry>=ch-1)continue;
        let strength=0,covered=0;
        for(let k=0;k<48;k++){
          const t=k*Math.PI/24,dx=Math.cos(t),dy=Math.sin(t);
          const diff=Math.abs(sample(x+(rx+2)*dx,y+(ry+2)*dy)-sample(x+(rx-2)*dx,y+(ry-2)*dy));
          strength+=Math.min(70,diff);if(diff>20)covered++;
        }
        const coverage=covered/48;
        const score=strength/48*(.5+.5*coverage)+(size-.38)*35-(1-aspect)*18-Math.hypot(cx-.5,cy-.5)*12;
        if(!best||score>best.score)best={cx,cy,size,aspect,score,coverage};
      }
  const found=best&&best.score>13&&best.coverage>.52;
  const b=found?best:{cx:.5,cy:.5,size:.4,aspect:1};
  return {w,h,cx:b.cx*w,cy:b.cy*h,rx:b.size*Math.min(w,h),ry:b.size*b.aspect*Math.min(w,h),found:!!found};
}
function drawPlate(plate){
  const svg=$('plateOverlay'),ellipse=$('plateEllipse');
  if(!svg||!ellipse||!plate)return;
  svg.setAttribute('viewBox','0 0 '+plate.w+' '+plate.h);
  for(const [k,v] of Object.entries({cx:plate.cx,cy:plate.cy,rx:plate.rx,ry:plate.ry}))ellipse.setAttribute(k,v);
}
function plateControls(plate){
  const short=Math.min(plate.w,plate.h);
  $('plateX').value=100*plate.cx/plate.w;$('plateY').value=100*plate.cy/plate.h;
  $('plateSize').value=100*plate.rx/short;$('plateAspect').value=100*plate.ry/plate.rx;
  drawPlate(plate);
}
function adjustPlate(plate){
  plate.cx=plate.w*num($('plateX').value)/100;plate.cy=plate.h*num($('plateY').value)/100;
  plate.rx=Math.min(plate.w,plate.h)*num($('plateSize').value)/100;
  plate.ry=plate.rx*num($('plateAspect').value)/100;
  drawPlate(plate);
}
function portionTiles(image,tensor){
  const w=image.naturalWidth,h=image.naturalHeight,side=Math.min(w,h,Math.max(w,h)/5*1.25);
  const tiles=[];
  for(let y=0;y<5;y++)for(let x=0;x<5;x++){
    const cx=(x+.5)*w/5,cy=(y+.5)*h/5;
    const sx=Math.max(0,Math.min(w-side,cx-side/2)),sy=Math.max(0,Math.min(h-side,cy-side/2));
    tiles.push(tensor(image,sx,sy,side,side));
  }
  return tiles;
}
function insideTileFraction(plate,index){
  const col=index%5,row=Math.floor(index/5);
  let count=0;
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
    const px=(col+(x+.5)/4)*plate.w/5,py=(row+(y+.5)/4)*plate.h/5;
    if(((px-plate.cx)/plate.rx)**2+((py-plate.cy)/plate.ry)**2<=1)count++;
  }
  return count/16;
}
function softWeights(values,temp=.018){
  const max=Math.max(...values),weights=values.map(v=>Math.exp((v-max)/temp)),total=weights.reduce((a,b)=>a+b,0);
  return weights.map(v=>v/total);
}
function estimatePortions(state,keys){
  if(!state?.grid||!state.plate||!keys.length)return {};
  const {labels,groups,tiles}=state.grid,plate=state.plate,diameter=num($('plateDiameter').value);
  if(diameter<12||diameter>45)return {};
  const unique=[...new Set(keys)].filter(k=>labels.includes(k)),groupNames=[...new Set(groups)];
  const areas=Object.fromEntries(unique.map(k=>[k,0]));
  let total=0;
  tiles.forEach((scores,i)=>{
    const coverage=insideTileFraction(plate,i);
    if(!coverage)return;
    total+=coverage;
    const groupScores=groupNames.map(g=>Math.max(...groups.map((v,j)=>v===g?scores[j]:-Infinity)));
    const bg=Math.max(...scores.slice(labels.length));
    const weights=softWeights([...groupScores,bg]);
    for(let g=0;g<groupNames.length;g++){
      const members=unique.filter(k=>groups[labels.indexOf(k)]===groupNames[g]);
      if(!members.length)continue;
      const split=softWeights(members.map(k=>scores[labels.indexOf(k)]));
      members.forEach((k,j)=>areas[k]+=coverage*weights[g]*split[j]);
    }
  });
  if(!total)return {};
  const plateArea=Math.PI*(diameter/2)**2,answer={};
  for(const key of unique){
    const group=groups[labels.indexOf(key)],factor=portionFactors[group]||1.3;
    const fraction=areas[key]/total,grams=plateArea*fraction*factor;
    if(fraction>=.025)answer[key]=Math.max(10,Math.min(1500,Math.round(grams/10)*10));
  }
  return answer;
}
