import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {buildListing} from '../src/utils/listing.js';
import {nameCandidates, nameProblems, tagCandidates, notices, toCoupang, checkCoupang, optionCsv, NEED} from '../src/utils/coupangListing.js';
import {WING_ORDER, BRAND} from '../src/utils/coupangRules.js';
// 022 쿠팡 등록 묶음(계산만, 쿠팡 API·유료 호출 없음). 판매자 공통값은 가짜 값만 씁니다.
const FAKE_SELLER={maker:'상세페이지 참조',warranty:'관련 법 및 소비자분쟁해결기준에 따름',as:'고객센터 010-0000-0000',shipFrom:'출고지(가짜)',returnTo:'반품지(가짜)',shipMode:'paid',shipFee:1000,returnFee:1000,exchangeFee:2000,guide:'교환·반품 안내(가짜)',leadDays:2};
const product=(id,color,{sizes=['S','M'],extra={}}={})=>({id,name:`니트 ${color}`,data:{garment:'long-top',texts:{colorName:color,material:'',care:'',intro:''},
 sizeRows:{'long-top':sizes.map(s=>({size:s,chest:'50',length:'60'}))},slots:{hero:{id:'hero',image:'data:image/png;base64,H'},back:{id:'back',image:'data:image/png;base64,B'}},...extra}});
