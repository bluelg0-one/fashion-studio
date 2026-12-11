// 상품 공통 기본값(처음 한 번): 옷마다 같은 값(가격·재고·제조국·소재 등)을 한 번 적어 두면 모든 상품 카드 칸에 미리 채웁니다.
// 카드에서 고친 값은 그 상품에만 쓰입니다. 이 브라우저(localStorage)와 드라이브 판매자공통값(defaults)에 저장합니다.
const KEY='fashion-studio-defaults',PW_KEY='fashion-studio-instagram-password';
export const DEFAULT_FIELDS=[
  ['price','판매가(원)','예: 39000'],['orig','정가(원, 비우면 판매가)',''],['stock','재고','숫자 하나(모든 사이즈) 또는 S:5, M:3'],
  ['sizes','사이즈 목록','예: FREE 또는 S, M, L'],['origin','제조국','예: 한국'],['madeAt','제조연월','예: 2026-11'],
  ['material','소재','예: 면 100% (옷마다 다르면 카드에서 수정)'],['care','세탁','예: 손세탁'],['fit','핏','예: 여유 있는 기본 핏'],
  ['tags','검색어(쉼표로)','예: 여성니트, 데일리룩'],['hashtags','인스타 해시태그(최대 5개)','예: #데일리룩 #여성의류'],
];
export function productDefaults() {try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{return {};}}
export function saveDefaults(v) {
  try{localStorage.setItem(KEY,JSON.stringify(v));if(v.password)localStorage.setItem(PW_KEY,v.password);}catch{/* 이번 화면에서만 */}
}
// 사이즈 목록 글자 → ['S','M','L'] (쉼표·공백·슬래시로 나눔)
export const sizeList=text=>String(text||'').split(/[,\s/]+/).map(s=>s.trim()).filter(Boolean);

// 컴퓨터가 바뀌어도 공통 기재값이 남도록 드라이브(판매자공통값)와 이 브라우저 값을 맞춥니다.
// 한쪽만 비어 있으면 있는 쪽으로 채우고, 둘 다 있으면 서로 덮어쓰지 않습니다(값을 잃지 않게). merge 키는 합칩니다(이미 등록한 상품 기록).
const filled=v=>typeof v==='string'?Boolean(v.trim()):Boolean(v&&Object.values(v).some(x=>x!==''&&x!=null));
export function syncProfile(remote={},local={},mergeKeys=[]) {
  const r={...remote},l={...local};let push=false;
  for(const k of Object.keys(l)){
    if(mergeKeys.includes(k)){const m={...(r[k]||{}),...(l[k]||{})};if(JSON.stringify(m)!==JSON.stringify(r[k]||{}))push=true;r[k]=m;l[k]=m;}
    else if(filled(l[k])&&!filled(r[k])){r[k]=l[k];push=true;}
    else if(!filled(l[k])&&filled(r[k]))l[k]=r[k];
  }
  return {remote:r,local:l,push};
}
