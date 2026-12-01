// 쿠팡 변환기(022): listing → 상품명 후보·검색어·옵션표·고시정보·WING 정리표·검사·coupangDraft. 순수 함수(Node 검사 가능).
// 빈 값을 채우지 않습니다(사장님 입력 필요로 표시). 브랜드는 '브랜드 없음' 고정.
import { searchFilters, filterText, fullPath } from './coupangCategories.js'
import { LIMITS, FORBIDDEN, COLOR_WORDS, SIZE_WORDS, TAG_DICT, SEASON_TAGS, USE_TAGS, TAG_ALLOWED, WING_ORDER, WING_LABEL, BRAND, OPTION_SIZE, OPTION_COLOR, NOTICE_ITEMS, SELLER_FIELDS, SHIP_MODES, NOTICE_BANNED, ORIGIN_BANNED, NOTICE_SHEET_TIP, BULK, BULK_FIXED, BULK_CONDITION } from './coupangRules.js'

export const NEED = '사장님 입력 필요'
const uniqWords = s => { const seen = new Set(); return s.split(/\s+/).filter(w => w && !seen.has(w) && seen.add(w)).join(' ') }
const isColorWord = (w, colors = []) => COLOR_WORDS.includes(w) || colors.filter(Boolean).includes(w)
const isSizeWord = w => SIZE_WORDS.some(r => r.test(w))

// 근거 없는 최상급·인증·안전·의학 효능 표현(쿠팡 안내서 2025.11). 상품명·검색어·POINT 메모에 같이 씁니다.
export function claimWords(text) {
  const t = String(text || ''), found = []
  for (const w of [...FORBIDDEN.claim, ...FORBIDDEN.medical]) if ((w === 'KC' || w === 'FDA' ? new RegExp(`(^|[^A-Za-z])${w}([^A-Za-z]|$)`, 'i').test(t) : t.includes(w)) && !found.some(f => f.includes(w))) found.push(w)
  return found
}

// ── 상품명 ──────────────────────────────────────────────
export function nameCandidates(parts = {}, { colors = [] } = {}) {
  const P = k => String(parts[k] || '').trim()
  const tpl = [['fit', 'neck', 'material', 'item', 'length', 'season'], ['season', 'material', 'item', 'fit', 'neck', 'length'], ['fit', 'item', 'neck', 'length', 'material']]
  const out = []
  for (const t of tpl) {
    const words = ['여성', ...t.map(P)].join(' ').split(/\s+/).filter(w => w && !isColorWord(w, colors) && !isSizeWord(w))
    const name = uniqWords(words.join(' '))
    if (name && !out.includes(name)) out.push(name)
  }
  return out
}
export function nameProblems(name, { colors = [] } = {}) {
  const n = String(name || ''), out = []
  const len = [...n].length
  if (!len) out.push({ level: 'red', reason: '상품명이 비었습니다' })
  if (len > LIMITS.nameMax) out.push({ level: 'red', reason: `${LIMITS.nameMax}자를 넘습니다(${len}자)` })
  else if (len > LIMITS.nameWarn) out.push({ level: 'yellow', reason: `${LIMITS.nameWarn}자를 넘습니다(${len}자, 권장 45자 안팎)` })
  for (const w of FORBIDDEN.promo) if (n.includes(w)) out.push({ level: 'red', reason: `홍보 문구 '${w}'` })
  for (const w of FORBIDDEN.hype) if (n.includes(w)) out.push({ level: 'red', reason: `과장 문구 '${w}'` })
  for (const w of claimWords(n)) out.push({ level: 'red', reason: `근거 없는 최상급·인증·효능 표현 '${w}'(표시광고법)` })
  if (FORBIDDEN.symbols.test(n)) out.push({ level: 'red', reason: '꾸밈 기호나 연속 공백' })
  if (FORBIDDEN.style.test(n)) out.push({ level: 'red', reason: "다른 브랜드·스타일 차용('~스타일·st·풍·느낌')" })
  for (const w of n.split(/\s+/)) { if (isColorWord(w, colors)) out.push({ level: 'red', reason: `색 이름 '${w}'(옵션에 넣음)` }); else if (isSizeWord(w)) out.push({ level: 'red', reason: `사이즈 '${w}'(옵션에 넣음)` }) }
  return out
}

