import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {buildListing} from '../src/utils/listing.js';
import {naverDraft, NAVER_HIDDEN, autoListing, naverDetailHtml} from '../src/utils/naverListing.js';
import {checkChannelHelper, coupangCheck, naverCheck, naverCreateDraft, naverUploadImages, naverOriginAreas, helperMessage, HELPER_OFF, DEFAULT_CHANNEL_URL} from '../src/utils/channelHelper.js';
import {DIR} from '../scripts/sync-iopaint-installer.mjs';
// 네이버 스마트스토어 연동(PC 채널 도우미). 네이버 실제 호출·유료 호출 없음. 판매자 값은 가짜 값만 씁니다.

const SELLER={maker:'상세페이지 참조',warranty:'관련 법 및 소비자분쟁해결기준에 따름',as:'고객센터 010-0000-0000',shipMode:'conditional',shipFee:3000,freeOver:50000,returnFee:3000,exchangeFee:6000};
const NAVER={leafCategoryId:'50000000',asPhone:'010-0000-0000',asGuide:'고객센터로 문의해 주세요',deliveryCompany:'CJGLS',originAreaCode:'00'};
const product=(id,color,prices)=>({id,name:`니트 ${color}`,data:{garment:'long-top',texts:{colorName:color,material:'면 100%',care:'손세탁'},
 sizeRows:{'long-top':[{size:'S',chest:'50',length:'60'},{size:'M',chest:'52',length:'62'}]},slots:{hero:{id:'hero',image:'h'}},coupang:{prices}}});
const full=()=>{const a=product('p-aaaaaa1','아이보리',{'p-aaaaaa1|S':{price:'29000',stock:'5'},'p-aaaaaa1|M':{price:'31000',stock:'3'}});return buildListing(a,[a],SELLER);};
const input={name:'여성 루즈핏 면 니트',detailHtml:'<p>상세</p>',imageUrls:{main:'https://shop-phinf.pstatic.net/main.jpg',extra:['https://shop-phinf.pstatic.net/b.jpg']},naver:NAVER};

test('naver draft: hidden from customers (SALE + 전시 중지), off Naver Shopping, options as 색상×사이즈 with extra price',()=>{
 const {payload,missing}=naverDraft(full(),input);
 assert.deepEqual(missing,[]);
 const o=payload.originProduct;
 assert.equal(o.statusType,'SALE','등록 때는 SALE만 가능(공식 명세)');
 assert.equal(payload.smartstoreChannelProduct.channelProductDisplayStatusType,NAVER_HIDDEN);
 assert.equal(payload.smartstoreChannelProduct.naverShoppingRegistration,false);
 assert.equal(payload.windowChannelProduct,undefined);
 assert.equal(o.salePrice,29000);assert.equal(o.stockQuantity,8);
 assert.deepEqual(o.detailAttribute.optionInfo.optionCombinations.map(c=>[c.optionName1,c.optionName2,c.price,c.stockQuantity]),[['아이보리','S',0,5],['아이보리','M',2000,3]]);
 assert.equal(o.images.representativeImage.url,input.imageUrls.main);
 assert.deepEqual(o.deliveryInfo.deliveryFee,{deliveryFeeType:'CONDITIONAL_FREE',baseFee:3000,deliveryFeePayType:'PREPAID',freeConditionalAmount:50000});
 assert.deepEqual(o.deliveryInfo.claimDeliveryInfo,{returnDeliveryFee:3000,exchangeDeliveryFee:6000});
 const w=o.detailAttribute.productInfoProvidedNotice;assert.equal(w.productInfoProvidedNoticeType,'WEAR');
 assert.equal(w.wear.material,'면 100%');assert.equal(w.wear.caution,'손세탁');assert.equal(w.wear.packDateType,'DIRECT','제조연월 모르면 직접입력(상세페이지 참조)');
});

test('naver draft: never invents values — empty material/price/category/AS come back as 사장님 입력 필요',()=>{
 const a=product('p-b','네이비',{'p-b|S':{price:'29000'}});a.data.texts.material='';
 const L=buildListing(a,[a],{...SELLER,maker:''});
 const {payload,missing}=naverDraft(L,{...input,naver:{...NAVER,leafCategoryId:'',asPhone:''}});
 assert.equal(payload,null);
 for(const k of ['leafCategoryId','prices','asPhone','material','maker'])assert.ok(missing.some(m=>m.key===k),k);
 assert.ok(naverDraft(full(),{...input,imageUrls:{}}).missing.some(m=>m.key==='mainImage'),'대표 이미지는 네이버 업로드 주소가 있어야 함');
 assert.ok(naverDraft(full(),{...input,name:'가'.repeat(101)}).missing.some(m=>m.key==='name'),'100자 제한');
});

test('auto page input → naver draft: one price for all sizes, stock per size, FREE when no size table, nothing invented',()=>{
 const L=autoListing({name:'여성 니트',material:'면 100%',care:'손세탁',color:'아이보리',sizes:['S','M',''],price:'29000',stocks:{S:5,M:3},seller:SELLER,sku:'abc'});
 assert.deepEqual(L.variants.map(v=>[v.color,v.size,v.price.KRW,v.stock,v.sku]),[['아이보리','S',29000,5,'abc-아이보리-S'],['아이보리','M',29000,3,'abc-아이보리-M']]);
 const {payload}=naverDraft(L,{...input,name:undefined});
 assert.equal(payload.originProduct.name,'여성 니트');assert.equal(payload.originProduct.stockQuantity,8);
 const free=autoListing({name:'x',color:'블랙',price:'1000',stocks:{FREE:2}});assert.deepEqual(free.variants.map(v=>v.size),['FREE']);
 const empty=autoListing({name:'x',sizes:['S'],price:'',stocks:{}});
 assert.deepEqual(naverDraft(empty,input).missing.map(m=>m.key).filter(k=>['prices','colors','material'].includes(k)),['prices','colors','material']);
});