test('022 buildListing: 2 colours × 2 sizes → 4 variants; empty values stay empty (no invented material/origin/price)',()=>{
 const a=product('p-aaaaaa1','아이보리',{extra:{coupang:{prices:{'p-aaaaaa1|S':{price:'29,000',stock:'5'}}}}}),b=product('p-bbbbbb2','네이비');
 const L=buildListing(a,[a,b],{});
 assert.equal(L.variants.length,4);assert.deepEqual(L.colors.map(c=>c.name),['아이보리','네이비'],'지금 상품 먼저');
 assert.equal(L.variants[0].price.KRW,29000);assert.equal(L.variants[0].stock,5);assert.equal(L.variants[1].price.KRW,null,'빈 가격은 null');
 assert.equal(L.material,'');assert.equal(L.origin,'');assert.equal(L.madeAt,'');assert.equal(L.seller.maker,undefined);
 assert.equal(L.variants[0].sku,'aaaaaa-아이보리-S');
 assert.deepEqual(L.images.extra.map(e=>e.slot),['back','hero'],'후면 → 다른 색 정면');
 const noSize=buildListing(product('p-c','블랙',{sizes:[]}),[],{});assert.deepEqual(noSize.sizes,['FREE']);assert.equal(noSize.assumedFree.length,1);
});
test('022 extra photos: back → details (fixed order) → other colours → AI model cuts; max 9, AI flagged; main is never an AI cut',()=>{
 const slots={hero:{id:'hero',image:'h'},back:{id:'back',image:'b'}};
 for(const d of ['cuff','neckline','hem','fabric','placket'])slots['d-'+d]={id:'d-'+d,image:'x',derived:{from:'hero',detail:d}};
 const a={id:'p1',data:{garment:'long-top',texts:{colorName:'아이보리'},slots,modelCuts:[{id:'m1',src:'s',enabled:true},{id:'m2',src:'s',enabled:false},{id:'m3',src:'s',enabled:true}]}};
 const others=['네이비','블랙','그레이'].map((c,i)=>({id:'q'+i,data:{texts:{colorName:c},slots:{hero:{image:'h'}}}}));
 const L=buildListing(a,[a,...others],{});
 assert.deepEqual(L.images.extra.map(e=>e.detail||e.color||e.slot),['back','neckline','fabric','placket','hem','cuff','그레이','네이비','블랙']);
 assert.equal(L.images.cut,2,'AI 모델 컷 2장이 9장을 넘어 빠짐');assert.equal(L.images.main.slot,'hero');
 const few=buildListing({...a,data:{...a.data,slots:{hero:slots.hero}}},[],{});assert.deepEqual(few.images.extra.map(e=>e.ai),[true,true]);
});
test('022 name candidates: 3 rules, always 여성, no brand/colour/size words, no duplicates; forbidden words of each kind are caught; 100 chars',()=>{
 const parts={fit:'루즈핏',neck:'라운드넥',material:'울',item:'가디건',length:'긴팔',season:'가을 가디건'};
 const n=nameCandidates(parts,{colors:['아이보리']});
 assert.equal(n.length,3);assert.ok(n.every(x=>x.startsWith('여성 ')));assert.equal(n[0],'여성 루즈핏 라운드넥 울 가디건 긴팔 가을','중복 단어 제거');
 assert.deepEqual(nameCandidates({...parts,fit:'블랙 FREE'},{colors:[]})[0].split(' ').filter(w=>['블랙','FREE'].includes(w)),[],'색·사이즈 단어 제거');
 for(const [bad,why] of [['여성 가디건 무료배송',/홍보/],['여성 인생템 가디건',/과장/],['여성 가디건 ★',/기호/],['여성 셀린느스타일 가디건',/스타일/],['여성 아이보리 가디건',/색 이름/],['여성 가디건 55',/사이즈/]])
  assert.ok(nameProblems(bad,{colors:['아이보리']}).some(p=>p.level==='red'&&why.test(p.reason)),bad);
 assert.ok(nameProblems('가'.repeat(101)).some(p=>p.level==='red'&&/100자/.test(p.reason)));
 assert.ok(nameProblems('여성 '+'가'.repeat(50)).some(p=>p.level==='yellow'));assert.deepEqual(nameProblems('여성 루즈핏 가디건'),[]);
});
test('022 search tags: dictionary + parts, ≤20 chars, allowed symbols only, words already in the name are dropped, no promo words',()=>{
 const L={titleParts:{item:'가디건',season:'가을 출근',fit:'루즈핏',material:'울'}};
 const t=tagCandidates(L,'여성 루즈핏 가디건 카디건');
 assert.ok(t.includes('니트가디건')&&t.includes('가을가디건')&&t.includes('출근룩'));assert.ok(!t.includes('카디건'),'상품명에 있는 단어 제외');
 assert.ok(t.every(x=>[...x].length<=20&&!/[★~ ]/.test(x)));
 assert.ok(!tagCandidates({titleParts:{item:'가디건',fit:'특가'}},'').some(x=>x.includes('특가')),'금지어 제외');
});
test('022 notices: 9 items mapped from inputs/seller; empty ones are null (사장님 입력 필요), never defaulted',()=>{
 const L=buildListing(product('p1','아이보리'),[],{maker:'상세페이지 참조'});
 const ns=notices(L);assert.equal(ns.length,9);
 const by=Object.fromEntries(ns.map(n=>[n.key,n.value]));
 assert.equal(by.color,'아이보리');assert.equal(by.size,'S, M (상세페이지 실측 참조)');assert.equal(by.maker,'상세페이지 참조');
 for(const k of ['material','origin','care','madeAt','warranty','as'])assert.equal(by[k],null,k);
 assert.equal(NEED,'사장님 입력 필요');
});
test('022 checkCoupang: each red and yellow rule fires at least once; a complete listing passes red',()=>{
 const bare=product('p1','',{sizes:[],extra:{texts:{colorName:''}}});
 const L=buildListing(bare,[{...product('p2',''),data:{...product('p2','').data,texts:{colorName:''},modelCuts:[]}}],{});
 const conv=toCoupang(L,{name:'여성 가디건 무료배송',tags:Array.from({length:21},(_,i)=>'태그'+i)});
 const c=checkCoupang(L,conv,{main:{isAi:true,width:900,height:1000,bytes:3e6,type:'image/png',cornerWhite:false,fill:.5},hangerMode:'keep',hangerResidueFail:true,wingDoneAt:Date.UTC(2026,10,30)});
 const keys=lvl=>new Set(c.filter(x=>x.level===lvl).map(x=>x.key));
 for(const k of ['main','name','category','options','notices','tags','seller'])assert.ok(keys('red').has(k),'빨강 '+k);
 for(const k of ['fill','hanger','photos','guide','size','done'])assert.ok(keys('yellow').has(k),'노랑 '+k);
 assert.ok(c.some(x=>/판매가가 비었습니다 — 옵션표 '판매가' 칸/.test(x.message)),'어디서 고치는지 포함');
 const ok=product('p-okokok','아이보리',{extra:{coupang:{categoryPath:'여성패션 > 니트',origin:'(사장님 입력)',madeAt:'2026-10',prices:{'p-okokok|S':{price:29000,stock:3},'p-okokok|M':{price:29000,stock:3}}},texts:{colorName:'아이보리',material:'(입력값)',care:'(입력값)'}}});
 const L2=buildListing(ok,[],FAKE_SELLER),c2=checkCoupang(L2,toCoupang(L2,{name:'여성 루즈핏 가디건',tags:['니트가디건']}),{main:{isAi:false,width:1000,height:1000,bytes:3e5,type:'image/jpeg',cornerWhite:true,fill:.85}});
 assert.deepEqual(c2.filter(x=>x.level==='red'),[],JSON.stringify(c2));
 assert.ok(c2.some(x=>x.key==='photos'&&x.level==='yellow'),'추가 이미지 1장 → 노랑');
});
test('022 WING sheet + coupangDraft: WING_ORDER rows, brand fixed, empty rows marked; draft has requested:false and no key/vendor fields',()=>{
 const L=buildListing(product('p1','아이보리'),[],FAKE_SELLER),conv=toCoupang(L,{name:'여성 가디건',tags:['니트가디건']});
 assert.deepEqual(conv.sheet.map(r=>r.key),WING_ORDER);assert.equal(conv.sheet.find(r=>r.key==='brand').value,BRAND);
 assert.equal(conv.sheet.find(r=>r.key==='category').need,true);assert.equal(conv.sheet.find(r=>r.key==='options').need,true,'가격 없으면 옵션 행 비활성');
 const d=conv.coupangDraft;assert.equal(d.requested,false);assert.equal(d.brand,'브랜드 없음');
 const text=JSON.stringify(d);for(const k of ['vendorId','accessKey','secretKey','vendorUserId','vendorPath'])assert.ok(!text.includes(k),k);
 assert.ok(optionCsv(conv.optionRows).startsWith('﻿색상,패션의류/잡화 사이즈'),'CSV BOM');
});
test('022 public repo guard: only the fake phone 010-0000-0000 appears in code/tests (no real numbers, keys)',()=>{
 const files=[];const walk=d=>{for(const f of readdirSync(d)){const p=join(d,f);if(statSync(p).isDirectory()){if(!/node_modules|dist|iopaint/.test(p))walk(p);}else if(/\.(m?js|jsx)$/.test(f))files.push(p);}};
 for(const d of ['src','server','tests','api'])walk(d);
 const bad=[];for(const f of files){const t=readFileSync(f,'utf8');for(const m of t.matchAll(/0\d{1,2}-\d{3,4}-\d{4}/g))if(m[0]!=='010-0000-0000')bad.push(`${f}: ${m[0]}`);}
 assert.deepEqual(bad,[],'실제 전화번호 형식 금지');
});
import {sellerProblems, sellerForListing, cleanNumber, newerSeller, emptySeller} from '../src/utils/sellerProfile.js';
test('022-2 seller profile: required fields reported, numbers only, phone format warning, merge newer, numbers converted for the listing',()=>{
 const empty=sellerProblems({});assert.ok(empty.missing.length>=9);
 const full=sellerProblems({...FAKE_SELLER});assert.deepEqual(full.missing,[]);assert.deepEqual(full.warn,[]);
 assert.ok(sellerProblems({...FAKE_SELLER,shipMode:'conditional',freeOver:''}).missing.some(m=>m.key==='freeOver'));
 assert.ok(sellerProblems({...FAKE_SELLER,as:'고객센터'}).warn.length===1,'전화번호 형식 경고');
 assert.equal(cleanNumber('3,000원'),'3000');
 const L=sellerForListing({...FAKE_SELLER,shipFee:'1000',freeOver:''});assert.equal(L.shipFee,1000);assert.equal(L.freeOver,null);assert.equal(L.colorNote,null);
 // 025 출고 소요일: 필수, 1 이상(0·빈칸은 빠진 것), 기본값 없음
 for(const v of ['','0',null])assert.ok(sellerProblems({...FAKE_SELLER,leadDays:v}).missing.some(m=>m.key==='leadDays'),`leadDays ${v}`);
 assert.equal(sellerForListing({...FAKE_SELLER,leadDays:'0'}).leadDays,null);assert.equal(sellerForListing({...FAKE_SELLER,leadDays:'3'}).leadDays,3);
 assert.equal(emptySeller().leadDays,undefined,'기본값 없음');
 assert.equal(newerSeller({at:5,maker:'a'},{at:9,maker:'b'}).maker,'b');assert.equal(newerSeller({at:9,maker:'a'},{at:5,maker:'b'}).maker,'a');
});
import {documentBlocks} from '../src/utils/studioDocument.js';
import {initialSlots,newSizeRow} from '../src/utils/studioDocument.js';
import {themeUnits,THEMES} from '../src/utils/detailThemes.js';
test('022-3 쿠팡형 detail page: front → POINT → SIZE → back → colours + colour note → DETAIL → INFO → Model → shipping guide; no English line; plain 두손 베이직 unchanged',()=>{
 const slots=initialSlots(true);slots.hero={...slots.hero,image:'data:image/png;base64,F'};slots.back={...slots.back,image:'data:image/png;base64,B'};
 slots['d-neckline']={id:'d-neckline',label:'넥라인',enabled:true,image:'data:image/png;base64,N',derived:{from:'hero',detail:'neckline'}};
 const texts={headline:'라운드 니트',intro:'소개',tagline:'Everyday knit',material:'(입력값)',care:'',fitNote:'',detailTitle:'Detail',sizeTitle:'Size',sizeNote:'단위 cm'};
 const colors=[{name:'네이비',src:'data:a'},{name:'아이보리',src:'data:b'}];
 const base={v2:true,layout:'dooson',slots,texts,garment:'long-top',rows:[newSizeRow()],colors,modelCuts:[{src:'data:m',enabled:true}]};
 const seller={colorNote:'모니터 안내(가짜)',guide:'교환·반품 안내(가짜)',returnFee:1000,exchangeFee:2000};
 const cp=documentBlocks({...base,variant:'coupang',point:{thickness:'보통',sheer:'',stretch:'약간',lining:'',memo:'메모(가짜)'},seller});
 const seq=cp.map(b=>b.kind==='image'?(b.guide?'guide':b.src.split(',')[1]||b.src):b.kind==='table'?`table:${b.rows.map(r=>r[0]).join('/')}`:b.kind==='colors'?'colors':b.value);
 assert.deepEqual(seq,['DOOSON','라운드 니트','소개','F','Point','table:두께감/신축성','메모(가짜)','Size','guide','table:—','단위 cm','B','Color choice','colors','모니터 안내(가짜)','Detail','N','Info','table:소재','Model','data:m','AI 모델 컷','배송·교환 안내','교환·반품 안내(가짜)','반품 배송비(편도) 1,000원 · 교환 배송비(왕복) 2,000원']);
 assert.ok(!seq.includes('Everyday knit'),'영문 문구 없음');
 const none=documentBlocks({...base,colors:[],variant:'coupang',point:{},seller:{colorNote:'안내'}}).map(b=>b.value||b.kind);
 assert.ok(!none.includes('Point'),'POINT 모두 비면 생략');assert.ok(!none.includes('배송·교환 안내'),'안내 문구 비면 생략');
 assert.ok(none.indexOf('안내')>none.indexOf('Size'),'1색이면 색 안내는 후면 아래');
 // 기존 두손 베이직(variant 없음)은 그대로: 정면 → 영문 문구 → 후면 … POINT·배송 없음
 const plain=documentBlocks(base).map(b=>b.value||b.kind);
 assert.deepEqual(plain.slice(0,5),['DOOSON','라운드 니트','소개','image','Everyday knit']);assert.ok(!plain.includes('Point')&&!plain.includes('배송·교환 안내'));
 assert.ok(themeUnits(cp,THEMES.dooson).length>10,'두손 베이직 테마로 그릴 수 있음');
});

