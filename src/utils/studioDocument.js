import {HANGER_V2} from './appMode.js';
export const GARMENTS = [
  {id:'long-top',label:'긴팔티셔츠'}, {id:'short-top',label:'반팔티셔츠'},
  {id:'vest',label:'조끼'}, {id:'dress',label:'원피스'},
  {id:'long-pants',label:'긴바지'}, {id:'short-pants',label:'반바지'},
];
export const TOP_FIELDS = [['size','사이즈'],['chest','가슴단면'],['length','총장']];
export const BOTTOM_FIELDS = [['size','사이즈'],['waist','허리단면'],['rise','밑위'],['hip','엉덩이 단면'],['thigh','허벅지 단면'],['hem','밑단단면'],['length','총장']];
export const sizeFields = type => type.endsWith('pants') ? BOTTOM_FIELDS : TOP_FIELDS;
export const newSizeRow = () => Object.fromEntries([...TOP_FIELDS,...BOTTOM_FIELDS].map(([key])=>[key,'']));
// 컷 종류 (상세페이지 순서). 사진이 없는 컷은 편집 화면에서 숨기고 '+ 컷 추가'로 꺼냅니다.
export const DETAIL_SLOTS = [
  ['frontZoom','정면 확대'],['frontTop','정면 상단'],['frontBottom','정면 하단'],
  ['fabric','원단 및 디테일'],['detail2','디테일 2'],['detail3','디테일 3'],
  ['side','측면'],['back','후면'],['point1','포인트 1'],['point2','포인트 2'],
];
// 옷걸이 v2(014): 필수 컷은 옷걸이 정면(hero)·옷걸이 후면(back) 2장. 측면·확대 칸은 없습니다(디테일컷은 이 2장에서 잘라 만듦, detailCrops.js).
// 'fit'(모델컷) 칸은 데이터 모양을 맞추려고 두지만 v2 화면·상세페이지에서는 쓰지 않습니다.
export const V2_CUTS = [['hero','옷걸이 정면'],['back','옷걸이 후면']];
const emptySlot = ([id,label]) => [id,{id,label,enabled:true,source:null,image:null,cutout:null,crop:null,status:'empty'}];
export const initialSlots = (v2=HANGER_V2) => Object.fromEntries((v2?[...V2_CUTS,['fit','모델컷']]:[['hero','정면'],['fit','모델컷'],...DETAIL_SLOTS]).map(emptySlot));
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// The guide describes where to measure; numeric values only come from the user.
// opts.big: 소프트·미니멀 테마용. 그림 안 글자를 키우고(화살표 글자 13→24, 설명 14→24) 설명을 두 줄로 나눕니다.
// 860px 상세페이지가 폰 폭 390px로 줄어도 약 12px로 보이는 크기입니다. big이 없으면 예전 그림과 한 글자도 다르지 않습니다.
export function guideSvg(type,lang='ko',opts={}) {
  const big=Boolean(opts.big);
  const pants=type.endsWith('pants'),short=type==='short-pants';
  const shapes={
    'long-top':'M100 65 L65 85 L25 230 L65 245 L95 140 L95 300 L225 300 L225 140 L255 245 L295 230 L255 85 L220 65 Q160 105 100 65Z',
    'short-top':'M100 65 L65 85 L25 145 L70 175 L95 140 L95 300 L225 300 L225 140 L250 175 L295 145 L255 85 L220 65 Q160 105 100 65Z',
    vest:'M105 65 L80 80 Q105 125 90 155 L90 300 L230 300 L230 155 Q215 125 240 80 L215 65 Q160 110 105 65Z',
    dress:'M110 45 L75 65 L40 130 L85 155 L108 120 L110 180 L65 330 L255 330 L210 180 L212 120 L235 155 L280 130 L245 65 L210 45 Q160 85 110 45Z',
    'long-pants':'M95 50 L225 50 L245 330 L175 330 L160 160 L145 330 L75 330Z',
    'short-pants':'M95 70 L225 70 L245 240 L175 240 L160 150 L145 240 L75 240Z',
  };
  // 큰 글자에서는 바지 A(허리) 글자가 허리선·밑위선과 겹치지 않게 허리선 위 왼쪽으로 옮깁니다.
  const place=(label,tx,ty)=>big&&pants&&label==='A'?[118,short?64:44]:[tx,ty];
  const line=(x1,y1,x2,y2,label,tx0,ty0,[tx,ty]=place(label,tx0,ty0))=>`<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#596982" stroke-width="2" marker-start="url(#arrow)" marker-end="url(#arrow)"/><text x="${tx}" y="${ty}" fill="#334155" font-size="${big?24:13}" font-family="sans-serif"${big?' font-weight="bold"':''}>${label}</text>`;
  const marks=pants ?
    line(99,short?82:62,221,short?82:62,'A',155,short?75:55)+
    line(160,short?85:65,160,short?147:157,'B',164,118)+
    line(93,125,227,125,'C',100,117)+
    line(93,short?177:195,145,short?177:195,'D',106,short?170:188)+
    line(80,short?229:318,140,short?229:318,'E',103,short?222:311)+
    line(265,short?72:52,265,short?240:330,'F',272,195) :
    line(100,160,220,160,'A',155,152)+line(310,type==='dress'?48:68,310,type==='dress'?330:300,'B',316,210);
  const legend=pants?'A 허리단면 · B 밑위 · C 엉덩이 단면 · D 허벅지 단면 · E 밑단단면 · F 총장':'A 가슴단면 · B 총장';
  const legendEn=pants?'A Waist · B Rise · C Hip · D Thigh · E Hem · F Length (flat, cm)':'A Chest · B Length (flat, cm)';
  if(big){
    const items=(lang==='en'?legendEn:legend).split(' · '),rows=items.length>3?[items.slice(0,3),items.slice(3)]:[items];
    const H=420+(rows.length-1)*36;
    const text=rows.map((r,k)=>`<text x="320" y="${386+k*36}" text-anchor="middle" fill="#334155" font-size="24" font-family="sans-serif">${r.join(' · ')}</text>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${H}" viewBox="0 0 640 ${H}"><rect width="640" height="${H}" fill="white"/><defs><marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10" fill="none" stroke="#596982"/></marker></defs><g transform="translate(145,0)"><path d="${shapes[type]||shapes['long-top']}" fill="#f4f5f7" stroke="#334155" stroke-width="2.5"/>${marks}</g>${text}</svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420"><rect width="640" height="420" fill="white"/><defs><marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10" fill="none" stroke="#596982"/></marker></defs><g transform="translate(145,0)"><path d="${shapes[type]||shapes['long-top']}" fill="#f4f5f7" stroke="#334155" stroke-width="2.5"/>${marks}</g><text x="320" y="382" text-anchor="middle" fill="#334155" font-size="14" font-family="sans-serif">${lang==='en'?legendEn:legend}</text></svg>`;
}
export const guideUrl = (type,lang,opts) => 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(guideSvg(type,lang,opts));
// 옷걸이 v2(014) 상세페이지 순서: 옷걸이 정면 → (제목·설명) → 옷걸이 후면 → 디테일(자동 디테일컷, 정해진 순서) → [모델컷 자리] → 사이즈.
// 모델컷(017): 모델컷 탭에서 '이 상품의 모델컷'으로 저장한 컷(modelCuts, 사장님이 고른 순서·포함 여부)을 넣습니다.
// 사진마다 아래에 작게 'AI 모델 컷' 표시를 반드시 붙입니다(쇼핑몰 정책·신뢰). 저장한 컷이 없으면 아무것도 그리지 않습니다.
// 나중에 켜면 'AI 모델 컷' 표시와 함께 디테일 다음, 사이즈 앞에 들어갑니다.
export const MODEL_CUT_V2 = {enabled:true, label:'AI 모델 컷'};
export const DETAIL_ORDER_V2 = ['neckline','fabric','placket','waist','hem','cuff'];
// 두손 베이직(015) INFO 표: 사장님이 입력한 칸만 줄로 만듭니다(비면 줄 없음, 모두 비면 INFO 없음).
export const INFO_FIELDS=[['material','소재'],['care','세탁'],['fitNote','핏']];
// 쿠팡형(022, variant:'coupang'): POINT 항목 이름·순서
export const POINT_FIELDS=[['thickness','두께감'],['sheer','비침'],['stretch','신축성'],['lining','안감']];
export function documentBlocks({slots,fitEnabled,texts,garment,rows,v2=HANGER_V2,modelCut=null,modelCuts=[],layout=null,colors=[],name='',variant=null,point=null,seller=null,notices=null}) {
  const blocks=[];
  // role은 테마(detailThemes.js)가 모양을 정할 때 쓰는 표시입니다. 기본 테마는 쓰지 않습니다.
  const text=(value,size=24,role='body',extra={})=>{if(value?.trim())blocks.push({kind:'text',value,size,role,...extra});};
  const picture=(slot,role='photo')=>{if(slot?.enabled&&slot.image)blocks.push({kind:'image',src:slot.image,label:slot.label,role});};
  // AI 모델 컷: 포함한 컷만, 저장된 순서대로. (modelCut 한 장 형식도 받음 — 014 자리 검사 호환)
  const modelBlocks=size=>{
    const list=(modelCuts||[]).filter(c=>c?.src&&c.enabled!==false).map(c=>c.src);
    if(modelCut?.enabled&&modelCut.slot?.image)list.push(modelCut.slot.image);
    if(!list.length||!MODEL_CUT_V2.enabled)return;
    text(texts.modelTitle||modelCut?.title||'Model',size,'section',{section:'model'});
    for(const src of list){blocks.push({kind:'image',src,label:MODEL_CUT_V2.label,role:'photo',ai:true});text(MODEL_CUT_V2.label,24,'note',{ai:true});}
  };
  const derivedDetails=()=>{const order=d=>{const i=DETAIL_ORDER_V2.indexOf(d.derived.detail);return i<0?99:i;};return Object.values(slots).filter(s=>s?.derived?.from&&s.enabled!==false&&s.image).sort((a,b)=>order(a)-order(b));};
  // 두손 베이직(015): DOOSON → 상품명 → 소개 한 줄 → 정면(크게) → 영문 문구 → 후면 → COLOR CHOICE(2색 이상) → DETAIL(설명 없음) → SIZE → INFO → [모델컷 자리, 꺼짐]
  // 두손 베이직 쿠팡형(022): DOOSON·상품명·소개 → 정면 → POINT(고른 것만) → SIZE → 후면 → COLOR CHOICE(+색 차이 안내) → DETAIL → INFO → Model → 배송·교환 안내.
  // 영문 문구는 넣지 않습니다. 기존 두손 베이직(variant 없음)과 다른 테마는 바뀌지 않습니다.
  if(v2&&layout==='dooson'&&variant==='coupang'){
    const sel=seller||{};
    text(texts.brand||'DOOSON',30,'brand');
    text(texts.headline||name,44,'headline');text(texts.intro,32,'intro');
    picture(slots.hero,'hero');
    const pt=POINT_FIELDS.filter(([k])=>String(point?.[k]||'').trim()).map(([k,l])=>[l,String(point[k]).trim()]);
    if(pt.length||String(point?.memo||'').trim()){text('Point',30,'section',{section:'point'});if(pt.length)blocks.push({kind:'table',role:'info',headers:['항목','내용'],rows:pt});text(point?.memo,28,'intro');}
    sizeBlocks(blocks,text,{...texts,sizeTitle:texts.sizeTitle||'Size'},garment,rows);
    picture(slots.back,'photo');
    const swatches=(colors||[]).filter(c=>c?.src);
    if(swatches.length>=2){text(texts.colorTitle||'Color choice',30,'section',{section:'colors'});blocks.push({kind:'colors',role:'colors',items:swatches.map(c=>({src:c.src,name:String(c.name||''),current:Boolean(c.current)}))});}
    text(sel.colorNote,24,'note',{colorNote:true});
    const list=derivedDetails();
    if(list.length){text(texts.detailTitle||'Detail',30,'section',{section:'detail'});for(const slot of list)picture(slot,'detail');}
    const info=INFO_FIELDS.filter(([k])=>texts[k]?.trim()).map(([k,label])=>[label,texts[k].trim()]);
    if(info.length){text(texts.infoTitle||'Info',30,'section',{section:'info'});blocks.push({kind:'table',role:'info',headers:['항목','내용'],rows:info});}
    modelBlocks(30);
    // 상품정보제공고시(쿠팡 안내서 2025.11: 고시정보를 '상세페이지 참조'로 쓰면 상세에 그 정보가 있어야 함). WING 정리표와 같은 notices() 값, 빈 항목은 줄을 뺍니다(검사에서 빨강).
    const nrows=(notices||[]).filter(n=>String(n?.value||'').trim()).map(n=>[n.label,String(n.value).trim()]);
    if(nrows.length){text('상품정보제공고시',30,'section',{section:'notices'});blocks.push({kind:'table',role:'info',headers:['항목','내용'],rows:nrows});}
    if(String(sel.guide||'').trim()){
      text('배송·교환 안내',30,'section',{section:'shipping'});text(sel.guide,28,'intro');
      const fees=[sel.returnFee!=null&&sel.returnFee!==''?`반품 배송비(편도) ${Number(sel.returnFee).toLocaleString('ko-KR')}원`:'',sel.exchangeFee!=null&&sel.exchangeFee!==''?`교환 배송비(왕복) ${Number(sel.exchangeFee).toLocaleString('ko-KR')}원`:''].filter(Boolean).join(' · ');
      text(fees,26,'note');
    }
    return blocks;
  }
  if(v2&&layout==='dooson'){
    text(texts.brand||'DOOSON',30,'brand');
    text(texts.headline||name,44,'headline');text(texts.intro,32,'intro');
    picture(slots.hero,'hero');text(texts.tagline,28,'tagline');
    const pt=POINT_FIELDS.filter(([k])=>String(point?.[k]||'').trim()).map(([k,l])=>[l,String(point[k]).trim()]);
    if(pt.length){text('Point',30,'section',{section:'point'});blocks.push({kind:'table',role:'info',headers:['항목','내용'],rows:pt});}
    picture(slots.back,'photo');
    const swatches=(colors||[]).filter(c=>c?.src);
    if(swatches.length>=2){text(texts.colorTitle||'Color choice',30,'section',{section:'colors'});blocks.push({kind:'colors',role:'colors',items:swatches.map(c=>({src:c.src,name:String(c.name||''),current:Boolean(c.current)}))});}
    const list=derivedDetails();
    if(list.length){text(texts.detailTitle||'Detail',30,'section',{section:'detail'});for(const slot of list)picture(slot,'detail');}
    sizeBlocks(blocks,text,{...texts,sizeTitle:texts.sizeTitle||'Size'},garment,rows);
    const info=INFO_FIELDS.filter(([k])=>texts[k]?.trim()).map(([k,label])=>[label,texts[k].trim()]);
    if(info.length){text(texts.infoTitle||'Info',30,'section',{section:'info'});blocks.push({kind:'table',role:'info',headers:['항목','내용'],rows:info});}
    text('※ 모니터·조명에 따라 실제 색상과 다르게 보일 수 있습니다.',24,'note',{colorNote:true});
    const before=blocks.length;modelBlocks(30);
    if(blocks.length>before)text('※ 모델 컷은 AI로 만든 이미지이며, 실제 상품과 같은 옷입니다. 색·핏은 상품 사진을 기준으로 확인해 주세요.',24,'note',{ai:true});
    if(String(seller?.guide||'').trim()){text('배송·교환 안내',30,'section',{section:'shipping'});text(seller.guide,28,'intro');}
    return blocks;
  }
  picture(slots.hero,'hero');
  text(texts.headline,36,'headline');text(texts.description,24,'body');text(texts.product,20,'product');
  if(v2){
    if(slots.back?.enabled&&slots.back.image){text(texts.backTitle||'Back',32,'section',{section:'back'});picture(slots.back,'photo');}
    const list=derivedDetails();
    if(list.length){text(texts.detailTitle,32,'section',{section:'detail'});for(const slot of list){text(slot.label,24,'label');picture(slot,'detail');}}
    modelBlocks(32);
    sizeBlocks(blocks,text,texts,garment,rows);
    return blocks;
  }
  if(fitEnabled&&slots.fit.image&&slots.fit.enabled){text(texts.fitTitle,32,'section',{section:'fit'});picture(slots.fit);text(texts.fitDescription,22,'caption');}
  const details=Object.values(slots).filter(s=>!['hero','fit'].includes(s.id)&&s.enabled&&s.image);
  if(details.length){text(texts.detailTitle,32,'section',{section:'detail'});for(const slot of details){text(slot.label,24,'label');picture(slot,'detail');}}
  sizeBlocks(blocks,text,texts,garment,rows);
  return blocks;
}
function sizeBlocks(blocks,text,texts,garment,rows) {
  text(texts.sizeTitle,32,'section',{section:'size'});
  blocks.push({kind:'image',src:guideUrl(garment),label:'치수 측정 가이드',guide:true,role:'guide',garment});
  const fields=sizeFields(garment);
  blocks.push({kind:'table',headers:fields.map(([,label])=>label),rows:rows.map(row=>fields.map(([key])=>row[key]||'—')),role:'table'});
  text(texts.sizeNote,18,'note');
}
export function documentHtml(blocks,title) {
  const content=blocks.map(b=>b.kind==='text'?`<p style="font-size:${b.size}px">${esc(b.value)}</p>`:b.kind==='image'?`<img src="${esc(b.src)}" alt="${esc(b.label)}">`:`<table><thead><tr>${b.headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('');
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>*{box-sizing:border-box}body{margin:0;background:#fff;color:#202632;font-family:Arial,sans-serif}main{max-width:860px;margin:auto;padding:40px}p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;margin:24px 0}img{display:block;width:100%;max-height:1000px;object-fit:contain;background:white;margin:24px auto}table{width:100%;border-collapse:collapse;table-layout:fixed;margin:24px 0;font-size:18px}td,th{border:1px solid #d7dce3;padding:12px 4px;text-align:center;overflow-wrap:anywhere}th{background:#f3f4f6}</style><main>${content}</main></html>`;
}
