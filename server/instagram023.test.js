// 023 인스타 1차(옷걸이 v2): 캐러셀 장 목록·순서 저장·AI 안내 줄·해시태그 5개(화면 함수+서버)·기본 #wooahshop·캡션 템플릿 3종. 실제 인스타 호출 없음.
import test from 'node:test';
import assert from 'node:assert/strict';
import {instagramSlides, applySlideOrder, slideState, postedSlides, aiPositions, aiLineOf, hashtagProblem, keepFirstTags, ensureBrand, tagSuggestions, templateCaption, BRAND_TAG} from '../src/utils/instagramPlan.js';
import {instagram} from './instagram.js';

const img=n=>`data:image/png;base64,${n}`;
const detail=(id,d)=>({id,label:id,enabled:true,image:img(id),derived:{from:'hero',detail:d}});
const full=()=>({
 slots:{hero:{id:'hero',image:img('H'),cutout:img('Hc')},back:{id:'back',image:img('B')},fit:{id:'fit',image:null},
  d1:detail('d1','cuff'),d2:detail('d2','hem'),d3:detail('d3','neckline'),d4:detail('d4','fabric'),d5:detail('d5','placket')},
 modelCuts:[{id:'m1',src:img('M1'),enabled:true},{id:'m2',src:img('M2'),enabled:true},{id:'m3',src:img('M3'),enabled:true}],
 colors:[{name:'아이보리',src:img('C1'),current:true},{name:'네이비',src:img('C2')}],
 garment:'long-top',rows:[{size:'FREE',chest:'56',length:'62'}]});