// 022-5b 보완(쿠팡 상세설명 이미지 안내서 2025.11 · WING 캡처): 상세 780×5000·10MB, 상품정보제공고시 블록, 고시 '해당없음'·제조국 참조 빨강, 금지어 추가, 정리표 안내문
import {CHANNELS} from '../src/utils/channelSpecs.js';
import {claimWords} from '../src/utils/coupangListing.js';
test('022-5b detail spec 780x5000 10MB (verified), no [확인 못 함] on it',()=>{
 const d=CHANNELS.find(c=>c.id==='coupang').detail;assert.deepEqual([d.width,d.maxHeight,d.maxBytes],[780,5000,10*1024*1024]);
});
test('022-5b claim/medical words: name, tags, POINT memo are red; KC/FDA as words only',()=>{
 assert.deepEqual(claimWords('친환경 무형광 체형교정 니트'),['친환경','무형광','체형교정']);
 assert.deepEqual(claimWords('KC인증 FDA').sort(),['FDA','KC','인증'].sort());
 assert.deepEqual(claimWords('BACKCOLOR'),[],'단어 안의 KC는 아님');
 assert.ok(nameProblems('여성 항균 니트 가디건').some(p=>p.level==='red'&&/항균/.test(p.reason)));
 assert.ok(nameProblems('여성 최대 할인 니트').some(p=>/최대/.test(p.reason)));
 const ok=product('p-claim1','아이보리',{extra:{coupang:{categoryPath:'여성패션',origin:'중국',madeAt:'2026-10',point:{memo:'통증 완화에 좋은 니트'},prices:{'p-claim1|S':{price:29000,stock:3},'p-claim1|M':{price:29000,stock:3}}},texts:{colorName:'아이보리',material:'(입력값)',care:'(입력값)'}}});
 const L=buildListing(ok,[],FAKE_SELLER),c=checkCoupang(L,toCoupang(L,{name:'여성 루즈핏 가디건',tags:['무독성니트']}),{main:{width:1000,height:1000,type:'image/jpeg',bytes:1,cornerWhite:true,fill:.9}});
 assert.ok(c.some(x=>x.key==='point'&&x.level==='red'),'POINT 메모 빨강');assert.ok(c.some(x=>x.key==='tags'&&/무독성/.test(x.message)),'검색어 빨강');
 assert.ok(!tagCandidates({titleParts:{item:'가디건',material:'천연'}},'').some(t=>/천연/.test(t)),'후보 검색어에 금지어 없음');
});
test('022-5b notices: 해당없음 anywhere red; origin must be a real country (not 참조), one origin per option',()=>{
 const mk=(origin,care)=>{const p=product('p-orig'+origin.length,'아이보리',{extra:{coupang:{categoryPath:'여성패션',origin,madeAt:'2026-10',prices:{}},texts:{colorName:'아이보리',material:'(입력값)',care}}});const L=buildListing(p,[],FAKE_SELLER);return checkCoupang(L,toCoupang(L,{name:'여성 가디건'}),{}).filter(x=>x.key==='notices').map(x=>x.message).join('\n');};
 assert.match(mk('상세페이지 참조','손세탁'),/실제 국가명/);
 assert.match(mk('해당없음','손세탁'),/해당없음/);
 assert.match(mk('중국','해당 없음'),/'세탁방법 및 취급시 주의사항'에 '해당없음'/);
 assert.match(mk('중국, 베트남','손세탁'),/옵션 1개당 원산지 하나/);
 assert.equal(mk('중국','손세탁'),'');
});
test('022-5b sheet tip on notices row + 쿠팡형 상세 has 상품정보제공고시 table from the same notices() values (empty rows left out)',()=>{
 const p=product('p-tip0001','아이보리',{extra:{coupang:{origin:'중국'},texts:{colorName:'아이보리',material:'면 100%(가짜)',care:''}}});
 const L=buildListing(p,[],FAKE_SELLER),conv=toCoupang(L,{name:'여성 가디건'});
 assert.match(conv.sheet.find(r=>r.key==='notices').tip,/전체 상품 상세페이지 참조/);
 const slots=initialSlots(true);slots.hero={...slots.hero,image:'data:image/png;base64,F'};
 const b=documentBlocks({v2:true,layout:'dooson',slots,texts:{headline:'가디건',sizeNote:''},garment:'long-top',rows:[newSizeRow()],colors:[],variant:'coupang',point:{},seller:{guide:'안내(가짜)'},notices:conv.notices});
 const i=b.findIndex(x=>x.value==='상품정보제공고시'),t=b[i+1];
 assert.ok(i>0&&i<b.findIndex(x=>x.value==='배송·교환 안내'),'배송·교환 위');
 assert.deepEqual(t.rows,conv.notices.filter(n=>n.value).map(n=>[n.label,n.value]),'정리표와 같은 값');
 assert.ok(!t.rows.some(r=>r[0]==='세탁방법 및 취급시 주의사항'),'빈 항목은 줄을 뺌');
 assert.ok(!t.rows.some(r=>/사장님 입력 필요/.test(r[1])));
});

