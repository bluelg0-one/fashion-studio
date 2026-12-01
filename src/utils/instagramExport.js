// 인스타그램 게시 준비: 사진을 4:5(1080×1350) JPG로 맞추고, 같은 틀로 캡션을 만듭니다.
import JSZip from 'jszip';
import {loadImage} from './studioImages.js';
import {shopeePhotos} from './shopeeExport.js';
import {HANGER_V2} from './appMode.js';
import {guideUrl, sizeFields} from './studioDocument.js';
import {postedSlides, ensureBrand, BRAND_TAG, templateCaption} from './instagramPlan.js';
export * from './instagramPlan.js';

// 인스타그램 피드 세로 사진 기준(4:5). 게시 API는 JPG만 받고 한 게시물에 최대 10장입니다.
export const IG_IMAGE={width:1080,height:1350,fill:.94,maxBytes:3*1024*1024,maxCount:10};
// 해시태그는 2025-12부터 게시물당 5개(인스타팀 가이드 v2). ?v1 화면도 같은 한도로 셉니다.
export const IG_CAPTION_MAX=2200, IG_HASHTAG_MAX=5;
const DEFAULTS_KEY='fashion-studio-instagram-defaults';

// 배송·구매 안내·해시태그는 상품마다 거의 같으므로 마지막에 쓴 값을 다음 상품의 기본값으로 씁니다.
function savedDefaults() {try{return JSON.parse(localStorage.getItem(DEFAULTS_KEY))||{};}catch{return {};}}
export function rememberDefaults({shipping,dm,profileLink,hashtags,fit,template}) {try{localStorage.setItem(DEFAULTS_KEY,JSON.stringify({shipping,dm,profileLink,hashtags,fit,template}));}catch{}}
// v2(023): 기본 해시태그 #wooahshop(마지막에 쓴 값을 기억하되 빠져 있으면 맨 앞에 다시 넣음) · 캡션 틀 기본 '신상 소개'. ?v1은 예전 기본값 그대로.
export const defaultInstagram=(v2=HANGER_V2)=>{
  const base={title:'',color:'',size:'',material:'',price:'',quantity:'',note:'',shipping:'무료배송',dm:true,profileLink:false,hashtags:v2?BRAND_TAG:'#여성의류 #데일리룩',fit:'contain',caption:'',captionEdited:false,posted:null,
    ...(v2?{template:'new',hook:'',fitSize:'',styling1:'',styling2:'',styling3:'',detailNote:'',care:'',restock:false,restockColor:'',slides:null}:{}),...savedDefaults()};
  return v2?{...base,hashtags:ensureBrand(base.hashtags)}:base;
};

const toBlob=(canvas,quality)=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('사진 변환에 실패했습니다.')),'image/jpeg',quality));

// contain: 흰 배경에 옷 전체가 보이게 / cover: 가장자리를 잘라 화면을 꽉 채움(모델컷 등 배경이 있는 사진용).
export async function instagramFrame(src,fit='contain',opts=IG_IMAGE) {
  const im=await loadImage(src),c=document.createElement('canvas');
  c.width=opts.width;c.height=opts.height;
  const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.imageSmoothingQuality='high';
  const scale=fit==='cover'?Math.max(c.width/im.naturalWidth,c.height/im.naturalHeight):Math.min(c.width*opts.fill/im.naturalWidth,c.height*opts.fill/im.naturalHeight);
  const w=im.naturalWidth*scale,h=im.naturalHeight*scale;
  ctx.drawImage(im,(c.width-w)/2,(c.height-h)/2,w,h);
  for(const quality of [.92,.86,.8,.72,.64]){
    const blob=await toBlob(c,quality);
    if(blob.size<=opts.maxBytes)return blob;
  }
  throw new Error('사진을 3MB 이하로 줄이지 못했습니다.');
}

// 사진 순서는 쇼피와 같습니다: 대표 → 모델컷 → 디테일.
export const instagramPhotos=(slots,fitEnabled)=>shopeePhotos(slots,fitEnabled);

