// 쿠팡 등록 묶음 만들기(022, 브라우저 전용): 사진 규격 맞추기(renderForSpec 방식)·AI 모델 컷 표시·상세페이지 나누기·ZIP.
// 모두 브라우저 계산입니다(유료 호출·쿠팡 API 없음). 사진은 크기·배경만 맞추고 내용은 바꾸지 않습니다.
import JSZip from 'jszip'
import { loadImage } from './studioImages.js'
import { CHANNELS, DEFAULT_MARGIN } from './channelSpecs.js'
import { placeOnWhite, contentBox, safeName } from './channelExport.js'
import { renderThemed, themedHtml } from './detailThemes.js'
import { optionCsv, checkText, imageNames, bulkRows, bulkTsv } from './coupangListing.js'
import { photoKey } from './listing.js'

export const COUPANG = CHANNELS.find(c => c.id === 'coupang')
export const MAIN_SPEC = COUPANG.images.find(i => i.role === 'main')
export const DETAIL_SPEC = COUPANG.detail
const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('사진 변환에 실패했습니다.'))), type, q))
async function canvasOf(src) { const im = await loadImage(src), c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return c }
async function encode(c, type, maxBytes) { for (const q of [0.92, 0.86, 0.8, 0.72, 0.64, 0.56]) { const b = await toBlob(c, type, q); if (b.size <= maxBytes) return b } throw new Error(`사진을 ${Math.round(maxBytes / 1048576)}MB 이하로 줄이지 못했습니다.`) }

// 1000×1000 흰 배경(자르지 않음, 여백 6%) + (AI 모델 컷이면) 오른쪽 아래 작은 'AI 모델 컷' 표시
export async function renderPhoto(src, { ai = false, aiLabel = true, spec = MAIN_SPEC, margin = DEFAULT_MARGIN } = {}) {
  const c = placeOnWhite(await canvasOf(src), spec.size, margin, spec.background)
  if (ai && aiLabel) {
    const g = c.getContext('2d'), fs = Math.round(Math.max(c.width, c.height) * 0.025), pad = Math.round(fs * 0.5), label = 'AI 모델 컷'
    g.font = `${fs}px "Noto Sans KR","Malgun Gothic",sans-serif`; const w = g.measureText(label).width
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(c.width - w - pad * 3, c.height - fs - pad * 3, w + pad * 2, fs + pad * 2)
    g.fillStyle = '#6b6b6b'; g.textBaseline = 'top'; g.fillText(label, c.width - w - pad * 2, c.height - fs - pad * 2)
  }
  const blob = await encode(c, spec.format, spec.maxBytes)
  return { blob, width: c.width, height: c.height, type: blob.type || spec.format }
}
// 대표 이미지 검사 값: 크기·용량·형식·모서리 흰색·옷 차지 비율
export async function photoInfo(blob, { isAi = false } = {}) {
  const url = URL.createObjectURL(blob)
  try {
    const c = await canvasOf(url), g = c.getContext('2d'), W = c.width, H = c.height
    const corner = (x, y) => { const d = g.getImageData(x, y, 8, 8).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; return s / (d.length / 4) }
    const cornerWhite = [[0, 0], [W - 8, 0], [0, H - 8], [W - 8, H - 8]].every(([x, y]) => corner(x, y) >= 245)
    const box = contentBox(c), fill = box ? Math.max(box.w / W, box.h / H) : 0
    return { width: W, height: H, bytes: blob.size, type: blob.type, cornerWhite, fill, isAi }
  } finally { URL.revokeObjectURL(url) }
}

