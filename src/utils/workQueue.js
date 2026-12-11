// 대량 처리: 분류 결과(같은 옷끼리 묶음 + 정면/후면)를 '한 품목 = 정면 1장 + 후면 0~1장'으로 정리합니다.
export function groupItems(classified) {
  const desc=new Map((classified.garments||[]).map(g=>[g.id,g.description||g.id])),colorOf=new Map((classified.garments||[]).map(g=>[g.id,g.color||'']));
  const by=new Map();
  for(const p of classified.photos||[]){if(!by.has(p.garment))by.set(p.garment,[]);by.get(p.garment).push(p);}
  return [...by].map(([g,list])=>{
    const front=list.find(p=>p.shot==='front')||list.find(p=>p.shot!=='back')||list[0];
    const back=list.find(p=>p.shot==='back'&&p!==front)||null;
    return {garment:g,name:desc.get(g)||g,color:colorOf.get(g)||'',front:front.id,back:back?.id||null,ids:list.map(p=>p.id),
      review:list.some(p=>p.review)||list.length>2,notes:list.filter(p=>p.review&&p.note).map(p=>p.note)};
  });
}
// 진행 현황 한 줄: 대기·완료·확인 필요·남음
export function progressText(items) {
  const n=items.length,done=items.filter(i=>i.status==='done').length,stop=items.filter(i=>i.status==='stopped').length;
  return {n,done,stop,left:n-done-stop,text:`전체 ${n}품목 · 완료 ${done} · 확인 필요 ${stop} · 남음 ${n-done-stop}`};
}
