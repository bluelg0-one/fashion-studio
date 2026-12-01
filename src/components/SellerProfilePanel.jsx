// 판매자 공통값 패널(022): 한 번 입력하면 모든 상품의 쿠팡 묶음에 씁니다. 펼침 패널(모달 아님, 휴대폰 폭에서 가로 스크롤 없음).
// 값은 이 브라우저와(연결돼 있으면) 드라이브에만 저장합니다. 공개 저장소에는 넣지 않습니다.
import {useEffect,useRef,useState} from 'react';
import {SELLER_FIELDS,SHIP_MODES,BRAND} from '../utils/coupangRules.js';
import {loadSeller,saveSeller,sellerProblems,cleanNumber,NUMBER_FIELDS,newerSeller} from '../utils/sellerProfile.js';
import {hasToken,savedFolder,loadSellerProfile,saveSellerProfile} from '../utils/googleDrive.js';

export function useSellerProfile() {
  const [seller,setSellerState]=useState(loadSeller),[sync,setSync]=useState(''),timer=useRef(null);
  useEffect(()=>{if(!hasToken()||!savedFolder()?.id)return;loadSellerProfile(savedFolder().id).then(r=>{if(!r)return;setSellerState(cur=>{const n=newerSeller(cur,r);if(n!==cur){saveSeller(n);setSync('드라이브에서 판매자 공통값을 불러왔습니다.');}return n;});}).catch(()=>{});},[]);
  const setSeller=patch=>setSellerState(cur=>{
    const next={...cur,...patch,at:Date.now()};saveSeller(next);
    clearTimeout(timer.current);
    if(hasToken()&&savedFolder()?.id)timer.current=setTimeout(()=>saveSellerProfile(savedFolder().id,next).then(()=>setSync('드라이브에도 저장했습니다(다른 컴퓨터에서 이어 쓰기).')).catch(()=>setSync('드라이브 저장 실패 · 이 브라우저에만 저장됨')),800);
    else setSync('이 브라우저에만 저장했습니다. 구글 드라이브를 연결하면 다른 컴퓨터에서도 씁니다.');
    return next;
  });
  return {seller,setSeller,sync};
}

export default function SellerProfilePanel({seller,setSeller,sync}) {
  const {missing,warn}=sellerProblems(seller);
  const field=(k,label,req)=>{
    if(k==='shipMode')return <label key={k}>{label}{req?' *':''}<select aria-label={label} value={seller[k]||''} onChange={e=>setSeller({[k]:e.target.value})}><option value="">고르세요</option>{SHIP_MODES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>;
    if(k==='shipFee'&&seller.shipMode==='free')return null;
    if(k==='freeOver'&&seller.shipMode!=='conditional')return null;
    if(k==='guide')return <label key={k}>{label}{req?' *':''}<textarea aria-label={label} maxLength={1500} value={seller[k]||''} placeholder="상세페이지 맨 끝 '배송·교환 안내'에 들어갑니다" onChange={e=>setSeller({[k]:e.target.value})}/></label>;
    const num=NUMBER_FIELDS.includes(k);
    return <label key={k}>{label}{req?' *':''}<input aria-label={label} value={seller[k]??''} inputMode={num?'numeric':'text'} maxLength={num?9:120} onChange={e=>setSeller({[k]:num?cleanNumber(e.target.value):e.target.value})}/></label>;
  };
  return <details className="seller-panel" aria-label="판매자 공통값">
    <summary>판매자 공통값 {missing.length?<span className="off-tag">{missing.length}칸 비어 있음</span>:<span className="ok-tag">입력 완료</span>}</summary>
    <p className="slot-note">한 번만 입력하면 모든 상품의 쿠팡 등록 묶음(고시정보·배송/반품·상세페이지 안내)에 씁니다. 값은 이 브라우저와 사장님 구글 드라이브에만 저장됩니다. * 표시는 필수입니다.</p>
    <div className="seller-grid">{SELLER_FIELDS.map(([k,l,req])=>field(k,l,req))}
      <label>쿠팡 브랜드 칸<input aria-label="쿠팡 브랜드 칸" value={BRAND} readOnly/><small>사장님 결정 · 바꿀 수 없음</small></label>
    </div>
    {warn.map(w=><p key={w} className="review-note">{w}</p>)}
    {sync&&<p className="slot-note" role="status" aria-label="판매자 공통값 저장 상태">{sync}</p>}
  </details>;
}
