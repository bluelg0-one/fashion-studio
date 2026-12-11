// 자동 제작 화면(auto.html)의 쿠팡 부분: 공통값(처음 한 번). 요청은 사장님 PC의 채널 도우미가 보냅니다(WING에 등록한 IP).
// 키는 도우미(PC)에만 있습니다. 이 화면은 출고지·반품지처럼 비밀이 아닌 값만 이 브라우저에 기억합니다.
import {checkChannelHelper, coupangCheck, HELPER_OFF} from './utils/channelHelper.js';

const KEY = 'fashion-studio-coupang';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const coupangCommon = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const save = v => { try { localStorage.setItem(KEY, JSON.stringify({...coupangCommon(), ...v})); } catch { /* 이번 화면에서만 사용 */ } };

export function initCoupangBox(box) {
  const status = el('span', {className: 'st'}), v = coupangCommon();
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
  const btn = el('button', {textContent: '쿠팡 연결 확인 (아무것도 바꾸지 않음)', onclick: async () => {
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
  box.append(
    el('div', {}, '쿠팡에 상품을 ', el('b', {textContent: '임시저장'}), '으로 올릴 때 쓰는 값입니다(승인요청은 사장님이 WING에서). 쿠팡 키는 여기 적지 않습니다(바탕화면 ‘Coupang Keys’로 PC에만 저장). 요청은 PC의 ‘IOPaint Start’가 함께 켜는 채널 도우미가 보냅니다.'),
    el('div', {className: 'act', style: 'margin:8px 0'}, btn, status),
    el('div', {className: 'act'}, '출고지 ', outbound, '  반품지 ', ret));
  return {outbound, ret};
}
