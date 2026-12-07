// 028 사장님 결정: 옷걸이 v2 자동 보정의 1차 누끼 기본 = Photoroom. BiRefNet이 꺼져 있어도 시작되고(2차용 IOPaint만 필요),
// 컷마다 Photoroom 1회, 예상 비용 표시, 다시 보정해도 저장된 Photoroom 결과를 써서 재과금 0. 모든 API는 모의(비용 없음).
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox']});
try{
 const page=await (await browser.newContext({viewport:{width:1440,height:1000}})).newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const calls={retouch:0,remove:0,inpaint:0,defects:0};let cuts={};
 await page.route('**/api/studio?*',async r=>{const a=new URL(r.request().url()).searchParams.get('action');
  if(a==='retouch'){calls.retouch++;const img=r.request().postDataJSON().image;return r.fulfill({json:{image:cuts[img]||Object.values(cuts)[0]}});}
  if(a==='defects'){calls.defects++;const b=r.request().postDataJSON();return r.fulfill({json:{model:'claude-opus-5-5',level:b.level,usage:{input_tokens:1000,output_tokens:100},regions:[]}});}
  if(a==='credits')return r.fulfill({json:{available:600,subscription:1000}});
  return r.fulfill({json:{configured:true,openai:false,photoroom:true,claude:true}});});
 await page.route('http://127.0.0.1:8081/**',r=>{if(r.request().url().includes('/remove'))calls.remove++;return r.abort();});   // BiRefNet 꺼짐(연결 확인만 실패, 누끼 요청은 세기)
 await page.route('http://127.0.0.1:8080/**',async r=>{const u=r.request().url();                    // IOPaint 켜짐(모의)
  if(u.endsWith('/api/v1/model'))return r.fulfill({json:{name:'lama'}});
  if(u.endsWith('/api/v1/inpaint')){calls.inpaint++;const img=r.request().postDataJSON().image;return r.fulfill({body:Buffer.from(img.split(',')[1],'base64'),contentType:'image/png'});}
  return r.fulfill({status:404,body:''});});
 await page.goto(process.env.STUDIO_TEST_URL || 'http://127.0.0.1:3001');
 const idle=(t=180000)=>page.waitForFunction(()=>{const e=document.querySelector('.studio-editor');return e&&!e.disabled&&document.querySelector('[aria-label="상품 이름"]')?.value;},null,{timeout:t});await idle();
 // 사진(벽 배경 + 옷) · Photoroom 모의 결과(투명 배경 옷)
 const fx=await page.evaluate(()=>{const m=(bg,col)=>{const c=document.createElement('canvas');c.width=600;c.height=800;const g=c.getContext('2d');if(bg){g.fillStyle=bg;g.fillRect(0,0,600,800);}g.fillStyle=col;g.fillRect(120,120,360,600);for(let y=130;y<700;y+=6){g.fillStyle='rgba(0,0,0,.05)';g.fillRect(120,y,360,2);}return c.toDataURL('image/png');};
  const wall='rgb(220,215,205)';return {hero:{src:m(wall,'rgb(170,120,100)'),cut:m(null,'rgb(170,120,100)')},back:{src:m(wall,'rgb(160,115,95)'),cut:m(null,'rgb(160,115,95)')}};});
 for(const k of ['hero','back'])await page.getByLabel(`${k} 사진 선택`,{exact:true}).setInputFiles({name:`${k}.png`,mimeType:'image/png',buffer:Buffer.from(fx[k].src.split(',')[1],'base64')}),await idle();
 // 앱이 Photoroom에 보내는 사진(수평·크기 처리 후)을 알 수 없어, 요청 순서대로 정면→후면 결과를 돌려줍니다.
 let order=0;await page.unroute('**/api/studio?*');
 await page.route('**/api/studio?*',async r=>{const a=new URL(r.request().url()).searchParams.get('action');
  if(a==='retouch'){calls.retouch++;return r.fulfill({json:{image:[fx.hero.cut,fx.back.cut][order++%2]}});}
  if(a==='defects'){calls.defects++;const b=r.request().postDataJSON();return r.fulfill({json:{model:'claude-opus-5-5',level:b.level,usage:{input_tokens:1000,output_tokens:100},regions:[]}});}
  if(a==='credits')return r.fulfill({json:{available:600,subscription:1000}});
  return r.fulfill({json:{configured:true,openai:false,photoroom:true,claude:true}});});
 // 자동 보정은 저장된 상품을 읽으므로 자동 저장이 끝나길 기다림
 await page.waitForTimeout(300);await page.waitForFunction(()=>document.querySelector('.save-state')?.textContent==='자동 저장됨');
 const panel=page.getByLabel('자동 보정');
 await panel.locator('summary').first().click();
 const name=await page.getByLabel('상품 이름').inputValue();
 await panel.getByLabel(`자동 보정 ${name}`).check();
 await panel.getByRole('button',{name:'자동 보정 준비 (예상 보기)'}).click();
 await panel.locator('.auto-plan').waitFor();
 const planText=await panel.locator('.auto-plan').innerText();
 assert.match(planText,/1차 누끼: Photoroom 2장/,planText);assert.match(planText,/Photoroom 예상 \$0\.20/);
 assert.match(planText,/BiRefNet 필요 없음\(누끼는 Photoroom\)/);assert.doesNotMatch(planText,/켜져야 시작할 수 있습니다/);
 const start=panel.getByRole('button',{name:'시작',exact:true});assert.ok(await start.isEnabled(),'BiRefNet이 꺼져 있어도 시작 가능');
 await start.click();
 await panel.locator('.auto-summary').waitFor({timeout:240000});
 assert.equal(calls.retouch,2,'컷마다 Photoroom 1회');assert.equal(calls.remove,0,'BiRefNet 호출 없음');
 assert.match(await panel.locator('.auto-summary').innerText(),/Photoroom 누끼 \$0\.20/);
 // 다시 보정(이미 보정한 컷도): 저장된 Photoroom 결과 재사용 → 예상 $0.00, 추가 호출 0
 await panel.getByLabel('이미 보정한 컷도 다시 보정').check();
 await panel.getByRole('button',{name:'자동 보정 준비 (예상 보기)'}).click();await panel.locator('.auto-plan').waitFor();
 assert.match(await panel.locator('.auto-plan').innerText(),/Photoroom 0장 · Photoroom 예상 \$0\.00/);
 await panel.getByRole('button',{name:'시작',exact:true}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.auto-summary').length&&!document.querySelector('.auto-plan'),null,{timeout:240000});
 await page.waitForTimeout(500);await idle();
 assert.equal(calls.retouch,2,'다시 보정해도 Photoroom 재과금 0');
 assert.deepEqual(errors,[]);
 console.log(`PASS: 028 auto-fix default Photoroom — starts with BiRefNet off (needs only IOPaint), plan shows Photoroom 2장 $0.20, ${calls.retouch} Photoroom calls for 2 cuts, BiRefNet calls ${calls.remove}, redo → $0.00 and no new calls`);
}finally{await browser.close();}
