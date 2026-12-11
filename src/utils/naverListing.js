// 네이버 스마트스토어 변환기: 공통 listing(buildListing) → 커머스API v2 상품 등록(POST /v2/products) 내용.
// 순수 함수(Node 검사 가능). 빈 값은 지어내지 않고 missing(사장님 입력 필요)으로 돌려줍니다.
// 규칙 출처: 네이버 공개 API 명세(github.com/commerce-api-naver/commerce-api, docs/2.0.0-RC.js, 2026-12-11 확인).
//  - 등록 시 판매 상태(statusType)는 SALE만 가능 → 손님에게 안 보이게 전시 상태를 SUSPENSION(전시 중지)으로 등록.
//  - 네이버쇼핑 노출(naverShoppingRegistration)은 false. 최종 전시·판매 시작은 사장님이 스마트스토어센터에서.
//  - 이미지 URL은 반드시 네이버 이미지 업로드 API로 올린 뒤 받은 주소여야 함(imageUrls로 받음).

export const NAVER_HIDDEN = 'SUSPENSION'
const SHIP = { free: 'FREE', conditional: 'CONDITIONAL_FREE', paid: 'PAID' }
const str = v => (v == null ? '' : String(v).trim())
const int = v => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)))

// naver = 네이버 전용 입력: {leafCategoryId, asPhone, asGuide, deliveryCompany, originAreaCode, originContent}
// imageUrls = {main, extra[]} (네이버 업로드 후 주소). detailHtml = 상세설명 HTML.
export function naverDraft(listing, { name, detailHtml, imageUrls = {}, naver = {} } = {}) {
  const s = listing.seller || {}, missing = []
  const need = (key, label, ok) => { if (!ok) missing.push({ key, label }) }
  const title = str(name ?? listing.titleKo)
  const variants = listing.variants || []
  const colors = [...new Set(variants.map(v => v.color).filter(Boolean))]
  const sizes = [...new Set(variants.map(v => v.size).filter(Boolean))]
  const priced = variants.filter(v => int(v.price?.KRW) != null && int(v.stock) != null)

  need('name', '상품명', title && title.length <= 100)
  need('leafCategoryId', '네이버 카테고리 번호', /^\d+$/.test(str(naver.leafCategoryId)))
  need('mainImage', '대표 이미지(네이버 업로드)', str(imageUrls.main))
  need('detailHtml', '상세설명', str(detailHtml))
  need('prices', '모든 옵션의 판매가·재고', variants.length && priced.length === variants.length)
  need('colors', '색 이름', colors.length && variants.every(v => str(v.color)))
  need('asPhone', 'A/S 전화번호', str(naver.asPhone))
  need('asGuide', 'A/S 안내', str(naver.asGuide))
  need('originAreaCode', '원산지 코드', str(naver.originAreaCode))
  need('deliveryCompany', '택배사 코드', str(naver.deliveryCompany))
  need('shipMode', '배송비 방식', SHIP[s.shipMode])
  need('shipFee', '배송비 금액', s.shipMode === 'free' || int(s.shipFee) != null)
  need('freeOver', '무료 기준 금액', s.shipMode !== 'conditional' || int(s.freeOver) != null)
  need('returnFee', '반품 배송비', int(s.returnFee) != null)
  need('exchangeFee', '교환 배송비', int(s.exchangeFee) != null)
  need('material', '소재(고시정보)', str(listing.material))
  need('care', '세탁 방법(고시정보)', str(listing.care))
  need('maker', '제조자(고시정보)', str(s.maker))
  need('warranty', '품질보증기준(고시정보)', str(s.warranty))
  need('as', 'A/S 책임자(고시정보)', str(s.as))
  if (missing.length) return { payload: null, missing }

  // 판매가 = 가장 싼 옵션 가격, 옵션가 = 그 차액(네이버 조합형 옵션은 추가금액 방식).
  const base = Math.min(...variants.map(v => int(v.price.KRW)))
  const madeAt = str(listing.madeAt)
  const wear = {
    material: str(listing.material), color: colors.join(', '), size: sizes.length ? `${sizes.join(', ')} (상세페이지 실측 참조)` : '상세페이지 참조',
    manufacturer: str(s.maker), caution: str(listing.care), warrantyPolicy: str(s.warranty), afterServiceDirector: str(s.as),
    ...(/^\d{4}-\d{2}$/.test(madeAt) ? { packDate: madeAt } : { packDateType: 'DIRECT', packDateText: madeAt || '상세페이지 참조' }),
  }
  const fee = { deliveryFeeType: SHIP[s.shipMode], ...(s.shipMode === 'free' ? {} : { baseFee: int(s.shipFee), deliveryFeePayType: 'PREPAID' }), ...(s.shipMode === 'conditional' ? { freeConditionalAmount: int(s.freeOver) } : {}) }
  const payload = {
    originProduct: {
      statusType: 'SALE',
      leafCategoryId: str(naver.leafCategoryId),
      name: title,
      images: { representativeImage: { url: str(imageUrls.main) }, optionalImages: (imageUrls.extra || []).filter(Boolean).slice(0, 9).map(url => ({ url })) },
      detailContent: str(detailHtml),
      salePrice: base,
      stockQuantity: priced.reduce((a, v) => a + int(v.stock), 0),
      deliveryInfo: {
        deliveryType: 'DELIVERY', deliveryAttributeType: 'NORMAL', deliveryCompany: str(naver.deliveryCompany),
        deliveryFee: fee,
        claimDeliveryInfo: { returnDeliveryFee: int(s.returnFee), exchangeDeliveryFee: int(s.exchangeFee) },
      },
      detailAttribute: {
        afterServiceInfo: { afterServiceTelephoneNumber: str(naver.asPhone), afterServiceGuideContent: str(naver.asGuide) },
        originAreaInfo: { originAreaCode: str(naver.originAreaCode), ...(str(naver.originContent) ? { content: str(naver.originContent) } : {}) },
        minorPurchasable: true,
        productInfoProvidedNotice: { productInfoProvidedNoticeType: 'WEAR', wear },
        optionInfo: {
          optionCombinationGroupNames: { optionGroupName1: '색상', optionGroupName2: '사이즈' },
          optionCombinations: variants.map(v => ({ optionName1: str(v.color), optionName2: str(v.size), stockQuantity: int(v.stock), price: int(v.price.KRW) - base, sellerManagerCode: str(v.sku), usable: true })),
          useStockManagement: true,
        },
      },
    },
    smartstoreChannelProduct: { naverShoppingRegistration: false, channelProductDisplayStatusType: NAVER_HIDDEN },
  }
  return { payload, missing }
}

