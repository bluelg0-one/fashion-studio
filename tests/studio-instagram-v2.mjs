// 023 인스타 1차(옷걸이 v2) 브라우저 검사: 캐러셀 순서 화면(포함·↑↓·N/10), 옷 높이 84%(1134px)·가로 994px, 모델컷에만 'AI 모델 컷' 글자,
// 해시태그 6개 → 게시 버튼 꺼짐·경고·서버 요청 0·'앞의 5개만 남기기', ZIP 파일 순서 = 화면 순서, 캡션 틀 3종·예시·직접 수정 후 틀 변경 확인 창·새로고침 후 틀 유지,
// 지금 게시(모의)도 같은 그림 함수. 실제 인스타·유료 호출 없음. 사진은 합성 그림(실제 상품 사진 아님).
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox']});
try{
 const ctx=await browser.newContext({viewport:{width:1280,height:1000},acceptDownloads:true});const page=await ctx.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const calls=[];
 await page.route('**/api/studio?*',r=>r.fulfill({json:{configured:true}}));
 await page.route('http://127.0.0.1:808*/**',r=>r.abort());
 await page.route('**/api/instagram?*',async r=>{const a=new URL(r.request().url()).searchParams.get('action'),body=r.request().postDataJSON?.()||null;calls.push({a,body});
  if(a==='status')return r.fulfill({json:{ready:true,token:true,storage:true,password:true}});
  if(a==='upload')return r.fulfill({json:{url:`https://x.public.blob.vercel-storage.com/instagram/${calls.filter(c=>c.a==='upload').length}.jpg`}});
  return r.fulfill({json:{id:'1',permalink:'https://www.instagram.com/p/TEST/',username:'testshop',count:body?.urls?.length||0}});});
 const url=process.env.STUDIO_TEST_URL || 'http://127.0.0.1:3001';
 await page.goto(url);
 const idle=()=>page.waitForFunction(()=>{const e=document.querySelector('.studio-editor');return e&&!e.disabled&&document.querySelector('[aria-label="상품 이름"]')?.value;});await idle();
 // ── 합성 상품을 저장소에 넣고 다시 열기 ──
 await page.evaluate(async()=>{
  const cv=(w,h,draw,bg='#fff')=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');if(bg){g.fillStyle=bg;g.fillRect(0,0,w,h);}draw(g);return c.toDataURL('image/png');};
  const tall=g=>{g.fillStyle='#555';g.fillRect(300,300,300,600);};            // 옷 높이 600px
  const wide=g=>{g.fillStyle='#556';g.fillRect(100,350,1000,200);};            // 가로로 넓은 옷
  const photo=(c1,c2)=>cv(800,1000,g=>{const gr=g.createLinearGradient(0,0,800,1000);gr.addColorStop(0,c1);gr.addColorStop(1,c2);g.fillStyle=gr;g.fillRect(0,0,800,1000);});
  const det=(id,d,color)=>({id,label:id,enabled:true,status:'done',source:null,image:cv(600,600,g=>{g.fillStyle=color;g.fillRect(0,0,600,600);}),cutout:null,derived:{from:'hero',detail:d}});
  const slots={hero:{id:'hero',label:'옷걸이 정면',enabled:true,status:'done',source:cv(900,1200,tall),image:cv(900,1200,tall),cutout:cv(900,1200,tall,null),stage1:null},
   back:{id:'back',label:'옷걸이 후면',enabled:true,status:'done',source:cv(1200,900,wide),image:cv(1200,900,wide),cutout:null},
   'd-cuff':det('d-cuff','cuff','#a33'),'d-hem':det('d-hem','hem','#3a3'),'d-neckline':det('d-neckline','neckline','#33a'),'d-fabric':det('d-fabric','fabric','#aa3')};
  const data={garment:'long-top',sizeRows:{'long-top':[{size:'FREE',chest:'56',length:'62'}]},texts:{headline:'라운드 니트 가디건',care:'손세탁'},slots,docTheme:'dooson',
   modelCuts:[{id:'m1',src:photo('#c9a','#679'),enabled:true,aiGenerated:true},{id:'m2',src:photo('#9ac','#976'),enabled:true,aiGenerated:true},{id:'m3',src:photo('#ac9','#697'),enabled:true,aiGenerated:true}]};
  const db=await new Promise((r,j)=>{const q=indexedDB.open('fashion-studio',1);q.onsuccess=()=>r(q.result);q.onerror=j;});
  await new Promise(r=>{const tx=db.transaction('products','readwrite');tx.objectStore('products').put({id:'p-igtest',name:'인스타 시험',data,updatedAt:Date.now()+60000});tx.oncomplete=r;});
 });
 await page.reload();await idle();
 assert.equal(await page.getByLabel('상품 이름').inputValue(),'인스타 시험');
 await page.getByRole('tab',{name:'상세페이지',exact:true}).click();
 const panel=page.locator('.instagram-panel');await panel.scrollIntoViewIfNeeded();
 const kinds=()=>panel.getByLabel('인스타 사진 순서').locator('li').evaluateAll(n=>n.map(e=>e.dataset.kind+(e.classList.contains('off')?'-off':'')));
 // ① 순서: 정면 → 모델 2(3개 중) → 디테일 3(넥라인→소재→밑단) → 후면 → 사이즈
 assert.deepEqual(await kinds(),['hero','model','model','detail','detail','detail','back','size']);
 assert.match(await panel.getByLabel('인스타 장 수').innerText(),/^8\/10장$/);
 const names=await panel.getByLabel('인스타 사진 순서').locator('.ig-slide-name').allInnerTexts();
 assert.match(names[3],/d-neckline/);assert.match(names[4],/d-fabric/);assert.match(names[5],/d-hem/);assert.match(names[1],/AI/);
 // 기본 해시태그 #wooahshop, 캡션에 AI 안내 줄(2~3번째)
 assert.match(await panel.getByLabel('인스타 해시태그').inputValue(),/^#wooahshop/);
 const cap=()=>panel.getByLabel('인스타 캡션').inputValue();
 assert.match(await cap(),/※ 2~3번째 사진은 AI로 만든 모델 착용 이미지입니다/);
 // ② 체크 해제·↑↓ → 번호·AI 줄이 따라 바뀜, 상품에 저장
 await panel.getByLabel('포함 AI 모델컷 2').uncheck();
 assert.match(await panel.getByLabel('인스타 장 수').innerText(),/^7\/10장$/);assert.match(await cap(),/※ 2번째 사진은/);
 await panel.getByRole('button',{name:'옷걸이 후면 위로'}).click();
 assert.deepEqual(await kinds(),['hero','model','model-off','detail','detail','back','detail','size']);
 for(let i=0;i<4;i++)await panel.getByRole('button',{name:'AI 모델컷 1 아래로'}).click();
 assert.match(await cap(),/※ 5번째 사진은/,'모델컷을 뒤로 옮기면 위치 번호도 바뀜');
 await panel.getByRole('button',{name:'사진 순서 처음대로'}).click();
 assert.deepEqual(await kinds(),['hero','model','model','detail','detail','detail','back','size']);
 // ③ 해시태그 6개 → 경고·게시 버튼 꺼짐·서버 요청 0 → 앞의 5개만 남기기
 await panel.getByLabel('인스타 게시 비밀번호').fill('pw');
 await panel.getByLabel('인스타 해시태그').fill('#wooahshop #니트가디건 #데일리룩 #출근룩 #가을코디 #여성의류');
 assert.match(await panel.getByLabel('해시태그 경고').innerText(),/해시태그는 5개까지만 올라갑니다\(지금 6개\)/);
 const pub=panel.getByRole('button',{name:'인스타그램에 지금 게시'});assert.ok(await pub.isDisabled());
 assert.ok(await panel.getByLabel('해시태그 추천').locator('button').first().isDisabled(),'5개가 차면 칩 흐림');
 assert.equal(calls.filter(c=>c.a==='publish'||c.a==='upload').length,0);
 await panel.getByRole('button',{name:'앞의 5개만 남기기'}).click();
 assert.equal(await panel.getByLabel('인스타 해시태그').inputValue(),'#wooahshop #니트가디건 #데일리룩 #출근룩 #가을코디');
 assert.equal(await panel.getByLabel('해시태그 경고').count(),0);assert.ok(await pub.isEnabled());
 await panel.getByLabel('인스타 해시태그').fill('#wooahshop');
 await panel.getByLabel('해시태그 추천').getByRole('button',{name:'#데일리룩'}).click();
 assert.equal(await panel.getByLabel('인스타 해시태그').inputValue(),'#wooahshop #데일리룩','칩을 누르면 추가');
 // ④ 캡션 틀: 신상 → 코디 제안(메모 비면 대체) → 메모 입력 → 예시 넣기
 await panel.getByLabel('인스타 상품명').fill('라운드 니트 가디건');
 assert.match(await cap(),/^NEW \| 라운드 니트 가디건/);
 await panel.getByLabel('캡션 틀 선택').getByRole('button',{name:'코디 제안'}).click();
 assert.doesNotMatch(await cap(),/이렇게 입어 보세요/);
 await panel.getByLabel('인스타 코디 메모 1').fill('청바지와 함께');
 assert.match(await cap(),/라운드 니트 가디건 하나로 이렇게 입어 보세요\n\n1\) 청바지와 함께/);
 await panel.getByRole('button',{name:'예시 보기'}).click();await panel.getByLabel('첫 줄 예시').getByRole('button').first().click();
 assert.equal(await panel.getByLabel('인스타 첫 줄').inputValue(),'출근룩 고민 끝, 이번 주 신상');assert.match(await cap(),/^출근룩 고민 끝, 이번 주 신상\n\n/);
 // 직접 고친 캡션에서 AI 줄을 지우면 게시 꺼짐 → 안내 줄 넣기
 await panel.getByLabel('인스타 캡션').fill('직접 쓴 캡션\n#wooahshop');
 assert.match(await panel.getByLabel('AI 안내 경고').innerText(),/AI 안내 줄을 넣어 주세요/);assert.ok(await pub.isDisabled());
 await panel.getByRole('button',{name:'안내 줄 넣기'}).click();
 assert.equal(await cap(),'직접 쓴 캡션\n※ 2~3번째 사진은 AI로 만든 모델 착용 이미지입니다. 색·디테일은 1번 실물 사진을 기준으로 봐 주세요.\n#wooahshop');assert.ok(await pub.isEnabled());
 // 직접 고친 상태에서 틀 바꾸기 → 확인 창(취소하면 그대로)
 let msg='';page.once('dialog',d=>{msg=d.message();d.dismiss();});
 await panel.getByLabel('캡션 틀 선택').getByRole('button',{name:'디테일·재입고'}).click();
 assert.match(msg,/틀을 바꾸면 직접 고친 캡션이 사라집니다/);assert.equal(await panel.getByLabel('캡션 틀 선택').getByRole('button',{name:'코디 제안'}).getAttribute('aria-pressed'),'true');
 page.once('dialog',d=>d.accept());
 await panel.getByLabel('캡션 틀 선택').getByRole('button',{name:'디테일·재입고'}).click();
 assert.match(await cap(),/CARE 손세탁/,'세탁은 상세페이지 값');
 // ⑤ ZIP: 파일 순서·개수 = 화면 순서, 옷 높이 84%·가로 994·AI 글자
 const [dl]=await Promise.all([page.waitForEvent('download',{timeout:120000}),panel.getByRole('button',{name:'사진·캡션 묶음 다운로드 (ZIP)'}).click()]);await idle();
 const zip=await JSZip.loadAsync(await readFile(await dl.path()));
 const jpgs=Object.keys(zip.files).filter(f=>f.endsWith('.jpg')).sort();
 assert.deepEqual(jpgs.map(f=>f.split('/').pop().replace(/^\d+_|\.jpg$/g,'')),(await kinds()).filter(k=>!k.endsWith('-off')));
 const b64=f=>zip.file(f).async('base64');
 const measure=await page.evaluate(async list=>{const out={};for(const [k,b] of list){const im=new Image();im.src='data:image/jpeg;base64,'+b;await im.decode();const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);
   const d=g.getImageData(0,0,c.width,c.height).data;let x0=1e9,y0=1e9,x1=-1,y1=-1;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const i=(y*c.width+x)*4;if(d[i]+d[i+1]+d[i+2]<600){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}}
   const lab=g.getImageData(c.width-260,c.height-82,240,42).data;let dark=0;for(let i=0;i<lab.length;i+=4){const v=(lab[i]+lab[i+1]+lab[i+2])/3;if(v<90)dark++;}
   out[k]={w:c.width,h:c.height,box:{x0,y0,x1,y1,w:x1-x0+1,h:y1-y0+1},labelDark:dark};}return out;},
  await Promise.all(jpgs.filter(f=>/(01_hero|_back|02_model)\.jpg$/.test(f)).map(async f=>[f.split('/').pop(),await b64(f)])));
 const hero=measure['01_hero.jpg'],back=Object.entries(measure).find(([k])=>k.endsWith('_back.jpg'))[1],model=measure['02_model.jpg'];
 assert.equal(hero.w,1080);assert.equal(hero.h,1350);
 assert.ok(Math.abs(hero.box.h-1134)<=6,`정면 옷 높이 ${hero.box.h}`);assert.ok(Math.abs((hero.box.y0+hero.box.y1)/2-675)<=4&&Math.abs((hero.box.x0+hero.box.x1)/2-540)<=4,`가운데 ${JSON.stringify(hero.box)}`);
 assert.ok(Math.abs(back.box.w-994)<=6,`넓은 옷 가로 ${back.box.w}`);
 assert.equal(hero.labelDark,0,'정면에는 AI 글자 없음');
 // 모델컷 오른쪽 아래: 흰 상자 위 진한 글자(#333)
 const modelLabel=await page.evaluate(async b=>{const im=new Image();im.src='data:image/jpeg;base64,'+b;await im.decode();const c=document.createElement('canvas');c.width=1080;c.height=1350;const g=c.getContext('2d');g.drawImage(im,0,0);
   const d=g.getImageData(1080-40-200,1350-40-42,200,42).data;let dark=0,light=0;for(let i=0;i<d.length;i+=4){const v=(d[i]+d[i+1]+d[i+2])/3;if(v<90)dark++;if(v>200)light++;}return {dark,light};},await b64(jpgs.find(f=>f.endsWith('02_model.jpg'))));
 assert.ok(modelLabel.dark>40&&modelLabel.light>500,`모델컷 AI 글자 ${JSON.stringify(modelLabel)}`);
 assert.ok(model.w===1080&&model.h===1350);
 const zcap=await zip.file(Object.keys(zip.files).find(f=>f.endsWith('caption.txt'))).async('string');assert.equal(zcap,await cap());
 // ⑥ 지금 게시(모의): 같은 그림 함수로 올린 장 수 = 화면 장 수, 해시태그 5개 이하
 page.once('dialog',d=>d.accept());await pub.click();await idle();
 const ups=calls.filter(c=>c.a==='upload'),pubs=calls.filter(c=>c.a==='publish');
 assert.equal(ups.length,jpgs.length);assert.equal(pubs.length,1);assert.equal(pubs[0].body.urls.length,jpgs.length);assert.ok((pubs[0].body.caption.match(/#\S+/g)||[]).length<=5);
 // 새로고침 뒤: 틀(디테일·재입고)·순서 저장 유지
 await page.waitForFunction(()=>document.querySelector('.save-state')?.textContent==='자동 저장됨');
 await page.reload();await idle();await page.getByRole('tab',{name:'상세페이지',exact:true}).click();
 assert.equal(await page.locator('.instagram-panel').getByLabel('캡션 틀 선택').getByRole('button',{name:'디테일·재입고'}).getAttribute('aria-pressed'),'true','새로고침 후 틀 유지');
 // 390px 가로 넘침 없음
 await page.setViewportSize({width:390,height:844});
 const over=await page.evaluate(()=>{const p=document.querySelector('.instagram-panel');return p.scrollWidth-p.clientWidth;});assert.ok(over<=1,`인스타 패널 넘침 ${over}`);
 if(process.env.SAVE_DIR){const fs=await import('node:fs/promises');for(const f of jpgs)await fs.writeFile(`${process.env.SAVE_DIR}/${f.split('/').pop()}`,Buffer.from(await b64(f),'base64'));}
 assert.deepEqual(errors,[]);
 console.log(`PASS: 인스타 v2 — 순서 8장(정면·모델2·디테일3·후면·사이즈), 포함/↑↓/처음대로, AI 줄 2~3→2→5, 해시태그 6개 경고·게시 꺼짐·요청 0·앞 5개 남기기·칩, 틀 3종·예시·AI 줄 넣기·확인 창, ZIP ${jpgs.length}장 = 화면 순서, 정면 옷 높이 ${hero.box.h}px(1134±6)·가운데, 넓은 옷 가로 ${back.box.w}px(994±6), AI 글자 모델컷에만, 지금 게시(모의) ${ups.length}장, 새로고침 후 틀 유지, 390px 넘침 0`);
}finally{await browser.close();}
