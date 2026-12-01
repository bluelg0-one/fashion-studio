// 08 · 쿠팡 등록 묶음(022, A안): 상품 하나(색상 묶음 포함)를 WING 입력 순서대로 정리하고 ZIP으로 내려받습니다.
// 브라우저 계산만(유료 호출·쿠팡 API 없음). 앱은 사실을 지어내지 않습니다 — 빈칸은 '사장님 입력 필요'.
import {useEffect,useMemo,useState} from 'react';
import {getProduct} from '../utils/productStore.js';
import {buildListing,photoKey} from '../utils/listing.js';
import {nameCandidates,nameProblems,tagCandidates,toCoupang,checkCoupang,claimWords,bulkRows,bulkTsv,bulkMissing,NEED} from '../utils/coupangListing.js';
import {PART_KEYS,PART_CHIPS,MATERIAL_MATCH,LIMITS,ORIGINS,BRAND} from '../utils/coupangRules.js';
import {sellerForListing,sellerProblems} from '../utils/sellerProfile.js';
import {renderPhoto,photoInfo,detailImages,coupangZip,themedHtml} from '../utils/coupangPackage.js';
import {downloadBlob} from '../utils/studioImages.js';
import {Cost} from './Cost.jsx';
import {loadCategories,searchCategories,categoryCandidates,byCode,fullPath} from '../utils/coupangCategories.js';

const CAT_KEY='coupangCategory.v1';
const lastCategory=g=>{try{return JSON.parse(localStorage.getItem(CAT_KEY)||'{}')[g]||null;}catch{return null;}};
const rememberCategory=(g,v)=>{try{const all=JSON.parse(localStorage.getItem(CAT_KEY)||'{}');all[g]=v;localStorage.setItem(CAT_KEY,JSON.stringify(all));}catch{}};
const CONFIRMS=['대표 이미지가 실제 상품 색과 같고, 옷걸이·얼룩이 남지 않았다','AI 모델 컷(있으면)을 원본과 나란히 보고 색·무늬·핏이 같다','상품명이 실제 상품과 맞고 과장이 없다','소재·세탁·제조국·제조연월이 실제 라벨과 같다','옵션(색·사이즈)·가격·재고가 맞다'];
const POINT_OPTS={thickness:['얇음','보통','도톰'],sheer:['없음','약간','있음'],stretch:['없음','약간','좋음'],lining:['없음','있음']};
const POINT_LABEL={thickness:'두께감',sheer:'비침',stretch:'신축성',lining:'안감'};