test('023-1 instagramSlides order: 정면 → 모델 2(3개 중) → 디테일 3(넥라인→소재→여밈) → 후면 → 색상 → 사이즈',()=>{
 const s=instagramSlides(full());
 assert.deepEqual(s.map(x=>x.id),['hero','mc:m1','mc:m2','d:d3','d:d4','d:d5','back','color','size']);
 assert.ok(s.every(x=>x.include));assert.equal(s[0].cutout,img('Hc'));
 assert.equal(s.length,9,'정해진 칸은 최대 9장(가이드 2-2: 10번은 비움)');
});
test('023-2 missing back/colors are pulled forward; no hero → empty; size card only with values; never more than 10',()=>{
 const f=full();delete f.slots.back;f.colors=[f.colors[0]];
 assert.deepEqual(instagramSlides(f).map(x=>x.kind),['hero','model','model','detail','detail','detail','size']);
 assert.deepEqual(instagramSlides({...full(),rows:[{size:'FREE',chest:'',length:''}]}).map(x=>x.kind).slice(-1),['color'],'사이즈 이름만 있으면 카드 없음');
 const nohero=full();nohero.slots.hero={id:'hero',image:null};assert.deepEqual(instagramSlides(nohero),[]);
 const list=applySlideOrder(instagramSlides(full()),null);const many=[...list,...list.map(x=>({...x,id:x.id+'b'}))];
 assert.equal(postedSlides(many).length,10,'포함 11장 이상이면 앞 10장만 올라감');
});
test('023-3 saved order with a vanished id: no error, skipped; new slides appended; include kept',()=>{
 const list=instagramSlides(full());
 const saved=[{id:'back',include:true},{id:'mc:gone',include:true},{id:'hero',include:true},{id:'mc:m1',include:false}];
 const out=applySlideOrder(list,saved);
 assert.deepEqual(out.slice(0,3).map(x=>[x.id,x.include]),[['back',true],['hero',true],['mc:m1',false]]);
 assert.equal(out.length,list.length);assert.deepEqual(slideState(out)[2],{id:'mc:m1',include:false});
});
test("023-4 AI line positions: '2~3'; moved back → '4~5'; split → '2, 5'; none → empty",()=>{
 const list=instagramSlides(full());
 assert.equal(aiPositions(list),'2~3');
 assert.equal(aiLineOf(list),'※ 2~3번째 사진은 AI로 만든 모델 착용 이미지입니다. 색·디테일은 1번 실물 사진을 기준으로 봐 주세요.');
 const ids=['hero','d:d3','d:d4','mc:m1','mc:m2','d:d5','back','color','size'];
 assert.equal(aiPositions(applySlideOrder(list,ids.map(id=>({id,include:true})))),'4~5');
 assert.equal(aiPositions(applySlideOrder(list,['hero','mc:m1','d:d3','d:d4','mc:m2'].map(id=>({id,include:true})))),'2, 5');
 assert.equal(aiPositions(applySlideOrder(list,[{id:'mc:m1',include:false},{id:'mc:m2',include:false}])),'');
 assert.equal(aiLineOf(instagramSlides({...full(),modelCuts:[]})),'');
});
test('023-5 hashtags: 5 pass, 6 rejected (screen function + server, no Instagram request); keep-first-5 keeps #wooahshop',async()=>{
 const five='글\n#a #b #c #d #e',six=five+' #f';
 assert.equal(hashtagProblem(five),'');assert.equal(hashtagProblem(six),'해시태그는 5개까지만 올라갑니다(지금 6개)');
 const kept=keepFirstTags('#a #b #c #d #e #f #wooahshop');
 assert.deepEqual(kept.match(/#\S+/g).sort(),['#a','#b','#c','#d','#wooahshop'].sort());
 assert.equal(keepFirstTags('제목\n\n#a #b #c #d #e #f'),'제목\n\n#a #b #c #d #e','다른 글은 그대로');
 const env={INSTAGRAM_ACCESS_TOKEN:'t',INSTAGRAM_POST_PASSWORD:'pw',BLOB_READ_WRITE_TOKEN:'b'},url='https://abc.public.blob.vercel-storage.com/instagram/1-x.jpg';
 const store={owns:u=>u===url,put:async()=>url,sweep:async()=>{}};let calls=0;const request=async()=>{calls++;throw new Error('호출되면 안 됨');};
 await assert.rejects(instagram('publish',{password:'pw',caption:six,urls:[url]},env,request,store,async()=>{}),e=>e.status===400&&/5개까지만 올라갑니다\(지금 6개\)/.test(e.message));
 assert.equal(calls,0,'인스타에 요청하지 않음');
});
test('023-6 default hashtags start with #wooahshop (v2); remembered value without it gets it back; ?v1 default unchanged; season/kind chips',()=>{
 assert.equal(ensureBrand(''),BRAND_TAG);assert.equal(ensureBrand('#데일리룩'),'#wooahshop #데일리룩');assert.equal(ensureBrand('#데일리룩 #WOOAHSHOP'),'#데일리룩 #WOOAHSHOP');
 const t=tagSuggestions('long-pants',new Date(2026,8,10));assert.deepEqual(t.kind,['#슬랙스','#와이드팬츠','#데님팬츠']);assert.deepEqual(t.season,['#가을코디','#간절기코디']);
 assert.deepEqual(tagSuggestions('dress',new Date(2026,11,1)).season,['#겨울코디']);
 assert.deepEqual(tagSuggestions('long-top').kind,['#티셔츠','#블라우스','#셔츠']);assert.deepEqual(tagSuggestions('short-top').kind,['#반팔티','#블라우스','#셔츠']);assert.deepEqual(tagSuggestions('vest').kind,['#니트가디건']);
});
// 기본값 함수는 브라우저 모듈(localStorage)을 쓰므로 여기서는 직접 확인: defaultInstagram(true/false)
test('023-6b defaultInstagram: v2 → #wooahshop + template new; v1 → 예전 기본값',async()=>{
 globalThis.localStorage={getItem:()=>JSON.stringify({hashtags:'#데일리룩'}),setItem(){}};
 globalThis.document=globalThis.document||undefined;
 const {defaultInstagram}=await import('../src/utils/instagramExport.js');
 assert.equal(defaultInstagram(true).hashtags,'#wooahshop #데일리룩');assert.equal(defaultInstagram(true).template,'new');
 assert.equal(defaultInstagram(false).hashtags,'#데일리룩');assert.equal(defaultInstagram(false).template,undefined);
 globalThis.localStorage={getItem:()=>null,setItem(){}};
 assert.equal(defaultInstagram(true).hashtags,'#wooahshop');assert.equal(defaultInstagram(false).hashtags,'#여성의류 #데일리룩');
 delete globalThis.localStorage;
});

// ── B. 캡션 템플릿 3종 ──
const base={title:'라운드 니트 가디건',color:'아이보리',size:'FREE',material:'아크릴 70 울 30',price:'39000',quantity:'5',shipping:'무료배송',note:'',dm:true,profileLink:false,hashtags:'#wooahshop #니트가디건'};
const AI='※ 2~3번째 사진은 AI로 만든 모델 착용 이미지입니다. 색·디테일은 1번 실물 사진을 기준으로 봐 주세요.';
test('023-B1 신상 소개형: 모든 칸 / 최소 / 빈 칸 섞임 — 빈 칸은 줄째 빠지고 빈 줄이 겹치지 않음, AI 줄은 있을 때만',()=>{
 assert.equal(templateCaption({...base,template:'new',hook:'이번 주 신상',fitSize:'M',note:'비침 없음'},{aiLine:AI}),
  '이번 주 신상\n\nNEW | 라운드 니트 가디건\n\n컬러 | 아이보리\n사이즈 | FREE  (모델컷 M 착용)\n소재 | 아크릴 70 울 30\n가격 | 39,000원 (무료배송)\n수량 | 5장 한정\n\n비침 없음\n'+AI+'\n\n구매·문의는 DM 주세요 💌\n#wooahshop #니트가디건');
 assert.equal(templateCaption({template:'new',title:'가디건',hashtags:'#wooahshop'}),'NEW | 가디건\n\n#wooahshop');
 const mixed=templateCaption({...base,template:'new',color:'',material:' ',quantity:'',dm:false});
 assert.equal(mixed,'NEW | 라운드 니트 가디건\n\n사이즈 | FREE\n가격 | 39,000원 (무료배송)\n\n#wooahshop #니트가디건');
 assert.doesNotMatch(mixed,/\n\n\n/);assert.doesNotMatch(mixed,/AI로 만든/);
});
test('023-B2 코디 제안형: 메모 3줄 / 일부만 / 모두 비면 신상형 정보 줄로 대체(고정 문구 빠짐)',()=>{
 assert.equal(templateCaption({...base,template:'styling',hook:'하나로 3가지 코디',styling1:'청바지와',styling2:'슬랙스와',styling3:'원피스 위에'},{aiLine:AI}),
  '하나로 3가지 코디\n\n라운드 니트 가디건 하나로 이렇게 입어 보세요\n\n1) 청바지와\n2) 슬랙스와\n3) 원피스 위에\n\n컬러 아이보리 · 사이즈 FREE · 39,000원\n'+AI+'\n\n저장해 두고 코디할 때 꺼내 보세요\n구매·문의는 DM 주세요 💌\n#wooahshop #니트가디건');
 assert.match(templateCaption({...base,template:'styling',styling2:'슬랙스와'}),/^라운드 니트 가디건 하나로 이렇게 입어 보세요\n\n2\) 슬랙스와\n\n/);
 const fb=templateCaption({...base,template:'styling'});
 assert.doesNotMatch(fb,/이렇게 입어 보세요|저장해 두고/);assert.match(fb,/^라운드 니트 가디건\n\n컬러 \| 아이보리/);
});
test('023-B3 디테일·재입고형: 재입고 켜짐/꺼짐, care는 상세페이지 값에서, DETAIL 메모 없으면 DETAIL 줄 없음',()=>{
 assert.equal(templateCaption({...base,template:'detail',hook:'디테일 보기',restock:true,restockColor:'아이보리',detailNote:'라운드넥 · 자개 단추'},{aiLine:AI,care:'손세탁'}),
  '디테일 보기\n\n기다리시던 아이보리 다시 들어왔어요\n라운드 니트 가디건\n\nDETAIL\n라운드넥 · 자개 단추\nSIZE FREE · FABRIC 아크릴 70 울 30 · CARE 손세탁\n가격 | 39,000원 (무료배송)\n'+AI+'\n\n구매·문의는 DM 주세요 💌\n#wooahshop #니트가디건');
 const off=templateCaption({...base,template:'detail',restock:false,restockColor:'아이보리',care:'드라이'},{care:'손세탁'});
 assert.doesNotMatch(off,/다시 들어왔어요|DETAIL/);assert.match(off,/CARE 드라이/,'직접 입력한 세탁이 우선');
 assert.doesNotMatch(off,/\n\n\n/);
});
