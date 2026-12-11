// 쿠팡용 사진 공개 저장(Vercel Blob, 'coupang/' 폴더). 쿠팡은 상품 사진을 공개 주소(vendorPath)에서 직접 내려받습니다.
// 인스타그램용 저장소와 달리 자동으로 지우지 않습니다(쿠팡이 언제 내려받는지 확인 못 함). 게시 비밀번호가 맞을 때만 올립니다.
import {createHash, timingSafeEqual} from 'node:crypto';
import {jpegSize} from './instagram.js';

const MAX_IMAGE_CHARS = 4_200_000, PREFIX = 'coupang/', MAX_URL = 200;
const fail = (message, status) => Object.assign(new Error(message), {status});
const sleep = ms => new Promise(r => setTimeout(r, ms));

export function channelStore(env) {
  const token = env.BLOB_READ_WRITE_TOKEN;
  if (!token) return null;
  return {async put(name, buffer) { const {put} = await import('@vercel/blob'); return (await put(PREFIX + name, buffer, {access: 'public', contentType: 'image/jpeg', addRandomSuffix: true, token})).url; }};
}

export async function channelImage(body = {}, env = process.env, store = channelStore(env), delay = sleep) {
  if (!env.INSTAGRAM_POST_PASSWORD) throw fail('서버에 게시 비밀번호(INSTAGRAM_POST_PASSWORD)가 설정되지 않아 사진을 올릴 수 없습니다.', 503);
  const digest = v => createHash('sha256').update(String(v ?? '')).digest();
  if (!timingSafeEqual(digest(body.password), digest(env.INSTAGRAM_POST_PASSWORD))) { await delay(800); throw fail('게시 비밀번호가 맞지 않습니다.', 401); }
  if (!store) throw fail('사진을 올려 둘 공개 저장소(BLOB_READ_WRITE_TOKEN)가 서버에 연결되지 않았습니다.', 503);
  const m = typeof body.image === 'string' && body.image.length <= MAX_IMAGE_CHARS && body.image.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw fail('3MB 이하 JPG 사진만 올릴 수 있습니다.', 400);
  const buffer = Buffer.from(m[1], 'base64'), size = jpegSize(buffer);
  if (!size?.width || !size?.height) throw fail('JPG 사진을 읽을 수 없습니다.', 400);
  const url = await store.put(`${Date.now()}.jpg`, buffer);
  if (url.length > MAX_URL) throw fail(`사진 주소가 쿠팡 한도(${MAX_URL}자)보다 깁니다.`, 500);
  return {url, width: size.width, height: size.height};
}
