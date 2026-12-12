// 자동 제작 화면(auto.html)의 네이버 스마트스토어 부분: 공통값(처음 한 번) + 상품 카드의 ‘네이버에 비공개 등록’.
// 네이버로 가는 요청은 사장님 PC의 채널 도우미가 보냅니다(등록한 IP). 키는 도우미(PC)에만 있고 이 화면에는 없습니다.
import {naverDraft, autoListing, naverDetailHtml} from './utils/naverListing.js';
import {checkChannelHelper, naverCheck, naverOriginAreas, naverUploadImages, naverCreateDraft, HELPER_OFF} from './utils/channelHelper.js';
import {renderPhoto, splitDetail} from './utils/coupangPackage.js';
import {blobToDataUrl} from './utils/instagramExport.js';
import {productDefaults} from './utils/productDefaults.js';
import {info} from './utils/ui.js';

const KEY = 'fashion-studio-naver', DONE = 'fashion-studio-naver-done';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const read = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
let syncHook = null; export const setNaverSync = fn => { syncHook = fn; }; // 바꿀 때마다 드라이브에도 저장
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 못 해도 이번 화면에서는 사용 */ } syncHook?.(); };
export const naverCommon = () => read(KEY);
export const CENTER_URL = 'https://sell.smartstore.naver.com/#/products/origin-list';
// 스마트스토어 상세 이미지: 가로 860px, 세로 4000px씩, 장당 10MB 이하 JPG. ※ 네이버 최대 높이·용량 규격은 확인 못 함(쿠팡 10MB와 같게 둠).
export const NAVER_DETAIL = {width: 860, maxHeight: 4000, maxBytes: 10 * 1048576, format: 'image/jpeg'};

// [키, 이름, 예시]  ※ 택배사 코드 예시는 확인 못 함(첫 등록 때 네이버 응답으로 확인)
const FIELDS = [
  ['leafCategoryId', '기본 카테고리 번호', '숫자. 상품마다 바꿀 수 있음'],
  ['deliveryCompany', '택배사 코드', '예: CJGLS (CJ대한통운, 확인 못 함)'],
  ['asPhone', 'A/S 전화번호', '예: 010-0000-0000'],
  ['asGuide', 'A/S 안내', '예: 고객센터로 문의해 주세요'],
  ['maker', '제조자(수입자)', '고시정보'],
  ['warranty', '품질보증기준', '예: 관련 법 및 소비자분쟁해결기준에 따름'],
  ['as', 'A/S 책임자와 전화번호', '고시정보'],
  ['shipFee', '배송비(원)', '유료·조건부 무료일 때'],
  ['freeOver', '무료 기준 금액(원)', '조건부 무료일 때'],
  ['returnFee', '반품 배송비(편도, 원)', ''],
  ['exchangeFee', '교환 배송비(왕복, 원)', ''],
];

