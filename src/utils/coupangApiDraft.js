// 쿠팡 OPEN API 상품 생성(POST /v2/providers/seller_api/apis/api/v1/marketplace/seller-products) 내용 만들기.
// 순수 함수(Node 검사 가능). 항목 이름은 쿠팡 공식 문서의 요청 예시(developers.coupang.com, 2026-12-11)를 따릅니다.
// - requested:false = 임시저장(판매 승인요청 안 함). 승인요청은 사장님이 WING에서. PC 도우미도 false로 덮어씁니다.
// - 사진은 쿠팡이 공개 주소(vendorPath)에서 내려받습니다(imageUrls로 받음).
// - 빈 값은 지어내지 않고 missing(사장님 입력 필요)으로 돌려줍니다.
import {OPTION_SIZE, OPTION_COLOR, NOTICE_ITEMS, ORIGIN_BANNED, NOTICE_BANNED, BULK_FIXED, LIMITS} from './coupangRules.js'

export const COUPANG_API_BRAND = 'DOOSON' // 사장님 결정(2026-12-11): API 자동 등록 브랜드. WING 엑셀·ZIP 쪽 BRAND는 그대로.
export const COURIERS = [['CJGLS', 'CJ대한통운'], ['HYUNDAI', '롯데택배'], ['HANJIN', '한진택배'], ['EPOST', '우체국'], ['KGB', '로젠택배']] // 쿠팡 택배사 코드 문서 확인
const CHARGE = {free: 'FREE', conditional: 'CONDITIONAL_FREE', paid: 'NOT_FREE'}
const str = v => (v == null ? '' : String(v).trim())
const int = v => { const t = str(v).replace(/[,\s원]/g, ''); return t === '' || !Number.isFinite(Number(t)) ? null : Math.round(Number(t)) }
const pad = n => String(n).padStart(2, '0')
export const coupangNow = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
const BARCODE_REASON = BULK_FIXED.barcode.replace(/^\[바코드없음\]/, '')

