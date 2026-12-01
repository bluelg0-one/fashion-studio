// 판매자 공통값(022): 쿠팡 고시정보·배송/반품·상세페이지 안내에 쓰는 한 번 입력 값.
// 공개 저장소이므로 값은 코드에 두지 않고 이 브라우저(localStorage sellerProfile.v1)와 사장님 드라이브(두손_판매자공통값.json)에만 둡니다.
import { SELLER_FIELDS, DEFAULT_COLOR_NOTE } from './coupangRules.js'
export const SELLER_KEY = 'sellerProfile.v1'
export const NUMBER_FIELDS = ['shipFee', 'freeOver', 'returnFee', 'exchangeFee', 'leadDays']
export const emptySeller = () => ({ colorNote: DEFAULT_COLOR_NOTE, at: 0 })
export function loadSeller() { try { return { ...emptySeller(), ...JSON.parse(localStorage.getItem(SELLER_KEY) || '{}') } } catch { return emptySeller() } }
export function saveSeller(v) { try { localStorage.setItem(SELLER_KEY, JSON.stringify(v)); return true } catch { return false } }
// 숫자 칸은 숫자만(빈칸 허용), 전화번호 형식(숫자·하이픈) 검사
export const cleanNumber = v => String(v ?? '').replace(/[^0-9]/g, '')
export const PHONE = /(^|[^0-9])0\d{1,2}-?\d{3,4}-?\d{4}([^0-9]|$)/
export function sellerProblems(s = {}) {
  // 025: 출고 소요일은 1 이상(0은 빈칸과 같이 봄, 기본값 없음 — 일괄등록 양식 BN 필수)
  const missing = SELLER_FIELDS.filter(([k, , req]) => req && (String(s[k] ?? '').trim() === '' || (k === 'leadDays' && !(Number(s[k]) >= 1)))).map(([k, l]) => ({ key: k, label: l }))
  if (s.shipMode === 'paid' && String(s.shipFee ?? '').trim() === '') missing.push({ key: 'shipFee', label: '배송비 금액(원)' })
  if (s.shipMode === 'conditional') for (const [k, l] of [['shipFee', '배송비 금액(원)'], ['freeOver', '무료 기준 금액(원)']]) if (String(s[k] ?? '').trim() === '') missing.push({ key: k, label: l })
  const warn = []
  if (String(s.as ?? '').trim() && !PHONE.test(s.as)) warn.push('A/S 전화번호 형식(숫자·하이픈)을 확인하세요')
  return { missing, warn }
}
// listing·변환기에 넘길 값(숫자 칸은 숫자로)
export function sellerForListing(s = {}) {
  const out = {}
  for (const [k] of SELLER_FIELDS) { const v = s[k]; out[k] = NUMBER_FIELDS.includes(k) ? (String(v ?? '').trim() === '' ? null : Number(v)) : (String(v ?? '').trim() || null) }
  if (out.leadDays != null && !(out.leadDays >= 1)) out.leadDays = null
  return out
}
export const newerSeller = (local, remote) => (remote && (Number(remote.at) || 0) > (Number(local?.at) || 0) ? { ...emptySeller(), ...remote } : local)