// 상세페이지 PNG(860px 폭)를 세로로 나눠 JPG 여러 장. 나누는 곳은 블록 사이(배경색만 있는 줄)를 먼저 찾고, 없으면 최대 높이에서 자릅니다.
export async function splitDetail(pngBlob, spec = DETAIL_SPEC) {
  const url = URL.createObjectURL(pngBlob)
  try {
    // 상세는 860px로 그린 뒤 쿠팡 폭(780px)으로 줄여서 나눕니다(글자·사진 비율 그대로).
    const raw = await canvasOf(url), k = spec.width && raw.width > spec.width ? spec.width / raw.width : 1
    const src = k === 1 ? raw : (() => { const c = document.createElement('canvas'); c.width = Math.round(raw.width * k); c.height = Math.round(raw.height * k); const cg = c.getContext('2d'); cg.imageSmoothingQuality = 'high'; cg.drawImage(raw, 0, 0, c.width, c.height); return c })()
    const g = src.getContext('2d'), W = src.width, H = src.height, maxH = spec.maxHeight
    const bg = g.getImageData(1, 1, 1, 1).data, plain = y => { const d = g.getImageData(0, y, W, 1).data; for (let i = 0; i < d.length; i += 16) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 12) return false; return true }
    const cuts = []; let y = 0
    while (H - y > maxH) { let cut = y + maxH; for (let t = y + maxH; t > y + maxH * 0.6; t -= 4) if (plain(t)) { cut = t; break } cuts.push([y, cut]); y = cut }
    cuts.push([y, H])
    const out = []
    for (const [a, b] of cuts) { const c = document.createElement('canvas'); c.width = W; c.height = b - a; const cg = c.getContext('2d'); cg.fillStyle = '#ffffff'; cg.fillRect(0, 0, W, c.height); cg.drawImage(src, 0, a, W, b - a, 0, 0, W, b - a); out.push({ blob: await encode(c, 'image/jpeg', spec.maxBytes), width: W, height: b - a }) }
    return out
  } finally { URL.revokeObjectURL(url) }
}
export async function detailImages(blocks) {
  const { blob, fontsOk } = await renderThemed(blocks, 'dooson')
  return { parts: await splitDetail(blob), fontsOk }
}

const pad = n => String(n).padStart(2, '0')
const ymd = (d = new Date()) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
export const zipFileName = (name, d = new Date()) => { const ascii = String(name || '').normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); return `coupang_${ascii || 'product'}_${ymd(d)}.zip` }
export function sheetText(sheet, { need = 0 } = {}) {
  return [need ? `⚠ 사장님 입력 필요 ${need}개` : '', 'WING 입력 정리 (순서는 WING 화면과 다를 수 있음 — [확인 못 함])', '', ...sheet.map(r => `${r.order}. ${r.label}${r.tip ? `\n※ ${r.tip}` : ''}\n${r.value == null ? '(사장님 입력 필요)' : r.value}\n`),
    '', 'WING 입력 뒤: 임시저장 → 미리보기로 사진·옵션 확인 → 승인요청 → 승인 결과(반려 사유)를 앱 메모 칸에 적기'].filter((l, i) => l !== '' || i > 0).join('\n')
}
// photos = {main:{src}, extra:[{src, ai}], options:[{color, src}]} · detail = {parts, html}
export async function coupangZip({ name, listing, conv, checks, confirmText, photos, detail, aiLabel = true, category = null, categoryData = null, onProgress = () => {} }) {
  const names = imageNames(listing, { extraCount: photos.extra.length, detailCount: detail.parts.length })
  const zip = new JSZip(), root = zip.folder(safeName(name)), need = conv.sheet.filter(r => r.need).length + checks.filter(c => c.level === 'red').length
  onProgress('대표 이미지'); const main = await renderPhoto(photos.main.src); root.file(`01_대표/${names.main}`, main.blob)
  for (let i = 0; i < photos.extra.length; i++) { onProgress(`추가 이미지 ${i + 1}/${photos.extra.length}`); const e = photos.extra[i]; root.file(`02_추가/${names.extra[i]}`, (await renderPhoto(e.src, { ai: e.ai, aiLabel })).blob) }
  for (const o of photos.options) { onProgress(`옵션 이미지 ${o.color}`); root.file(`03_옵션이미지/${names.option(o.color)}`, (await renderPhoto(o.src)).blob) }
  detail.parts.forEach((p, i) => root.file(`04_상세/${names.detail[i]}`, p.blob))
  if (detail.html) root.file('04_상세/상세.html', detail.html)
  root.file('WING_입력정리.txt', sheetText(conv.sheet, { need }))
  root.file('옵션표.csv', optionCsv(conv.optionRows))
  // 025 WING 일괄등록 양식 5행 A칸에 붙여 넣을 줄(옵션 하나당 한 줄, 탭 구분)
  root.file('WING_일괄등록_붙여넣기.tsv', bulkTsv(bulkRows(listing, conv, { category, categoryData, extraCount: photos.extra.length, detailCount: detail.parts.length })))
  root.file('검사결과.txt', [`만든 시각: ${new Date().toLocaleString('ko-KR')}`, '', checkText(checks), '', confirmText].join('\n'))
  root.file('listing.json', JSON.stringify({ ...listing, images: { ...listing.images, extra: listing.images.extra.map(e => ({ ...e, key: photoKey(e) })) } }, null, 2))
  root.file('coupang.json', JSON.stringify(conv.coupangDraft, null, 2))
  onProgress('ZIP 압축')
  return { blob: await zip.generateAsync({ type: 'blob' }), fileName: zipFileName(name), main }
}
export { themedHtml }
