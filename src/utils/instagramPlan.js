// 인스타 1차(023, 옷걸이 v2): 캐러셀 장 목록·순서 저장·AI 안내 줄·해시태그 5개·캡션 템플릿 3종. 순수 함수(Node 검사 가능, 브라우저 그리기는 instagramExport.js).
// 근거: 인스타팀 가이드 v2 3절. 앱은 입력에 없는 내용을 지어내지 않습니다(고정 문구만 템플릿에 들어감).
import {DETAIL_ORDER_V2, sizeFields} from './studioDocument.js';

export const IG_MAX_SLIDES=10, IG_HASHTAG_LIMIT=5, BRAND_TAG='#wooahshop';
export const SLIDE_KIND={hero:'정면',model:'AI 모델컷',detail:'디테일',back:'후면',color:'색상',size:'사이즈'};

// 사이즈 표에 사이즈 이름 말고 값이 하나라도 있는지(없으면 사이즈 카드를 만들지 않음)
export const hasSizeValues=(garment,rows=[])=>rows.some(r=>sizeFields(garment).some(([k])=>k!=='size'&&String(r?.[k]??'').trim()));
const imgOf=s=>s?.image||null;

// 2-2절 순서: 정면 → 모델컷 2 → 디테일 3 → 후면 → 색상 카드(2색 이상) → 사이즈 카드(값 있을 때). 없는 칸은 앞으로 당김. 정면이 없으면 빈 목록.
export function instagramSlides({slots={},modelCuts=[],colors=[],garment='long-top',rows=[]}={}) {
  if(!imgOf(slots.hero))return [];
  const out=[{id:'hero',kind:'hero',label:'옷걸이 정면',src:imgOf(slots.hero),cutout:slots.hero.cutout||null}];
  modelCuts.filter(m=>m?.src&&m.enabled!==false).slice(0,2).forEach((m,i)=>out.push({id:`mc:${m.id||i}`,kind:'model',label:`AI 모델컷 ${i+1}`,src:m.src}));
  const order=s=>{const i=DETAIL_ORDER_V2.indexOf(s.derived.detail);return i<0?99:i;};
  Object.values(slots).filter(s=>s?.derived?.from&&s.enabled!==false&&s.image).sort((a,b)=>order(a)-order(b)).slice(0,3)
    .forEach(s=>out.push({id:`d:${s.id}`,kind:'detail',label:s.label||'디테일',src:s.image}));
  if(imgOf(slots.back))out.push({id:'back',kind:'back',label:'옷걸이 후면',src:imgOf(slots.back),cutout:slots.back.cutout||null});
  const sw=(colors||[]).filter(c=>c?.src);
  if(sw.length>=2)out.push({id:'color',kind:'color',label:`색상 ${sw.length}가지`,colors:sw});
  if(hasSizeValues(garment,rows))out.push({id:'size',kind:'size',label:'사이즈 표',garment,rows});
  return out.slice(0,IG_MAX_SLIDES).map(s=>({...s,include:true}));
}
// 사장님이 바꾼 순서·포함 여부(saved=[{id,include}]) 적용. 사진이 없어진 id는 건너뛰고, 저장에 없는 새 장은 뒤에 붙입니다.
export function applySlideOrder(list,saved) {
  if(!Array.isArray(saved)||!saved.length)return list;
  const byId=new Map(list.map(s=>[s.id,s])),out=[];
  for(const x of saved){const s=byId.get(x?.id);if(s){out.push({...s,include:x.include!==false});byId.delete(x.id);}}
  return [...out,...byId.values()];
}
export const slideState=list=>list.map(s=>({id:s.id,include:s.include!==false}));
// 실제로 올라가는 장(포함 체크된 것 중 앞 10장)
export const postedSlides=list=>list.filter(s=>s.include!==false).slice(0,IG_MAX_SLIDES);

// 2-3절 캡션 AI 안내 줄. 위치는 올라가는 장 기준(1부터). 연속이면 '2~3', 떨어져 있으면 '2, 5'.
export function aiPositions(list) {
  const pos=postedSlides(list).map((s,i)=>s.kind==='model'?i+1:0).filter(Boolean);
  if(!pos.length)return '';
  const runs=[];for(const p of pos){const r=runs[runs.length-1];if(r&&p===r[1]+1)r[1]=p;else runs.push([p,p]);}
  return runs.map(([a,b])=>a===b?`${a}`:`${a}~${b}`).join(', ');
}
export const aiLineOf=list=>{const n=aiPositions(list);return n?`※ ${n}번째 사진은 AI로 만든 모델 착용 이미지입니다. 색·디테일은 1번 실물 사진을 기준으로 봐 주세요.`:'';};
export const hasAiNotice=caption=>/AI로 만든/.test(String(caption||''));