// input = {name, category:{code, buy, notices}, color, sizes, price, originalPrice, stocks:{사이즈:수}, productCode,
//          imageUrls:{main, extra[], detail[]}, notice:{material, care, origin, madeAt}, tags[], common:{...}, now}
// common = {vendorUserId, deliveryCompanyCode, shipMode, shipFee, freeOver, returnFee, leadDays, maker, warranty, as, outboundCode, returnCode}
export function coupangProduct(input = {}) {
  const c = input.common || {}, n = input.notice || {}, img = input.imageUrls || {}, missing = []
  const need = (key, label, ok) => { if (!ok) missing.push({key, label}) }
  const name = str(input.name), color = str(input.color), code = str(input.category?.code)
  const sizes = [...new Set((input.sizes || []).map(str).filter(Boolean))], use = sizes.length ? sizes : ['FREE']
  const price = int(input.price), orig = int(input.originalPrice) ?? price, stocks = input.stocks || {}
  const lead = int(c.leadDays), shipFee = int(c.shipFee), freeOver = int(c.freeOver), returnFee = int(c.returnFee)
  const noticeVal = {material: str(n.material), color, size: `${use.join(', ')} (상세페이지 실측 참조)`, maker: str(c.maker), origin: str(n.origin), care: str(n.care), madeAt: str(n.madeAt), warranty: str(c.warranty), as: str(c.as)}

  need('category', '쿠팡 카테고리', /^\d+$/.test(code))
  need('name', `상품명(${LIMITS.nameMax}자 이하)`, name && name.length <= LIMITS.nameMax)
  need('color', '색 이름', color)
  need('price', `판매가(${LIMITS.priceUnit}원 단위)`, price > 0 && price % LIMITS.priceUnit === 0)
  need('originalPrice', '정가(판매가 이상)', orig >= (price || 0))
  need('stocks', '모든 사이즈의 재고', use.every(s => int(stocks[s]) != null))
  need('mainImage', '대표 이미지(공개 주소)', /^https?:\/\//.test(str(img.main)))
  need('vendorUserId', 'WING 로그인 아이디', str(c.vendorUserId))
  need('deliveryCompanyCode', '택배사', COURIERS.some(([k]) => k === str(c.deliveryCompanyCode)))
  need('shipMode', '배송비 방식', CHARGE[c.shipMode])
  need('shipFee', '배송비 금액', c.shipMode === 'free' || shipFee != null)
  need('freeOver', '무료 기준 금액', c.shipMode !== 'conditional' || freeOver != null)
  need('returnFee', '반품 배송비(편도)', returnFee != null)
  need('leadDays', '출고 소요일(1 이상)', lead >= 1)
  need('outbound', '출고지', str(c.outboundCode))
  need('returnCenter', '반품지', str(c.returnCode))
  for (const [k, label] of NOTICE_ITEMS) {
    const v = noticeVal[k]
    need('notice-' + k, `고시정보 ${label}`, v && !NOTICE_BANNED.includes(v) && !(k === 'origin' && ORIGIN_BANNED.includes(v)))
  }
  if (missing.length) return {payload: null, missing}

  const tags = (input.tags || []).map(str).filter(Boolean).map(t => t.replace(/[^0-9A-Za-z가-힣!@#$%^&*\-+;:'.]/g, '').slice(0, LIMITS.tagLen)).filter(Boolean).slice(0, LIMITS.tagMax)
  const images = [{imageOrder: 0, imageType: 'REPRESENTATION', vendorPath: str(img.main)}, ...(img.extra || []).filter(Boolean).slice(0, LIMITS.extraMax).map((u, i) => ({imageOrder: i + 1, imageType: 'DETAIL', vendorPath: u}))]
  const detail = (img.detail || []).filter(u => /^https?:\/\/[^\s"'<>]+$/.test(String(u || '')))
  const html = detail.length ? `<div style="text-align:center">${detail.map(u => `<img src="${u}" style="max-width:100%" alt="">`).join('<br>')}</div>` : `<p>${name}</p>`
  const noticeName = Object.keys(input.category?.notices || {})[0] || '의류'
  const buy = input.category?.buy || [OPTION_SIZE, OPTION_COLOR]
  const sizeName = buy.find(b => /사이즈/.test(b)) || OPTION_SIZE, colorName = buy.find(b => /색상/.test(b)) || OPTION_COLOR
  const pcode = str(input.productCode) || 'item'
  const payload = {
    displayCategoryCode: Number(code),
    sellerProductName: name,
    saleStartedAt: input.now || coupangNow(), saleEndedAt: '2099-01-01T23:59:59',
    displayProductName: `${COUPANG_API_BRAND} ${name}`, brand: COUPANG_API_BRAND, generalProductName: name,
    manufacture: str(c.maker) || COUPANG_API_BRAND,
    deliveryMethod: 'SEQUENCIAL', deliveryCompanyCode: str(c.deliveryCompanyCode),
    deliveryChargeType: CHARGE[c.shipMode], deliveryCharge: c.shipMode === 'free' ? 0 : shipFee,
    freeShipOverAmount: c.shipMode === 'conditional' ? freeOver : 0,
    deliveryChargeOnReturn: returnFee, returnCharge: returnFee,
    remoteAreaDeliverable: 'N', unionDeliveryType: 'UNION_DELIVERY',
    returnCenterCode: str(c.returnCode), outboundShippingPlaceCode: str(c.outboundCode),
    vendorUserId: str(c.vendorUserId),
    requested: false,
    items: use.map(size => ({
      itemName: `${color} ${size}`, originalPrice: orig, salePrice: price,
      maximumBuyCount: int(stocks[size]), maximumBuyForPerson: 0, maximumBuyForPersonPeriod: 1,
      outboundShippingTimeDay: lead, unitCount: 1, adultOnly: 'EVERYONE', taxType: 'TAX',
      parallelImported: 'NOT_PARALLEL_IMPORTED', overseasPurchased: 'NOT_OVERSEAS_PURCHASED', pccNeeded: false,
      externalVendorSku: `${pcode}-${color}-${size}`.slice(0, 50),
      barcode: '', emptyBarcode: true, emptyBarcodeReason: BARCODE_REASON, modelNo: pcode,
      certifications: [{certificationType: 'NOT_REQUIRED', certificationCode: ''}],
      searchTags: tags,
      images,
      notices: NOTICE_ITEMS.map(([k, label]) => ({noticeCategoryName: noticeName, noticeCategoryDetailName: label, content: noticeVal[k]})),
      attributes: [{attributeTypeName: colorName, attributeValueName: color}, {attributeTypeName: sizeName, attributeValueName: size}],
      contents: [{contentsType: 'TEXT', contentDetails: [{content: html, detailType: 'TEXT'}]}],
      offerCondition: 'NEW',
    })),
  }
  return {payload, missing}
}
