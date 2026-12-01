// 쿠팡 여성의류 카테고리(024): WING '전체 카테고리 입력정보'(사장님 다운로드 2026-12-01) 중 여성의류 49개 → public/coupang-categories-womens.json.
// 카테고리 찾기·옷 종류별 후보 3개·수수료·검색필터(앱이 아는 값만, 모르면 비움). 순수 함수 + 브라우저 fetch.

export const CATEGORY_URL = '/coupang-categories-womens.json'
let cache = null
export async function loadCategories(fetchFn = globalThis.fetch) {
  if (!cache) cache = fetchFn(CATEGORY_URL).then(r => { if (!r.ok) throw new Error('카테고리 목록을 읽지 못했습니다.'); return r.json() }).catch(e => { cache = null; throw e })
  return cache
}
export const fullPath = (data, path) => `${data?.prefix || ''}${path}`
export const byCode = (data, code) => (data?.categories || []).find(c => c.code === String(code || '')) || null
const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase()
// 검색: 글자가 경로나 코드에 들어 있는 것(띄어쓰기 무시). 비어 있으면 전체.
export function searchCategories(data, q, limit = 12) {
  const n = norm(q), list = data?.categories || []
  return (n ? list.filter(c => norm(c.path).includes(n) || c.code === n) : list).slice(0, limit)
}
// 후보 3개(규칙 기반): 상품명 재료 '아이템'에 쓴 말이 먼저, 그다음 옷 종류 기본값.
const GARMENT_PATHS = {
  'long-top': ['티셔츠>여성 긴소매', '여성 블라우스', '여성 셔츠(남방)'],
  'short-top': ['티셔츠>여성 반소매', '여성 블라우스', '여성 셔츠(남방)'],
  vest: ['여성 베스트(조끼)', '점퍼>여성 패딩/다운패딩조끼', '가디건>여성 기본(허리길이)가디건'],
  dress: ['원피스>여성 미니원피스(허벅지위)', '원피스>여성 미디원피스(무릎길이)', '원피스>여성 롱원피스(종아리아래)'],
  'long-pants': ['바지>여성 긴바지', '청바지>여성 긴바지', '레깅스/치마레깅스>여성 레깅스'],
  'short-pants': ['바지>여성 반바지', '청바지>여성 반바지', '스커트>여성 치마바지'],
}
const NECK = { 라운드넥: '스웨터/니트>여성 라운드넥', 브이넥: '스웨터/니트>여성 브이넥', 터틀넥: '스웨터/니트>여성 터틀넥', 하이넥: '스웨터/니트>여성 터틀넥', 카라: '스웨터/니트>여성 카라넥' }
const ITEM_RULES = [
  [/가디건/, ['가디건>여성 기본(허리길이)가디건', '가디건>여성 롱 가디건', '가디건>여성 숏가디건(볼레로)']],
  [/블라우스/, ['여성 블라우스']], [/(?<!티)셔츠|남방/, ['여성 셔츠(남방)']],
  [/청바지|데님/, ['청바지>여성 긴바지', '청바지>여성 반바지']], [/슬랙스|바지/, ['바지>여성 긴바지', '바지>여성 반바지']],
  [/스커트|치마/, ['스커트>여성 미디(무릎길이) 스커트', '스커트>여성 미니스커트', '스커트>여성 롱(발목길이)스커트']],
  [/원피스/, GARMENT_PATHS.dress], [/조끼|베스트/, ['여성 베스트(조끼)']], [/맨투맨/, ['여성 맨투맨']], [/후드/, ['여성 후드티', '여성 후드집업/집업류']],
  [/코트/, ['코트>여성 봄가을 코트/트렌치', '코트>여성 겨울 코트']], [/자켓|재킷/, ['재킷>여성 캐주얼재킷', '재킷>여성 정장재킷']],
]
export function categoryCandidates(data, garment, parts = {}) {
  const item = String(parts.item || ''), want = []
  if (/니트|스웨터/.test(item)) want.push(NECK[parts.neck] || '스웨터/니트>여성 라운드넥')
  for (const [re, paths] of ITEM_RULES) if (re.test(item)) want.push(...paths)
  want.push(...(GARMENT_PATHS[garment] || []))
  const list = data?.categories || [], out = []
  for (const p of want) { const c = list.find(x => x.path === p); if (c && !out.includes(c)) out.push(c) }
  return out.slice(0, 3)
}
// 검색필터(WING: 비우면 노출 기회 손해): 앱이 아는 값만. 카테고리 search 목록에 있는 항목만 넣습니다.
const SEASONS = ['봄', '여름', '가을', '겨울', '간절기']
// opts.size: 일괄등록 엑셀은 옵션 한 줄마다 그 사이즈의 값 하나만 넣습니다.
export function searchFilters(listing, cat, { size = null } = {}) {
  if (!cat) return []
  const has = new Set(cat.search || []), out = [], put = (name, value) => { if (has.has(name) && value) out.push({ name, value }) }
  put('성별', '여성')
  const keys = listing.sizeTable?.keys || [], rows = listing.sizeTable?.rows || [], sizeAt = keys.indexOf('size')
  const col = key => { const i = keys.indexOf(key); if (i < 0) return ''; const vals = rows.map(r => [r[sizeAt] || '', String(r[i] || '').trim()]).filter(([s, v]) => v && v !== '—' && (size == null || s === size || (rows.length === 1 && size === 'FREE'))); if (!vals.length) return ''; return vals.length === 1 ? vals[0][1] : vals.map(([s, v]) => `${s} ${v}`).join(' / ') }
  const pants = String(listing.garmentType || '').endsWith('pants')
  if (pants) { put('하의 실측 총장 (cm)', col('length')); put('허리 실측 너비 (cm)', col('waist')); put('엉덩이 실측 너비 (cm)', col('hip')); put('밑위 길이', col('rise')) }
  else { put('상의 실측 총장 (cm)', col('length')); put('가슴 실측 너비 (cm)', col('chest')); put('실측 총 길이 (cm)', col('length')) }
  const season = String(listing.titleParts?.season || '').split(/\s+/).filter(s => SEASONS.includes(s)).join(', ')
  put('사용계절', season); put('출시 계절', season)
  return out
}
export const filterText = list => list.map(f => `${f.name}: ${f.value}`).join('\n')