// ── 해시태그 ──
export const hashtagsIn=text=>String(text||'').match(/#[^\s#]+/g)||[];
export const hashtagProblem=(caption,max=IG_HASHTAG_LIMIT)=>{const n=hashtagsIn(caption).length;return n>max?`해시태그는 ${max}개까지만 올라갑니다(지금 ${n}개)`:'';};
// '앞의 5개만 남기기': #wooahshop은 항상 남기고(맨 앞), 나머지는 앞에서부터. 글 속 해시태그만 지우고 다른 글은 그대로 둡니다.
export function keepFirstTags(text,max=IG_HASHTAG_LIMIT) {
  const tags=hashtagsIn(text),brand=tags.some(t=>t.toLowerCase()===BRAND_TAG);
  const keep=new Set([...(brand?[BRAND_TAG]:[]),...tags.filter(t=>t.toLowerCase()!==BRAND_TAG)].slice(0,max).map(t=>t.toLowerCase()));
  const seen=new Set();
  return String(text||'').replace(/#[^\s#]+/g,t=>{const k=t.toLowerCase();if(keep.has(k)&&!seen.has(k)){seen.add(k);return t;}return '';}).replace(/[ \t]{2,}/g,' ').replace(/[ \t]+\n/g,'\n').replace(/\n[ \t]+/g,'\n').trim();
}
export const ensureBrand=tags=>{const t=String(tags||'').trim();return hashtagsIn(t).some(x=>x.toLowerCase()===BRAND_TAG)?t:[BRAND_TAG,t].filter(Boolean).join(' ');};
// A-5 추천 칩(앱에 고정된 목록, AI 호출 없음). 우리 옷 분류에는 스커트·아우터가 없어 그 칩은 아직 쓰이지 않습니다.
// 상의(긴팔·반팔)는 티셔츠일 수 있어 #니트가디건을 붙이지 않음(팀장 지시, 실제와 다른 태그 방지). #니트가디건은 조끼·가디건류에만.
const KIND_TAGS={'long-top':['#티셔츠','#블라우스','#셔츠'],'short-top':['#반팔티','#블라우스','#셔츠'],vest:['#니트가디건'],dress:['#원피스'],'long-pants':['#슬랙스','#와이드팬츠','#데님팬츠'],'short-pants':['#슬랙스','#데님팬츠'],skirt:['#스커트'],outer:['#코트','#자켓']};
export const STYLE_TAGS=['#데일리룩','#출근룩','#오피스룩','#여성의류','#30대코디','#40대코디'];
export function seasonTags(date=new Date()) {
  const m=date.getMonth()+1,s=m>=3&&m<=5?'#봄코디':m>=6&&m<=8?'#여름코디':m>=9&&m<=11?'#가을코디':'#겨울코디';
  return m===3||m===9?[s,'#간절기코디']:[s];
}
export const tagSuggestions=(garment,date=new Date())=>({kind:KIND_TAGS[garment]||[],style:STYLE_TAGS,season:seasonTags(date)});

// ── B. 캡션 템플릿 3종 ──
export const TEMPLATES=[['new','신상 소개'],['styling','코디 제안'],['detail','디테일·재입고']];
export const HOOK_EXAMPLES=['출근룩 고민 끝, 이번 주 신상','하나로 3가지 코디','데일리로 손이 가는 기본템'];
export const HOOK_WARN=40;
const tx=v=>v===false||v==null?'':String(v).trim();
const won=value=>{const text=tx(value);if(!text)return '';const digits=text.replace(/[,\s원]/g,'');return /^\d+$/.test(digits)?`${Number(digits).toLocaleString('ko-KR')}원`:text;};
const quantityText=value=>{const text=tx(value);return /^\d+$/.test(text)?`${text}장 한정`:text;};
const lines=(...a)=>a.map(tx).filter(Boolean).join('\n');
const groups=(...a)=>a.map(tx).filter(Boolean).join('\n\n');
// f = instagram 데이터, aiLine = aiLineOf(장 목록), care = 상세페이지 INFO 세탁(f.care가 비었을 때)
export function templateCaption(f,{aiLine='',care=''}={}) {
  const price=won(f.price),priceShip=price?[price,tx(f.shipping)&&`(${tx(f.shipping)})`].filter(Boolean).join(' '):'';
  const buy=lines(f.dm&&'구매·문의는 DM 주세요 💌',f.profileLink&&'프로필 링크에서도 구매하실 수 있어요.');
  const tags=tx(f.hashtags);
  const sizeLine=tx(f.size)?`${tx(f.size)}${tx(f.fitSize)?`  (모델컷 ${tx(f.fitSize)} 착용)`:''}`:'';
  const facts=()=>[['컬러',f.color],['사이즈',sizeLine],['소재',f.material],['가격',priceShip],['수량',quantityText(f.quantity)]].filter(([,v])=>tx(v)).map(([l,v])=>`${l} | ${tx(v)}`).join('\n');
  const t=f.template||'new';
  if(t==='styling'){
    const st=[f.styling1,f.styling2,f.styling3].map(tx);
    if(st.some(Boolean)){
      const inline=[tx(f.color)&&`컬러 ${tx(f.color)}`,tx(f.size)&&`사이즈 ${tx(f.size)}`,price].filter(Boolean).join(' · ');
      return groups(f.hook,tx(f.title)?`${tx(f.title)} 하나로 이렇게 입어 보세요`:'',st.map((s,i)=>s?`${i+1}) ${s}`:'').filter(Boolean).join('\n'),lines(inline,aiLine),lines('저장해 두고 코디할 때 꺼내 보세요',buy,tags));
    }
    // 코디 메모가 모두 비면 대체: 신상 소개형과 같은 정보 줄
    return groups(f.hook,f.title,facts(),lines(f.note,aiLine),lines(buy,tags));
  }
  if(t==='detail'){
    const careV=tx(f.care)||tx(care);
    const spec=[tx(f.size)&&`SIZE ${tx(f.size)}`,tx(f.material)&&`FABRIC ${tx(f.material)}`,careV&&`CARE ${careV}`].filter(Boolean).join(' · ');
    return groups(f.hook,lines(f.restock&&tx(f.restockColor)?`기다리시던 ${tx(f.restockColor)} 다시 들어왔어요`:f.restock?'기다리시던 상품이 다시 들어왔어요':'',f.title),lines(tx(f.detailNote)?'DETAIL':'',f.detailNote,spec,priceShip&&`가격 | ${priceShip}`,aiLine),lines(buy,tags));
  }
  return groups(f.hook,tx(f.title)&&`NEW | ${tx(f.title)}`,facts(),lines(f.note,aiLine),lines(buy,tags));
}