test('naver detail HTML: only http(s) image addresses, in order',()=>{
 assert.equal(naverDetailHtml(['https://a/1.jpg','javascript:alert(1)','https://a/2.jpg"><script>']),'<div style="text-align:center"><img src="https://a/1.jpg" style="max-width:100%" alt=""></div>');
 assert.equal(naverDetailHtml([]),'');
});

test('channel helper client: health, Korean messages for helper codes, offline message',async()=>{
 const calls=[];
 const fake=(status,body)=>async(url,opt={})=>{calls.push([url,opt]);return {ok:status<400,status,json:async()=>body};};
 assert.deepEqual(await checkChannelHelper(DEFAULT_CHANNEL_URL,fake(200,{ok:true,helper:'channel',naver:{configured:true},coupang:{configured:true}})),{ok:true,naverConfigured:true,coupangConfigured:true});
 assert.deepEqual(await checkChannelHelper(DEFAULT_CHANNEL_URL,async()=>{throw new Error('down');}),{ok:false});
 await assert.rejects(naverCheck(DEFAULT_CHANNEL_URL,fake(502,{error:'IP_NOT_ALLOWED',detail:'[403] 호출이 허용되지 않은 IP입니다.'})),e=>/내 아이피/.test(e.message)&&/허용되지 않은 IP/.test(e.message)&&e.code==='IP_NOT_ALLOWED');
 await assert.rejects(naverCheck(DEFAULT_CHANNEL_URL,async()=>{throw new TypeError('Failed to fetch');}),e=>e.message===HELPER_OFF&&e.offline);
 assert.match(helperMessage({error:'NO_KEYS'}),/Naver Keys/);
 assert.match(helperMessage({error:'NO_COUPANG_KEYS'}),/Coupang Keys/);
 const cp=await coupangCheck(DEFAULT_CHANNEL_URL,fake(200,{ok:true,outbound:[{code:1,name:'매장'}],returns:[]}));assert.equal(cp.outbound[0].code,1);
 calls.length=0;
 const urls=await naverUploadImages(['data:image/jpeg;base64,AA=='],DEFAULT_CHANNEL_URL,fake(200,{ok:true,urls:['u1']}));
 assert.deepEqual(urls,['u1']);assert.equal(calls[0][0],'http://127.0.0.1:8082/naver/images');
 const r=await naverCreateDraft({originProduct:{}},DEFAULT_CHANNEL_URL,fake(200,{ok:true,originProductNo:11,display:'SUSPENSION'}));
 assert.equal(r.originProductNo,11);
 assert.deepEqual(await naverOriginAreas(DEFAULT_CHANNEL_URL,fake(200,{ok:true,areas:[{code:'00',name:'국산'}]})),[{code:'00',name:'국산'}]);
 assert.equal(calls.at(-1)[0],'http://127.0.0.1:8082/naver/origin-areas');assert.equal(JSON.parse(calls[1][1].body).payload.originProduct!==undefined,true);
});

test('PC helper: localhost only, allow-list of Fashion Studio origins, forces hidden display, no secret in logs',()=>{
 const py=fs.readFileSync(new URL('channel_helper.py',DIR),'utf8');
 assert.match(py,/HOST, PORT = "127\.0\.0\.1"/);
 assert.match(py,/"https:\/\/fashion-studio-flax\.vercel\.app"/);
 assert.doesNotMatch(py,/Access-Control-Allow-Origin", "\*"/,'모든 사이트 허용 금지');
 assert.match(py,/\["channelProductDisplayStatusType"\] = "SUSPENSION"/);
 assert.match(py,/\["naverShoppingRegistration"\] = False/);
 assert.doesNotMatch(py,/print\([^)]*(client_secret|access_token|token\b)/,'시크릿·토큰을 화면에 찍지 않음');
 const start=fs.readFileSync(new URL('start-iopaint.bat',DIR),'utf8');
 assert.match(start,/start "" \/b "%DIR%\\venv\\Scripts\\python\.exe" "%DIR%\\channel_helper\.py"/);
});

// 공식 문서 예시로 전자서명을 검사하는 Python 테스트. bcrypt가 설치된 Python이 있을 때만 실행합니다.
const PY=['python3','python'].find(p=>spawnSync(p,['-c','import bcrypt'],{stdio:'ignore'}).status===0);
test('PC helper Python tests (signature = Naver docs example, token spec, hidden draft)',{skip:PY?false:'bcrypt가 있는 Python이 없어 건너뜀 (pip install bcrypt 후 python server/channel_helper_test.py)'},()=>{
 const r=spawnSync(PY,['server/channel_helper_test.py'],{encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);
});

test('smartstore detail image spec has a size limit (was missing → "NaNMB" error on both naver buttons)',async()=>{
 const {NAVER_DETAIL}=await import('../src/naverAuto.js');
 assert.ok(Number.isFinite(NAVER_DETAIL.maxBytes)&&NAVER_DETAIL.maxBytes>0);assert.equal(NAVER_DETAIL.width,860);
 const page=fs.readFileSync(new URL('../src/autoPage.js',import.meta.url),'utf8');
 assert.match(page,/'스마트스토어',NAVER_DETAIL\)/,'ZIP 버튼도 같은 규격 사용');
 const py=fs.readFileSync(new URL('channel_helper.py',DIR),'utf8');
 assert.match(py,/\^http:\/\/127\\\.0\\\.0\\\.1:\\d\+\$/,'시험용 가짜 네이버 주소는 이 PC(127.0.0.1)만');
});