const won=value=>{const text=String(value||'').trim();if(!text)return '';const digits=text.replace(/[,\s원]/g,'');return /^\d+$/.test(digits)?`${Number(digits).toLocaleString('ko-KR')}원`:text;};
const quantityText=value=>{const text=String(value||'').trim();return /^\d+$/.test(text)?`${text}장 한정`:text;};
export const countHashtags=caption=>(String(caption).match(/#[^\s#]+/g)||[]).length;

// 캡션 틀. 입력하지 않은 항목은 줄째로 빠집니다(추측해서 채우지 않음).
export function buildCaption(f) {
  const price=[won(f.price),f.shipping?.trim()&&`(${f.shipping.trim()})`].filter(Boolean).join(' ');
  const facts=[['컬러',f.color],['사이즈',f.size],['소재',f.material],['가격',won(f.price)?price:''],['수량',quantityText(f.quantity)]].filter(([,value])=>String(value||'').trim()).map(([label,value])=>`${label} | ${String(value).trim()}`);
  const buy=[f.dm&&'구매·문의는 DM 주세요 💌',f.profileLink&&'프로필 링크에서도 구매하실 수 있어요.'].filter(Boolean);
  return [f.title?.trim(),facts.join('\n'),f.note?.trim(),buy.join('\n'),f.hashtags?.trim()].filter(Boolean).join('\n\n');
}
export const captionOf=(instagram,ctx=null)=>instagram.captionEdited?instagram.caption||'':ctx?templateCaption(instagram,ctx):buildCaption(instagram);

export async function instagramImages({slots,fitEnabled,fit}) {
  const photos=instagramPhotos(slots,fitEnabled).slice(0,IG_IMAGE.maxCount),blobs=[];
  for(const photo of photos)blobs.push(await instagramFrame(photo.image,fit));
  return blobs;
}

const slug=name=>String(name||'').normalize('NFKD').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60);
// 직접 올릴 때 쓰는 묶음: 4:5 사진(올릴 순서대로)과 캡션 글.
export async function instagramPackage({name,slots,fitEnabled,instagram}) {
  const blobs=await instagramImages({slots,fitEnabled,fit:instagram.fit});
  if(!blobs.length)throw new Error('대표 사진을 먼저 넣어주세요.');
  const base=slug(name)||`product-${new Date().toISOString().slice(0,10)}`,zip=new JSZip(),folder=zip.folder(base);
  blobs.forEach((blob,i)=>folder.file(`${String(i+1).padStart(2,'0')}.jpg`,blob));
  folder.file('caption.txt',captionOf(instagram));
  return {blob:await zip.generateAsync({type:'blob'}),count:blobs.length,filename:`${base}-instagram.zip`};
}

export const blobToDataUrl=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('사진을 읽을 수 없습니다.'));reader.readAsDataURL(blob);});

