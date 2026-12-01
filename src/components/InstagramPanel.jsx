import {useEffect, useMemo, useState} from 'react';
import {IG_IMAGE, IG_CAPTION_MAX, IG_HASHTAG_MAX, instagramPhotos, instagramImages, instagramPackage, captionOf, countHashtags, rememberDefaults, blobToDataUrl,
  instagramSlides, applySlideOrder, slideState, postedSlides, aiLineOf, hasAiNotice, hashtagProblem, keepFirstTags, hashtagsIn, tagSuggestions, TEMPLATES, HOOK_EXAMPLES, HOOK_WARN, SLIDE_KIND, IG_MAX_SLIDES,
  renderSlides, instagramSlidesPackage} from '../utils/instagramExport.js';
import {HANGER_V2} from '../utils/appMode.js';
import {downloadBlob} from '../utils/studioImages.js';

const PASSWORD_KEY='fashion-studio-instagram-password';
const MISSING={token:'인스타그램 액세스 토큰',storage:'사진 임시 저장소(Vercel Blob)',password:'게시 비밀번호'};

async function igApi(action,body) {
  const response=await fetch(`/api/instagram?action=${action}`,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
  let result;
  try {result=await response.json();} catch {throw new Error(`서버 응답을 읽을 수 없습니다 (${response.status}). 잠시 후 다시 시도하세요.`);}
  if(!response.ok)throw new Error(result.error||'서버 요청에 실패했습니다.');
  return result;
}

export default function InstagramPanel({instagram,setInstagram,slots,fitEnabled,rows,texts,task,setStep,productName,modelCuts=[],garment='long-top',loadColors=null}) {
  // 023(v2): 색상 카드용 같은 옷 다른 색상(상세페이지 COLOR CHOICE와 같은 값)
  const [colors,setColors]=useState([]),[examples,setExamples]=useState(false);
  useEffect(()=>{if(!HANGER_V2||!loadColors)return;let off=false;loadColors().then(c=>{if(!off)setColors(c||[]);}).catch(()=>{});return()=>{off=true;};},[loadColors,slots.hero?.image,texts.colorName]);
  const [status,setStatus]=useState(null),[account,setAccount]=useState(null),[checkResult,setCheckResult]=useState(null);
  const [password,setPassword]=useState(()=>{try{return localStorage.getItem(PASSWORD_KEY)||'';}catch{return '';}});
  useEffect(()=>{igApi('status').then(setStatus).catch(()=>setStatus({ready:false,token:false,storage:false,password:false}));},[]);
  const set=patch=>setInstagram(current=>({...current,...patch}));
  const field=(key,label,props={})=><label>{label}<input aria-label={`인스타 ${label}`} maxLength={120} value={instagram[key]||''} onChange={e=>set({[key]:e.target.value})} {...props}/></label>;
  // v2(023): 캐러셀 장 목록(정면→모델컷2→디테일3→후면→색상→사이즈, 포함·순서는 상품에 저장) / v1: 예전 쇼피 순서 그대로
  const slideList=useMemo(()=>HANGER_V2?applySlideOrder(instagramSlides({slots,modelCuts,colors,garment,rows}),instagram.slides):[],[slots,modelCuts,colors,garment,rows,instagram.slides]);
  const posted=HANGER_V2?postedSlides(slideList):[],aiLine=HANGER_V2?aiLineOf(slideList):'';
  const all=HANGER_V2?slideList:instagramPhotos(slots,fitEnabled),photos=HANGER_V2?posted:all.slice(0,IG_IMAGE.maxCount);
  const caption=HANGER_V2?captionOf(instagram,{aiLine,care:texts.care}):captionOf(instagram),tags=countHashtags(caption);
  const tagIssue=hashtagProblem(caption,IG_HASHTAG_MAX),aiMissing=HANGER_V2&&Boolean(aiLine)&&instagram.captionEdited&&!hasAiNotice(caption);
  const captionOk=caption.length<=IG_CAPTION_MAX&&tags<=IG_HASHTAG_MAX&&!aiMissing;
  const included=slideList.filter(s=>s.include!==false).length;
  const saveSlides=list=>set({slides:slideState(list)});
  const moveSlide=(i,d)=>{const l=[...slideList],j=i+d;if(j<0||j>=l.length)return;[l[i],l[j]]=[l[j],l[i]];saveSlides(l);};
  const toggleSlide=(i,on)=>saveSlides(slideList.map((s,k)=>k===i?{...s,include:on}:s));
  const fieldTags=hashtagsIn(instagram.hashtags),chips=tagSuggestions(garment);
  const addTag=t=>{if(fieldTags.length>=IG_HASHTAG_MAX||fieldTags.includes(t))return;set({hashtags:[String(instagram.hashtags||'').trim(),t].filter(Boolean).join(' ')});};
  const trimTags=()=>{if(instagram.captionEdited)set({caption:keepFirstTags(caption,IG_HASHTAG_MAX)});else set({hashtags:keepFirstTags(instagram.hashtags,IG_HASHTAG_MAX)});};
  const insertAiLine=()=>{const t=caption,m=t.match(/\n(#[^\n]*)$/);set({caption:m?`${t.slice(0,m.index)}\n${aiLine}\n${m[0].slice(1)}`:`${t}\n\n${aiLine}`});};
  const chooseTemplate=v=>{if(v===instagram.template)return;if(instagram.captionEdited&&!window.confirm('틀을 바꾸면 직접 고친 캡션이 사라집니다. 바꿀까요?'))return;set({template:v,caption:'',captionEdited:false});rememberDefaults({...instagram,template:v});};
  const missing=status?Object.keys(MISSING).filter(key=>!status[key]):[];
  const savePassword=value=>{setPassword(value);try{localStorage.setItem(PASSWORD_KEY,value);}catch{}};
  const sizes=rows.map(r=>String(r.size||'').trim()).filter(Boolean).join(' / ');

  function importFromPage() {set({title:texts.headline?.trim()||productName||instagram.title,size:sizes||instagram.size});}
  async function copyCaption() {
    await task(async()=>{
      try {await navigator.clipboard.writeText(caption);} catch {throw new Error('캡션을 복사하지 못했습니다. 캡션 칸에서 직접 선택해 복사하세요.');}
      setStep('캡션을 복사했습니다. 인스타그램 앱의 문구 입력 칸에 붙여 넣으세요.');
    });
  }
  async function download() {
    await task(async()=>{
      setStep('인스타그램용 사진(4:5 · JPG)과 캡션을 묶는 중');
      if(HANGER_V2){
        const {blob,count,filename,checks}=await instagramSlidesPackage({name:productName,list:slideList,caption,onProgress:(i,n)=>setStep(`인스타 사진 만드는 중 ${i}/${n}`)});
        downloadBlob(blob,filename);rememberDefaults(instagram);
        setStep(`인스타그램 묶음 저장 완료 · 사진 ${count}장 + caption.txt${checks.length?` · 확인 필요(옷 영역을 못 찾아 흰 여백으로 맞춤): ${checks.join(', ')}`:''}${tagIssue?` · ⚠ ${tagIssue}`:''}`);
        return;
      }
      const {blob,count,filename}=await instagramPackage({name:productName,slots,fitEnabled,instagram});
      downloadBlob(blob,filename);rememberDefaults(instagram);
      setStep(`인스타그램 묶음 저장 완료 · 사진 ${count}장 + caption.txt`);
    });
  }
  async function check() {
    await task(async()=>{
      setStep('인스타그램 연결 확인 중');
      setCheckResult(null);
      let result;
      // (013) 사장님이 결과를 알아보지 못하셨으므로, 버튼 바로 아래에 성공(초록 ✅)·실패(빨강 ❌)를 크게 보여 줍니다.
      try {result=await igApi('check',{password});}
      catch(e){setAccount(null);setCheckResult({ok:false,message:e.message,at:Date.now()});throw e;}
      setAccount(result);setCheckResult({ok:true,at:Date.now()});
      setStep(`@${result.username} 계정에 연결돼 있습니다.${result.host?` (${result.mode} · ${result.host}${result.idSource==="INSTAGRAM_USER_ID"?" · 계정 ID는 INSTAGRAM_USER_ID 사용":""}${result.forced?" · 호스트 직접 지정":""})`:""}`);
    });
  }
  async function publish() {
    const again=instagram.posted?`이 상품은 ${new Date(instagram.posted.at).toLocaleString('ko-KR')}에 이미 게시했습니다. 한 번 더 올리면 같은 게시물이 두 개가 됩니다.\n\n`:'';
    if(!window.confirm(`${again}사진 ${photos.length}장과 캡션을 인스타그램${account?.username?` @${account.username}`:''}에 지금 바로 게시합니다.\n게시한 뒤에는 인스타그램 앱에서만 수정·삭제할 수 있습니다. 계속할까요?`))return;
    await task(async()=>{
      setStep('사진을 인스타그램 규격(4:5 · JPG)으로 바꾸는 중');
      const blobs=HANGER_V2?(await renderSlides(slideList)).map(r=>r.blob):await instagramImages({slots,fitEnabled,fit:instagram.fit}),urls=[];
      for(let i=0;i<blobs.length;i++){
        setStep(`${i+1}/${blobs.length} · 사진 올리는 중`);
        urls.push((await igApi('upload',{password,image:await blobToDataUrl(blobs[i])})).url);
      }
      setStep('인스타그램에 게시하는 중 (최대 1분)');
      const result=await igApi('publish',{password,caption,urls});
      set({posted:{at:Date.now(),permalink:result.permalink||'',username:result.username||''}});
      rememberDefaults(instagram);
      setStep(`인스타그램 게시 완료 · 사진 ${result.count}장${result.username?` · @${result.username}`:''}`);
    });
  }

  return <section className="editor-section instagram-panel"><h2>06 · 인스타그램 게시</h2>
    <p>보정한 사진을 인스타그램 규격(세로 4:5 · JPG)으로 바꾸고, 같은 틀의 캡션을 만들어 게시합니다.</p>
    {instagram.posted&&<p className="review-note">이 상품은 {new Date(instagram.posted.at).toLocaleString('ko-KR')}에 게시했습니다.{instagram.posted.permalink&&<> <a href={instagram.posted.permalink} target="_blank" rel="noreferrer">게시물 보기</a></>}</p>}
    <button type="button" onClick={importFromPage}>상세페이지의 제목·사이즈 가져오기</button>
    {HANGER_V2&&<div className="ig-template" aria-label="캡션 틀">
      <div className="ig-chips" role="group" aria-label="캡션 틀 선택">{TEMPLATES.map(([v,l])=><button key={v} type="button" aria-pressed={(instagram.template||'new')===v} className={(instagram.template||'new')===v?'on':''} onClick={()=>chooseTemplate(v)}>{l}</button>)}</div>
      <label>첫 줄 <small>30자 안팎 권장</small><input aria-label="인스타 첫 줄" maxLength={80} value={instagram.hook||''} onChange={e=>set({hook:e.target.value})}/></label>
      {[...String(instagram.hook||'')].length>HOOK_WARN&&<p className="review-note">첫 줄이 {HOOK_WARN}자를 넘습니다. 피드에서 잘려 보일 수 있습니다.</p>}
      <button type="button" className="subtle" onClick={()=>setExamples(v=>!v)}>예시 보기</button>
      {examples&&<div className="ig-chips" aria-label="첫 줄 예시">{HOOK_EXAMPLES.map(h=><button key={h} type="button" onClick={()=>{set({hook:h});setExamples(false);}}>{h}</button>)}</div>}
      {(instagram.template||'new')==='new'&&field('fitSize','모델컷 착용 사이즈',{placeholder:'M'})}
      {instagram.template==='styling'&&[1,2,3].map(n=>field(`styling${n}`,`코디 메모 ${n}`))}
      {instagram.template==='detail'&&<>
        <label>디테일 메모 <small>사장님이 확인한 것만</small><textarea aria-label="인스타 디테일 메모" maxLength={300} value={instagram.detailNote||''} onChange={e=>set({detailNote:e.target.value})}/></label>
        {field('care','세탁',{placeholder:texts.care?`비우면 상세페이지 값: ${texts.care}`:'손세탁'})}
        <label className="check"><input type="checkbox" aria-label="재입고" checked={Boolean(instagram.restock)} onChange={e=>set({restock:e.target.checked})}/>재입고 상품</label>
        {instagram.restock&&field('restockColor','재입고 색',{placeholder:'아이보리'})}
      </>}
    </div>}
    {field('title','상품명',{placeholder:'레이어드 골지 라운드 긴팔티'})}
    <div className="instagram-fields">
      {field('color','컬러',{placeholder:'차콜'})}
      {field('size','사이즈',{placeholder:'FREE'})}
      {field('material','소재',{placeholder:'면95 폴리5'})}
      {field('price','가격(원)',{placeholder:'6000',inputMode:'numeric'})}
      {field('shipping','배송',{placeholder:'무료배송'})}
      {field('quantity','수량(장)',{placeholder:'5',inputMode:'numeric'})}
    </div>
    <label>추가 문구 (선택)<textarea aria-label="인스타 추가 문구" maxLength={600} value={instagram.note||''} onChange={e=>set({note:e.target.value})} placeholder="이너 일체형인지, 두께감·비침 등 확인한 내용만 적어 주세요."/></label>
    <label className="check"><input type="checkbox" aria-label="DM 구매 안내 넣기" checked={Boolean(instagram.dm)} onChange={e=>set({dm:e.target.checked})}/>‘구매·문의는 DM’ 안내 넣기</label>
    <label className="check"><input type="checkbox" aria-label="프로필 링크 구매 안내 넣기" checked={Boolean(instagram.profileLink)} onChange={e=>set({profileLink:e.target.checked})}/>‘프로필 링크에서도 구매 가능’ 안내 넣기 (이 상품이 스마트스토어에 있을 때만)</label>
    {field('hashtags','해시태그',{maxLength:600,placeholder:HANGER_V2?'#wooahshop':'#여성의류 #데일리룩'})}
    {HANGER_V2&&<div className="ig-chips ig-tag-chips" aria-label="해시태그 추천">{[...chips.kind,...chips.style,...chips.season].map(t=><button key={t} type="button" disabled={fieldTags.length>=IG_HASHTAG_MAX||fieldTags.includes(t)} onClick={()=>addTag(t)}>{t}</button>)}</div>}
    <label>캡션 <small>{caption.length}/{IG_CAPTION_MAX}자 · 해시태그 {tags}/{IG_HASHTAG_MAX}개{instagram.captionEdited?' · 직접 수정함':''}</small>
      <textarea className="instagram-caption" aria-label="인스타 캡션" value={caption} onChange={e=>set({caption:e.target.value,captionEdited:true})}/></label>
    {instagram.captionEdited&&<><p className="slot-note">캡션을 직접 고쳤기 때문에 위 입력칸을 바꿔도 캡션은 그대로입니다.</p><button type="button" onClick={()=>set({caption:'',captionEdited:false})}>입력값으로 캡션 다시 만들기</button></>}
    {tagIssue&&<p className="ig-red" aria-label="해시태그 경고">{tagIssue} <button type="button" onClick={trimTags}>앞의 {IG_HASHTAG_MAX}개만 남기기</button></p>}
    {aiMissing&&<p className="ig-red" aria-label="AI 안내 경고">모델컷이 있으니 AI 안내 줄을 넣어 주세요 <button type="button" onClick={insertAiLine}>안내 줄 넣기</button></p>}
    {!captionOk&&!tagIssue&&!aiMissing&&<p className="review-note">캡션은 {IG_CAPTION_MAX}자, 해시태그는 {IG_HASHTAG_MAX}개까지만 게시할 수 있습니다.</p>}
    {HANGER_V2?<>
    <p className="slot-note">옷걸이 사진: 흰 배경 · 옷 높이 84%로 통일 / 모델컷·디테일: 꽉 채움 · 모델컷에는 오른쪽 아래 ‘AI 모델 컷’ 글자가 자동으로 들어갑니다.</p>
    {!slideList.length?<p className="review-note">대표(정면) 사진을 먼저 넣어 주세요</p>:<>
    <p className="slot-note" aria-label="인스타 장 수">{Math.min(included,IG_MAX_SLIDES)}/{IG_MAX_SLIDES}장{included>IG_MAX_SLIDES?' · 10장까지만 올라갑니다':''}</p>
    <ol className="ig-slides" aria-label="인스타 사진 순서">{slideList.map((s,i)=>{const n=slideList.slice(0,i+1).filter(x=>x.include!==false).length,over=s.include!==false&&n>IG_MAX_SLIDES;
      return <li key={s.id} data-kind={s.kind} className={`${s.include===false?'off':''} ${over?'over':''}`}>
        {s.src?<img src={s.src} alt={s.label}/>:<span className="ig-card">{s.kind==='color'?'COLOR':'SIZE'}</span>}
        <span className="ig-slide-name">{s.include!==false&&!over?`${n}. `:''}{SLIDE_KIND[s.kind]}{s.kind==='model'&&<b className="ig-ai"> AI</b>}<small> {s.label}</small></span>
        <label className="check"><input type="checkbox" aria-label={`포함 ${s.label}`} checked={s.include!==false} onChange={e=>toggleSlide(i,e.target.checked)}/>포함</label>
        <button type="button" aria-label={`${s.label} 위로`} disabled={i===0} onClick={()=>moveSlide(i,-1)}>↑</button><button type="button" aria-label={`${s.label} 아래로`} disabled={i===slideList.length-1} onClick={()=>moveSlide(i,1)}>↓</button>
      </li>;})}</ol>
    {instagram.slides?.length?<button type="button" className="subtle" onClick={()=>set({slides:null})}>사진 순서 처음대로</button>:null}
    </>}
    </>:<>
    <label>사진 맞춤<select aria-label="인스타 사진 맞춤" value={instagram.fit} onChange={e=>set({fit:e.target.value})}><option value="contain">흰 여백을 두고 옷 전체 보이기</option><option value="cover">여백 없이 꽉 채우기 (가장자리가 잘림)</option></select></label>
    <div className={`instagram-photos ${instagram.fit==='cover'?'cover':''}`} aria-label="인스타 사진 순서">
      {photos.map((s,i)=><figure key={s.id}><img src={s.image} alt={s.label}/><figcaption>{i+1}. {s.label}</figcaption></figure>)}
    </div>
    <p className="slot-note">사진 {photos.length}장 · 대표 → 모델컷 → 디테일 순서 · 첫 사진이 피드에 보입니다{all.length>IG_IMAGE.maxCount?` · 한 게시물은 최대 ${IG_IMAGE.maxCount}장이라 ${all.length-IG_IMAGE.maxCount}장은 빠집니다`:''}</p>
    </>}
    <div className="instagram-actions">
      <button type="button" disabled={!caption} onClick={copyCaption}>캡션 복사</button>
      <button type="button" disabled={!photos.length} onClick={download}>사진·캡션 묶음 다운로드 (ZIP)</button>
    </div>
    <h3>인스타그램에 바로 게시</h3>
    {!status?<p className="slot-note">연결 상태를 확인하는 중…</p>:status.ready?<>
      <label>게시 비밀번호<input type="password" aria-label="인스타 게시 비밀번호" autoComplete="off" value={password} onChange={e=>savePassword(e.target.value)}/></label>
      <p className="slot-note">다른 사람이 이 주소로 게시하지 못하게 막는 비밀번호입니다. 이 브라우저에만 저장됩니다.</p>
      <div className="instagram-actions">
        <button type="button" disabled={!password} onClick={check}>연결 확인</button>
        <button type="button" className="primary" disabled={!password||!photos.length||!captionOk} onClick={publish}>인스타그램에 지금 게시</button>
      </div>
      {checkResult&&<div className={`check-result ${checkResult.ok?"check-ok":"check-fail"}`} aria-live="polite" aria-label="연결 확인 결과">
        {checkResult.ok?<><b>✅ 연결 성공</b>{account&&<span>연결된 계정: @{account.username}{account.limit?` · 최근 24시간 게시 ${account.used??0}/${account.limit}회`:''}{account.host?` · 방식: ${account.mode} (${account.host})`:''}</span>}</>
          :<><b>❌ 연결 실패</b><span>{checkResult.message}</span></>}
        <small>{new Date(checkResult.at).toLocaleTimeString('ko-KR')} 확인</small>
      </div>}
    </>:<p className="review-note">아직 바로 게시를 쓸 수 없습니다. 서버에 {missing.map(key=>MISSING[key]).join(', ')} 설정이 필요합니다. 그 전에는 위의 ‘사진·캡션 묶음 다운로드’로 받아 인스타그램 앱에서 직접 올릴 수 있습니다.</p>}
  </section>;
}
