// 쿠팡 등록 묶음(022) 규칙 한곳 모음: 금지어·사전·WING 입력 순서·글자 수 한도.
// 공개 저장소에 올려도 되는 일반 정보만 둡니다(전화번호·주소·배송비·가격·업체코드·키는 넣지 않음).
// [확인 못 함] 표시가 붙은 값은 쿠팡 공식 문서·WING 화면으로 확인하지 못한 값입니다. 사장님 캡처를 받으면 여기만 고칩니다.

export const LIMITS = { nameMax: 100, nameWarn: 50, tagMax: 20, tagLen: 20, tagDefaultOn: 15, extraMax: 9, extraMin: 3, fillMin: 0.8, priceUnit: 10 }

// 상품명 재료(앞에 항상 '여성'). 칩 선택지 + 직접 입력.
export const PART_KEYS = [['fit', '핏'], ['neck', '넥라인·디테일'], ['material', '소재·짜임'], ['item', '아이템 이름'], ['length', '기장·소매'], ['season', '시즌·용도']]
export const PART_CHIPS = {
  fit: ['루즈핏', '오버핏', '세미오버핏', '슬림핏', '레귤러핏', '와이드'],
  neck: ['라운드넥', '브이넥', '터틀넥', '하이넥', '카라', '버튼', '단추', '포켓'],
  material: ['울', '캐시미어', '면', '코튼', '린넨', '니트', '골지', '꽈배기', '시폰', '데님', '폴리', '레이온', '앙고라', '모헤어'],
  item: ['가디건', '니트', '긴팔 티셔츠', '반팔 티셔츠', '블라우스', '셔츠', '조끼', '원피스', '슬랙스', '바지', '청바지', '반바지', '스커트'],
  length: ['크롭', '숏', '롱', '맥시', '미디', '긴팔', '반팔', '7부', '민소매'],
  season: ['봄', '여름', '가을', '겨울', '간절기', '출근', '데일리', '하객'],
}
// 소재 칩 → 소재(고시정보)에 이 글자가 있을 때만 켤 수 있음(앱이 소재를 지어내지 않게)
export const MATERIAL_MATCH = { 울: ['울', 'wool'], 캐시미어: ['캐시미어', 'cashmere'], 면: ['면', 'cotton', '코튼'], 코튼: ['면', 'cotton', '코튼'], 린넨: ['린넨', '마', 'linen'], 시폰: ['시폰', 'chiffon'], 데님: ['데님', 'denim'], 폴리: ['폴리', 'polyester'], 레이온: ['레이온', 'rayon'], 앙고라: ['앙고라', 'angora'], 모헤어: ['모헤어', 'mohair'] }
// 옷 종류(GARMENTS id) → 아이템 기본값
export const ITEM_DEFAULT = { 'long-top': '긴팔 티셔츠', 'short-top': '반팔 티셔츠', vest: '조끼', dress: '원피스', 'long-pants': '바지', 'short-pants': '반바지' }

// 금지어(상품명·검색어)
export const FORBIDDEN = {
  promo: ['무료배송', '무배', '할인', '세일', '특가', '최저가', '이벤트', '사은품', '증정', '1+1', '쿠폰', '당일발송', '오늘출발'],
  hype: ['1위', '인생템', '최고', '완판', '대박', '역대급', '유일', '국내최초', '정품'],
  symbols: /[!?~★☆♥♡◆■●[\]<>{}【】|]|\s{2,}/,
  style: /\S+(스타일|st|풍|느낌)(\s|$)/i,
  // 쿠팡 상세설명 이미지 안내서(2025.11, 표시광고법 제3조): 근거 없는 최상급·인증·안전·의학 효능 표현. 상품명·검색어·POINT 메모 모두 검사합니다.
  claim: ['최대', '최초', '최상급', '1등', '친환경', '무독성', '무형광', '유해물질', '불검출', '천연', '특허', '인증', 'FDA', 'KC'],
  medical: ['체형교정', '교정', '치료', '완화', '통증', '혈액순환', '다이어트', '항균', '의료기기'],
}
// 고시정보에 쓰면 안 되는 값(쿠팡 안내서 2025.11): '해당없음'은 위반, 제조국은 실제 국가명 필수
export const NOTICE_BANNED = ['해당없음', '해당 없음']
export const ORIGIN_BANNED = ['상세페이지 참조', '상세 페이지 참조', '상세설명 참조', '해당없음', '해당 없음']
export const NOTICE_SHEET_TIP = "'전체 상품 상세페이지 참조'는 체크하지 말고 항목별로 붙여넣기 권장(상세페이지에 그 정보가 없으면 판매중지 — 쿠팡 안내서 2025.11)"
export const COLOR_WORDS = ['블랙', '화이트', '아이보리', '크림', '베이지', '그레이', '차콜', '네이비', '블루', '스카이', '소라', '민트', '그린', '카키', '올리브', '옐로우', '머스타드', '오렌지', '레드', '와인', '버건디', '핑크', '라벤더', '퍼플', '브라운', '카멜', '모카', '오트밀', '멜란지', '검정', '흰색', '회색', '남색']
export const SIZE_WORDS = [/^free$/i, /^(xs|s|m|l|xl|xxl)$/i, /^(44|55|66|77|88)$/, /^프리사이즈$/, /^(s\/m|m\/l)$/i]

