import test from 'node:test';
import assert from 'node:assert/strict';
import {coupangProduct, COUPANG_API_BRAND, COURIERS} from '../src/utils/coupangApiDraft.js';
import {channelImage} from './channelImages.js';
import {coupangCreateDraft, uploadChannelImage, DEFAULT_CHANNEL_URL} from '../src/utils/channelHelper.js';
// 쿠팡 OPEN API 임시저장(PC 채널 도우미). 쿠팡 실제 호출·유료 호출 없음. 판매자 값은 가짜 값만 씁니다.

const COMMON={vendorUserId:'wing_id',deliveryCompanyCode:'CJGLS',shipMode:'conditional',shipFee:'3,000',freeOver:'50000',returnFee:'3000',leadDays:'2',maker:'두손 협력업체',warranty:'관련 법 및 소비자분쟁해결기준에 따름',as:'두손 010-0000-0000',outboundCode:'9001',returnCode:'1000555'};
const CAT={code:'79393',buy:['패션의류/잡화 사이즈','색상'],notices:{'의류':['제품 소재']}};
const input={name:'여성 루즈핏 면 가디건',category:CAT,color:'아이보리',sizes:['S','M'],price:'29,000',stocks:{S:5,M:3},productCode:'abc123',
 imageUrls:{main:'https://x.public.blob.vercel-storage.com/coupang/a.jpg',extra:['https://x/b.jpg'],detail:['https://x/d1.jpg','https://x/d2.jpg']},
 notice:{material:'면 100%',care:'손세탁',origin:'한국',madeAt:'2026-11'},tags:['가디건','데일리룩!?'],common:COMMON,now:'2026-12-11T10:00:00'};

test('coupang product: temporary save (requested:false), brand DOOSON, options as 색상×사이즈, 의류 9 notices, images by URL',()=>{
 const {payload,missing}=coupangProduct(input);
 assert.deepEqual(missing,[]);
 assert.equal(payload.requested,false,'임시저장');
 assert.equal(payload.brand,COUPANG_API_BRAND);assert.equal(payload.brand,'DOOSON');
 assert.equal(payload.displayCategoryCode,79393);assert.equal(payload.displayProductName,'DOOSON 여성 루즈핏 면 가디건');
 assert.equal(payload.deliveryChargeType,'CONDITIONAL_FREE');assert.equal(payload.deliveryCharge,3000);assert.equal(payload.freeShipOverAmount,50000);
 assert.equal(payload.returnCharge,3000);assert.equal(payload.deliveryChargeOnReturn,3000);
 assert.equal(payload.outboundShippingPlaceCode,'9001');assert.equal(payload.returnCenterCode,'1000555');assert.equal(payload.vendorUserId,'wing_id');
 assert.equal(payload.items.length,2);
 const it=payload.items[0];
 assert.equal(it.itemName,'아이보리 S');assert.equal(it.salePrice,29000);assert.equal(it.originalPrice,29000);assert.equal(it.maximumBuyCount,5);assert.equal(it.outboundShippingTimeDay,2);
 assert.deepEqual(it.attributes,[{attributeTypeName:'색상',attributeValueName:'아이보리'},{attributeTypeName:'패션의류/잡화 사이즈',attributeValueName:'S'}]);
 assert.equal(it.notices.length,9);assert.ok(it.notices.every(n=>n.noticeCategoryName==='의류'&&n.content));
 assert.equal(it.notices.find(n=>n.noticeCategoryDetailName==='제조국').content,'한국');
 assert.deepEqual(it.images.map(i=>[i.imageOrder,i.imageType]),[[0,'REPRESENTATION'],[1,'DETAIL']]);
 assert.equal((it.contents[0].contentDetails[0].content.match(/<img /g)||[]).length,2);
 assert.equal(it.emptyBarcode,true);assert.ok(it.emptyBarcodeReason);assert.equal(it.modelNo,'abc123');
 assert.deepEqual(it.searchTags,['가디건','데일리룩!']);
});

test('coupang product: never invents — missing notices/fees/category/price unit come back as 사장님 입력 필요',()=>{
 const {payload,missing}=coupangProduct({...input,category:null,price:'29005',notice:{material:'',care:'손세탁',origin:'상세페이지 참조',madeAt:''},common:{...COMMON,vendorUserId:'',deliveryCompanyCode:'XX'}});
 assert.equal(payload,null);
 for(const k of ['category','price','notice-material','notice-origin','notice-madeAt','vendorUserId','deliveryCompanyCode'])assert.ok(missing.some(m=>m.key===k),k);
 assert.ok(coupangProduct({...input,originalPrice:'20000'}).missing.some(m=>m.key==='originalPrice'),'정가는 판매가 이상');
 assert.ok(COURIERS.some(([k,n])=>k==='HYUNDAI'&&n==='롯데택배'),'택배사 코드 문서 확인값');
});

test('coupang image store: password required, JPG only, no auto delete, URL ≤ 200 chars',async()=>{
 const env={INSTAGRAM_POST_PASSWORD:'pw'},saved=[];
 const store={async put(name,buf){saved.push(name);return 'https://x.public.blob.vercel-storage.com/coupang/'+name;}};
 const jpg='data:image/jpeg;base64,'+Buffer.from([0xff,0xd8,0xff,0xc0,0,17,8,0,10,0,20,3,1,0x22,0,2,0x11,1,3,0x11,1,0xff,0xd9]).toString('base64');
 await assert.rejects(channelImage({password:'no',image:jpg},env,store,async()=>{}),e=>e.status===401);
 await assert.rejects(channelImage({password:'pw',image:'data:image/png;base64,AAAA'},env,store),e=>e.status===400);
 await assert.rejects(channelImage({password:'pw',image:jpg},{},store),e=>e.status===503);
 const r=await channelImage({password:'pw',image:jpg},env,store);
 assert.match(r.url,/\/coupang\//);assert.equal(r.width,20);assert.equal(r.height,10);assert.equal(saved.length,1);
 await assert.rejects(channelImage({password:'pw',image:jpg},env,{async put(){return 'https://x/'+'a'.repeat(250);}}),e=>/200자/.test(e.message));
});

test('coupang client: temporary draft via helper, image upload error message',async()=>{
 const calls=[],fake=(status,body)=>async(url,opt={})=>{calls.push([url,opt]);return {ok:status<400,status,json:async()=>body};};
 const r=await coupangCreateDraft({items:[{}]},DEFAULT_CHANNEL_URL,fake(200,{ok:true,sellerProductId:427011919,requested:false}));
 assert.equal(r.sellerProductId,427011919);assert.equal(calls[0][0],'http://127.0.0.1:8082/coupang/draft');
 assert.equal(await uploadChannelImage('data:image/jpeg;base64,AA','pw',fake(200,{url:'https://x/a.jpg'})),'https://x/a.jpg');
 await assert.rejects(uploadChannelImage('d','bad',fake(401,{error:'게시 비밀번호가 맞지 않습니다.'})),/게시 비밀번호/);
});
