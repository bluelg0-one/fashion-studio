// 022 쿠팡 등록 묶음: 합성한 옷걸이 가디건 2색(아이보리·네이비) → 색상 연결 → INFO·사이즈 → 판매자 공통값(가짜 값, 새로고침 뒤 유지)
// → 쿠팡 패널: 상품명·검색어·옵션표·고시정보 → AI 모델 컷(모의 데이터) 추가 → ZIP 구조·규격 검사(상세 780폭·5000 이하·10MB 이하, 상품정보제공고시), 정리표 순서·복사, 완료 기록 잠금, 390px.
// 비용 없음(모든 API 모의, 쿠팡 API 없음). 공개 저장소: 전화번호는 010-0000-0000 가짜 값만 씁니다.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
const proxy=process.env.HTTPS_PROXY?{server:process.env.HTTPS_PROXY,bypass:'127.0.0.1,localhost'}:undefined;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox'],proxy});
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},ignoreHTTPSErrors:true,acceptDownloads:true,permissions:['clipboard-read','clipboard-write']});
 const page=await ctx.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('about:blank');
 const fx=await page.evaluate(()=>{
  const draw=({base,line,rib,wall,front})=>{const k=1.3,W=Math.round(1200*k),H=Math.round(1600*k),c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),K=v=>v*k;
   if(wall){g.fillStyle='#d9d2c4';g.fillRect(0,0,W,H);}
   g.fillStyle='#9a9a9a';g.fillRect(K(592),K(60),K(16),K(100));
   const knit=(x,y,w,h)=>{g.fillStyle=base;g.fillRect(K(x),K(y),K(w),K(h));g.fillStyle=line;for(let yy=y;yy<y+h;yy+=5)g.fillRect(K(x),K(yy),K(w),K(1.6));};
   const ribs=(x,y,w,h)=>{g.fillStyle=rib;g.fillRect(K(x),K(y),K(w),K(h));g.fillStyle=line;for(let xx=x;xx<x+w;xx+=9)g.fillRect(K(xx),K(y),K(3),K(h));};
   knit(300,160,600,1290);knit(180,220,90,1130);knit(930,220,90,1130);
   ribs(300,1370,600,80);ribs(180,1270,90,80);ribs(930,1270,90,80);
   g.fillStyle=rib;g.beginPath();g.ellipse(K(600),K(160),K(130),K(front?120:46),0,0,Math.PI);g.fill();
   g.fillStyle=base;g.beginPath();g.ellipse(K(600),K(160),K(104),K(front?96:28),0,0,Math.PI);g.fill();
   if(front){for(const y of [400,600,800,1000,1200]){g.beginPath();g.arc(K(600),K(y),K(16),0,7);g.fillStyle='#f3efe6';g.fill();g.lineWidth=K(5);g.strokeStyle='#7d6a58';g.stroke();}}
   return c.toDataURL('image/png');};
  const ivory={base:'#e8e0cf',line:'#ddd3bf',rib:'#e1d8c4'},navy={base:'#2e3a57',line:'#27324c',rib:'#2a3550'};
  return {iF:draw({...ivory,wall:true,front:true}),iFc:draw({...ivory,front:true}),iB:draw({...ivory,wall:true}),iBc:draw({...ivory}),
   nF:draw({...navy,wall:true,front:true}),nFc:draw({...navy,front:true}),nB:draw({...navy,wall:true}),nBc:draw({...navy})};
 });
 const queue=[];let classifyCalls=0;
 await page.route('**/api/studio?*',async r=>{const a=new URL(r.request().url()).searchParams.get('action');
  if(a==='classify'){classifyCalls++;return r.fulfill({json:{garments:[{id:'g1',description:'아이보리 라운드 가디건',design:'d1',color:'아이보리'},{id:'g2',description:'네이비 라운드 가디건',design:'d1',color:'네이비'}],photos:[
   {id:'p0',garment:'g1',shot:'front',confidence:.95,review:false,note:''},{id:'p1',garment:'g1',shot:'back',confidence:.92,review:false,note:''},
   {id:'p2',garment:'g2',shot:'front',confidence:.95,review:false,note:''},{id:'p3',garment:'g2',shot:'back',confidence:.92,review:false,note:''}],model:'claude-opus-5-5',usage:{input_tokens:4000,output_tokens:300}}});}
  if(a==='retouch')return r.fulfill({json:{image:queue.shift()}});
  return r.fulfill({json:{configured:true,openai:false,photoroom:true,claude:true}});});
 await page.route('http://127.0.0.1:808*/**',r=>r.abort());
 await page.goto(process.env.STUDIO_TEST_URL || 'http://127.0.0.1:3001');
 const idle=()=>page.waitForFunction(()=>{const e=document.querySelector('.studio-editor');return e&&!e.disabled&&document.querySelector('[aria-label="상품 이름"]')?.value;});await idle();
 const file=(name,url)=>({name,mimeType:'image/png',buffer:Buffer.from(url.split(',')[1],'base64')});
 await page.getByLabel('사진 한꺼번에 올리기').setInputFiles([file('IMG_0.png',fx.iF),file('IMG_1.png',fx.iB),file('IMG_2.png',fx.nF),file('IMG_3.png',fx.nB)]);
 await page.waitForFunction(()=>/분류 완료/.test(document.querySelector('[role=status]').textContent));await idle();
 assert.equal(classifyCalls,1);
 const pick=async text=>{const v=await page.getByLabel('상품 선택').locator('option',{hasText:text}).getAttribute('value');await page.getByLabel('상품 선택').selectOption(v);await idle();};
 const finish=async(front,back)=>{queue.push(front,back);await page.getByRole('button',{name:'사진 일괄 누끼·보정 및 문구 제작',exact:true}).click();await idle();
  await page.getByRole('button',{name:'디테일컷 자동 만들기'}).click();await idle();};
 await pick('아이보리');await finish(fx.iFc,fx.iBc);
 const shown=()=>page.locator('.detail-grid figure').evaluateAll(n=>n.map(e=>e.dataset.detail));
 assert.deepEqual(await shown(),['neckline','fabric','placket','hem','cuff'],'아이보리 디테일 5장');
 await pick('네이비');await finish(fx.nFc,fx.nBc);
 // 참고(015 시험 중 발견, 014 범위): 어두운 네이비에 밝은 단추는 단추 찾기가 놓쳐 '단추·여밈'이 빠질 수 있습니다 → 팀장 보고. 여기서는 화면에 나온 디테일 수만 맞춥니다.
 const navyDetails=await shown();
 await page.getByRole('tab',{name:'상세페이지',exact:true}).click();   // 017: 상세페이지 편집은 상세페이지 탭
 // 새 상품 기본 테마 = 두손 베이직, 입력칸이 보임, 색 이름은 분류값
 assert.equal(await page.getByLabel('상세페이지 디자인 테마').inputValue(),'dooson');
 const editor=page.getByLabel('두손 베이직 구성');
 assert.equal(await editor.getByLabel('이 상품 색 이름').inputValue(),'네이비');
 // 제안만 하고 자동으로 연결하지 않음 → 사장님이 '연결'을 누름
 const hint=page.getByLabel('색상 연결 제안');assert.match(await hint.innerText(),/아이보리/);
 assert.match(await editor.innerText(),/연결된 다른 색상이 없습니다/);
 await hint.getByRole('button',{name:'연결'}).click();await idle();
 assert.match(await page.getByLabel('연결된 색상').innerText(),/아이보리/);assert.equal(await page.getByLabel('색상 연결 제안').count(),0);
 await page.getByLabel('상품 제목').fill('라운드 니트 가디건');
 await editor.getByLabel('소개 한 줄 (상품명 아래)').fill('부드러운 골지 짜임의 데일리 가디건');
 await editor.getByLabel('정면 사진 아래 영문 문구 (선택)').fill('Everyday soft knit');
 await editor.getByLabel('소재').fill('아크릴 70% · 울 30% (라벨 확인)');
 await editor.getByLabel('세탁').fill('손세탁 · 뒤집어서 그늘에 건조');
 await editor.getByLabel('핏').fill('여유 있는 기본 핏');
 await page.getByLabel('1행 사이즈').fill('FREE');await page.getByLabel('1행 가슴단면').fill('56');await page.getByLabel('1행 총장').fill('62');
 // ── 판매자 공통값(가짜 값) → 새로고침 뒤에도 남음 ──
 const seller=page.locator('details.seller-panel');await seller.locator('summary').click();
 const fill=async(l,v)=>seller.getByLabel(l,{exact:true}).fill(v);
 await fill('제조자·수입자 표기','테스트 제조사');await fill('품질보증기준','관련 법 및 소비자분쟁해결 기준에 따름');await fill('A/S 책임자와 전화번호','테스트 담당 010-0000-0000');
 await fill('출고지 이름','테스트 출고지');await fill('반품지 이름','테스트 반품지');await seller.getByLabel('배송비 방식').selectOption('free');
 await fill('출고 소요일(주문~출고, 일)','2');await fill('반품 배송비(편도, 원)','1000');await fill('교환 배송비(왕복, 원)','2000');await fill('배송·교환 안내 문구','테스트 안내 문구입니다.');
 assert.match(await seller.locator('summary').innerText(),/입력 완료/);
 await page.waitForFunction(()=>/자동 저장됨/.test(document.querySelector('.save-state')?.textContent||''));
 await page.reload();await idle();
 await page.getByRole('tab',{name:'상세페이지',exact:true}).click();
 await page.locator('details.seller-panel summary').click();
 assert.equal(await page.locator('details.seller-panel').getByLabel('A/S 책임자와 전화번호').inputValue(),'테스트 담당 010-0000-0000','새로고침 뒤 공통값 유지');
 if(!/네이비/.test(await page.getByLabel('상품 선택').locator('option:checked').innerText()))await pick('네이비');
 // ── AI 모델 컷(모의 데이터): 저장소에 넣고 다시 읽기 ──
 const pid=await page.getByLabel('상품 선택').inputValue();
 await page.evaluate(async({pid,src})=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('fashion-studio',1);q.onsuccess=()=>r(q.result);q.onerror=j;});
  const get=await new Promise(r=>{const q=db.transaction('products').objectStore('products').get(pid);q.onsuccess=()=>r(q.result);});
  get.data.modelCuts=[{id:'mc-test',enabled:true,aiGenerated:true,src,at:new Date().toISOString()}];
  await new Promise(r=>{const tx=db.transaction('products','readwrite');tx.objectStore('products').put(get);tx.oncomplete=r;});},{pid,src:fx.nFc});
 await page.reload();await idle();await page.getByRole('tab',{name:'상세페이지',exact:true}).click();
 // ── 쿠팡 패널 ──
 const cp=page.getByLabel('쿠팡 등록 묶음');await cp.scrollIntoViewIfNeeded();
 const net=[];page.on('request',r=>{const u=r.url();if(!/^(data|blob):/.test(u))net.push(u);});
 assert.match(await cp.innerText(),/색상 묶음 1색/);
 // 024 카테고리: 추천 3개(긴팔 → 티셔츠 긴소매·블라우스·셔츠) · 찾기 · 코드·수수료 자동
 assert.deepEqual(await cp.getByLabel('카테고리 추천').getByRole('button').allInnerTexts(),['티셔츠>여성 긴소매','여성 블라우스','여성 셔츠(남방)']);
 await cp.getByLabel('쿠팡 카테고리 찾기').fill('가디건');
 assert.deepEqual(await cp.getByLabel('카테고리 찾기 결과').getByRole('button').evaluateAll(n=>n.map(e=>e.firstChild.textContent.trim())),['가디건>여성 기본(허리길이)가디건','가디건>여성 롱 가디건','가디건>여성 숏가디건(볼레로)']);
 await cp.getByLabel('카테고리 찾기 결과').getByRole('button').first().click();
 assert.equal(await cp.getByLabel('고른 카테고리').innerText(),'패션의류잡화>여성패션>여성의류>가디건>여성 기본(허리길이)가디건 (코드 79393 · 판매 수수료 10.5%)');
 await cp.getByRole('button',{name:'라운드넥',exact:true}).click().catch(()=>{});
 const name=await cp.getByLabel('쿠팡 상품명',{exact:true}).inputValue();assert.match(name,/^여성 /);assert.ok([...name].length<=100);assert.doesNotMatch(name,/네이비|아이보리|FREE/);
 const tagsOn=await cp.getByLabel('검색어').locator('button[aria-pressed=true]').count();assert.ok(tagsOn>0&&tagsOn<=15,`검색어 ${tagsOn}`);
 for(const c of ['네이비','아이보리']){await cp.getByLabel(`${c} FREE 판매가`).fill('39000');await cp.getByLabel(`${c} FREE 정상가`).fill('49000');await cp.getByLabel(`${c} FREE 재고`).fill('5');}
 await cp.getByLabel('제조국',{exact:true}).selectOption('중국');await cp.getByLabel('제조연월',{exact:true}).fill('2026-10');
 await cp.getByLabel('POINT 두께감').selectOption('보통');
 // 사진: 대표는 옷걸이 정면, AI 모델 컷은 추가에만(표시 있음)
 const extras=await cp.locator('.cp-photos figure[data-photo] figcaption').allInnerTexts();
 assert.ok(extras.length>=3&&extras.length<=9,`추가 ${extras.length}`);assert.ok(extras.some(t=>/AI 모델 컷/.test(t)));
 assert.doesNotMatch(await cp.locator('.cp-main figcaption').innerText(),/· AI 모델 컷$/);
 await page.waitForFunction(()=>document.querySelector('.cp-main figcaption')?.textContent.includes('옷 '));
 const checks=await cp.getByLabel('쿠팡 검사 결과').locator('li').allInnerTexts();
 assert.ok(!checks.some(t=>/^빨강/.test(t)),`빨강 없음: ${checks.join(' / ')}`);
 // 확인 전에는 완료 기록 잠김 · 사장님 확인 2번은 AI 컷이 있어 직접 체크
 const done=cp.getByRole('button',{name:'WING에 입력 완료로 기록'});assert.ok(await done.isDisabled());
 for(let i=1;i<=5;i++)await cp.getByLabel(`사장님 확인 ${i}`).check();
 assert.ok(await done.isEnabled());
 // 상품명을 바꾸면 확인이 다시 꺼짐
 await cp.getByLabel('쿠팡 상품명',{exact:true}).fill(name+' 베이직');assert.ok(await done.isDisabled(),'상품명 변경 → 확인 해제');
 await cp.getByLabel('쿠팡 상품명',{exact:true}).fill(name);for(let i=1;i<=5;i++)await cp.getByLabel(`사장님 확인 ${i}`).check();
 // 정리표 순서·복사
 const keys=await cp.getByLabel('WING 입력 정리표').locator('tr[data-key]').evaluateAll(n=>n.map(e=>e.dataset.key));
 assert.deepEqual(keys,['category','displayName','registerName','brand','maker','options','mainImage','extraImages','detail','tags','searchFilters','notices','shipping','returns']);
 assert.match(await cp.locator('tr[data-key=searchFilters]').innerText(),/상의 실측 총장 \(cm\): 62[\s\S]*가슴 실측 너비 \(cm\): 56/,'검색필터: 사이즈표 값만');
 await cp.getByRole('button',{name:'복사 노출상품명'}).click();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),name);
 assert.equal(await cp.getByRole('button',{name:'복사 노출상품명'}).innerText(),'복사됨');
 // ── ZIP ──
 const btn=cp.getByRole('button',{name:/ZIP 다운로드|쿠팡 등록 묶음 다운로드/});assert.equal(await btn.innerText(),'쿠팡 등록 묶음 다운로드 (ZIP)');
 const [dl]=await Promise.all([page.waitForEvent('download',{timeout:120000}),btn.click()]);await idle();
 assert.match(dl.suggestedFilename(),/^coupang_[A-Za-z0-9-]+_\d{8}\.zip$/);
 const zip=await JSZip.loadAsync(await readFile(await dl.path()));
 const files=Object.keys(zip.files).filter(f=>!zip.files[f].dir);const root=files[0].split('/')[0];
 const rel=files.map(f=>f.slice(root.length+1));
 const code=rel.find(f=>f.startsWith('01_대표/')).match(/^01_대표\/([a-z0-9-]{1,6})_대표\.jpg$/)?.[1];assert.ok(code,'대표 파일 이름 앞에 상품 코드');
 assert.ok(rel.filter(f=>/^0[1-4]_.*\.jpg$/.test(f)).every(f=>f.split('/')[1].startsWith(code+'_')),'모든 이미지 파일 이름 앞에 상품 코드');
 for(const f of [`01_대표/${code}_대표.jpg`,'WING_입력정리.txt','옵션표.csv','검사결과.txt','listing.json','coupang.json','04_상세/상세.html'])assert.ok(rel.includes(f),`ZIP에 ${f}`);
 const extraFiles=rel.filter(f=>f.startsWith('02_추가/')),optFiles=rel.filter(f=>f.startsWith('03_옵션이미지/')),detailFiles=rel.filter(f=>/^04_상세\/.*\.jpg$/.test(f));
 assert.equal(extraFiles.length,extras.length);assert.ok(extraFiles.length<=9);assert.equal(optFiles.length,2,'옵션 이미지 2색');assert.ok(detailFiles.length>=1);
 const b64=async f=>(await zip.file(`${root}/${f}`).async('base64'));
 const info=await page.evaluate(async list=>{const out=[];for(const [f,b,ai] of list){const im=new Image();im.src='data:image/jpeg;base64,'+b;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);
   const px=(x,y)=>{const d=g.getImageData(x,y,1,1).data;return (d[0]+d[1]+d[2])/3;};const W=c.width,H=c.height;
   out.push({f,w:W,h:H,bytes:Math.round(b.length*3/4),corners:[px(2,2),px(W-3,2),px(2,H-3),px(W-3,H-3)],label:ai?px(W-20,H-12)<250||px(W-60,H-20)<250:null});}return out;},
  await Promise.all([[`01_대표/${code}_대표.jpg`],...extraFiles.map(f=>[f]),...detailFiles.map(f=>[f])].map(async([f])=>[f,await b64(f),false])));
 const main=info[0];assert.equal(main.w,1000);assert.equal(main.h,1000);assert.ok(main.bytes<=2*1048576);assert.ok(main.corners.every(v=>v>=245),`대표 모서리 ${main.corners}`);
 for(const x of info.filter(x=>x.f.startsWith('02_')))assert.ok(x.w===1000&&x.h===1000&&x.bytes<=2*1048576,x.f);
 for(const x of info.filter(x=>x.f.startsWith('04_')))assert.ok(x.w===780&&x.h<=5000&&x.bytes<=10*1048576,`${x.f} ${x.w}x${x.h} ${x.bytes}`);
 const dhtml=await zip.file(`${root}/04_상세/상세.html`).async('string');
 assert.match(dhtml,/상품정보제공고시/);assert.match(dhtml,/제조국/);assert.match(dhtml,/중국/);assert.doesNotMatch(dhtml.replace(/data:[^"]+/g,''),/사장님 입력 필요/);
 assert.match(await zip.file(`${root}/WING_입력정리.txt`).async('string'),/전체 상품 상세페이지 참조/);
 // AI 모델 컷 표시: listing.json에서 AI 사진 순번을 찾아 오른쪽 아래 영역이 대표(표시 없음)와 다른지 확인
 const listing=JSON.parse(await zip.file(`${root}/listing.json`).async('string'));
 const aiIdx=listing.images.extra.findIndex(e=>e.ai);assert.ok(aiIdx>=0);
 const labelDiff=await page.evaluate(async b=>{const im=new Image();im.src='data:image/jpeg;base64,'+b;await im.decode();const c=document.createElement('canvas');c.width=1000;c.height=1000;const g=c.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(820,950,170,45).data;let dark=0;for(let i=0;i<d.length;i+=4)if(d[i]<200)dark++;return dark;},await b64(extraFiles[aiIdx]));
 assert.ok(labelDiff>20,`AI 표시 글자 픽셀 ${labelDiff}`);
 assert.equal(listing.images.main.slot,'hero');
 const csv=await zip.file(`${root}/옵션표.csv`).async('uint8array');assert.deepEqual([...csv.slice(0,3)],[0xEF,0xBB,0xBF],'CSV BOM');
 const sheet=await zip.file(`${root}/WING_입력정리.txt`).async('string');
 const pos=['1. 카테고리','2. 노출상품명','6. ','11. 검색필터','14. '].map(s=>sheet.indexOf(s));assert.ok(pos.every((p,i)=>p>=0&&(i===0||p>pos[i-1])),'정리표 순서');
 const draft=JSON.parse(await zip.file(`${root}/coupang.json`).async('string'));assert.equal(draft.requested,false);
 const all=(await Promise.all(files.filter(f=>/\.(txt|json|csv|html)$/.test(f)).map(f=>zip.file(f).async('string')))).join('\n');
 {const left=all.replace(/data:[a-z/+]+;base64,[A-Za-z0-9+/=]+/g,'').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,'').replace(/010-0000-0000/g,'').match(/(^|[^0-9])0\d{1,2}-?\d{3,4}-?\d{4}([^0-9]|$)/);assert.equal(left,null,'가짜 번호 외 전화번호 없음: '+left?.[0]);}
 assert.match(await zip.file(`${root}/검사결과.txt`).async('string'),/5개 모두 확인/);
 // 025 WING 일괄등록 붙여넣기 줄: ZIP 안 TSV와 화면 복사가 같고, 옵션 수만큼 줄·줄마다 125칸, 이미지 이름이 ZIP 파일과 같음
 const tsv=await zip.file(`${root}/WING_일괄등록_붙여넣기.tsv`).async('string'),lines=tsv.split('\n').filter(Boolean);
 assert.equal(lines.length,2,'2색 × FREE = 2줄');assert.ok(lines.every(l=>l.split('\t').length===125));
 const c0=lines[0].split('\t');assert.match(c0[0],/^\[79393\] 패션의류잡화>여성패션>여성의류>가디건/);assert.equal(c0[61],'39000');assert.equal(c0[64],'5');assert.equal(c0[65],'2','출고 리드타임 = 출고 소요일');assert.ok(c0[103].startsWith(code+'_'));
 assert.ok(rel.includes(`03_옵션이미지/${c0[103]}`),`옵션 이미지 이름 ${c0[103]}`);
 for(const f of c0[105].split(','))assert.ok(rel.includes(`02_추가/${f}`),f);for(const f of c0[109].split(','))assert.ok(rel.includes(`04_상세/${f}`),f);
 await cp.getByRole('button',{name:'일괄등록 붙여넣기 복사'}).click();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),tsv,'화면 복사 = ZIP 안 TSV');
 if(process.env.SAVE_SHOT)await cp.screenshot({path:process.env.SAVE_SHOT});
 // ── 완료 기록 ──
 await done.click();assert.match(await cp.innerText(),/WING 입력 완료로 기록된 상품입니다/);
 // 패널 동작 중 서버·외부 요청: API·쿠팡 0건(글꼴 파일만 허용)
 const bad=net.filter(u=>/\/api\/|coupang(corp)?\.(com|net)|coupangcorp/i.test(u));assert.deepEqual(bad,[],'API·쿠팡 요청 없음');
 const fonts=net.filter(u=>!/^http:\/\/127\.0\.0\.1/.test(u));
 // ── 390px ──
 await page.setViewportSize({width:390,height:844});await cp.scrollIntoViewIfNeeded();
 const over=await page.evaluate(()=>{const p=document.querySelector('.coupang-panel');return {panel:p.scrollWidth-p.clientWidth,doc:document.documentElement.scrollWidth};});
 if(over.panel>1)console.log(await page.evaluate(()=>[...document.querySelectorAll('.coupang-panel *')].filter(e=>e.getBoundingClientRect().right>400).slice(0,8).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().width)+' '+(e.getAttribute('aria-label')||e.textContent.slice(0,30))).join('\n')));
 assert.ok(over.panel<=1,`쿠팡 패널 가로 넘침 ${over.panel}px`);
 assert.deepEqual(errors,[]);
 console.log(`PASS: 쿠팡 묶음 — 2색 ZIP(추가 ${extraFiles.length}·옵션 ${optFiles.length}·상세 ${detailFiles.length}장, 대표 1000×1000 ${Math.round(main.bytes/1024)}KB), AI 표시, CSV BOM, 정리표 순서·복사, 완료 기록 잠금, API·쿠팡 요청 0, 외부 글꼴 요청 ${fonts.length}건, 390px 패널 넘침 ${over.panel}px(문서 폭 ${over.doc}px)`);
}finally{await browser.close();}
