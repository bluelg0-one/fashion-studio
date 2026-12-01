// 채널 중립 상품 데이터 listing v1(022). 쿠팡(toCoupang)·나중에 쇼피(toShopee)가 같은 데이터를 씁니다.
// 순수 함수(브라우저 API 없음) → Node 검사 가능. 사진은 '어떤 컷인지'만 가리키고 파일은 만들지 않습니다.
// 앱이 사실을 지어내지 않습니다: 빈 값은 null/''로 두고, 채우는 일은 하지 않습니다(화면에서 '사장님 입력 필요'로 표시).
import { sizeFields } from './studioDocument.js'
import { ITEM_DEFAULT, LIMITS } from './coupangRules.js'

const DETAIL_ORDER = ['neckline', 'fabric', 'placket', 'waist', 'hem', 'cuff']
const num = v => { if (v === null || v === undefined || String(v).trim() === '') return null; const n = Number(String(v).replace(/[,\s원]/g, '')); return Number.isFinite(n) ? n : null }
const str = v => (v === null || v === undefined ? '' : String(v).trim())
export const skuOf = (pid, color, size) => `${String(pid || '').replace(/^p-/, '').slice(0, 6)}-${color || '색'}-${size || 'FREE'}`
export const sizesOf = data => {
  const g = data?.garment || 'long-top', rows = (data?.sizeRows || {})[g] || []
  return [...new Set(rows.map(r => str(r.size)).filter(Boolean))]
}
const hasHero = p => Boolean(p?.data?.slots?.hero?.image || p?.data?.slots?.hero?.cutout)

// product: 지금 상품 {id,name,data}. members: 색상 묶음 상품들(지금 상품 포함 가능). seller: 판매자 공통값
export function buildListing(product, members = [], seller = {}) {
  const d = product?.data || {}, c = d.coupang || {}, texts = d.texts || {}
  const excluded = new Set(c.excluded || [])
  const all = [product, ...members.filter(m => m && m.id !== product.id)]
  const used = all.filter(m => m.id === product.id || !excluded.has(m.id))
  const colors = used.map(m => ({ productId: m.id, name: str(m.data?.texts?.colorName), nameEn: '', heroCut: { productId: m.id, slot: 'hero' }, hasHero: hasHero(m) }))
    .sort((a, b) => (a.productId === product.id ? -1 : b.productId === product.id ? 1 : a.name.localeCompare(b.name, 'ko')))
  const garment = d.garment || 'long-top'
  const fields = sizeFields(garment), rows = ((d.sizeRows || {})[garment] || []).filter(r => fields.some(([k]) => str(r[k])))
  const prices = c.prices || {}
  const variants = [], assumedFree = []
  for (const col of colors) {
    const m = used.find(x => x.id === col.productId)
    let sizes = sizesOf(m?.data)
    if (!sizes.length) { sizes = ['FREE']; assumedFree.push(col.productId) }
    for (const size of sizes) {
      const p = prices[`${col.productId}|${size}`] || {}
      variants.push({ productId: col.productId, color: col.name, size, price: { KRW: num(p.price) }, listPrice: { KRW: num(p.listPrice) }, stock: num(p.stock), sku: skuOf(product.id, col.name, size) })
    }
  }
  // 사진: 대표 = 이 상품 옷걸이 정면. 추가 = 후면 → 디테일컷 → 다른 색 정면(가나다) → AI 모델 컷(포함한 것, 고른 순서). 최대 9장.
  const slots = d.slots || {}, extra = []
  if (slots.back?.image || slots.back?.cutout) extra.push({ productId: product.id, slot: 'back', ai: false })
  Object.values(slots).filter(s => s?.derived?.from && s.enabled !== false && (s.image || s.cutout))
    .sort((a, b) => DETAIL_ORDER.indexOf(a.derived.detail) - DETAIL_ORDER.indexOf(b.derived.detail))
    .forEach(s => extra.push({ productId: product.id, slot: s.id, ai: false, detail: s.derived.detail }))
  colors.filter(x => x.productId !== product.id && x.hasHero).forEach(x => extra.push({ productId: x.productId, slot: 'hero', ai: false, color: x.name }))
  ;(d.modelCuts || []).filter(m => m?.src && m.enabled !== false).forEach(m => extra.push({ productId: product.id, modelCutId: m.id, ai: true }))
  const order = Array.isArray(c.photoOrder) && c.photoOrder.length ? c.photoOrder : null
  const keyOf = e => e.modelCutId ? `mc:${e.modelCutId}` : `${e.productId}:${e.slot}`
  let picked = order ? order.map(k => extra.find(e => keyOf(e) === k)).filter(Boolean) : extra
  if (c.removedPhotos?.length) picked = picked.filter(e => !c.removedPhotos.includes(keyOf(e)))
  const cut = Math.max(0, picked.length - LIMITS.extraMax)
  const parts = { fit: '', neck: '', material: '', item: ITEM_DEFAULT[garment] || '', length: '', season: '', ...(c.parts || {}) }
  const sellerCopy = Object.fromEntries(Object.entries(seller || {}).map(([k, v]) => [k, str(v) === '' ? null : v]))
  return {
    version: 1,
    productIds: colors.map(x => x.productId),
    garmentType: garment,
    titleParts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, str(v)])),
    titleKo: str(c.name), titleEn: str(d.shopee?.title),
    intro: str(texts.intro),
    colors,
    sizes: [...new Set(variants.map(v => v.size))],
    sizeTable: { headers: fields.map(([, l]) => l), keys: fields.map(([k]) => k), rows: rows.map(r => fields.map(([k]) => str(r[k]))) },
    assumedFree,
    material: str(texts.material), care: str(texts.care), fitNote: str(texts.fitNote),
    point: { thickness: str(c.point?.thickness), sheer: str(c.point?.sheer), stretch: str(c.point?.stretch), lining: str(c.point?.lining), memo: str(c.point?.memo) },
    origin: str(c.origin), madeAt: str(c.madeAt),
    variants,
    images: { main: { productId: product.id, slot: 'hero' }, extra: picked.slice(0, LIMITS.extraMax), cut },
    tags: Array.isArray(c.tags) ? c.tags.filter(t => t && t.on !== false).map(t => (typeof t === 'string' ? t : t.text)) : [],
    category: { coupang: { path: str(c.categoryPath), code: str(c.categoryCode) }, shopee: null },
    seller: sellerCopy,
  }
}
export const photoKey = e => (e.modelCutId ? `mc:${e.modelCutId}` : `${e.productId}:${e.slot}`)
