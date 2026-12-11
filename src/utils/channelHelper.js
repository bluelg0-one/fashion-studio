// 채널 도우미 연결: 브라우저가 내 PC의 채널 도우미(public/iopaint/channel_helper.py, 기본 http://127.0.0.1:8082)에 요청합니다.
// 네이버는 등록한 IP에서 온 요청만 받으므로, 지금은 고정 IP 대신 사장님 PC(인터넷 IP를 네이버에 등록)에서 보냅니다.
// 나중에 고정 IP 서버를 쓰게 되면 주소만 그 서버(예: /api/channels)로 바꾸면 되도록, 요청 모양(/naver/check·images·draft)을 고정해 둡니다.
const KEY = 'channelHelperUrl'
export const DEFAULT_CHANNEL_URL = 'http://127.0.0.1:8082'
export function getChannelUrl() { try { return localStorage.getItem(KEY) || DEFAULT_CHANNEL_URL } catch { return DEFAULT_CHANNEL_URL } }
export function setChannelUrl(url) { try { localStorage.setItem(KEY, url) } catch { /* 저장 못 해도 기본값 사용 */ } }

const base = url => url.replace(/\/$/, '')
export const HELPER_OFF = '채널 도우미에 연결할 수 없습니다. 바탕화면의 ‘IOPaint Start’를 켰는지 확인하세요. 예전에 설치했다면 설치 파일(install-iopaint.bat)을 다시 받아 한 번 더 실행해야 도우미가 추가됩니다. 크롬이 "이 기기의 다른 앱에 액세스" 허용을 물으면 허용을 누르세요.'
export const HELPER_MESSAGES = {
  NO_KEYS: '네이버 키가 아직 없습니다. 바탕화면의 ‘Naver Keys’를 실행해 애플리케이션 ID와 시크릿을 넣은 뒤, ‘IOPaint Start’를 다시 켜 주세요.',
  IP_NOT_ALLOWED: '이 PC의 IP가 허용되지 않았습니다. 네이버에서 "내 아이피"를 검색해 지금 IP를 확인하고, 네이버는 커머스API센터 > 애플리케이션 상세 > 수정, 쿠팡은 WING > 판매자정보 > OPEN API 키 > 연동 정보 수정에서 IP를 바꿔 주세요. (쿠팡은 처음 발급 후 사용 권한이 생기기까지 24시간 이상 걸릴 수 있습니다)',
  AUTH_FAILED: '네이버 인증이 거절되었습니다. ‘Naver Keys’로 넣은 애플리케이션 ID·시크릿과 API호출 IP를 확인해 주세요.',
  RATE_LIMIT: '네이버 호출 한도를 넘었습니다. 잠시 후 다시 시도해 주세요.',
  NAVER_ERROR: '네이버가 등록을 거절했습니다. 아래 내용을 확인해 주세요.',
  NO_COUPANG_KEYS: '쿠팡 키가 아직 없습니다. 바탕화면의 ‘Coupang Keys’를 실행해 업체코드·Access Key·Secret Key를 넣은 뒤, ‘IOPaint Start’를 다시 켜 주세요.',
  COUPANG_ERROR: '쿠팡이 요청을 거절했습니다. 아래 내용을 확인해 주세요.',
  FORBIDDEN_ORIGIN: '이 도우미는 Fashion Studio 화면에서만 쓸 수 있습니다.',
  BAD_REQUEST: '도우미에 보낸 내용이 올바르지 않습니다.',
  HELPER_ERROR: '채널 도우미에서 오류가 났습니다.',
}
export const COUPANG_AUTH = '쿠팡 인증이 거절되었습니다. ‘Coupang Keys’로 넣은 업체코드·Access Key·Secret Key와, WING > 판매자정보 > OPEN API 키에 등록한 IP(지금 이 PC의 IP)를 확인해 주세요. 키를 처음 발급했다면 사용 가능해질 때까지 시간이 걸릴 수 있습니다.'
export function helperMessage(body = {}) {
  const head = HELPER_MESSAGES[body.error] || '채널 도우미 오류'
  return body.detail ? `${head} (${body.detail})` : head
}

export async function checkChannelHelper(url = getChannelUrl(), request = fetch) {
  try {
    const r = await request(`${base(url)}/health`, { signal: AbortSignal.timeout(2500) })
    if (!r.ok) return { ok: false }
    const h = await r.json()
    return { ok: h.helper === 'channel', naverConfigured: Boolean(h.naver?.configured), coupangConfigured: Boolean(h.coupang?.configured) }
  } catch { return { ok: false } }
}

async function post(path, body, url, request) {
  let r
  try { r = await request(`${base(url)}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }
  catch { throw Object.assign(new Error(HELPER_OFF), { offline: true }) }
  const j = await r.json().catch(() => ({}))
  // 도우미는 쿠팡 인증 실패도 AUTH_FAILED로 보내므로, 쿠팡 요청이면 쿠팡 안내로 바꿉니다.
  const msg = path.startsWith('/coupang') && j.error === 'AUTH_FAILED' ? `${COUPANG_AUTH}${j.detail ? ` (${j.detail})` : ''}` : helperMessage(j)
  if (!r.ok || j.ok === false) throw Object.assign(new Error(msg), { code: j.error || 'HELPER_ERROR' })
  return j
}

// 키·IP 확인만(아무것도 바꾸지 않음)
export const naverCheck = (url = getChannelUrl(), request = fetch) => post('/naver/check', {}, url, request)
// 사진(data URL, 최대 10장) → 네이버 이미지 주소
export const naverUploadImages = async (images, url = getChannelUrl(), request = fetch) => (await post('/naver/images', { images }, url, request)).urls
// 상품 등록(도우미가 전시 중지·네이버쇼핑 미노출을 강제) → {originProductNo, smartstoreChannelProductNo}
export const naverCreateDraft = (payload, url = getChannelUrl(), request = fetch) => post('/naver/draft', { payload }, url, request)
// 네이버 원산지 코드 목록 → [{code, name}] (고르는 목록용)
export const naverOriginAreas = async (url = getChannelUrl(), request = fetch) => (await post('/naver/origin-areas', {}, url, request)).areas
// 쿠팡 키·IP 확인 + 출고지·반품지 목록(읽기만) → {outbound:[{code,name,usable}], returns:[{code,name,courier}]}
export const coupangCheck = (url = getChannelUrl(), request = fetch) => post('/coupang/check', {}, url, request)
// 쿠팡 상품 임시저장(도우미가 requested=false·이 판매자 vendorId를 강제, 반품지 주소를 채움) → {sellerProductId, warnings}
export const coupangCreateDraft = (payload, url = getChannelUrl(), request = fetch) => post('/coupang/draft', { payload }, url, request)
// 쿠팡용 사진을 공개 저장소(Vercel Blob 'coupang/')에 올림 → 공개 주소. 게시 비밀번호(인스타와 같음) 필요.
export async function uploadChannelImage(image, password, request = fetch) {
  const r = await request('/api/channel-images', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image, password }) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.url) throw new Error(j.error || `사진 올리기 실패(${r.status})`)
  return j.url
}
