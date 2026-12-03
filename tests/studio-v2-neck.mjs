// 026 실사진 피드백(아가일 니트 정면): 옷걸이 지우기가 앞 목선 너머 뒷판 안쪽(갈색 니트)까지 지워 흰 구멍 → 예전엔 '너무 넓어 건너뜀'.
// 합성 사진으로 재현: 뒷목 안쪽이 채워지고 'AI로 채운 부분' 빨간 테두리 비교가 나오는지, IOPaint 꺼지면 경고만인지. 유료 호출 없음.
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
const REAL=process.env.REAL_IOPAINT==='1';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox']});
try{
 const page=await (await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true})).newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('about:blank');
 const K=2.6;
 const fx=await page.evaluate(K=>{
  const draw=wall=>{const W=Math.round(600*K),H=Math.round(800*K),c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),r=(x0,y0,x1,y1,col)=>{g.fillStyle=col;g.fillRect(Math.round(x0*K),Math.round(y0*K),Math.round((x1-x0+1)*K),Math.round((y1-y0+1)*K));};
   if(wall)r(0,0,599,799,'#d9d2c4');
   r(297,30,302,113,'#aaaaaf');                                  // 고리 줄기
   r(140,112,460,760,'#ece4d4');for(let y=112;y<760;y+=3)r(140,y,460,y,'#e2d9c6');   // 니트(결)
   r(225,112,375,200,'#7a5535');                                // 앞 목선 너머 뒷판 안쪽(갈색 니트 — 나무 옷걸이와 비슷한 색)
   r(190,104,410,122,'#78502d');                                 // 옷걸이 바(어깨 위·목 구멍을 가로지름)
   r(128,114,139,122,'#78502d');r(461,114,472,122,'#78502d');   // 어깨 밖 바 끝
   return c.toDataURL('image/png');};
  return {raw:draw(true),cut:draw(false)};
 },K);
 let retouches=0;
 await page.route('**/api/studio?*',async r=>{const a=new URL(r.request().url()).searchParams.get('action');
  if(a==='retouch'){retouches++;return r.fulfill({json:{image:fx.cut}});}
  return r.fulfill({json:{configured:true,openai:false,photoroom:true,claude:true}});});
 let iopaintOn=true,inpaints=0;
 await page.route('http://127.0.0.1:8081/**',r=>r.abort());
 await page.route('http://127.0.0.1:8080/**',async r=>{
  if(!iopaintOn)return r.abort();
  if(REAL)return r.continue();
  const u=new URL(r.request().url());
  if(u.pathname==='/api/v1/model')return r.fulfill({json:{name:'lama'}});
  if(u.pathname==='/api/v1/inpaint'){inpaints++;const b=JSON.parse(r.request().postData());return r.fulfill({contentType:'image/png',body:Buffer.from(b.image.split(',')[1],'base64')});}
  return r.fulfill({status:404,body:''});});
 if(REAL)page.on('request',q=>{if(q.url().endsWith('/api/v1/inpaint'))inpaints++;});
 await page.goto(process.env.STUDIO_TEST_URL || 'http://127.0.0.1:3001');
 const idle=()=>page.waitForFunction(()=>{const e=document.querySelector('.studio-editor');return e&&!e.disabled&&document.querySelector('[aria-label="상품 이름"]')?.value;},null,{timeout:240000});await idle();
 await page.getByLabel('hero 사진 선택',{exact:true}).setInputFiles({name:'hero.png',mimeType:'image/png',buffer:Buffer.from(fx.raw.split(',')[1],'base64')});await idle();
 await page.getByRole('button',{name:'사진 일괄 누끼·보정 및 문구 제작',exact:true}).click();await idle();
 const panel=page.locator('section.restore-panel');
 const text=await panel.innerText();
 assert.match(text,/뒷목 안쪽 \d+px — AI로 채운 부분/,text);assert.doesNotMatch(text,/너무 넓어 건너뜀/);
 assert.ok(await panel.getByAltText('옷걸이 정면 AI로 채운 부분').isVisible(),'빨간 테두리 비교');
 assert.match(text,/뒷목 안쪽\(앞 목선 너머 뒷판 안쪽\)은 옷걸이와 함께 지워진 자리라 IOPaint로 채웠습니다/);
 const red=await page.evaluate(async()=>{const el=document.querySelector('[alt="옷걸이 정면 AI로 채운 부분"]');const im=new Image();im.src=el.src;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>200&&d[i+1]<80&&d[i+2]<80)n++;return n;});
 assert.ok(red>30,`빨간 테두리 픽셀 ${red}`);
 if(process.env.SAVE_DIR){const {writeFile}=await import('node:fs/promises');for(const [alt,name] of [['옷걸이 정면 복원 전','before'],['옷걸이 정면 복원 후','after'],['옷걸이 정면 AI로 채운 부분','marked']]){const u=await panel.getByAltText(alt).getAttribute('src');await writeFile(`${process.env.SAVE_DIR}/neck-${name}.png`,Buffer.from(u.split(',')[1],'base64'));}}
 // 최종 사진: 뒷목 안쪽이 흰 구멍이 아님(옷 영역 기준 좌표)
 const probe=async pts=>page.evaluate(async pts=>{const src=document.querySelector('[data-slot="hero"] .final-zone img').src;const im=new Image();im.src=src;await im.decode();
  const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);
  const d=g.getImageData(0,0,c.width,c.height).data;let x0=c.width,x1=-1,y0=c.height,y1=-1;
  for(let y=0;y<c.height;y+=2)for(let x=0;x<c.width;x+=2){const i=(y*c.width+x)*4;if(d[i]<245||d[i+1]<245||d[i+2]<245){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
  const X=x=>Math.round(x0+(x-140)/320*(x1-x0)),Y=y=>Math.round(y0+(y-112)/648*(y1-y0));
  return pts.map(([x,y])=>[...g.getImageData(X(x),Y(y),1,1).data]);},pts);
 const isBg=p=>p[0]>=250&&p[1]>=250&&p[2]>=250;
 let [neck,body]=await probe([[300,150],[300,400]]);
 assert.ok(!isBg(neck),`뒷목 안쪽 채움 ${neck}`);assert.ok(!isBg(body));
 assert.ok(inpaints>=1);
 // 빨간 테두리는 비교 화면에만: 최종본(화면)·완성본 PNG 다운로드·채널별 ZIP 사진에 빨간 픽셀이 없음
 const redIn=async url=>page.evaluate(async u=>{const im=new Image();im.src=u;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>200&&d[i+1]<80&&d[i+2]<80)n++;return n;},url);
 assert.equal(await redIn(await page.locator('[data-slot="hero"] .final-zone img').getAttribute('src')),0,'최종본에 빨간 테두리 없음');
 const stage=await page.evaluate(()=>[...document.querySelectorAll('[data-slot="hero"] img')].map(i=>i.src).filter(s=>s.startsWith('data:')||s.startsWith('blob:')));
 for(const u of stage)assert.equal(await redIn(u),0,'정면 칸 모든 사진(원본·1차·최종)에 빨간 테두리 없음');
 await page.getByRole('tab',{name:'상세페이지',exact:true}).click();
 const [dl]=await Promise.all([page.waitForEvent('download',{timeout:120000}),page.getByRole('button',{name:/채널별 묶음 다운로드/}).click()]);await idle();
 const JSZip=(await import('jszip')).default,{readFile}=await import('node:fs/promises');
 const zip=await JSZip.loadAsync(await readFile(await dl.path()));let checked=0;
 for(const f of Object.keys(zip.files).filter(f=>f.endsWith('.jpg'))){assert.equal(await redIn('data:image/jpeg;base64,'+await zip.file(f).async('base64')),0,`채널 사진 ${f}에 빨간 테두리 없음`);checked++;}
 assert.ok(checked>0,'채널 사진 검사');
 await page.getByRole('tab',{name:'원본 보정',exact:true}).click();
 // IOPaint 꺼짐 → 경고만(흰 자리 그대로), 유료 대체 없음
 const before=retouches;iopaintOn=false;
 await panel.getByLabel('옷걸이 정면 옷걸이 자리 복원').uncheck();await idle();
 await panel.getByLabel('옷걸이 정면 옷걸이 자리 복원').check();await idle();
 assert.match(await panel.innerText(),/확인 필요[\s\S]*PC IOPaint 필요/);
 [neck]=await probe([[300,150]]);assert.ok(isBg(neck),`IOPaint 꺼지면 흰 자리 그대로 ${neck}`);
 assert.equal(retouches,before,'유료 호출 없음');
 assert.deepEqual(errors,[]);
 console.log(`PASS: 026 back-neck inner area (${REAL?'real IOPaint':'mock IOPaint'}) — not skipped as too wide, filled (AI로 채운 부분, red outline ${red}px in the compare view only — none in the final cut, slot images or ${checked} channel ZIP photos), note shown; IOPaint off → 확인 필요 and the white area stays, no paid calls`);
}finally{await browser.close();}
