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
