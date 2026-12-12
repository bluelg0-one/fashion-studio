// 자동 제작 화면(auto.html)의 쿠팡 부분: 공통값(처음 한 번) + 상품 카드의 ‘쿠팡에 임시저장’.
// 요청은 사장님 PC의 채널 도우미가 보냅니다(WING에 등록한 IP). 키는 도우미(PC)에만 있습니다.
// 이 화면은 출고지·반품지·배송비처럼 비밀이 아닌 값만 이 브라우저에 기억합니다.
import {checkChannelHelper, coupangCheck, coupangCreateDraft, uploadChannelImage, HELPER_OFF} from './utils/channelHelper.js';
import {coupangProduct, COURIERS} from './utils/coupangApiDraft.js';
import {loadCategories, categoryCandidates, fullPath} from './utils/coupangCategories.js';
import {renderPhoto, splitDetail} from './utils/coupangPackage.js';
import {blobToDataUrl} from './utils/instagramExport.js';
import {ORIGINS} from './utils/coupangRules.js';
import {productDefaults} from './utils/productDefaults.js';
import {info} from './utils/ui.js';

const KEY = 'fashion-studio-coupang', DONE = 'fashion-studio-coupang-done', PW_KEY = 'fashion-studio-instagram-password';
export const WING_PRODUCTS_URL = 'https://wing.coupang.com/'; // 상품 목록의 정확한 주소는 확인 못 함
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const read = k => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
let syncHook = null; export const setCoupangSync = fn => { syncHook = fn; }; // 바꿀 때마다 드라이브에도 저장(컴퓨터가 바뀌어도 유지)
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 이번 화면에서만 사용 */ } syncHook?.(); };
export const coupangCommon = () => read(KEY);
const save = v => write(KEY, {...coupangCommon(), ...v});

// [키, 이름, 예시]
const FIELDS = [
  ['vendorUserId', 'WING 로그인 아이디', '상품 등록자(쿠팡 필수 항목)'],
  ['leadDays', '출고 소요일(일)', '주문 후 출고까지. 당일·다음날 출고면 1'],
  ['shipFee', '배송비(원)', '유료·조건부 무료일 때'],
  ['freeOver', '무료 기준 금액(원)', '조건부 무료일 때'],
  ['returnFee', '반품 배송비(편도, 원)', ''],
  ['maker', '제조자(수입자)', '고시정보'],
  ['warranty', '품질보증기준', '예: 관련 법 및 소비자분쟁해결기준에 따름'],
  ['as', 'A/S 책임자와 전화번호', '고시정보'],
];