// 024 쿠팡 카테고리(여성의류 49개, WING 입력정보 엑셀): 확인된 옵션 이름·고시 이름·수수료, 찾기·후보 3개, 검색필터(아는 값만)
import {searchCategories, categoryCandidates, searchFilters, byCode, fullPath} from '../src/utils/coupangCategories.js';
import {OPTION_NAMES, NOTICE_ITEMS} from '../src/utils/coupangRules.js';
const CATS=JSON.parse(readFileSync(new URL('../public/coupang-categories-womens.json',import.meta.url)));
test('024 category data: 49 womens categories, fee 10.5, buy options = OPTION_NAMES, 의류 notices = our 9 labels (same names)',()=>{
 assert.equal(CATS.categories.length,49);assert.ok(CATS.categories.every(c=>c.fee===10.5&&/^\d+$/.test(c.code)));
 for(const c of CATS.categories){assert.deepEqual([...c.buy].sort(),[...OPTION_NAMES].sort());assert.deepEqual(c.notices['의류'],NOTICE_ITEMS.map(([,l])=>l));}
 assert.equal(fullPath(CATS,'티셔츠>여성 긴소매'),'패션의류잡화>여성패션>여성의류>티셔츠>여성 긴소매');
 assert.equal(byCode(CATS,'79381').path,'티셔츠>여성 긴소매');
});
test('024 search + candidates: text search ignores spaces; 3 rule-based candidates per garment, item words first',()=>{
 assert.deepEqual(searchCategories(CATS,'긴 소매').map(c=>c.code),['79381']);
 assert.equal(searchCategories(CATS,'').length,12);assert.ok(searchCategories(CATS,'원피스').every(c=>/원피스/.test(c.path)));
 const p=(g,parts={})=>categoryCandidates(CATS,g,parts).map(c=>c.path);
 assert.deepEqual(p('long-top'),['티셔츠>여성 긴소매','여성 블라우스','여성 셔츠(남방)']);
 assert.deepEqual(p('dress'),['원피스>여성 미니원피스(허벅지위)','원피스>여성 미디원피스(무릎길이)','원피스>여성 롱원피스(종아리아래)']);
 assert.deepEqual(p('long-pants'),['바지>여성 긴바지','청바지>여성 긴바지','레깅스/치마레깅스>여성 레깅스']);
 assert.deepEqual(p('long-top',{item:'가디건'}),['가디건>여성 기본(허리길이)가디건','가디건>여성 롱 가디건','가디건>여성 숏가디건(볼레로)']);
 assert.equal(p('long-top',{item:'니트',neck:'브이넥'})[0],'스웨터/니트>여성 브이넥');
 assert.deepEqual(p('long-top',{item:'긴팔 티셔츠'}),['티셔츠>여성 긴소매','여성 블라우스','여성 셔츠(남방)'],'티셔츠는 셔츠가 아님');assert.equal(p('long-top',{item:'셔츠'})[0],'여성 셔츠(남방)');
});
test('024 search filters: only known values and only names the category has (gender, measured sizes, season); unknown stays empty; sheet row + option header names',()=>{
 const pr=product('p-sf00001','아이보리',{sizes:['S','M'],extra:{coupang:{parts:{season:'가을 데일리'}}}});
 const L=buildListing(pr,[],FAKE_SELLER),tee=byCode(CATS,'79381');
 const f=searchFilters(L,tee),m=Object.fromEntries(f.map(x=>[x.name,x.value]));
 assert.equal(m['성별'],undefined,'티셔츠 긴소매 search에 성별이 없으면 넣지 않음');
 assert.equal(m['상의 실측 총장 (cm)'],'S 60 / M 60');assert.equal(m['가슴 실측 너비 (cm)'],'S 50 / M 50');
 assert.equal(m['사용계절'],'가을');assert.equal(m['출시 계절'],'가을');
 assert.ok(!('가슴 실측 둘레 (cm)' in m),'둘레는 단면에서 추측하지 않음');assert.ok(!('의류 핏' in m)&&!('패션 의류/잡화 색상계열' in m),'모르는 값은 비움');
 const withGender=CATS.categories.find(c=>c.search.includes('성별'));assert.equal(Object.fromEntries(searchFilters(L,withGender).map(x=>[x.name,x.value]))['성별'],'여성');
 assert.deepEqual(searchFilters(L,null),[]);
 const conv=toCoupang(L,{name:'여성 가디건'},{category:tee}),row=conv.sheet.find(r=>r.key==='searchFilters');
 assert.match(row.value,/상의 실측 총장 \(cm\): S 60 \/ M 60/);assert.match(row.tip,/비우면 노출 기회/);
 assert.equal(toCoupang(L,{name:'여성 가디건'}).sheet.find(r=>r.key==='searchFilters').need,true,'카테고리 없으면 비움');
 assert.ok(conv.coupangDraft.items[0].attributes.some(a=>a.attributeTypeName==='패션의류/잡화 사이즈'));
});