// 검색어 사전
export const TAG_DICT = {
  가디건: ['카디건', '니트가디건', '여성가디건'], 니트: ['여성니트', '니트티'], '긴팔 티셔츠': ['긴팔티', '여성긴팔티', '긴팔티셔츠'], '반팔 티셔츠': ['반팔티', '여성반팔티'],
  블라우스: ['여성블라우스'], 셔츠: ['여성셔츠'], 조끼: ['베스트', '니트조끼', '여성조끼'], 원피스: ['여성원피스', '데일리원피스'], 슬랙스: ['여성슬랙스'], 바지: ['여성바지', '팬츠'], 청바지: ['데님팬츠', '여성청바지'], 반바지: ['여성반바지', '숏팬츠'], 스커트: ['여성스커트', '치마'],
}
export const SEASON_TAGS = { 봄: '봄', 여름: '여름', 가을: '가을', 겨울: '겨울', 간절기: '간절기' }
export const USE_TAGS = { 출근: ['출근룩', '오피스룩'], 데일리: ['데일리룩'], 하객: ['하객룩'] }
export const TAG_ALLOWED = /[^0-9A-Za-z가-힣ㄱ-ㅎㅏ-ㅣ!@#$%^&*\-+;:'.]/g

// [확인 못 함] WING 상품 등록 화면 순서. 사장님 캡처를 받으면 이 배열만 바꿉니다. (024: 검색필터 행 추가)
export const WING_ORDER = ['category', 'displayName', 'registerName', 'brand', 'maker', 'options', 'mainImage', 'extraImages', 'detail', 'tags', 'searchFilters', 'notices', 'shipping', 'returns']
export const WING_LABEL = { category: '카테고리', displayName: '노출상품명', registerName: '등록상품명', brand: '브랜드', maker: '제조사', options: '옵션', mainImage: '대표 이미지', extraImages: '추가 이미지', detail: '상세설명', tags: '검색어', searchFilters: '검색필터', notices: '상품정보제공고시', shipping: '배송', returns: '반품·교환' }
// 025 WING 일괄등록 양식(coupang_sellertool_upload_example_V4.6, 팀장 확인): 4행까지 머리글, 5행부터 옵션 하나당 한 행. 열 번호는 0부터(A=0).
// 이 앱은 xlsm을 직접 쓰지 않고(매크로·드롭다운 보존), 5행 A칸부터 붙여 넣을 탭 구분 줄만 만듭니다.
export const BULK = {
  width: 125,               // A~DU
  category: 0, name: 1, saleStart: 2, saleEnd: 3, condition: 4, conditionNote: 5, brand: 6, maker: 7, tags: 8,
  buyPairs: [9, 6],         // J~U 구매옵션 유형/값 6쌍
  searchPairs: [21, 20],    // V~BI 검색옵션 유형/값 20쌍
  price: 61, fee: 62, listPrice: 63, stock: 64, leadTime: 65, maxBuy: 66, maxBuyDays: 67,
  adult: 68, tax: 69, parallel: 70, overseas: 71, sku: 72, model: 73, barcode: 74,
  certs: [75, 3, 4],        // BX~CI 인증 3묶음(묶음당 4칸) — 칸 뜻은 [확인 못 함], 첫 칸에만 '대상아님'
  message: 87, noticeCategory: 88, notices: [89, 14], // CK 고시 카테고리, CL~CY 고시값 1~14
  mainImage: 103, mainImageRect: 104, extraImages: 105, detailImages: 109,
  // DG~DM 구비서류, DN~DU 물류·시즌·증정품(로켓·제트용으로 보임) — 비움 [확인 못 함]
}
export const BULK_FIXED = { adult: 'N', tax: 'Y', parallel: 'N', overseas: 'N', barcode: '[바코드없음]온라인 판매를 위한 소규모 제작 상품임', cert: '인증∙신고 등 대상아님', noticeCategory: '의류' }
// [확인 못 함] 상품상태 칸 값(양식 드롭다운 확인 전). 판매 시작·종료일, 출고 리드타임은 비움(사장님 입력).
export const BULK_CONDITION = '새상품'
export const BRAND = '브랜드 없음'   // 사장님 결정(바꿀 수 없음)
// WING 구매옵션 이름(확인됨: '전체 카테고리 입력정보' 엑셀, 여성의류 49개 모두 같음). 순서는 [사이즈, 색상].
export const OPTION_NAMES = ['패션의류/잡화 사이즈', '색상']
export const OPTION_SIZE = OPTION_NAMES[0], OPTION_COLOR = OPTION_NAMES[1]
// 고시정보(의류 9항목)
export const NOTICE_ITEMS = [['material', '제품 소재'], ['color', '색상'], ['size', '치수'], ['maker', '제조자(수입자)'], ['origin', '제조국'], ['care', '세탁방법 및 취급시 주의사항'], ['madeAt', '제조연월'], ['warranty', '품질보증기준'], ['as', 'A/S 책임자와 전화번호']]
export const ORIGINS = ['한국', '중국', '베트남']
// 판매자 공통값(값은 브라우저·드라이브에만, 코드에는 칸 정의만)
export const SELLER_FIELDS = [
  ['maker', '제조자·수입자 표기', true], ['warranty', '품질보증기준', true], ['as', 'A/S 책임자와 전화번호', true],
  ['shipFrom', '출고지 이름', true], ['returnTo', '반품지 이름', true], ['leadDays', '출고 소요일(주문~출고, 일)', true], ['shipMode', '배송비 방식', true], ['shipFee', '배송비 금액(원)', false], ['freeOver', '무료 기준 금액(원)', false],
  ['returnFee', '반품 배송비(편도, 원)', true], ['exchangeFee', '교환 배송비(왕복, 원)', true], ['guide', '배송·교환 안내 문구', true], ['colorNote', '색 차이 안내 한 줄', false],
]
export const SHIP_MODES = [['free', '무료'], ['conditional', '조건부 무료'], ['paid', '유료']]
export const DEFAULT_COLOR_NOTE = '모니터 환경에 따라 실제 색상과 다르게 보일 수 있습니다.'