// 자동 제작 화면(auto.html) 입력 → naverDraft가 읽는 listing 모양. 값은 입력된 것만 씁니다(빈 칸은 그대로 비움).
// sizes: 사이즈표의 사이즈 이름들(없으면 FREE). stocks: {사이즈: 재고}. price: 모든 사이즈 같은 판매가.
export function autoListing({ name, material, care, color, sizes = [], price, stocks = {}, seller = {}, sku = 'item' }) {
  const list = [...new Set(sizes.map(str).filter(Boolean))]
  const use = list.length ? list : ['FREE']
  const c = str(color)
  return {
    titleKo: str(name), material: str(material), care: str(care), madeAt: '', seller,
    variants: use.map(size => ({ color: c, size, price: { KRW: int(price) }, stock: int(stocks[size]), sku: `${sku}-${c || '색'}-${size}`.slice(0, 50) })),
  }
}

// 상세설명 HTML: 네이버에 올린 상세 이미지 주소를 위에서 아래 순서로. 주소는 http(s)만 받습니다.
export function naverDetailHtml(urls = []) {
  const ok = urls.filter(u => /^https?:\/\/[^\s"'<>]+$/.test(String(u || '')))
  return ok.length ? `<div style="text-align:center">${ok.map(u => `<img src="${u}" style="max-width:100%" alt="">`).join('<br>')}</div>` : ''
}