// 025 WING 일괄등록 엑셀 붙여넣기 줄(양식 V4.6, 팀장 확인 열 위치)
import {bulkRows, bulkTsv, bulkMissing} from '../src/utils/coupangListing.js';
import {BULK} from '../src/utils/coupangRules.js';
const colIdx=s=>[...s].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;
test('025 column constants match the template letters (A..DU = 125 columns)',()=>{
 const want={category:'A',name:'B',saleStart:'C',saleEnd:'D',condition:'E',brand:'G',maker:'H',tags:'I',price:'BJ',fee:'BK',listPrice:'BL',stock:'BM',leadTime:'BN',adult:'BQ',tax:'BR',parallel:'BS',overseas:'BT',sku:'BU',model:'BV',barcode:'BW',message:'CJ',noticeCategory:'CK',mainImage:'CZ',mainImageRect:'DA',extraImages:'DB',detailImages:'DF'};
 for(const [k,l] of Object.entries(want))assert.equal(BULK[k],colIdx(l),`${k}=${l}`);
 assert.equal(BULK.width,colIdx('DU')+1);
 assert.deepEqual([BULK.buyPairs[0],BULK.buyPairs[0]+BULK.buyPairs[1]*2-1],[colIdx('J'),colIdx('U')]);
 assert.deepEqual([BULK.searchPairs[0],BULK.searchPairs[0]+BULK.searchPairs[1]*2-1],[colIdx('V'),colIdx('BI')]);
 assert.deepEqual([BULK.certs[0],BULK.certs[0]+BULK.certs[1]*BULK.certs[2]-1],[colIdx('BX'),colIdx('CI')]);
 assert.deepEqual([BULK.notices[0],BULK.notices[0]+BULK.notices[1]-1],[colIdx('CL'),colIdx('CY')]);
});
test('025 bulk rows: one row per option, 125 cells, values in the right columns, per-size search values, image file names, unknown cells empty',()=>{
 const a=product('p-bulk001','아이보리',{extra:{coupang:{categoryPath:'패션의류잡화>여성패션>여성의류>티셔츠>여성 긴소매',categoryCode:'79381',origin:'중국',madeAt:'2026-10',parts:{season:'가을'},
  prices:{'p-bulk001|S':{price:29000,listPrice:39000,stock:3},'p-bulk001|M':{price:29000,stock:2},'p-bulk002|S':{price:29000,stock:1},'p-bulk002|M':{price:29000,stock:1}}},texts:{colorName:'아이보리',material:'면 100%(가짜)',care:'손세탁(가짜)'}}});
 a.data.sizeRows['long-top']=[{size:'S',chest:'48',length:'60'},{size:'M',chest:'50',length:'62'}];
 const b=product('p-bulk002','네이비');
 const L=buildListing(a,[b],FAKE_SELLER),cat=byCode(CATS,'79381'),conv=toCoupang(L,{name:'여성 라운드넥 긴팔 티셔츠',tags:['긴팔티','가을티셔츠']},{category:cat});
 const rows=bulkRows(L,conv,{category:cat,categoryData:CATS,extraCount:3,detailCount:2});
 assert.equal(rows.length,4);assert.ok(rows.every(r=>r.length===125));
 const r=rows[0],at=l=>r[colIdx(l)];
 assert.equal(at('A'),'[79381] 패션의류잡화>여성패션>여성의류>티셔츠>여성 긴소매');assert.equal(at('B'),'여성 라운드넥 긴팔 티셔츠');
 assert.equal(at('C'),'');assert.equal(at('D'),'');assert.equal(at('E'),'새상품');assert.equal(at('G'),'브랜드 없음');assert.equal(at('H'),FAKE_SELLER.maker);assert.equal(at('I'),'긴팔티/가을티셔츠');
 assert.deepEqual([at('J'),at('K'),at('L'),at('M'),at('N')],['패션의류/잡화 사이즈','S','색상','아이보리','']);
 const pairs=[];for(let i=colIdx('V');i<=colIdx('BI');i+=2)if(r[i])pairs.push([r[i],r[i+1]]);
 assert.deepEqual(Object.fromEntries(pairs)['상의 실측 총장 (cm)'],'60','S 줄은 S 값만');assert.equal(Object.fromEntries(pairs)['사용계절'],'가을');
 const m=rows[1],mp={};for(let i=colIdx('V');i<=colIdx('BI');i+=2)if(m[i])mp[m[i]]=m[i+1];assert.equal(mp['상의 실측 총장 (cm)'],'62','M 줄은 M 값');
 assert.deepEqual([at('BJ'),at('BK'),at('BL'),at('BM'),at('BN')],['29000','','39000','3','2']);
 assert.deepEqual([at('BQ'),at('BR'),at('BS'),at('BT')],['N','Y','N','N']);assert.match(at('BU'),/^bulk00-아이보리-S$/);assert.match(at('BW'),/^\[바코드없음\]/);
 assert.equal(at('BX'),'인증∙신고 등 대상아님');assert.equal(at('CB'),'인증∙신고 등 대상아님');assert.equal(at('CF'),'인증∙신고 등 대상아님');
 assert.equal(at('CK'),'의류');assert.deepEqual(r.slice(colIdx('CL'),colIdx('CL')+9),conv.notices.map(n=>n.value||''));assert.equal(at('CU'),'');
 assert.equal(at('BN'),'2','출고 리드타임 = 판매자 공통값 출고 소요일');
 assert.equal(at('CZ'),'bulk00_옵션_아이보리.jpg');assert.equal(at('DA'),'');assert.equal(at('DB'),'bulk00_추가_01.jpg,bulk00_추가_02.jpg,bulk00_추가_03.jpg');assert.equal(at('DF'),'bulk00_상세_01.jpg,bulk00_상세_02.jpg');
 assert.equal(rows[2][colIdx('M')],'네이비');assert.equal(rows[2][colIdx('CZ')],'bulk00_옵션_네이비.jpg','다른 색도 이 상품 코드');
 for(const l of ['DG','DM','DN','DU'])assert.equal(at(l),'',`${l} 비움`);
 const tsv=bulkTsv(rows);assert.equal(tsv.split('\n').filter(Boolean).length,4);assert.ok(tsv.split('\n')[0].split('\t').length===125);assert.doesNotMatch(tsv.replace(/\t/g,''),/\r/);
 assert.deepEqual(bulkMissing(rows),[]);
 const noCat=bulkRows(buildListing(b,[],FAKE_SELLER),toCoupang(buildListing(b,[],FAKE_SELLER),{name:'여성 니트'}),{});
 assert.deepEqual(bulkMissing(noCat),['카테고리','판매가격','재고수량']);
 const noLead=buildListing(a,[b],sellerForListing({...FAKE_SELLER,leadDays:''}));assert.ok(bulkMissing(bulkRows(noLead,toCoupang(noLead,{name:'여성 가디건'},{category:cat}),{category:cat,categoryData:CATS})).some(m=>/출고리드타임/.test(m)));
});