// ── 검색어 ──────────────────────────────────────────────
export const cleanTag = t => String(t || '').replace(TAG_ALLOWED, '').slice(0, 40)
const badTag = t => FORBIDDEN.promo.some(w => t.includes(w)) || FORBIDDEN.hype.some(w => t.includes(w)) || claimWords(t).length > 0
export function tagCandidates(listing, name = '') {
  const p = listing.titleParts || {}, item = p.item, out = []
  const add = t => { const c = cleanTag(t); if (c && [...c].length <= LIMITS.tagLen && !badTag(c) && !out.includes(c)) out.push(c) }
  for (const t of TAG_DICT[item] || []) add(t)
  const itemWord = String(item || '').replace(/\s/g, '')
  for (const s of String(p.season || '').split(/\s+/)) { if (SEASON_TAGS[s]) add(SEASON_TAGS[s] + itemWord); for (const u of USE_TAGS[s] || []) add(u) }
  for (const k of ['fit', 'neck', 'material', 'length']) if (p[k]) { add(p[k] + itemWord); add(p[k]) }
  if (itemWord) add('여성' + itemWord)
  const inName = new Set(String(name).split(/\s+/))
  return out.filter(t => !inName.has(t))
}

// ── 옵션표 ──────────────────────────────────────────────
// 025: WING 이미지 저장소는 계정 하나에 쌓이므로 모든 이미지 파일 이름 앞에 상품 관리코드(상품ID 앞 6자리)를 붙임
export const imageCode = listing => String(listing?.productIds?.[0] || '').replace(/^p-/, '').slice(0, 6) || 'item'
export function imageNames(listing, { extraCount = listing.images.extra.length, detailCount = 0 } = {}) {
  const c = imageCode(listing), p2 = n => String(n).padStart(2, '0')
  return { main: `${c}_대표.jpg`, extra: Array.from({ length: extraCount }, (_, i) => `${c}_추가_${p2(i + 1)}.jpg`), detail: Array.from({ length: detailCount }, (_, i) => `${c}_상세_${p2(i + 1)}.jpg`), option: color => `${c}_${optionImageName(color)}` }
}
export const optionImageName = color => `옵션_${String(color || '색').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f,]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '색'}.jpg`
export function optionRows(listing) {
  return listing.variants.map(v => ({ color: v.color, size: v.size, price: v.price.KRW, listPrice: v.listPrice.KRW, stock: v.stock, image: `${imageCode(listing)}_${optionImageName(v.color)}`, sku: v.sku, productId: v.productId }))
}
export const optionTsv = rows => [[OPTION_COLOR, OPTION_SIZE, '판매가', '정상가', '재고', '옵션 이미지', '관리코드'].join('\t'), ...rows.map(r => [r.color, r.size, r.price ?? '', r.listPrice ?? '', r.stock ?? '', r.image, r.sku].join('\t'))].join('\n')
export function optionCsv(rows) {
  const cell = v => { const s = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  return '﻿' + [[OPTION_COLOR, OPTION_SIZE, '판매가', '정상가', '재고', '옵션이미지', '관리코드'], ...rows.map(r => [r.color, r.size, r.price, r.listPrice, r.stock, r.image, r.sku])].map(r => r.map(cell).join(',')).join('\n') + '\n'
}

// ── 고시정보(의류 9항목, 입력값만) ──────────────────────────
export function notices(listing) {
  const s = listing.seller || {}, colors = [...new Set(listing.variants.map(v => v.color).filter(Boolean))], sizes = listing.sizes.filter(Boolean)
  const val = { material: listing.material, color: colors.join(', '), size: sizes.length ? `${sizes.join(', ')} (상세페이지 실측 참조)` : '', maker: s.maker, origin: listing.origin, care: listing.care, madeAt: listing.madeAt, warranty: s.warranty, as: s.as }
  const src = { material: '상세페이지 INFO 소재', color: '옵션표 색 이름', size: '옵션표 사이즈', maker: '판매자 공통값', origin: '쿠팡 패널 제조국', care: '상세페이지 INFO 세탁', madeAt: '쿠팡 패널 제조연월', warranty: '판매자 공통값', as: '판매자 공통값' }
  return NOTICE_ITEMS.map(([key, label]) => ({ key, label, value: String(val[key] || '').trim() || null, source: src[key] }))
}

// ── 변환 ────────────────────────────────────────────────
// input = {name(고른 상품명), tags(켠 검색어)} — 정리표·초안에 씁니다. ctx = {extraCount, detailCount}
export function toCoupang(listing, input = {}, ctx = {}) {
  const colors = listing.colors.map(c => c.name)
  const names = nameCandidates(listing.titleParts, { colors })
  const name = String(input.name ?? listing.titleKo ?? '').trim() || names[0] || ''
  const tags = (input.tags || listing.tags || []).map(cleanTag).filter(Boolean)
  const rows = optionRows(listing), ns = notices(listing), s = listing.seller || {}
  const ship = s.shipMode ? `${(SHIP_MODES.find(m => m[0] === s.shipMode) || [, s.shipMode])[1]}${s.shipMode === 'paid' && s.shipFee != null ? ` ${s.shipFee}원` : ''}${s.shipMode === 'conditional' && s.freeOver != null ? ` (${s.freeOver}원 이상 무료${s.shipFee != null ? `, 미만 ${s.shipFee}원` : ''})` : ''}` : null
  const cat = listing.category.coupang, filters = searchFilters(listing, ctx.category || null)
  const value = {
    category: cat.path ? `${cat.path}${cat.code ? ` (${cat.code})` : ''}` : null,
    displayName: name || null, registerName: name || null, brand: BRAND, maker: s.maker || null,
    options: rows.length && rows.every(r => r.color && r.size && r.price != null && r.stock != null) ? optionTsv(rows) : null,
    mainImage: `01_대표/${imageNames(listing).main}`, extraImages: `02_추가 폴더의 사진 ${ctx.extraCount ?? listing.images.extra.length}장`, detail: `04_상세 폴더의 상세 이미지 ${ctx.detailCount ?? '?'}장`,
    tags: tags.length ? tags.join(',') : null,
    // 024 검색필터: 앱이 아는 값만(성별·실측 치수·계절). ctx.category = 고른 카테고리(JSON 항목). 모르는 값은 비움.
    searchFilters: filters.length ? filterText(filters) : null,
    notices: ns.every(n => n.value) ? ns.map(n => `${n.label}: ${n.value}`).join('\n') : null,
    shipping: s.shipFrom && ship ? `출고지: ${s.shipFrom} · 배송비: ${ship}` : null,
    returns: s.returnTo && s.returnFee != null && s.exchangeFee != null ? `반품지: ${s.returnTo} · 반품 배송비(편도) ${s.returnFee}원 · 교환 배송비(왕복) ${s.exchangeFee}원` : null,
  }
  const copyable = new Set(['category', 'displayName', 'registerName', 'brand', 'maker', 'options', 'tags', 'searchFilters', 'notices', 'shipping', 'returns'])
  const sheet = WING_ORDER.map((key, i) => ({ order: i + 1, key, label: WING_LABEL[key], value: value[key], copy: copyable.has(key), need: value[key] == null, ...(key === 'notices' ? { tip: NOTICE_SHEET_TIP } : key === 'mainImage' ? { tip: 'WING 이미지(파일) 업로드에 01~04 폴더 사진을 먼저 올리세요(일괄등록 엑셀은 파일 이름으로 찾음)' } : key === 'searchFilters' ? { tip: '앱이 아는 값만 채웠습니다. 나머지(색상계열·핏·소재 등)는 WING에서 골라 주세요 — 비우면 노출 기회가 줄어듭니다(WING 안내)' } : {}) }))
  return { names, name, sheet, searchFilters: filters, optionRows: rows, notices: ns, searchTags: tags, coupangDraft: coupangDraft(listing, { name, tags, rows, notices: ns }) }
}

// B안 준비용 초안. ※ 필드 이름은 검색 요약 기준 — B안 착수 때 쿠팡 공식 문서로 다시 맞출 것. 업체코드·키·이미지 공개 주소는 넣지 않음.
export function coupangDraft(listing, { name, tags, rows, notices: ns }) {
  const imgs = [{ imageOrder: 0, imageType: 'REPRESENTATION', fileName: `01_대표/${imageNames(listing).main}` }, ...imageNames(listing).extra.map((f, i) => ({ imageOrder: i + 1, imageType: 'DETAIL', fileName: `02_추가/${f}` }))]
  return {
    _note: '쿠팡 상품 생성 API 모양을 흉내 낸 초안입니다(검색 요약 기준). B안 착수 때 공식 문서로 필드 이름을 다시 맞춥니다. 업체코드·키는 넣지 않습니다.',
    requested: false, brand: BRAND, sellerProductName: name, displayProductName: name,
    displayCategoryCode: listing.category.coupang.code || null, searchTags: tags,
    items: rows.map(r => ({ itemName: `${r.color} ${r.size}`, originalPrice: r.listPrice, salePrice: r.price, maximumBuyCount: r.stock, externalVendorSku: r.sku,
      attributes: [{ attributeTypeName: OPTION_COLOR, attributeValueName: r.color }, { attributeTypeName: OPTION_SIZE, attributeValueName: r.size }],
      notices: ns.map(n => ({ noticeCategoryDetailName: n.label, content: n.value })), images: [...imgs, { imageOrder: imgs.length, imageType: 'DETAIL', fileName: `03_옵션이미지/${r.image}` }] })),
  }
}

// ── 검사(4절) ───────────────────────────────────────────
// ctx = {main:{isAi,width,height,bytes,type,cornerWhite,fill}, hangerMode, hangerResidueFail, guide, wingDoneAt, extraTotal}
export function checkCoupang(listing, conv, ctx = {}) {
  const out = [], red = (key, message) => out.push({ level: 'red', key, message }), yellow = (key, message) => out.push({ level: 'yellow', key, message })
  const m = ctx.main
  if (!m) red('main', '대표 이미지가 없습니다 — 원본 보정 탭에서 옷걸이 정면을 보정하세요')
  else {
    if (m.isAi) red('main', '대표 이미지에 AI 모델 컷은 쓸 수 없습니다 — 옷걸이 정면을 대표로')
    if (m.width !== 1000 || m.height !== 1000) red('main', `대표 이미지가 1000×1000이 아닙니다(${m.width}×${m.height})`)
    if (m.type && m.type !== 'image/jpeg') red('main', '대표 이미지가 JPG가 아닙니다')
    if (m.bytes > 2 * 1024 * 1024) red('main', '대표 이미지가 2MB를 넘습니다')
    if (m.cornerWhite === false) red('main', '대표 이미지 모서리가 흰색이 아닙니다 — 누끼·흰 배경을 확인하세요')
    if (typeof m.fill === 'number' && m.fill < LIMITS.fillMin) yellow('fill', `대표 이미지에서 옷이 차지하는 비율이 ${Math.round(m.fill * 100)}%입니다(80% 권장)`)
  }
  for (const p of nameProblems(conv.name, { colors: listing.colors.map(c => c.name) })) (p.level === 'red' ? red : yellow)('name', `상품명: ${p.reason} — 쿠팡 패널 '상품명'`)
  if (!listing.category.coupang.path) red('category', "카테고리가 비었습니다 — 쿠팡 패널 '카테고리'")
  else if (!listing.category.coupang.code) yellow('category', "카테고리 코드가 없습니다 — 쿠팡 패널 '카테고리'에서 목록으로 고르세요")
  const rows = conv.optionRows
  if (!rows.length) red('options', '옵션이 없습니다 — 색상·사이즈를 확인하세요')
  const seen = new Set()
  for (const r of rows) {
    const id = `${r.color || '(색 없음)'} ${r.size}`
    if (!r.color) red('options', `색 이름이 비었습니다 — 상세페이지 탭 '이 상품 색 이름'`)
    if (r.price == null) red('options', `${id}: 판매가가 비었습니다 — 옵션표 '판매가' 칸`)
    else if (!Number.isInteger(r.price) || r.price % LIMITS.priceUnit) red('options', `${id}: 판매가는 10원 단위 정수여야 합니다`)
    if (r.stock == null) red('options', `${id}: 재고가 비었습니다 — 옵션표 '재고' 칸`)
    if (r.listPrice != null && r.price != null && r.listPrice < r.price) yellow('options', `${id}: 정상가가 판매가보다 낮습니다`)
    if (seen.has(`${r.color}|${r.size}`)) red('options', `${id}: 같은 색·사이즈가 두 번 있습니다(색 이름이 겹침)`)
    seen.add(`${r.color}|${r.size}`)
  }
  for (const n of conv.notices) {
    if (!n.value) { red('notices', `고시정보 '${n.label}'이(가) 비었습니다 — ${n.source}`); continue }
    if (NOTICE_BANNED.some(b => n.value.replace(/\s/g, '').includes(b.replace(/\s/g, '')))) red('notices', `고시정보 '${n.label}'에 '해당없음'은 쓸 수 없습니다(쿠팡 판매중지 사유) — 실제 값을 넣으세요`)
    else if (n.key === 'origin' && (ORIGIN_BANNED.some(b => n.value.replace(/\s/g, '').includes(b.replace(/\s/g, ''))) || /참조/.test(n.value))) red('notices', `제조국은 '상세페이지 참조'가 아닌 실제 국가명이어야 합니다 — 쿠팡 패널 '제조국'`)
    else if (n.key === 'origin' && /[,/·]|\s(및|와|과)\s/.test(n.value)) red('notices', '제조국이 여러 개입니다 — 옵션 1개당 원산지 하나(다르면 상품을 나누세요)')
  }
  for (const w of claimWords(listing.point?.memo)) red('point', `POINT 메모: 근거 없는 최상급·인증·효능 표현 '${w}'(표시광고법) — 쿠팡 패널 'POINT 요약'`)
  for (const t of conv.searchTags) for (const w of claimWords(t)) red('tags', `검색어 '${t}': 근거 없는 표현 '${w}'`)
  if (conv.searchTags.length > LIMITS.tagMax) red('tags', `검색어가 ${LIMITS.tagMax}개를 넘습니다(${conv.searchTags.length}개)`)
  for (const t of conv.searchTags) if ([...t].length > LIMITS.tagLen) red('tags', `검색어 '${t}'가 ${LIMITS.tagLen}자를 넘습니다`)
  const s = listing.seller || {}
  const missing = SELLER_FIELDS.filter(([k, , req]) => req && (s[k] == null || String(s[k]).trim() === '')).map(([, l]) => l)
  if (missing.length) red('seller', `판매자 공통값 ${missing.length}칸이 비었습니다(${missing.join(', ')}) — '판매자 공통값'`)
  if (ctx.hangerMode === 'keep') yellow('hanger', '대표 이미지에 옷걸이가 보입니다(옷걸이 남기기 설정)')
  if (ctx.hangerResidueFail) yellow('hanger', '자동 점검에서 옷걸이 잔여물이 불합격입니다')
  const extra = listing.images.extra.length
  if (extra < LIMITS.extraMin) yellow('photos', `추가 이미지가 ${extra}장뿐입니다(3장 이상 권장)`)
  if (listing.images.cut) yellow('photos', `추가 이미지가 9장을 넘어 ${listing.images.cut}장을 뺐습니다`)
  if (listing.images.extra.some(e => e.ai)) yellow('ai', 'AI 모델 컷이 들어갑니다 — 원본과 색·무늬·핏을 비교했나요?(사장님 확인 2번)')
  if (!s.guide) yellow('guide', '배송·교환 안내 문구가 없습니다 — 상세페이지 맨 끝 안내가 빠집니다')
  if (listing.assumedFree.length) yellow('size', '사이즈표가 비어 사이즈를 FREE로 가정했습니다')
  const keys = listing.sizeTable.keys, need = listing.garmentType.endsWith('pants') ? ['waist', 'length'] : ['chest', 'length']
  if (!listing.sizeTable.rows.length || listing.sizeTable.rows.some(r => need.some(k => !r[keys.indexOf(k)]))) yellow('size', `치수 ${need.map(k => ({ chest: '가슴단면', length: '총장', waist: '허리단면' })[k]).join('·')}에 빈칸이 있습니다`)
  if (ctx.wingDoneAt) yellow('done', `이미 ${new Date(ctx.wingDoneAt).toLocaleDateString('ko-KR')} WING 입력 완료로 기록된 상품입니다`)
  return out
}
export const checkText = list => list.length ? list.map(c => `${c.level === 'red' ? '[빨강]' : '[노랑]'} ${c.message}`).join('\n') : '검사 통과 · 문제 없음'

// ── 025 WING 일괄등록 엑셀 붙여넣기 줄 ──
// 옵션 하나당 한 줄, 열 순서는 BULK(coupangRules.js). 이미지 칸에는 ZIP 안 파일 이름(폴더 없이). 모르는 칸은 비움(지어내지 않음).
const cell = v => (v === null || v === undefined ? '' : String(v).replace(/[\t\r\n]+/g, ' ').trim())
export function bulkRows(listing, conv, { category = null, categoryData = null, extraCount = listing.images.extra.length, detailCount = 0 } = {}) {
  const cat = listing.category.coupang, s = listing.seller || {}
  const catText = cat.code ? `[${cat.code}] ${categoryData && category ? fullPath(categoryData, category.path) : cat.path}` : ''
  const buyNames = category?.buy?.length ? category.buy : [OPTION_SIZE, OPTION_COLOR]
  const names = imageNames(listing, { extraCount, detailCount }), extra = names.extra.join(','), detail = names.detail.join(',')
  const noticeVals = conv.notices.map(n => n.value)
  return conv.optionRows.map(r => {
    const row = Array(BULK.width).fill('')
    const put = (i, v) => { row[i] = cell(v) }
    put(BULK.category, catText); put(BULK.name, conv.name); put(BULK.condition, BULK_CONDITION); put(BULK.brand, BRAND); put(BULK.maker, s.maker)
    put(BULK.tags, conv.searchTags.join('/'))
    buyNames.slice(0, BULK.buyPairs[1]).forEach((n, k) => { put(BULK.buyPairs[0] + k * 2, n); put(BULK.buyPairs[0] + k * 2 + 1, n === OPTION_COLOR ? r.color : n === OPTION_SIZE ? r.size : '') })
    searchFilters(listing, category, { size: r.size }).slice(0, BULK.searchPairs[1]).forEach((f, k) => { put(BULK.searchPairs[0] + k * 2, f.name); put(BULK.searchPairs[0] + k * 2 + 1, f.value) })
    put(BULK.price, r.price); put(BULK.listPrice, r.listPrice); put(BULK.stock, r.stock); put(BULK.leadTime, s.leadDays)
    put(BULK.adult, BULK_FIXED.adult); put(BULK.tax, BULK_FIXED.tax); put(BULK.parallel, BULK_FIXED.parallel); put(BULK.overseas, BULK_FIXED.overseas)
    put(BULK.sku, r.sku); put(BULK.barcode, BULK_FIXED.barcode)
    for (let k = 0; k < BULK.certs[1]; k++) put(BULK.certs[0] + k * BULK.certs[2], BULK_FIXED.cert)
    put(BULK.noticeCategory, BULK_FIXED.noticeCategory)
    noticeVals.slice(0, BULK.notices[1]).forEach((v, k) => put(BULK.notices[0] + k, v))
    put(BULK.mainImage, r.image); put(BULK.extraImages, extra); put(BULK.detailImages, detail)
    return row
  })
}
export const bulkTsv = rows => rows.map(r => r.join('\t')).join('\n') + '\n'
// 비어 있으면 안 되는 칸(붙여 넣기 전에 화면에서 알림)
export function bulkMissing(rows) {
  const need = [['카테고리', BULK.category], ['등록상품명', BULK.name], ['판매가격', BULK.price], ['재고수량', BULK.stock], ['출고리드타임(판매자 공통값 출고 소요일)', BULK.leadTime]]
  return need.filter(([, i]) => rows.some(r => !r[i])).map(([l]) => l)
}