// ---- 페이지 위 ‘네이버 스마트스토어 (처음 한 번)’ ----
export function initNaverBox(box, {onSave = async () => ''} = {}) {
  const v = naverCommon(), inputs = {};
  const msg = el('div', {className: 'st'}), save = async () => {
    const next = {...naverCommon()};
    for (const [k, i] of Object.entries(inputs)) next[k] = i.value.trim();
    write(KEY, next);
    msg.className = 'st';
    msg.textContent = '저장했습니다(이 브라우저).' + (await onSave(next).catch(() => ' 드라이브 저장은 실패했습니다.') || '');
  };
  const grid = el('div', {style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px 12px'});
  for (const [k, label, ph] of FIELDS) {
    inputs[k] = el('input', {value: v[k] || '', placeholder: ph, style: 'width:100%', onchange: save});
    grid.append(el('label', {}, label, inputs[k]));
  }
  inputs.shipMode = el('select', {onchange: save}, ...[['', '배송비 방식 선택'], ['free', '무료'], ['conditional', '조건부 무료'], ['paid', '유료']].map(([val, t]) => el('option', {value: val, textContent: t})));
  inputs.shipMode.value = v.shipMode || '';
  grid.append(el('label', {}, '배송비 방식', inputs.shipMode));
  // 원산지: 네이버 코드 목록을 불러와 고릅니다(직접 입력도 가능).
  inputs.originAreaCode = el('input', {value: v.originAreaCode || '', placeholder: '‘원산지 목록 불러오기’ 후 선택', style: 'width:100%', onchange: save});
  inputs.originContent = el('input', {value: v.originContent || '', placeholder: '원산지가 ‘기타(직접 입력)’일 때만', style: 'width:100%', onchange: save});
  const pick = el('select', {style: 'display:none;width:100%', onchange: () => { inputs.originAreaCode.value = pick.value; save(); }});
  grid.append(el('label', {}, '원산지 코드', inputs.originAreaCode, pick), el('label', {}, '원산지 직접 입력 내용', inputs.originContent));

  const status = el('span', {className: 'st'});
  const checkBtn = el('button', {textContent: '네이버 연결 확인', title: '아무것도 바꾸지 않습니다', onclick: async () => {
    checkBtn.disabled = true; status.className = 'st'; status.textContent = '확인 중…';
    try {
      const h = await checkChannelHelper();
      if (!h.ok) throw new Error(HELPER_OFF);
      await naverCheck();
      status.className = 'st ok'; status.textContent = '네이버 연결 성공 · 키와 이 PC의 IP가 맞습니다.';
    } catch (e) { status.className = 'st no'; status.textContent = e.message; }
    checkBtn.disabled = false;
  }});
  const areaBtn = el('button', {textContent: '원산지 목록 불러오기', onclick: async () => {
    areaBtn.disabled = true; status.className = 'st'; status.textContent = '원산지 목록을 불러오는 중…';
    try {
      const areas = await naverOriginAreas();
      pick.textContent = '';
      pick.append(el('option', {value: '', textContent: `원산지 선택 (${areas.length}개)`}), ...areas.map(a => el('option', {value: a.code, textContent: `${a.name} (${a.code})`})));
      pick.value = inputs.originAreaCode.value; pick.style.display = '';
      status.className = 'st ok'; status.textContent = '원산지 목록을 불러왔습니다. 아래에서 고르세요.';
    } catch (e) { status.className = 'st no'; status.textContent = '원산지 목록을 못 불러왔습니다: ' + e.message + ' (코드를 알면 직접 적어도 됩니다)'; }
    areaBtn.disabled = false;
  }});
  box.append(
    el('div', {className: 'sub'}, '네이버 공통값', info('상품을 네이버에 ', el('b', {textContent: '비공개(전시 중지)'}), '로 올릴 때 쓰는 값입니다. 한 번 적으면 모든 상품에 씁니다. 네이버 키는 여기 적지 않습니다(바탕화면 ‘Naver Keys’로 PC에만 저장). 요청은 PC의 ‘IOPaint Start’가 함께 켜는 채널 도우미가 보냅니다.')),
    el('div', {className: 'act', style: 'margin:8px 0'}, checkBtn, areaBtn, status),
    grid, msg);
  return {inputs};
}

// ---- 상품 카드의 ‘네이버 스마트스토어’ 칸 ----
// get() = {image, chosen:[{image}], page(Blob), name, material, care, sizes:[...], productId, file}
export function naverCardSection({get, log = async () => {}}) {
  const D = productDefaults(); // 상품 공통 기본값으로 미리 채움
  const color = el('input', {placeholder: '색 이름 (예: 아이보리)', size: 14, value: get().color || ''});
  const price = el('input', {placeholder: '판매가(원)', size: 9, inputMode: 'numeric', value: D.price || ''});
  const stock = el('input', {placeholder: '재고: 숫자 하나 또는 S:5, M:3', size: 22, value: D.stock || ''});
  const cat = el('input', {placeholder: '카테고리 번호(비우면 공통값)', size: 18});
  const msg = el('div', {className: 'st'});
  const parseStock = (text, sizes) => {
    const t = text.trim(), out = {};
    if (/^\d+$/.test(t)) { for (const s of sizes) out[s] = Number(t); return out; }
    for (const part of t.split(/[,\n/]+/)) { const m = part.trim().match(/^(.+?)\s*[:=]\s*(\d+)$/); if (m) out[m[1].trim()] = Number(m[2]); }
    return out;
  };
  const btn = el('button', {textContent: '네이버에 비공개 등록', className: 'primary', title: 'PC 도우미가 보냅니다', onclick: async () => {
    const g = get(), done = read(DONE);
    msg.className = 'st no';
    if (!g.image) { msg.textContent = '먼저 1단계 결과가 필요합니다.'; return; }
    if (!g.page) { msg.textContent = '먼저 위 상세페이지의 "미리보기 만들기"를 눌러 주세요(상세 이미지를 올리려면 필요합니다).'; return; }
    const common = naverCommon(), sizes = g.sizes.length ? g.sizes : ['FREE'];
    const listing = autoListing({name: g.name, material: g.material, care: g.care, color: color.value, sizes, price: price.value.replace(/[,\s원]/g, ''), stocks: parseStock(stock.value, sizes), sku: g.productId.replace(/^auto-/, ''),
      seller: {maker: common.maker, warranty: common.warranty, as: common.as, shipMode: common.shipMode, shipFee: common.shipFee, freeOver: common.freeOver, returnFee: common.returnFee, exchangeFee: common.exchangeFee}});
    const naver = {leafCategoryId: cat.value.trim() || common.leafCategoryId, asPhone: common.asPhone, asGuide: common.asGuide, deliveryCompany: common.deliveryCompany, originAreaCode: common.originAreaCode, originContent: common.originContent};
    // 사진을 올리기 전에 빈 칸부터 확인(사진 업로드는 그다음)
    const pre = naverDraft(listing, {detailHtml: '<p>확인용</p>', imageUrls: {main: 'https://example.invalid/x.jpg'}, naver});
    if (pre.missing.length) { msg.textContent = '사장님 입력 필요: ' + pre.missing.map(m => m.label).join(', ') + ' (공통값은 페이지 위 ‘네이버 스마트스토어’ 칸, 소재·세탁·사이즈는 상세페이지 칸)'; return; }
    const h = await checkChannelHelper();
    if (!h.ok) { msg.textContent = HELPER_OFF; return; }
    if (!h.naverConfigured) { msg.textContent = '네이버 키가 아직 없습니다. 바탕화면의 ‘Naver Keys’를 실행한 뒤 ‘IOPaint Start’를 다시 켜 주세요.'; return; }
    const before = done[g.productId];
    if (!confirm(`${before ? `이 상품은 이미 네이버에 등록했습니다(원상품번호 ${before}). 다시 등록하면 상품이 하나 더 생깁니다.\n\n` : ''}‘${g.name}’을(를) 네이버 스마트스토어에 비공개(전시 중지)로 등록합니다.\n손님에게는 보이지 않고, 사장님이 스마트스토어센터에서 확인 후 전시로 바꾸면 판매가 시작됩니다.\n진행할까요?`)) return;
    btn.disabled = true; msg.className = 'st';
    try {
      msg.textContent = '사진을 네이버 규격으로 바꾸는 중…';
      const main = await blobToDataUrl((await renderPhoto(g.image)).blob);
      const extra = []; for (const c of g.chosen.slice(0, 9)) extra.push(await blobToDataUrl((await renderPhoto(c.image, {ai: true})).blob));
      const parts = await splitDetail(g.page, NAVER_DETAIL), detail = [];
      for (const p of parts) detail.push(await blobToDataUrl(p.blob));
      const all = [main, ...extra, ...detail], urls = [];
      for (let i = 0; i < all.length; i += 10) { msg.textContent = `네이버에 사진 올리는 중… (${Math.min(i + 10, all.length)}/${all.length})`; urls.push(...await naverUploadImages(all.slice(i, i + 10))); }
      if (urls.length !== all.length || urls.some(u => !u)) throw new Error(`네이버가 사진 주소를 ${urls.filter(Boolean).length}/${all.length}개만 돌려줬습니다.`);
      const {payload, missing} = naverDraft(listing, {detailHtml: naverDetailHtml(urls.slice(1 + extra.length)), imageUrls: {main: urls[0], extra: urls.slice(1, 1 + extra.length)}, naver});
      if (!payload) throw new Error('사장님 입력 필요: ' + missing.map(m => m.label).join(', '));
      msg.textContent = '네이버에 비공개로 등록하는 중…';
      const r = await naverCreateDraft(payload);
      write(DONE, {...read(DONE), [g.productId]: r.originProductNo});
      await log({file: g.file, decision: 'naver_hidden_draft', originProductNo: r.originProductNo, photos: 1 + extra.length, detail: parts.length}).catch(() => {});
      msg.className = 'st ok'; msg.textContent = `네이버에 비공개(전시 중지)로 등록했습니다 · 원상품번호 ${r.originProductNo} · 사진 ${1 + extra.length}장 · 상세 ${parts.length}장. 스마트스토어센터에서 확인 후 전시로 바꿔 주세요. `;
      msg.append(el('a', {href: CENTER_URL, target: '_blank', rel: 'noreferrer', textContent: '스마트스토어센터 상품 목록 열기'}));
    } catch (e) { msg.className = 'st no'; msg.textContent = '네이버 등록 실패: ' + e.message; }
    btn.disabled = false;
  }});
  const was = read(DONE)[get().productId];
  if (was) msg.textContent = `이 상품은 이미 네이버에 비공개로 등록했습니다(원상품번호 ${was}).`;
  return el('div', {},
    el('div', {className: 'sub'}, '네이버 스마트스토어', info('비공개 자동 등록입니다. 전시 중지로 올라가며 손님에게 보이지 않습니다. 사장님 PC에서 ‘IOPaint Start’가 켜져 있어야 합니다.')),
    el('div', {className: 'act'}, color, ' ', price, ' ', stock, ' ', cat, ' ', btn), msg);
}