// ── v2(023) 캐러셀 그리기: 옷걸이 사진 옷 높이 84% · 모델컷/디테일 꽉 채움(8% 넘게 잘리면 흰 여백) · 색상/사이즈 카드 · 모델컷에만 'AI 모델 컷' 글자 ──
export const IG_GARMENT={height:1134,maxWidth:994,alpha:16,whiteSum:735,cropMax:.08};
const canvasOfSize=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,h);g.imageSmoothingQuality='high';return [c,g];};
async function encodeIg(c){for(const q of [.92,.86,.8,.72,.64,.56]){const b=await toBlob(c,q);if(b.size<=IG_IMAGE.maxBytes)return b;}throw new Error('사진을 3MB 이하로 줄이지 못했습니다.');}
// 옷이 있는 사각형: 누끼 투명도(alpha>16) 우선, 없으면 흰색이 아닌 픽셀(RGB 합 < 735)
export function garmentBox(img,{useAlpha}) {
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,k=Math.min(1,800/Math.max(w,h)),sw=Math.max(1,Math.round(w*k)),sh=Math.max(1,Math.round(h*k));
  const c=document.createElement('canvas');c.width=sw;c.height=sh;const g=c.getContext('2d');g.drawImage(img,0,0,sw,sh);
  const d=g.getImageData(0,0,sw,sh).data;let x0=sw,y0=sh,x1=-1,y1=-1;
  for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){const i=(y*sw+x)*4,on=useAlpha?d[i+3]>IG_GARMENT.alpha:d[i+3]>IG_GARMENT.alpha&&d[i]+d[i+1]+d[i+2]<IG_GARMENT.whiteSum;if(on){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
  if(x1<0)return null;
  const box={x:x0/k,y:y0/k,w:(x1-x0+1)/k,h:(y1-y0+1)/k};
  box.touches=x0<=1||y0<=1||x1>=sw-2||y1>=sh-2;
  return box;
}
function drawContain(g,im,W,H,fill=IG_IMAGE.fill){const s=Math.min(W*fill/im.naturalWidth,H*fill/im.naturalHeight),w=im.naturalWidth*s,h=im.naturalHeight*s;g.drawImage(im,(W-w)/2,(H-h)/2,w,h);}
// 옷걸이(정면·후면): 옷 높이 1134px(가로가 994px를 넘으면 가로 기준), 흰 바탕 가운데. 옷을 못 찾거나 가장자리에 닿으면 contain(94%) + 확인 필요.
export async function frameGarment(src,cutout=null) {
  const im=await loadImage(src),{width:W,height:H}=IG_IMAGE,[c,g]=canvasOfSize(W,H);
  let box=null;
  if(cutout){try{const cu=await loadImage(cutout),b=garmentBox(cu,{useAlpha:true});if(b){const kx=im.naturalWidth/cu.naturalWidth,ky=im.naturalHeight/cu.naturalHeight;box={x:b.x*kx,y:b.y*ky,w:b.w*kx,h:b.h*ky,touches:b.touches};}}catch{}}
  if(!box)box=garmentBox(im,{useAlpha:false});
  if(!box||box.touches){drawContain(g,im,W,H);return {blob:await encodeIg(c),check:true};}
  let s=IG_GARMENT.height/box.h;if(box.w*s>IG_GARMENT.maxWidth)s=IG_GARMENT.maxWidth/box.w;
  const cx=box.x+box.w/2,cy=box.y+box.h/2;
  g.drawImage(im,W/2-cx*s,H/2-cy*s,im.naturalWidth*s,im.naturalHeight*s);
  return {blob:await encodeIg(c),check:false};
}
// 모델컷·디테일: 가운데 기준 꽉 채움, 한쪽이 원본의 8% 넘게 잘리면 흰 바탕 contain
export async function frameCover(src,{ai=false}={}) {
  const im=await loadImage(src),{width:W,height:H}=IG_IMAGE,[c,g]=canvasOfSize(W,H);
  const s=Math.max(W/im.naturalWidth,H/im.naturalHeight),cutX=1-W/(im.naturalWidth*s),cutY=1-H/(im.naturalHeight*s);
  const contain=Math.max(cutX,cutY)>IG_GARMENT.cropMax;
  if(contain)drawContain(g,im,W,H,1);else{const w=im.naturalWidth*s,h=im.naturalHeight*s;g.drawImage(im,(W-w)/2,(H-h)/2,w,h);}
  if(ai)await drawAiLabel(g,W,H);
  return {blob:await encodeIg(c),check:false,contain};
}
// 2-3절 'AI 모델 컷': 오른쪽 아래 40px 안쪽, 흰 70% 상자(여백 8·14px, 둥글기 6px), Noto Sans KR 500 26px #333. 끄는 칸 없음.
export async function drawAiLabel(g,W,H) {
  try{await document.fonts.load('500 26px "Noto Sans KR"');}catch{}
  const label='AI 모델 컷';g.font='500 26px "Noto Sans KR","Malgun Gothic",sans-serif';
  const tw=g.measureText(label).width,bw=tw+28,bh=26+16,x=W-40-bw,y=H-40-bh;
  g.fillStyle='rgba(255,255,255,0.7)';g.beginPath();if(g.roundRect)g.roundRect(x,y,bw,bh,6);else g.rect(x,y,bw,bh);g.fill();
  g.fillStyle='#333333';g.textBaseline='middle';g.fillText(label,x+14,y+bh/2+1);
}
// A-6 색상 카드: 2개 1줄, 3~4개 2×2, 5~6개 3×2. 맨 위 COLOR, 사진 아래 색 이름, 지금 색은 밑줄.
export async function colorCard(colors) {
  const {width:W,height:H}=IG_IMAGE,[c,g]=canvasOfSize(W,H),list=colors.slice(0,6),n=list.length;
  const [cols,rowsN]=n<=2?[2,1]:n<=4?[2,2]:[3,2];
  try{await document.fonts.load('300 30px "Noto Sans KR"');await document.fonts.load('400 28px "Noto Sans KR"');}catch{}
  g.fillStyle='#333';g.textAlign='center';g.textBaseline='top';g.font='300 30px "Noto Sans KR",sans-serif';
  if('letterSpacing' in g)g.letterSpacing='8px';g.fillText('COLOR',W/2,90);if('letterSpacing' in g)g.letterSpacing='0px';
  const top=180,bottom=H-80,cellW=(W-120)/cols,cellH=(bottom-top)/rowsN,capH=56;
  for(let i=0;i<n;i++){
    const col=i%cols,row=Math.floor(i/cols),x0=60+col*cellW,y0=top+row*cellH,im=await loadImage(list[i].src);
    const bw=cellW-40,bh=cellH-capH-30,s=Math.min(bw/im.naturalWidth,bh/im.naturalHeight),w=im.naturalWidth*s,h=im.naturalHeight*s;
    g.drawImage(im,x0+(cellW-w)/2,y0+(bh-h)/2+10,w,h);
    g.fillStyle='#333';g.font='400 28px "Noto Sans KR",sans-serif';const name=String(list[i].name||'');g.fillText(name,x0+cellW/2,y0+bh+20);
    if(list[i].current){const tw=g.measureText(name).width;g.fillRect(x0+cellW/2-tw/2,y0+bh+20+36,tw,2);}
  }
  return {blob:await encodeIg(c),check:false};
}
// A-6 사이즈 카드: 상세페이지 SIZE와 같은 한국어 표(치수 그림 + 표, 빈칸 '—'). 쇼피 영어 표는 쓰지 않음.
export async function sizeCard(garment,rows) {
  const {width:W,height:H}=IG_IMAGE,[c,g]=canvasOfSize(W,H),fields=sizeFields(garment);
  try{await document.fonts.load('400 28px "Noto Sans KR"');}catch{}
  g.fillStyle='#333';g.textAlign='center';g.textBaseline='top';g.font='300 30px "Noto Sans KR",sans-serif';g.fillText('SIZE (cm)',W/2,80);
  const guide=await loadImage(guideUrl(garment)),gw=Math.min(760,guide.naturalWidth*2),gh=gw*guide.naturalHeight/guide.naturalWidth,gmax=560,gk=gh>gmax?gmax/gh:1;
  g.drawImage(guide,(W-gw*gk)/2,150,gw*gk,gh*gk);
  const list=rows.filter(r=>fields.some(([k])=>String(r?.[k]??'').trim())).slice(0,8),tTop=150+gh*gk+40,rowH=64,colW=Math.min(200,(W-120)/fields.length),tW=colW*fields.length,x0=(W-tW)/2;
  g.font='500 26px "Noto Sans KR",sans-serif';g.fillStyle='#f3f3f3';g.fillRect(x0,tTop,tW,rowH);g.fillStyle='#333';
  fields.forEach(([,l],j)=>g.fillText(l,x0+colW*j+colW/2,tTop+18));
  g.font='400 26px "Noto Sans KR",sans-serif';
  list.forEach((r,i)=>{const y=tTop+rowH*(i+1);fields.forEach(([k],j)=>g.fillText(String(r[k]||'').trim()||'—',x0+colW*j+colW/2,y+18));g.fillStyle='#e2e2e2';g.fillRect(x0,y,tW,1);g.fillStyle='#333';});
  g.font='400 22px "Noto Sans KR",sans-serif';g.fillStyle='#666';g.fillText('단면 실측 기준이며 재는 방법에 따라 1~3cm 차이가 날 수 있습니다.',W/2,H-90);
  return {blob:await encodeIg(c),check:false};
}
// 한 장 그리기(ZIP·지금 게시 같은 함수)
export async function renderSlide(s) {
  if(s.kind==='hero'||s.kind==='back')return frameGarment(s.src,s.cutout);
  if(s.kind==='model')return frameCover(s.src,{ai:true});
  if(s.kind==='detail')return frameCover(s.src);
  if(s.kind==='color')return colorCard(s.colors);
  if(s.kind==='size')return sizeCard(s.garment,s.rows);
  throw new Error('알 수 없는 사진 종류입니다.');
}
export async function renderSlides(list,onProgress=()=>{}) {
  const posted=postedSlides(list),out=[];
  for(let i=0;i<posted.length;i++){onProgress(i+1,posted.length);const r=await renderSlide(posted[i]);out.push({...r,slide:posted[i]});}
  return out;
}
export async function instagramSlidesPackage({name,list,caption,onProgress}) {
  const rendered=await renderSlides(list,onProgress);
  if(!rendered.length)throw new Error('대표(정면) 사진을 먼저 넣어 주세요.');
  const base=slug(name)||`product-${new Date().toISOString().slice(0,10)}`,zip=new JSZip(),folder=zip.folder(base);
  rendered.forEach((r,i)=>folder.file(`${String(i+1).padStart(2,'0')}_${r.slide.kind}.jpg`,r.blob));
  folder.file('caption.txt',caption);
  return {blob:await zip.generateAsync({type:'blob'}),count:rendered.length,filename:`${base}-instagram.zip`,checks:rendered.filter(r=>r.check).map(r=>r.slide.label)};
}