export function initCoupangBox(box) {
  const status = el('span', {className: 'st'}), v = coupangCommon(), inputs = {};
  const outbound = el('select', {style: 'min-width:260px', onchange: () => save({outboundCode: outbound.value, outboundName: outbound.selectedOptions[0]?.dataset.name || ''})});
  const ret = el('select', {style: 'min-width:260px', onchange: () => save({returnCode: ret.value, returnName: ret.selectedOptions[0]?.dataset.name || ''})});
  const fill = (sel, list, chosen, label) => {
    sel.textContent = '';
    sel.append(el('option', {value: '', textContent: list.length ? `${label} 선택 (${list.length}곳)` : `등록된 ${label}가 없습니다 (WING에서 먼저 등록)`}),
      ...list.map(p => { const o = el('option', {value: String(p.code), textContent: `${p.name || '(이름 없음)'} · ${p.code}${p.courier ? ` · ${p.courier}` : ''}${p.usable === false ? ' · 사용 안 함' : ''}`}); o.dataset.name = p.name || ''; return o; }));
    sel.value = chosen && list.some(p => String(p.code) === String(chosen)) ? String(chosen) : (list.length === 1 ? String(list[0].code) : '');
    sel.dispatchEvent(new Event('change'));
  };
  if (v.outboundCode) outbound.append(el('option', {value: v.outboundCode, textContent: `${v.outboundName || '저장된 출고지'} · ${v.outboundCode}`}));
  if (v.returnCode) ret.append(el('option', {value: v.returnCode, textContent: `${v.returnName || '저장된 반품지'} · ${v.returnCode}`}));
  const btn = el('button', {textContent: '쿠팡 연결 확인', title: '아무것도 바꾸지 않습니다', onclick: async () => {
    btn.disabled = true; status.className = 'st'; status.textContent = '확인 중…';
    try {
      const h = await checkChannelHelper();
      if (!h.ok) throw new Error(HELPER_OFF);
      const r = await coupangCheck(), c = coupangCommon();
      fill(outbound, r.outbound || [], c.outboundCode, '출고지'); fill(ret, r.returns || [], c.returnCode, '반품지');
      status.className = 'st ok'; status.textContent = `쿠팡 연결 성공 · 키와 이 PC의 IP가 맞습니다. 출고지 ${r.outbound?.length || 0}곳 · 반품지 ${r.returns?.length || 0}곳을 불러왔습니다. 상품 등록에 쓸 곳을 고르세요.`;
    } catch (e) { status.className = 'st no'; status.textContent = e.message; }
    btn.disabled = false;
  }});
  const msg = el('div', {className: 'st'});
  const saveAll = () => { const next = {}; for (const [k, i] of Object.entries(inputs)) next[k] = i.value.trim(); save(next); msg.textContent = '저장했습니다(이 브라우저).'; };
  const grid = el('div', {style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px 12px;margin-top:8px'});
  inputs.deliveryCompanyCode = el('select', {onchange: saveAll}, el('option', {value: '', textContent: '택배사 선택'}), ...COURIERS.map(([k, t]) => el('option', {value: k, textContent: `${t} (${k})`})));
  inputs.deliveryCompanyCode.value = v.deliveryCompanyCode || '';
  inputs.shipMode = el('select', {onchange: saveAll}, ...[['', '배송비 방식 선택'], ['free', '무료'], ['conditional', '조건부 무료'], ['paid', '유료']].map(([val, t]) => el('option', {value: val, textContent: t})));
  inputs.shipMode.value = v.shipMode || '';
  grid.append(el('label', {}, '택배사 ', inputs.deliveryCompanyCode), el('label', {}, '배송비 방식 ', inputs.shipMode));
  for (const [k, label, ph] of FIELDS) { inputs[k] = el('input', {value: v[k] || '', placeholder: ph, style: 'width:100%', onchange: saveAll}); grid.append(el('label', {}, label, inputs[k])); }
  box.append(
    el('div', {className: 'sub'}, '쿠팡 공통값', info('쿠팡에 상품을 ', el('b', {textContent: '임시저장'}), '으로 올릴 때 쓰는 값입니다(판매 승인요청은 사장님이 WING에서). 쿠팡 키는 여기 적지 않습니다(바탕화면 ‘Coupang Keys’로 PC에만 저장). 요청은 PC의 ‘IOPaint Start’가 함께 켜는 채널 도우미가 보냅니다. 브랜드는 DOOSON으로 등록합니다.')),
    el('div', {className: 'act', style: 'margin:8px 0'}, btn, status),
    el('div', {className: 'act'}, '출고지 ', outbound, '  반품지 ', ret), grid, msg);
  return {outbound, ret, inputs};
}

// ---- 상품 카드의 ‘쿠팡’ 칸 ----
// get() = {image, chosen:[{image}], page(Blob), name, material, care, sizes, productId, file, garment}
let catData = null;
export function coupangCardSection({get, log = async () => {}}) {
  const cat = el('select', {style: 'max-width:340px'}, el('option', {value: '', textContent: '쿠팡 카테고리 (불러오는 중…)'}));
  const D = productDefaults(); // 상품 공통 기본값(처음 한 번)으로 미리 채움, 카드에서 고치면 이 상품에만
  const color = el('input', {placeholder: '색 이름', size: 10, value: get().color || ''}), price = el('input', {placeholder: '판매가(원)', size: 9, inputMode: 'numeric', value: D.price || ''});
  const orig = el('input', {placeholder: '정가(비우면 판매가)', size: 12, inputMode: 'numeric', value: D.orig || ''}), stock = el('input', {placeholder: '재고: 숫자 하나 또는 S:5, M:3', size: 22, value: D.stock || ''});
  const origin = el('input', {placeholder: '제조국 (예: 한국)', size: 12, value: D.origin || coupangCommon().lastOrigin || ''});
  origin.setAttribute('list', 'coupang-origins'); // list는 속성으로만 설정 가능
  const madeAt = el('input', {placeholder: '제조연월 (예: 2026-11)', size: 14, value: D.madeAt || ''});
  const tags = el('input', {placeholder: '검색어(쉼표로, 선택)', size: 24, value: D.tags || ''});
  const pw = el('input', {type: 'password', placeholder: '게시 비밀번호(인스타와 같음)', size: 18, autocomplete: 'off'});
  try { pw.value = D.password || localStorage.getItem(PW_KEY) || ''; } catch { /* 없음 */ }
  if (pw.value) pw.style.display = 'none'; // 공통값에 저장돼 있으면 숨김
  const msg = el('div', {className: 'st'});
  const drawCats = () => {
    const g = get(), list = catData?.categories || [], top = categoryCandidates(catData, g.garment, {item: g.name});
    const keep = cat.value; cat.textContent = '';
    cat.append(el('option', {value: '', textContent: list.length ? '쿠팡 카테고리 선택' : '카테고리 목록을 못 읽었습니다'}),
      ...(top.length ? [el('optgroup', {label: '추천'}, ...top.map(c => el('option', {value: c.code, textContent: `${c.path} (${c.code})`})))] : []),
      el('optgroup', {label: '전체 여성의류'}, ...list.map(c => el('option', {value: c.code, textContent: `${c.path} (${c.code})`}))));
    cat.value = keep || (top[0]?.code || '');
  };
  (catData ? Promise.resolve(catData) : loadCategories().then(d => (catData = d))).then(drawCats).catch(() => drawCats());
  cat.onfocus = drawCats;
  const parseStock = (text, sizes) => {
    const t = text.trim(), out = {};
    if (/^\d+$/.test(t)) { for (const s of sizes) out[s] = Number(t); return out; }
    for (const part of t.split(/[,\n/]+/)) { const m = part.trim().match(/^(.+?)\s*[:=]\s*(\d+)$/); if (m) out[m[1].trim()] = Number(m[2]); }
    return out;
  };
  const btn = el('button', {textContent: '쿠팡에 임시저장', className: 'primary', title: 'PC 도우미가 보냅니다', onclick: async () => {
    const g = get(), done = read(DONE), common = coupangCommon(), sizes = g.sizes.length ? g.sizes : ['FREE'];
    const category = (catData?.categories || []).find(c => c.code === cat.value) || (cat.value ? {code: cat.value} : null);
    msg.className = 'st no';
    if (!g.image) { msg.textContent = '먼저 1단계 결과가 필요합니다.'; return; }
    if (!g.page) { msg.textContent = '먼저 위 상세페이지의 "미리보기 만들기"를 눌러 주세요(상세 이미지를 올리려면 필요합니다).'; return; }
    const base = {name: g.name, category, color: color.value, sizes, price: price.value, originalPrice: orig.value, stocks: parseStock(stock.value, sizes),
      productCode: g.productId.replace(/^auto-/, '').slice(0, 20), notice: {material: g.material, care: g.care, origin: origin.value, madeAt: madeAt.value},
      tags: tags.value.split(/[,，]/), common: {...common}};
    const pre = coupangProduct({...base, imageUrls: {main: 'https://example.invalid/x.jpg'}});
    if (pre.missing.length) { msg.textContent = '사장님 입력 필요: ' + pre.missing.map(m => m.label).join(', ') + ' (공통값은 페이지 위 ‘쿠팡’ 칸, 소재·세탁·사이즈는 상세페이지 칸)'; return; }
    if (!pw.value) { msg.textContent = '게시 비밀번호를 입력하세요(사진을 공개 저장소에 올릴 때 씁니다. 인스타 게시 비밀번호와 같습니다).'; return; }
    const h = await checkChannelHelper();
    if (!h.ok) { msg.textContent = HELPER_OFF; return; }
    if (!h.coupangConfigured) { msg.textContent = '쿠팡 키가 아직 없습니다. 바탕화면의 ‘Coupang Keys’를 실행한 뒤 ‘IOPaint Start’를 다시 켜 주세요.'; return; }
    const before = done[g.productId];
    if (!confirm(`${before ? `이 상품은 이미 쿠팡에 임시저장했습니다(등록상품ID ${before}). 다시 하면 상품이 하나 더 생깁니다.\n\n` : ''}‘${g.name}’을(를) 쿠팡에 임시저장합니다(브랜드 DOOSON).\n판매 승인요청은 하지 않습니다. 사장님이 WING에서 확인 후 승인요청을 누르면 심사가 시작됩니다.\n사진은 공개 주소에 올라갑니다(쿠팡이 내려받는 방식). 진행할까요?`)) return;
    btn.disabled = true; msg.className = 'st';
    try {
      try { localStorage.setItem(PW_KEY, pw.value); } catch { /* 없음 */ }
      msg.textContent = '사진을 쿠팡 규격으로 바꾸는 중…';
      const main = await blobToDataUrl((await renderPhoto(g.image)).blob);
      const extra = []; for (const c of g.chosen.slice(0, 9)) extra.push(await blobToDataUrl((await renderPhoto(c.image, {ai: true})).blob));
      const parts = await splitDetail(g.page), detail = []; for (const p of parts) detail.push(await blobToDataUrl(p.blob));
      const all = [main, ...extra, ...detail], urls = [];
      for (const [i, d] of all.entries()) { msg.textContent = `사진을 공개 저장소에 올리는 중… (${i + 1}/${all.length})`; urls.push(await uploadChannelImage(d, pw.value)); }
      const {payload, missing} = coupangProduct({...base, imageUrls: {main: urls[0], extra: urls.slice(1, 1 + extra.length), detail: urls.slice(1 + extra.length)}});
      if (!payload) throw new Error('사장님 입력 필요: ' + missing.map(m => m.label).join(', '));
      msg.textContent = '쿠팡에 임시저장하는 중…';
      const r = await coupangCreateDraft(payload);
      write(DONE, {...read(DONE), [g.productId]: r.sellerProductId}); save({lastOrigin: origin.value.trim()});
      await log({file: g.file, decision: 'coupang_temporary', sellerProductId: r.sellerProductId, photos: 1 + extra.length, detail: parts.length}).catch(() => {});
      msg.className = 'st ok';
      msg.textContent = `쿠팡에 임시저장했습니다 · 등록상품ID ${r.sellerProductId} · 사진 ${1 + extra.length}장 · 상세 ${parts.length}장. WING 상품 목록에서 확인 후 ‘승인요청’을 눌러 주세요.${r.warnings ? ` 쿠팡 안내: ${r.warnings}` : ''} `;
      msg.append(el('a', {href: WING_PRODUCTS_URL, target: '_blank', rel: 'noreferrer', textContent: 'WING 열기'}));
    } catch (e) { msg.className = 'st no'; msg.textContent = '쿠팡 임시저장 실패: ' + e.message; }
    btn.disabled = false;
  }});
  const was = read(DONE)[get().productId];
  if (was) msg.textContent = `이 상품은 이미 쿠팡에 임시저장했습니다(등록상품ID ${was}).`;
  const origins = el('datalist', {id: 'coupang-origins'}, ...ORIGINS.map(o => el('option', {value: o})));
  return el('div', {},
    el('div', {className: 'sub'}, '쿠팡', info('임시저장 자동 등록입니다. 판매 승인요청은 하지 않습니다. 사장님 PC에서 ‘IOPaint Start’가 켜져 있어야 합니다.')),
    el('div', {className: 'act'}, cat, ' ', color, ' ', price, ' ', orig, ' ', stock),
    el('div', {className: 'act'}, origin, ' ', madeAt, ' ', tags, ' ', pw, ' ', btn, origins), msg);
}