export default function CoupangPanel({product,coupang,setCoupang,seller,products,busy,task,setStep,detailBlocks,onGoto}) {
  const c=coupang||{},d=product.data||{},patch=v=>setCoupang({...c,...v});
  const [members,setMembers]=useState([]),[mainInfo,setMainInfo]=useState(null),[preview,setPreview]=useState(null),[copied,setCopied]=useState(''),[manual,setManual]=useState(null);
  const group=products.find(p=>p.id===product.id)?.colorGroup||null;
  // 색상 묶음(019·015 colorGroup)의 다른 상품 데이터
  useEffect(()=>{let off=false;(async()=>{if(!group){setMembers([]);return;}const ids=products.filter(p=>p.colorGroup===group&&p.id!==product.id).map(p=>p.id);const list=[];for(const id of ids){const p=await getProduct(id).catch(()=>null);if(p)list.push(p);}if(!off)setMembers(list);})();return()=>{off=true;};},[group,product.id,products.length]);
  // 카테고리: 같은 옷 종류에서 마지막으로 쓴 값을 기본값으로
  // 024 카테고리 목록(여성의류 49개, public/coupang-categories-womens.json · 브라우저에서 읽기만)
  const [cats,setCats]=useState(null),[catErr,setCatErr]=useState(''),[catQ,setCatQ]=useState('');
  useEffect(()=>{loadCategories().then(setCats).catch(e=>setCatErr(e.message));},[]);
  const picked=byCode(cats,c.categoryCode);
  const pickCategory=x=>{const v={categoryPath:fullPath(cats,x.path),categoryCode:x.code};patch(v);rememberCategory(d.garment||'long-top',{path:v.categoryPath,code:v.categoryCode});setCatQ('');};
  useEffect(()=>{if(!c.categoryPath){const last=lastCategory(d.garment||'long-top');if(last?.path)patch({categoryPath:last.path,categoryCode:last.code||''});}},[product.id]);
  const sellerL=sellerForListing(seller),listing=useMemo(()=>buildListing(product,members,sellerL),[product,members,seller]);
  const colors=listing.colors.map(x=>x.name),cands=nameCandidates(listing.titleParts,{colors});
  const name=c.name??cands[0]??'';
  // 검색어: 비어 있으면 후보 앞 15개를 켜서 시작
  useEffect(()=>{if(!c.tags?.length){const t=tagCandidates(listing,name);if(t.length)patch({tags:t.map((x,i)=>({text:x,on:i<LIMITS.tagDefaultOn}))});}},[product.id,listing.titleParts.item]);
  const tagsOn=(c.tags||[]).filter(t=>t.on).map(t=>t.text);
  const srcOf=e=>{if(e.modelCutId)return (d.modelCuts||[]).find(m=>m.id===e.modelCutId)?.src;const p=e.productId===product.id?product:members.find(m=>m.id===e.productId);const s=p?.data?.slots?.[e.slot];return s?.image||s?.cutout;};
  const heroSrc=d.slots?.hero?.image||d.slots?.hero?.cutout||null;
  // 대표 이미지 규격 검사(1000×1000·JPG·2MB·흰 모서리·80% 차지): 정면이 바뀔 때만 다시 계산(브라우저)
  useEffect(()=>{let off=false;setMainInfo(null);if(!heroSrc)return;renderPhoto(heroSrc).then(r=>photoInfo(r.blob)).then(i=>{if(!off)setMainInfo(i);}).catch(()=>{});return()=>{off=true;};},[heroSrc]);
  const conv=toCoupang(listing,{name,tags:tagsOn},{extraCount:listing.images.extra.length,category:picked});
  const residueFail=(d.qa?.checks||[]).some(x=>x.key==='hanger_residue'&&x.status==='fail');
  const checks=checkCoupang(listing,conv,{main:heroSrc?(mainInfo||{width:1000,height:1000,type:'image/jpeg',bytes:0}):null,hangerMode:d.retouch?.hangerMode,hangerResidueFail:residueFail,wingDoneAt:c.wingDoneAt});
  const reds=checks.filter(x=>x.level==='red'),yellows=checks.filter(x=>x.level==='yellow');
  const hasAi=listing.images.extra.some(e=>e.ai);
  // 사장님 확인: 사진·상품명이 바뀌면 다시 꺼짐
  const sig=[heroSrc?.length||0,name,listing.images.extra.map(photoKey).join(',')].join('|');
  const confirm=c.confirm?.sig===sig?c.confirm:{sig,v:[]};
  const isOn=i=>i===1&&!hasAi?true:Boolean(confirm.v?.[i]);
  const allConfirmed=CONFIRMS.every((_,i)=>isOn(i));
  const confirmText=`사장님 확인: ${allConfirmed?'5개 모두 확인':'미완료'}\n${CONFIRMS.map((t,i)=>`${isOn(i)?'☑':'☐'} ${t}${i===1&&!hasAi?' (AI 모델 컷 없음)':''}`).join('\n')}`;
  const sellerMissing=sellerProblems(seller).missing.length;

  const setPart=(k,v)=>patch({parts:{...listing.titleParts,...(c.parts||{}),[k]:v}});
  const priceKey=v=>`${v.productId}|${v.size}`;
  const setPrice=(v,field,val)=>patch({prices:{...(c.prices||{}),[priceKey(v)]:{...((c.prices||{})[priceKey(v)]||{}),[field]:String(val).replace(/[^0-9]/g,'')}}});
  const order=listing.images.extra.map(photoKey);
  const move=(i,dlt)=>{const o=[...order],j=i+dlt;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];patch({photoOrder:o});};
  const copy=async(key,text)=>{try{await navigator.clipboard.writeText(text);setCopied(key);setTimeout(()=>setCopied(''),1500);}catch{setManual({key,text});}};
  async function makeZip() {
    await task(async()=>{
      setStep('쿠팡 등록 묶음 만드는 중 (브라우저 계산 · 무료)');
      const blocks=await detailBlocks(c.point,conv.notices);
      const {parts,fontsOk}=await detailImages(blocks);
      const html=themedHtml(blocks,d.texts?.headline||product.name||'상세페이지','dooson');
      const photos={main:{src:heroSrc},extra:listing.images.extra.map(e=>({src:srcOf(e),ai:e.ai})).filter(e=>e.src),
        options:listing.colors.filter(x=>x.hasHero).map(x=>({color:x.name,src:x.productId===product.id?heroSrc:srcOf({productId:x.productId,slot:'hero'})})).filter(o=>o.src)};
      const conv2=toCoupang(listing,{name,tags:tagsOn},{extraCount:photos.extra.length,detailCount:parts.length,category:picked});
      const {blob,fileName}=await coupangZip({name:name||product.name,listing,conv:conv2,checks,confirmText,photos,detail:{parts,html},aiLabel:c.aiLabelOnImage!==false,category:picked,categoryData:cats,onProgress:m=>setStep(`쿠팡 묶음 · ${m}`)});
      downloadBlob(blob,fileName);patch({lastZip:{extra:photos.extra.length,detail:parts.length,at:Date.now()}});
      setStep(`쿠팡 등록 묶음 ZIP을 받았습니다 · 상세 이미지 ${parts.length}장${fontsOk?'':' · 테마 글꼴을 받지 못해 기본 글꼴로 그림'}${reds.length?` · 확인 필요 항목 ${reds.length}개 포함`:''}`);
    });
  }
  async function showPreview(){await task(async()=>{const blocks=await detailBlocks(c.point,conv.notices);const {parts}=await detailImages(blocks);setPreview(parts.map(p=>URL.createObjectURL(p.blob)));setStep(`쿠팡형 상세페이지 미리보기 · ${parts.length}장으로 나뉨`);});}
  const otherMembers=members.map(m=>({id:m.id,name:m.data?.texts?.colorName||m.name,hero:Boolean(m.data?.slots?.hero?.image||m.data?.slots?.hero?.cutout)}));
  const excluded=new Set(c.excluded||[]);

  return <section className="editor-section coupang-panel" aria-label="쿠팡 등록 묶음">
    <h2>08 · 쿠팡 등록 묶음 <small>WING에 직접 입력할 사진·문구·옵션·고시정보를 입력 순서대로 · 브라우저 계산 · 무료</small></h2>
    {sellerMissing>0&&<p className="review-note" aria-label="공통값 비어 있음">판매자 공통값 {sellerMissing}칸이 비어 있습니다 → 위 ‘판매자 공통값’에서 입력하기</p>}
    {c.wingDoneAt&&<p className="review-note">이미 {new Date(c.wingDoneAt).toLocaleDateString('ko-KR')} WING 입력 완료로 기록된 상품입니다.</p>}

    <h3>① 묶음 범위</h3>
    <p className="slot-note">이 상품{otherMembers.length?` + 색상 묶음 ${otherMembers.length}색`:''} → 쿠팡 상품 1개(색상 = 옵션).</p>
    {otherMembers.length>0&&<ul className="cp-members">{otherMembers.map(m=><li key={m.id}><label className="check"><input type="checkbox" aria-label={`색상 묶음 포함 ${m.name}`} checked={!excluded.has(m.id)} onChange={e=>patch({excluded:e.target.checked?[...excluded].filter(x=>x!==m.id):[...excluded,m.id]})}/>{m.name}{!m.hero&&<span className="cp-red"> · 정면 최종본 없음</span>}</label></li>)}</ul>}

    <h3>② 카테고리 <small>등록 후에는 바꿀 수 없습니다</small></h3>
    {cats?<div className="cp-category">
      {picked?<p className="cp-picked" aria-label="고른 카테고리">{fullPath(cats,picked.path)} <small>(코드 {picked.code} · 판매 수수료 {picked.fee}%)</small></p>
        :c.categoryPath?<p className="cp-red">‘{c.categoryPath}’는 목록에 없는 카테고리입니다 — 아래에서 다시 고르세요</p>:<p className="cp-red">카테고리를 고르세요</p>}
      <div className="cp-chips" aria-label="카테고리 추천">{categoryCandidates(cats,d.garment||'long-top',listing.titleParts).map(x=><button key={x.code} type="button" className={picked?.code===x.code?'on':''} onClick={()=>pickCategory(x)}>{x.path}</button>)}</div>
      <label>카테고리 찾기<input aria-label="쿠팡 카테고리 찾기" value={catQ} placeholder="예: 가디건, 원피스, 긴소매" onChange={e=>setCatQ(e.target.value)}/></label>
      {catQ.trim()&&<ul className="cp-cat-results" aria-label="카테고리 찾기 결과">{searchCategories(cats,catQ).map(x=><li key={x.code}><button type="button" onClick={()=>pickCategory(x)}>{x.path} <small>{x.code} · {x.fee}%</small></button></li>)}
        {!searchCategories(cats,catQ).length&&<li className="slot-note">찾는 카테고리가 없습니다(여성의류 49개만 들어 있음)</li>}</ul>}
      <p className="slot-note">쿠팡 WING ‘전체 카테고리 입력정보’(사장님 다운로드 2026-12-01)의 여성의류 {cats.categories.length}개입니다. 구매옵션은 모두 ‘패션의류/잡화 사이즈’·‘색상’입니다.</p>
    </div>:<>{catErr&&<p className="review-note">카테고리 목록을 읽지 못해 직접 입력합니다 ({catErr})</p>}
    <label>카테고리 경로<input aria-label="쿠팡 카테고리 경로" value={c.categoryPath||''} placeholder="예: 여성패션 > 여성의류 > 니트/스웨터 > 카디건" onChange={e=>{patch({categoryPath:e.target.value});rememberCategory(d.garment||'long-top',{path:e.target.value,code:c.categoryCode||''});}}/></label>
    <label>카테고리 코드(선택)<input aria-label="쿠팡 카테고리 코드" value={c.categoryCode||''} inputMode="numeric" onChange={e=>{patch({categoryCode:e.target.value.replace(/[^0-9]/g,'')});rememberCategory(d.garment||'long-top',{path:c.categoryPath||'',code:e.target.value});}}/></label></>}

    <h3>③ 상품명 재료</h3>
    {PART_KEYS.map(([k,l])=><div key={k} className="cp-part"><b>{l}</b><div className="cp-chips">{PART_CHIPS[k].map(w=>{
      const disabled=k==='material'&&MATERIAL_MATCH[w]&&!MATERIAL_MATCH[w].some(m=>(d.texts?.material||'').toLowerCase().includes(m));
      return <button key={w} type="button" className={listing.titleParts[k]===w?'on':''} disabled={disabled} title={disabled?'소재(고시정보)에 이 단어가 없어 쓸 수 없습니다':''} onClick={()=>setPart(k,listing.titleParts[k]===w?'':w)}>{w}</button>;})}
      <input aria-label={`상품명 재료 ${l}`} value={listing.titleParts[k]||''} maxLength={30} onChange={e=>setPart(k,e.target.value)}/></div></div>)}

    <h3>④ 상품명 <small>{[...name].length}/{LIMITS.nameMax}자 · 브랜드 넣지 않음</small></h3>
    <div className="cp-names">{cands.map((n,i)=>{const bad=nameProblems(n,{colors}).some(p=>p.level==='red');return <label key={n} className="check"><input type="radio" name="cp-name" aria-label={`상품명 후보 ${i+1}`} disabled={bad} checked={name===n} onChange={()=>patch({name:n})}/>{n}</label>;})}</div>
    <input aria-label="쿠팡 상품명" value={name} maxLength={120} onChange={e=>patch({name:e.target.value})}/>
    {nameProblems(name,{colors}).map((p,i)=><p key={i} className={p.level==='red'?'cp-red':'review-note'}>{p.reason}</p>)}

    <h3>⑤ 검색어 <small>{tagsOn.length}/{LIMITS.tagMax}개</small></h3>
    <div className="cp-chips" aria-label="검색어">{(c.tags||[]).map(t=><button key={t.text} type="button" className={t.on?'on':''} disabled={!t.on&&tagsOn.length>=LIMITS.tagMax} aria-pressed={t.on} onClick={()=>patch({tags:c.tags.map(x=>x.text===t.text?{...x,on:!x.on}:x)})}>{t.text}</button>)}</div>
    <div className="btn-row"><input aria-label="검색어 추가" placeholder="검색어 추가 후 Enter" maxLength={20} onKeyDown={e=>{if(e.key==='Enter'){const v=e.target.value.replace(/[^0-9A-Za-z가-힣!@#$%^&*\-+;:'.]/g,'');if(v&&!(c.tags||[]).some(t=>t.text===v))patch({tags:[...(c.tags||[]),{text:v,on:tagsOn.length<LIMITS.tagMax}]});e.target.value='';}}}/>
      <button type="button" onClick={()=>{const t=tagCandidates(listing,name);patch({tags:t.map((x,i)=>({text:x,on:i<LIMITS.tagDefaultOn}))});}}>검색어 다시 만들기</button></div>

    <h3>⑥ POINT 요약 <small>선택 · 고른 것만 상세페이지에</small></h3>
    <div className="cp-point">{Object.entries(POINT_OPTS).map(([k,opts])=><label key={k}>{POINT_LABEL[k]}<select aria-label={`POINT ${POINT_LABEL[k]}`} value={c.point?.[k]||''} onChange={e=>patch({point:{...(c.point||{}),[k]:e.target.value}})}><option value="">안 넣음</option>{opts.map(o=><option key={o}>{o}</option>)}</select></label>)}
      <label>한 줄 메모<input aria-label="POINT 메모" maxLength={80} value={c.point?.memo||''} onChange={e=>patch({point:{...(c.point||{}),memo:e.target.value}})}/></label></div>
    {claimWords(c.point?.memo).map(w=><p key={w} className="cp-red">POINT 메모: 근거 없는 표현 ‘{w}’(표시광고법)</p>)}

    <h3>⑦ 옵션표 <small>색상 × 사이즈</small></h3>
    <div className="btn-row"><button type="button" disabled={!d.instagram?.price&&!d.instagram?.quantity} onClick={()=>{const p={};for(const v of listing.variants)p[priceKey(v)]={...((c.prices||{})[priceKey(v)]||{}),...(d.instagram?.price?{price:String(d.instagram.price).replace(/[^0-9]/g,'')}:{}),...(d.instagram?.quantity?{stock:String(d.instagram.quantity).replace(/[^0-9]/g,'')}:{})};patch({prices:{...(c.prices||{}),...p}});}}>인스타 가격·수량 가져오기</button></div>
    <div className="size-scroll"><table className="cp-options" aria-label="쿠팡 옵션표"><thead><tr><th>색상</th><th>패션의류/잡화 사이즈</th><th>판매가</th><th>정상가</th><th>재고</th><th>관리코드</th></tr></thead><tbody>
      {listing.variants.map(v=><tr key={priceKey(v)}><td className={v.color?'':'cp-red'}>{v.color||NEED}</td><td>{v.size}</td>
        {['price','listPrice','stock'].map(f=><td key={f}><input aria-label={`${v.color} ${v.size} ${{price:'판매가',listPrice:'정상가',stock:'재고'}[f]}`} inputMode="numeric" value={(c.prices||{})[priceKey(v)]?.[f]||''} onChange={e=>setPrice(v,f,e.target.value)}/></td>)}<td><small>{v.sku}</small></td></tr>)}
    </tbody></table></div>
    <p className="slot-note">WING 구매옵션 이름: ‘색상’·‘패션의류/잡화 사이즈’(여성의류 카테고리 공통, WING 입력정보로 확인).</p>

    <h3>⑧ 고시정보 <small>의류 9항목 · 입력값만, 빈칸은 사장님 입력 필요</small></h3>
    <table className="cp-notices" aria-label="고시정보"><tbody>{conv.notices.map(n=><tr key={n.key}><th>{n.label}</th><td>
      {n.key==='origin'?<><select aria-label="제조국" value={ORIGINS.includes(c.origin)?c.origin:(c.origin?'기타':'')} onChange={e=>patch({origin:e.target.value==='기타'?' ':e.target.value})}><option value="">고르세요</option>{ORIGINS.map(o=><option key={o}>{o}</option>)}<option>기타</option></select>{c.origin&&!ORIGINS.includes(c.origin)&&<input aria-label="제조국 직접 입력" value={c.origin.trim()} onChange={e=>patch({origin:e.target.value||' '})}/>}</>
      :n.key==='madeAt'?<input aria-label="제조연월" placeholder="YYYY-MM 또는 상세페이지 참조" maxLength={20} value={c.madeAt||''} onChange={e=>patch({madeAt:e.target.value})}/>
      :<span className={n.value?'':'cp-red'}>{n.value||NEED}</span>}
      {!['origin','madeAt'].includes(n.key)&&<button type="button" className="subtle cp-fix" onClick={()=>onGoto(n.key)}>고치기 →</button>}
    </td></tr>)}</tbody></table>
    <p className="slot-note">쿠팡 안내서(2025.11): ‘상세페이지 참조’를 쓰면 상세페이지에 그 정보가 있어야 합니다(없으면 판매중지). 쿠팡형 상세페이지 끝에 같은 값으로 ‘상품정보제공고시’ 표를 넣습니다. ‘해당없음’은 쓸 수 없고, 제조국은 실제 국가명이어야 합니다.</p>

    <h3>⑨ 사진 <small>대표 1 + 추가 {listing.images.extra.length}/{LIMITS.extraMax}{listing.images.cut?` · ${listing.images.cut}장 제외`:''}</small></h3>
    <div className="cp-photos">
      <figure className="cp-main">{heroSrc?<img src={heroSrc} alt="쿠팡 대표 이미지"/>:<p className="cp-red">정면 최종본 없음</p>}<figcaption>대표 (옷걸이 정면 · AI 모델 컷 불가){mainInfo?` · 옷 ${Math.round(mainInfo.fill*100)}%`:''}</figcaption></figure>
      {listing.images.extra.map((e,i)=><figure key={photoKey(e)} data-photo={photoKey(e)}><img src={srcOf(e)} alt={`쿠팡 추가 ${i+1}`}/><figcaption>추가 {i+1}{e.ai?' · AI 모델 컷':''}</figcaption>
        <div className="btn-row"><button type="button" aria-label={`추가 ${i+1} 위로`} disabled={i===0} onClick={()=>move(i,-1)}>↑</button><button type="button" aria-label={`추가 ${i+1} 아래로`} disabled={i===order.length-1} onClick={()=>move(i,1)}>↓</button><button type="button" className="subtle" aria-label={`추가 ${i+1} 빼기`} onClick={()=>patch({removedPhotos:[...(c.removedPhotos||[]),photoKey(e)]})}>빼기</button></div></figure>)}
    </div>
    {(c.photoOrder?.length||c.removedPhotos?.length)?<button type="button" onClick={()=>patch({photoOrder:[],removedPhotos:[]})}>사진 순서 처음대로</button>:null}
    {hasAi&&<label className="check"><input type="checkbox" aria-label="추가 이미지에 AI 모델 컷 표시" checked={c.aiLabelOnImage!==false} onChange={e=>patch({aiLabelOnImage:e.target.checked})}/>추가 이미지의 AI 모델 컷 오른쪽 아래에 작게 ‘AI 모델 컷’ 표시 (쿠팡 허용 여부 [확인 못 함] · 꺼도 상세페이지 표시는 유지)</label>}

    <h3>⑩ 상세페이지(쿠팡형)</h3>
    <span className="btn-with-cost"><button type="button" disabled={busy||!heroSrc} onClick={showPreview}>쿠팡형 상세페이지 미리보기</button><Cost k="browser"/></span>
    {preview&&<div className="cp-preview" aria-label="쿠팡형 상세 미리보기">{preview.map((u,i)=><img key={u} src={u} alt={`상세 ${i+1}`}/>)}</div>}

    <h3>⑪ 검사 결과 <small>빨강 {reds.length} · 노랑 {yellows.length}</small></h3>
    <ul className="cp-checks" aria-label="쿠팡 검사 결과">{checks.length?checks.map((x,i)=><li key={i} data-level={x.level} className={x.level==='red'?'cp-red':'review-note'}>{x.level==='red'?'빨강':'노랑'} · {x.message}</li>):<li className="ok-tag">문제 없음</li>}</ul>

    <h3>⑫ 사장님 확인</h3>
    {CONFIRMS.map((t,i)=><label key={i} className="check"><input type="checkbox" aria-label={`사장님 확인 ${i+1}`} disabled={i===1&&!hasAi} checked={isOn(i)} onChange={e=>{const v=[...(confirm.v||[])];v[i]=e.target.checked;patch({confirm:{sig,v}});}}/>{t}{i===1&&!hasAi?' (AI 모델 컷 없음)':''}</label>)}

    <span className="btn-with-cost"><button type="button" className="primary" disabled={busy||!heroSrc} onClick={makeZip}>{reds.length?`확인 필요 항목 ${reds.length}개 포함 · ZIP 다운로드`:'쿠팡 등록 묶음 다운로드 (ZIP)'}</button><Cost k="browser"/></span>

    <h3>⑬ WING 입력 정리표 <small>순서는 [확인 못 함] · WING 화면과 다르면 캡처를 보내 주세요</small></h3>
    <table className="cp-sheet" aria-label="WING 입력 정리표"><tbody>{conv.sheet.map(r=><tr key={r.key} data-key={r.key} className={r.need?'cp-red':''}><th>{r.order}. {r.label}</th><td>{r.tip&&<p className="review-note">※ {r.tip}</p>}<pre>{r.value??NEED}</pre></td>
      <td>{r.copy&&<button type="button" aria-label={`복사 ${r.label}`} disabled={r.need} onClick={()=>copy(r.key,r.value)}>{copied===r.key?'복사됨':'복사'}</button>}</td></tr>)}
      <tr><th>고시정보 항목별</th><td colSpan={2}>{conv.notices.map(n=><button key={n.key} type="button" aria-label={`복사 고시 ${n.label}`} disabled={!n.value} onClick={()=>copy('n-'+n.key,n.value)}>{copied==='n-'+n.key?'복사됨':n.label}</button>)}</td></tr>
    </tbody></table>
    <h3>⑭ WING 일괄등록 엑셀 <small>옵션 하나당 한 줄 · 양식 5행 A칸에 붙여 넣기</small></h3>
    {(()=>{const z=c.lastZip,rows=z?bulkRows(listing,conv,{category:picked,categoryData:cats,extraCount:z.extra,detailCount:z.detail}):[],miss=z?bulkMissing(rows):[];
      return <div className="cp-bulk" aria-label="WING 일괄등록">
        <p className="slot-note">WING에서 이 카테고리의 일괄등록 양식(엑셀)을 받아 <b>5행 A칸</b>을 누르고 붙여 넣으세요. 이미지 칸에는 ZIP 안 파일 이름이 들어가므로, 먼저 WING ‘이미지(파일) 업로드’에 01~04 폴더 사진을 올려야 합니다. 같은 내용이 ZIP 안 <code>WING_일괄등록_붙여넣기.tsv</code>에도 있습니다.</p>
        {!z?<p className="review-note">먼저 위에서 ZIP을 만드세요(이미지 파일 이름·상세 장수가 ZIP 기준입니다).</p>:<>
          {miss.length>0&&<p className="cp-red">비어 있는 필수 칸: {miss.join(', ')}</p>}
          <p className="slot-note">{rows.length}줄 · 판매 시작·종료일은 비워 둡니다(사장님 입력). 출고 리드타임은 판매자 공통값 ‘출고 소요일’. 사진 파일 이름 앞에는 이 상품 코드가 붙습니다(다른 상품 사진과 겹치지 않게). 상품상태 ‘새상품’, 성인 N·과세 Y·병행수입 N·해외구매대행 N, 바코드 없음·인증 대상아님 문구가 들어갑니다.</p>
          <button type="button" aria-label="일괄등록 붙여넣기 복사" className={miss.length?'cp-red-btn':''} onClick={()=>copy('bulk',bulkTsv(rows))}>{copied==='bulk'?'복사됨':'엑셀 붙여넣기 줄 복사'}</button></>}
      </div>;})()}
    {manual&&<div className="review-note">클립보드 권한이 없어 자동 복사를 못 했습니다. 아래 글자를 선택한 채 Ctrl+C 하세요.<textarea aria-label="직접 복사" readOnly value={manual.text} ref={el=>el&&el.select()}/><button type="button" onClick={()=>setManual(null)}>닫기</button></div>}
    <p className="slot-note">WING 입력 뒤: 임시저장 → 미리보기로 사진·옵션 확인 → 승인요청 → 승인 결과(반려 사유)를 아래 메모 칸에 적기. 브랜드는 ‘{BRAND}’.</p>
    <label>메모(승인 결과·반려 사유)<textarea aria-label="쿠팡 메모" maxLength={1000} value={c.memo||''} onChange={e=>patch({memo:e.target.value})}/></label>
    <button type="button" disabled={!allConfirmed} title={allConfirmed?'':'사장님 확인 5개를 모두 체크해야 켜집니다'} onClick={()=>{patch({wingDoneAt:Date.now()});setStep('WING 입력 완료로 기록했습니다.');}}>WING에 입력 완료로 기록</button>
  </section>;
}
