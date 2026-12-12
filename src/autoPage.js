// 1단계 자동 편집·검수 화면(/auto.html): 결과마다 승인·반려·보류, 승인하면 구글 드라이브에 저장, 모든 결정은 검수 기록에 남김.
import {signIn,hasToken,savedFolder,rememberFolder,checkFolder,listFolders,createFolder,uploadFinalPhotos,appendReviewLog,readLessons,loadBaseModels,saveBaseModels,modelFolder,uploadModelImage,downloadModelImage,trashModelImage} from './utils/googleDrive.js';
import {migrateLibrary,modelsFor,addModel,syncLibrary} from './utils/modelLibrary.js';
import {tryonInputs} from './utils/modelCut.js';
import {GARMENTS,sizeFields,newSizeRow,documentBlocks,POINT_FIELDS} from './utils/studioDocument.js';
import {renderDocument} from './utils/studioImages.js';
import {instagramSlides,postedSlides,aiLineOf,aiPositions,hasAiNotice,hashtagProblem,ensureBrand} from './utils/instagramPlan.js';
import {renderSlides,blobToDataUrl} from './utils/instagramExport.js';
import {renderPhoto,splitDetail} from './utils/coupangPackage.js';
import JSZip from 'jszip';
import {uploadProductFile,productPhotoFolder,subFolder,uploadImage,moveFile,listFolderImages,downloadFile,loadSellerProfile,saveSellerProfile} from './utils/googleDrive.js';
import {groupItems,progressText} from './utils/workQueue.js';
import {productDefaults,saveDefaults,DEFAULT_FIELDS,sizeList,syncProfile} from './utils/productDefaults.js';
import {initNaverBox,naverCardSection,naverCommon,NAVER_DETAIL,setNaverSync} from './naverAuto.js';
import {initCoupangBox,coupangCardSection,setCoupangSync} from './coupangAuto.js';
import {info,enableZoom} from './utils/ui.js';

const $=id=>document.getElementById(id);
let clientId=null,folder=null,lessons=[];
fetch('/api/studio?action=status').then(r=>r.json()).then(j=>{clientId=j.googleClientId;}).catch(()=>{});

const shrink=f=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const s=Math.min(1,1024/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*s);c.height=Math.round(i.height*s);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.9));};i.onerror=no;i.src=URL.createObjectURL(f);});
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e;};
// 사진 칸: 사진은 크게, 설명은 첫 마디만 보이고 나머지는 i 아이콘 뒤에 숨김
const fig=(src,cap,cls)=>{const f=el('figure'),text=String(cap),[first]=text.split(' · ');
  f.append(src?el('img',{src,alt:first}):el('div',{className:'noimg',textContent:'!'}));
  const c=el('figcaption',{className:cls||''},el('span',{className:'cap',textContent:first,title:text}));
  if(text!==first||first.length>16)c.append(info(text));
  f.append(c);return f;};
// 카드 안 단계 묶음(접고 펼치기)과 고급 옵션
const sec=(title,open,tip,...kids)=>{const d=el('details',{className:'sec',open});d.append(el('summary',{},title,...(tip?[tip]:[])),...kids);return d;};
const more=(title,...kids)=>{const d=el('details',{className:'more'});d.append(el('summary',{},title),...kids);return d;};
enableZoom();
const toJpeg=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0);ok(c.toDataURL('image/jpeg',.92));};i.onerror=no;i.src=src;});
const SLOT_LABEL={top:'상의(상반신)',bottom:'하의(하반신)',dress:'원피스'};
// 얼굴이 나온 모델컷에서 턱 끝(상의·원피스) 또는 허리선(하의) 위쪽을 앱이 잘라 냅니다. AI가 얼굴을 지우면 마네킹처럼 보여 어색하므로, 얼굴은 그대로 만들고 구도에서만 뺍니다.
async function cropCut(src,composition) {
  const r=await fetch('/api/autoedit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'crop',image:await toJpeg(src),composition})}),j=await r.json();
  if(!r.ok)throw new Error(j.error||'자를 위치를 찾지 못했습니다.');
  if(composition!=='bottom'&&!j.faceVisible)return {src,note:'얼굴이 보이지 않아 그대로 씁니다'};
  const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src;});
  const top=Math.min(Math.round(im.height*(j.y/1000+(composition==='bottom'?-0.01:0.015))),Math.round(im.height*0.6));
  const c=document.createElement('canvas');c.width=im.width;c.height=im.height-top;c.getContext('2d').drawImage(im,0,top,im.width,c.height,0,0,im.width,c.height);
  return {src:c.toDataURL('image/jpeg',.93),note:`위 ${Math.round(top/im.height*100)}%를 잘라 냄`};
}
const small=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const k=Math.min(1,1024/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.85));};i.onerror=no;i.src=src;});
// 모델컷 자동 검수(Claude): 옷이 바뀌었는지 등 큰 결함이면 저장 대상에서 기본 제외합니다.
async function checkCut(garment,cut) {
  const r=await fetch('/api/autoedit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'cutreview',garment:await small(garment),image:await small(cut)})}),j=await r.json();
  if(!r.ok)throw new Error(j.error||'검수 실패');return j;
}
async function igApi(action,body) {
  const r=await fetch(`/api/instagram?action=${action}`,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
  let j;try{j=await r.json();}catch{throw new Error(`서버 응답을 읽을 수 없습니다 (${r.status}).`);}
  if(!r.ok)throw new Error(j.error||'서버 요청에 실패했습니다.');return j;
}
const IG_PW_KEY='fashion-studio-instagram-password';
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);};

async function connect() {
  if(!clientId)throw new Error('구글 드라이브 연결 설정이 서버에 없습니다.');
  if(!hasToken())await signIn(clientId);
  if(!folder){
    const saved=savedFolder();
    try{if(saved){await checkFolder(saved.id);folder=saved;}}catch{}
    if(!folder)folder=(await listFolders())[0]||await createFolder('패션스튜디오 상품');
    rememberFolder(folder);
  }
  try{lessons=await readLessons(folder.id);}catch{}
  await syncFromDrive().catch(()=>{});
  $('drive').textContent=`구글 드라이브 연결됨 · 폴더: ${folder.name}`;
  return folder;
}
$('connect').onclick=()=>connect().catch(e=>{$('drive').textContent=e.message;});

// 결정 기록은 드라이브 연결 중일 때만 남깁니다(연결 전이면 기록하지 않았다고 표시).
async function log(record) {
  if(!hasToken()||!folder)return false;
  try{await appendReviewLog(folder.id,{time:new Date().toISOString(),...record});return true;}catch{return false;}
}

// ---- 공통 문구(배송·교환 안내): 한 번 적으면 모든 상품에 들어가고, 어디서 고치든 그 내용이 다시 공통값이 됩니다(드라이브 판매자공통값 + 이 브라우저). ----
const SHIP_KEY='fashion-studio-ship';
const commonShip=()=>{try{return localStorage.getItem(SHIP_KEY)||'';}catch{return '';}};
async function setCommonShip(v) {
  try{localStorage.setItem(SHIP_KEY,v);}catch{}
  if($('ship').value!==v)$('ship').value=v;
  if(hasToken()&&folder){try{const old=await loadSellerProfile(folder.id)||{};await saveSellerProfile(folder.id,{...old,guide:v});$('shipMsg').textContent='공통 문구를 저장했습니다(드라이브에도 저장).';}catch{$('shipMsg').textContent='이 브라우저에만 저장했습니다(드라이브 저장 실패).';}}
  else $('shipMsg').textContent='이 브라우저에 저장했습니다. 드라이브를 연결하면 드라이브에도 저장됩니다.';
}
$('ship').value=commonShip();$('ship').onchange=()=>setCommonShip($('ship').value);
// 네이버 공통값(처음 한 번): 이 브라우저 + 드라이브 판매자공통값의 naver 칸. 네이버 키는 여기 없음(PC 도우미에만).
const cpBox=initCoupangBox($('coupangBox'));
// ---- 상품 공통 기본값(처음 한 번): 모든 카드 칸에 미리 채움. 비밀번호는 드라이브에 올리지 않고 이 브라우저에만. ----
const defBox=(()=>{
  const box=$('defaultsBox'),v=productDefaults(),inputs={},msg=el('div',{className:'st'});
  const grid=el('div',{style:'display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px 12px'});
  const save=async()=>{const next={};for(const [k,i] of Object.entries(inputs))next[k]=i.value.trim();saveDefaults(next);
    msg.textContent='저장했습니다. 지금부터 새로 생기는 상품 카드에 채워집니다.';
    if(hasToken()&&folder){try{const {password,...pub}=next,old=await loadSellerProfile(folder.id)||{};await saveSellerProfile(folder.id,{...old,defaults:pub});msg.textContent+=' (드라이브에도 저장)';}catch{}}};
  for(const [k,label,ph] of DEFAULT_FIELDS){inputs[k]=el('input',{value:v[k]||'',placeholder:ph,style:'width:100%',onchange:save});grid.append(el('label',{},label,inputs[k]));}
  inputs.password=el('input',{type:'password',autocomplete:'off',value:v.password||localStorage.getItem(IG_PW_KEY)||'',placeholder:'Vercel의 INSTAGRAM_POST_PASSWORD',style:'width:100%',onchange:save});
  grid.append(el('label',{},'게시 비밀번호(인스타·쿠팡 사진 올리기, 한 번만)',inputs.password));
  box.append(el('div',{className:'sub'},'모든 상품에 같은 값',info('옷마다 같은 값을 한 번만 적어 두면 모든 상품 카드의 칸에 미리 채워집니다. 다른 옷만 카드에서 고치세요(카드에서 고친 값은 그 상품에만).')),grid,msg);
  return {inputs};
})();
const naverBox=initNaverBox($('naverBox'),{onSave:async v=>{if(!hasToken()||!folder)return ' 드라이브를 연결하면 드라이브에도 저장됩니다.';const old=await loadSellerProfile(folder.id)||{};await saveSellerProfile(folder.id,{...old,naver:v});return ' 드라이브에도 저장했습니다.';}});
// ---- 공통 기재값(배송·교환 문구, 상품 기본값, 네이버, 쿠팡, 등록한 상품 기록)을 드라이브 판매자공통값에도 둬서 컴퓨터가 바뀌어도 유지 ----
const SYNC={guide:SHIP_KEY,defaults:'fashion-studio-defaults',naver:'fashion-studio-naver',coupang:'fashion-studio-coupang',coupangDone:'fashion-studio-coupang-done',naverDone:'fashion-studio-naver-done'},MERGE=['coupangDone','naverDone'];
function localProfile() {
  const out={};for(const [k,key] of Object.entries(SYNC)){const raw=localStorage.getItem(key);if(k==='guide')out[k]=raw||'';else{try{out[k]=JSON.parse(raw||'{}')||{};}catch{out[k]={};}}}
  delete out.defaults.password;return out; // 비밀번호는 드라이브에 올리지 않음
}
function writeLocal(p) {
  for(const [k,key] of Object.entries(SYNC)){if(k==='guide')localStorage.setItem(key,p[k]||'');else{const v=k==='defaults'?{...p[k],password:productDefaults().password||''}:p[k];localStorage.setItem(key,JSON.stringify(v));}}
  // 화면 칸 다시 채우기
  $('ship').value=p.guide||'';
  for(const [k,i] of Object.entries(defBox.inputs))if(k!=='password')i.value=p.defaults[k]||'';
  for(const [k,i] of Object.entries(naverBox.inputs))i.value=p.naver[k]||'';
  for(const [k,i] of Object.entries(cpBox.inputs))i.value=p.coupang[k]||'';
  for(const [sel,code,name] of [[cpBox.outbound,p.coupang.outboundCode,p.coupang.outboundName],[cpBox.ret,p.coupang.returnCode,p.coupang.returnName]])
    if(code){if(![...sel.options].some(o=>o.value===String(code)))sel.append(el('option',{value:String(code),textContent:`${name||'저장된 곳'} · ${code}`}));sel.value=String(code);}
}
async function syncFromDrive() {
  const old=await loadSellerProfile(folder.id)||{},{remote,local,push}=syncProfile(Object.fromEntries(Object.keys(SYNC).map(k=>[k,old[k]??(k==='guide'?'':{})])),localProfile(),MERGE);
  writeLocal(local);
  if(push)await saveSellerProfile(folder.id,{...old,...remote});
}
let pushTimer=null;
const pushToDrive=()=>{if(!hasToken()||!folder)return;clearTimeout(pushTimer);pushTimer=setTimeout(async()=>{try{const old=await loadSellerProfile(folder.id)||{},p=localProfile();
  for(const k of MERGE)p[k]={...(old[k]||{}),...p[k]};await saveSellerProfile(folder.id,{...old,...p});}catch{}},1500);};
setCoupangSync(pushToDrive);setNaverSync(pushToDrive);
let wf=null;
async function workFolders() {const f=await connect();if(!wf||wf.root!==f.id)wf={root:f.id,work:await subFolder(f.id,'작업중'),done:await subFolder(f.id,'작업완료')};return wf;}

function card(item) {
  const D=productDefaults();
  const file={name:item.name},original=item.front;
  const state={image:null,back:null,notes:[],cuts:[],passed:false},product={id:'auto-'+hash((item.ids||[]).join(',')||item.name),name:item.name.replace(/\.[^.]+$/,'')};
  const head=el('div',{className:'hd',textContent:item.name}),row=el('div',{className:'row'},fig(original,'원본 앞면'),...(item.back?[fig(item.back,'원본 뒷면')]:[]));
  const bar=el('progress',{max:1,value:0}),barText=el('span',{className:'st'});
  let timer=null;const tick=(i,n,label)=>{bar.max=n;bar.value=i;const t0=Date.now();clearInterval(timer);barText.textContent=`${i}/${n} 단계 · ${label}`;if(i<n)timer=setInterval(()=>{barText.textContent=`${i}/${n} 단계 · ${label} · ${Math.round((Date.now()-t0)/1000)}초 경과`;},1000);};
  const status=el('div',{className:'status'}),actions=el('div',{className:'act'}),box=el('div',{className:'card'},el('div',{className:'top'},head,bar,barText),...(item.notes?.length?[el('div',{className:'warn',textContent:'분류 확인 필요: '+item.notes.join(' / ')})]:[]),row,status,actions);
  const set=(t,cls='')=>{status.textContent=t;status.className='status '+cls;};
  function showAttempts(j) {
    for(const a of j.attempts){
      row.append(a.error?fig(null,`${a.n}회차 오류: ${a.error}`,'no'):fig(a.image,`${a.pass?'채택 가능':'큰 결함'} · ${a.summary}${a.notes?.length?' · 메모: '+a.notes.join(', '):''}${a.pass?'':' · '+a.fixes.join(' ')}`,a.pass?'ok':'no'));
      if(a.image){state.image=a.image;state.notes=a.notes||[];}
    }
    state.passed=j.status==='passed';
    set(j.status==='passed'?'채택 가능 · 승인하시겠습니까?':'큰 결함이 남았거나 오류가 있습니다. 사장님 확인이 필요합니다.',j.status==='passed'?'ok':'no');
  }
  async function call(body) {
    const r=await fetch('/api/autoedit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lessons,...body})}),j=await r.json();
    if(!r.ok)throw new Error(j.error||'처리 실패');return j;
  }
  const basePhotos=()=>[{slotId:'step1',label:'1단계 편집',image:state.image},...(state.back?[{slotId:'step1back',label:'1단계 편집 뒷면',image:state.back}]:[])];
  async function doApprove(auto=false) {
    if(!state.image){set('저장할 결과가 없습니다.','no');return false;}
    try{
      const f=await connect();set('드라이브에 저장 중…');
      await uploadFinalPhotos(f.id,product,basePhotos());
      await log({file:file.name,decision:'approved',auto,notes:state.notes});
      set(`${auto?'자동 승인':'승인'}됨 · 드라이브 '${f.name}' 폴더에 저장했습니다.`,'ok');actions.textContent='';return true;
    }catch(e){set('저장 실패: '+e.message,'no');return false;}
  }
  const approve=el('button',{textContent:'승인 · 드라이브 저장',className:'go',onclick:()=>doApprove()});
  const hold=el('button',{textContent:'보류',onclick:async()=>{const ok=await log({file:file.name,decision:'hold',notes:state.notes});set(ok?'보류로 기록했습니다.':'보류(드라이브 연결 전이라 기록은 남기지 않았습니다).');}});
  const reason=el('textarea',{placeholder:'반려 사유를 한글로 적어 주세요 (예: 소매 끝이 잘려 보여요)',rows:2,style:'display:none;width:100%'});
  const redo=el('button',{textContent:'이 사유로 다시 편집',className:'primary paid',style:'display:none',onclick:async()=>{
    const text=reason.value.trim();if(!text)return set('반려 사유를 적어 주세요.','no');
    redo.disabled=true;set('사유를 반영해 다시 편집 중…');
    try{const j=await call({image:original,reason:text});await log({file:file.name,decision:'rejected',reason:text,fix:j.fix,notes:state.notes});if(j.fix)lessons=[...lessons.filter(x=>x!==j.fix),j.fix].slice(-5);showAttempts(j);}
    catch(e){set('다시 편집 실패: '+e.message,'no');}redo.disabled=false;
  }});
  const reject=el('button',{textContent:'반려',className:'danger',onclick:()=>{reason.style.display='block';redo.style.display='inline';reason.focus();}});
  // 모델컷 엔진 비교: 같은 기본 모델 사진 + 같은 옷으로 여러 엔진을 돌려 나란히 보고, 마음에 드는 것만 골라 저장합니다(유료).
  const slot=el('select',{},...Object.entries(SLOT_LABEL).map(([v,t])=>el('option',{value:v,textContent:t})));
  const ENG=[['google','Google 가상 피팅(Virtual Try-On)','약 $0.06/장(추정)'],['geminiTryon','나노바나나(Gemini) 사람+옷','Gemini 요금'],['fashn','FASHN 가상 피팅','약 $0.075~/장(추정)']];
  const picks=ENG.map(([id,label,cost])=>{const c=el('input',{type:'checkbox',checked:id==='geminiTryon'});return {id,label,c,node:el('label',{style:'margin-right:10px'},c,` ${label} (${cost})`)};});
  const cutsRow=el('div',{className:'row'}),cutMsg=el('div',{className:'st'});
  const chosen=[];
  async function runEngine(id,person,garment,composition,pose='try-on') {
    if(id==='google'){
      const r=await fetch('/api/modelshot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'run',provider:'google',model_name:'virtual-try-on',inputs:{person_image:person,product_image:garment,sample_count:1}})}),j=await r.json();
      if(!r.ok)throw new Error(j.error||'Google 가상 피팅 실패');return j.output[0];
    }
    if(id==='geminiTryon'){
      const r=await fetch('/api/compare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({engine:'geminiTryon',image:person,image2:garment,prompt:pose})}),j=await r.json();
      if(!r.ok)throw new Error(j.error||'나노바나나 실패');return j.image;
    }
    const post=b=>fetch('/api/modelshot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}).then(async r=>{const j=await r.json();if(!r.ok)throw new Error(j.error||'FASHN 오류');return j;});
    const {id:job}=await post({action:'run',provider:'fashn',model_name:'tryon-v1.6',inputs:tryonInputs({person,garment,composition,samples:1})});
    for(let i=0;i<40;i++){
      await new Promise(r=>setTimeout(r,3000));
      const st=await post({action:'status',provider:'fashn',id:job});
      if(st.status==='failed')throw new Error('FASHN 실패: '+st.error);
      if(st.status==='completed'&&st.output?.[0])return (await post({action:'fetch',url:st.output[0]})).dataUrl;
    }
    throw new Error('FASHN 결과가 시간 안에 나오지 않았습니다.');
  }
  const POSES=[['정면','Pose: standing straight, front view, arms relaxed at the sides.'],['살짝 옆모습','Pose: body turned slightly to the side (three-quarter view), one hand lightly holding the hem or in a pocket.'],['편한 자세','Pose: relaxed stance with a slight hip shift and arms bent, hands near the waist, front view from a slightly different angle.']];
  async function go(use,question,auto=false) {
    if(!state.image||!use.length){cutMsg.textContent='1단계 결과와 엔진을 확인하세요.';return false;}
    if(!auto&&!confirm(question))return false;let ok=false;
    makeCuts.disabled=true;make3.disabled=true;cutMsg.className='st';cutMsg.textContent='기본 모델 사진을 불러오는 중…';
    try{
      const f=await connect(),lib=migrateLibrary(await loadBaseModels(f.id)||{}),m=modelsFor(lib,slot.value).at(-1);
      if(!m)throw new Error(`드라이브에 '${SLOT_LABEL[slot.value]}' 기본 모델 사진이 없습니다. 기존 앱(/)의 '모델컷' 탭에서 모델을 먼저 등록해 주세요.`);
      const person=await toJpeg(m.image||await downloadModelImage(m.fileId)),garment=await toJpeg(state.image);
      chosen.length=0;cutsRow.textContent='';saveCuts.style.display='none';cutsRow.append(fig(person,`기준 모델 · ${m.name||''} (모든 엔진 동일)`),fig(garment,'입힐 옷'));
      for(const x of use){
        cutMsg.textContent=`${x.label} 처리 중…`;
        try{
          const raw=await runEngine(x.id,person,garment,slot.value,x.pose);
          let src=raw,cropNote='';
          try{const cr=await cropCut(raw,slot.value);src=cr.src;cropNote=' · '+cr.note;}catch(e){cropNote=' · 얼굴 자르기 실패(원본 그대로): '+e.message;}
          let v=null;try{v=await checkCut(garment,src);}catch(e){v={error:e.message};}
          const bad=v.pass===false,keep=el('input',{type:'checkbox',checked:!bad,onchange:()=>{keep.checked?chosen.push(entry):chosen.splice(chosen.indexOf(entry),1);}}),entry={image:src,label:x.label,review:v};
          if(!bad)chosen.push(entry);
          const fg=fig(src,x.label+cropNote);fg.append(el('label',{},keep,' 저장에 포함'));
          fg.append(el('div',{className:'st '+(v.error?'':bad?'no':'ok'),textContent:v.error?'자동 검수 실패(직접 확인해 주세요): '+v.error:(bad?'큰 결함 · 저장에서 제외됨 — ':'검수 통과 — ')+v.summary}));
          if(v.notes?.length)fg.append(el('div',{className:'st',textContent:'메모: '+v.notes.join(' / ')}));
          cutsRow.append(fg);
        }catch(e){cutsRow.append(fig(null,`${x.label} 실패: ${e.message}`,'no'));}
      }
      cutMsg.textContent='결과를 확인하고, 저장할 것만 체크한 뒤 저장을 누르세요. 얼굴은 만들어진 뒤 앱이 턱 아래로 잘라 냅니다(자른 위치가 어색하면 알려 주세요).';
      saveCuts.style.display='inline';
      await saveNow(true);ok=chosen.length>0;
    }catch(e){cutMsg.className='st no';cutMsg.textContent=e.message;}
    makeCuts.disabled=false;make3.disabled=false;return ok;
  }
  const makeCuts=el('button',{textContent:'선택한 엔진으로 비교',className:'paid',onclick:()=>{const use=picks.filter(x=>x.c.checked);go(use,`${use.map(x=>x.label).join(', ')} — 엔진마다 1장씩 유료로 만듭니다. 진행할까요?`);}});
  const cuts3=auto=>go(POSES.map(([n,pose])=>({id:'geminiTryon',label:`나노바나나 · ${n}`,pose})),'나노바나나로 같은 모델에 포즈를 달리한 모델컷 3장을 유료로 만듭니다. 진행할까요?',auto);
  const make3=el('button',{textContent:'모델컷 3장 만들기',className:'primary paid',onclick:()=>cuts3(false)});
  // 생성이 끝나면 자동으로 저장하고, 체크를 바꾼 뒤에는 이 버튼으로 다시 저장합니다(체크 해제한 컷은 드라이브에서 휴지통으로).
  async function saveNow(auto) {
    if(!chosen.length)return;
    try{
      const f=await connect();cutMsg.className='st';cutMsg.textContent=auto?'생성된 모델컷을 드라이브에 자동 저장 중…':'드라이브에 저장 중…';
      await uploadFinalPhotos(f.id,product,[...basePhotos(),...chosen.map((c,i)=>({slotId:'model'+(i+1),label:`모델컷 ${i+1} ${c.label}`,image:c.image}))]);
      await log({file:file.name,decision:'modelcuts_saved',auto,engines:chosen.map(c=>c.label)});
      cutMsg.className='st ok';cutMsg.textContent=`${auto?'자동 저장했습니다':'저장했습니다'} · 드라이브 '${f.name}' 폴더 (모델컷 ${chosen.length}장)`;
    }catch(e){cutMsg.className='st no';cutMsg.textContent='저장 실패: '+e.message;}
  }
  const saveCuts=el('button',{textContent:'체크한 모델컷만 다시 저장',style:'display:none',onclick:()=>saveNow(false)});
  box.append(sec('모델컷',true,info('나노바나나로 같은 기본 모델에 포즈 3가지(정면·살짝 옆모습·편한 자세)로 입혀 3장을 만듭니다. 만든 뒤 자동 검수해서 큰 결함은 저장에서 빼고 나머지는 드라이브에 자동 저장합니다. 체크를 바꾸면 ‘체크한 모델컷만 다시 저장’을 누르세요. 왼쪽 칸은 구도(상의·하의·원피스)입니다.'),el('div',{className:'act'},slot,make3,saveCuts),cutMsg,cutsRow,more('다른 엔진과 비교 (고급)',el('div',{className:'act'},...picks.map(x=>x.node)),el('div',{className:'act'},makeCuts))));
  // 상세페이지: 승인한 1단계 사진 + 모델컷 + 문구 + 사이즈표(사장님 입력) → 한 장의 PNG
  const T={pt:Object.fromEntries(POINT_FIELDS.map(([k,l])=>[k,el('input',{placeholder:l,size:10})])),ship:el('textarea',{placeholder:'배송·교환 안내 문구(직접 입력, 이 브라우저에 기억됨. 비우면 상세페이지에 넣지 않음)',rows:2,style:'width:100%',value:commonShip(),onchange:()=>setCommonShip(T.ship.value)}),name:el('input',{placeholder:'상품명',size:30}),intro:el('input',{placeholder:'소개 한 줄',size:50}),desc:el('textarea',{placeholder:'상품 설명',rows:3,style:'width:100%'}),
    material:el('input',{placeholder:'소재 (라벨 확인값)',size:30,value:D.material||''}),care:el('input',{placeholder:'세탁 (예: 손세탁)',size:30,value:D.care||''}),fit:el('input',{placeholder:'핏 (예: 여유 있는 기본 핏)',size:30,value:D.fit||''})};
  const garment=el('select',{},...GARMENTS.map(g=>el('option',{value:g.id,textContent:g.label})));
  let rows=sizeList(D.sizes).length?sizeList(D.sizes).map(size=>({...newSizeRow(),size})):[newSizeRow()];const sizeBox=el('div',{});
  const drawSize=()=>{sizeBox.textContent='';const f=sizeFields(garment.value),t=el('table',{border:1,cellPadding:3});
    t.append(el('tr',{},...f.map(([,l])=>el('th',{textContent:l})),el('th',{textContent:''})));
    rows.forEach((r,i)=>t.append(el('tr',{},...f.map(([k])=>el('td',{},el('input',{size:8,value:r[k]||'',oninput:e=>{r[k]=e.target.value;}}))),el('td',{},el('button',{textContent:'삭제',disabled:rows.length===1,onclick:()=>{rows.splice(i,1);drawSize();}})))));
    sizeBox.append(t,el('button',{textContent:'사이즈 행 추가',disabled:rows.length>=12,onclick:()=>{rows.push(newSizeRow());drawSize();}}));};
  garment.onchange=drawSize;drawSize();
  const pageMsg=el('div',{className:'st'}),pagePrev=el('div',{className:'preview'}),pageBlob={b:null};
  async function doCopy() {
    if(!state.image){pageMsg.textContent='먼저 1단계 결과가 필요합니다.';return false;}let ok=false;
    copyBtn.disabled=true;pageMsg.className='st';pageMsg.textContent='사진에서 보이는 내용으로 문구를 쓰는 중…';
    try{const c=await call({action:'copy',image:state.image,name:T.name.value});T.name.value=T.name.value||c.headline;T.intro.value=c.intro;T.desc.value=c.description;pageMsg.textContent='초안입니다. 소재·치수 같은 사진으로 알 수 없는 내용은 쓰지 않았으니, 확인하고 고쳐 주세요.';ok=true;if(!igCap.value.trim())igDraft.onclick();}
    catch(e){pageMsg.className='st no';pageMsg.textContent=e.message;}copyBtn.disabled=false;return ok;}
  const copyBtn=el('button',{textContent:'문구 자동 작성',className:'paid',onclick:()=>doCopy()});
  async function doPage() {
    if(!state.image){pageMsg.textContent='먼저 1단계 결과가 필요합니다.';return false;}let ok=false;
    makePage.disabled=true;pageMsg.className='st';pageMsg.textContent='상세페이지를 그리는 중…';
    try{
      const texts={brand:'DOOSON',headline:T.name.value,intro:T.intro.value,tagline:'',material:T.material.value,care:T.care.value,fitNote:T.fit.value,sizeTitle:'Size',sizeNote:'단위: cm · 단면 기준\n측정 위치와 방법에 따라 실측값에 차이가 있을 수 있습니다.',detailTitle:'Detail',colorTitle:'Color choice',infoTitle:'Info',description:T.desc.value};
      const blocks=documentBlocks({slots:{hero:{enabled:true,image:state.image,label:'정면'},...(state.back?{back:{enabled:true,image:state.back,label:'후면'}}:{})},texts,garment:garment.value,rows,v2:true,layout:'dooson',modelCuts:chosen.map(c=>({src:c.image})),name:product.name,point:Object.fromEntries(POINT_FIELDS.map(([k])=>[k,T.pt[k].value])),seller:{guide:T.ship.value}});
      if(T.desc.value.trim()){const i=blocks.findIndex(b=>b.role==='hero');blocks.splice(i<0?1:i+1,0,{kind:'text',value:T.desc.value,size:26,role:'body'});}
      pageBlob.b=await renderDocument(blocks);
      pagePrev.textContent='';pagePrev.append(el('img',{src:URL.createObjectURL(pageBlob.b),alt:'상세페이지 미리보기'}));
      pageMsg.textContent='미리보기입니다. 사이즈표 숫자는 사장님이 직접 입력한 값만 들어갑니다(빈칸은 —).';savePage.style.display='inline';ok=true;
    }catch(e){pageMsg.className='st no';pageMsg.textContent='만들기 실패: '+e.message;}makePage.disabled=false;return ok;}
  const makePage=el('button',{textContent:'미리보기 만들기',className:'primary',onclick:()=>doPage()});
  async function doSavePage() {
    try{const f=await connect();pageMsg.textContent='드라이브에 저장 중…';
      const pf=await productPhotoFolder(f.id,product); // 1단계·모델컷이 저장되는 그 상품 폴더
      await uploadProductFile(pf.id,product,{kind:'detailpage',name:`${product.name} 상세페이지.png`,blob:pageBlob.b});
      await log({file:file.name,decision:'detailpage_saved'});pageMsg.className='st ok';pageMsg.textContent=`저장했습니다 · 드라이브 '${f.name}' / '${pf.name}' 폴더(1단계·모델컷과 같은 폴더)`;return true;}
    catch(e){pageMsg.className='st no';pageMsg.textContent='저장 실패: '+e.message;return false;}}
  const savePage=el('button',{textContent:'드라이브에 저장',className:'go',style:'display:none',onclick:()=>doSavePage()});
  box.append(sec('상세페이지',true,info('승인한 사진 + 모델컷 + 문구 + 사이즈표를 한 장의 이미지로 만듭니다. 소재·세탁·사이즈·핵심 포인트는 사진으로 알 수 없으니 ‘입력 칸’을 열어 직접 적은 뒤 미리보기를 다시 만들어 주세요. 핵심 포인트는 빈칸이면 빠지고, 사이즈표 숫자는 직접 입력한 값만 들어갑니다(빈칸은 —).'),el('div',{className:'act'},makePage,savePage,copyBtn),pageMsg,pagePrev,more('입력 칸 열기 (상품명·설명·소재·핵심 포인트·사이즈표)',el('div',{className:'act'},'옷 종류 ',garment,' ',T.name,' ',T.intro),el('div',{},T.desc),el('div',{className:'act'},T.material,' ',T.care,' ',T.fit),el('div',{className:'act'},'핵심 포인트 ',...POINT_FIELDS.map(([k])=>T.pt[k])),el('div',{},T.ship),el('div',{className:'sub'},'사이즈표'),sizeBox)));
  // ---- 등록: 인스타그램 게시 / 쿠팡 이미지 묶음 / 네이버(비공개 자동 등록 + 이미지 묶음) ----
  const regMsg=el('div',{className:'st'}),igCap=el('textarea',{rows:6,style:'width:100%',placeholder:'인스타 캡션(아래 "캡션 초안"을 누르면 채워집니다)'}),igTags=el('input',{placeholder:'해시태그 (최대 5개, 예: #데일리룩 #여성의류)',size:40,value:D.hashtags||''});
  const igPw=el('input',{type:'password',placeholder:'게시 비밀번호',size:16,autocomplete:'off'});try{igPw.value=D.password||localStorage.getItem(IG_PW_KEY)||'';}catch{}
  if(igPw.value)igPw.style.display='none'; // 공통값에 저장돼 있으면 칸을 숨김
  const slideList=()=>instagramSlides({slots:{hero:{enabled:true,image:state.image,label:'정면'}},modelCuts:chosen.map((c,i)=>({id:i,src:c.image,enabled:true})),colors:[],garment:garment.value,rows});
  const igDraft=el('button',{textContent:'캡션 초안',onclick:()=>{
    const list=slideList(),ai=aiLineOf(list);
    igCap.value=[T.name.value,T.intro.value,'',ai,'',ensureBrand(igTags.value)].filter((x,i,a)=>x||(i>0&&a[i-1])).join('\n').trim();
    regMsg.className='st';regMsg.textContent='초안입니다. 소재·가격 같은 확인된 내용만 직접 더하세요. AI 모델컷이 포함되면 AI 표시 문구가 필요합니다.';}});
  const igPost=el('button',{textContent:'인스타그램에 게시',className:'primary',onclick:async()=>{
    if(!state.image)return regMsg.textContent='먼저 1단계 결과가 필요합니다.';
    const list=slideList(),caption=igCap.value.trim(),prob=hashtagProblem(caption);
    if(!caption)return regMsg.textContent='캡션을 먼저 적어 주세요.';
    if(prob)return regMsg.textContent=prob;
    if(aiPositions(list)&&!hasAiNotice(caption))return regMsg.textContent='AI 모델컷이 들어 있어 캡션에 "AI로 만든 이미지" 표시가 필요합니다. "캡션 초안"을 누르면 문구가 들어갑니다.';
    if(!igPw.value)return regMsg.textContent='게시 비밀번호를 입력하세요.';
    const n=postedSlides(list).length;
    if(!confirm(`사진 ${n}장과 캡션을 인스타그램에 지금 바로 게시합니다.\n게시한 뒤에는 인스타그램 앱에서만 수정·삭제할 수 있습니다. 게시할까요?`))return;
    igPost.disabled=true;regMsg.className='st';
    try{
      localStorage.setItem(IG_PW_KEY,igPw.value);
      regMsg.textContent='사진을 인스타 규격으로 바꾸는 중…';const blobs=(await renderSlides(list)).map(r=>r.blob),urls=[];
      for(let i=0;i<blobs.length;i++){regMsg.textContent=`${i+1}/${blobs.length} 사진 올리는 중…`;urls.push((await igApi('upload',{password:igPw.value,image:await blobToDataUrl(blobs[i])})).url);}
      regMsg.textContent='인스타그램에 게시하는 중 (최대 1분)…';
      const r=await igApi('publish',{password:igPw.value,caption,urls});
      await log({file:file.name,decision:'instagram_posted',count:r.count,permalink:r.permalink||''});
      regMsg.className='st ok';regMsg.textContent=`인스타그램 게시 완료 · 사진 ${r.count}장${r.username?` · @${r.username}`:''}`;
      if(r.permalink)regMsg.append(' ',el('a',{href:r.permalink,target:'_blank',rel:'noreferrer',textContent:'게시물 보기'}));
    }catch(e){regMsg.className='st no';regMsg.textContent='게시 실패: '+e.message;}
    igPost.disabled=false;}});
  const pack=(label,tag,title,spec,extra)=>{const btn=el('button',{textContent:label,onclick:async()=>{
    if(!state.image)return regMsg.textContent='먼저 1단계 결과가 필요합니다.';
    if(!pageBlob.b)return regMsg.textContent='먼저 위 상세페이지의 "미리보기 만들기"를 눌러 주세요(상세 이미지를 나누려면 필요합니다).';
    btn.disabled=true;regMsg.className='st';regMsg.textContent=title+' 규격으로 바꾸는 중…';
    try{
      const zip=new JSZip(),main=await renderPhoto(state.image);zip.file('대표_01.jpg',main.blob);
      for(const [i,c] of chosen.entries())zip.file(`추가_${String(i+1).padStart(2,'0')}.jpg`,(await renderPhoto(c.image,{ai:true})).blob);
      const parts=await splitDetail(pageBlob.b,spec);parts.forEach((p,i)=>zip.file(`상세_${String(i+1).padStart(2,'0')}.jpg`,p.blob));
      zip.file('안내.txt',`${title} 상품 등록에 올리는 이미지 묶음입니다(${product.name}).\n- 대표_01: 대표 이미지 (1000x1000 흰 배경)\n- 추가_*: 추가 이미지(AI 모델컷은 'AI 모델 컷' 표시 포함)\n- 상세_*: 상세 설명 이미지(위에서 아래 순서)\n카테고리·가격·상품고시·옵션은 이 묶음에 없습니다. ${title} 판매자 화면에서 직접 입력하세요.\n`);
      const blob=await zip.generateAsync({type:'blob'}),a=el('a',{href:URL.createObjectURL(blob),download:`${tag}_${product.id}.zip`});document.body.append(a);a.click();a.remove();
      let saved='';try{const f=await connect(),pf=await productPhotoFolder(f.id,product);await uploadProductFile(pf.id,product,{kind:tag+'zip',name:`${product.name} ${title} 이미지.zip`,blob});saved=' · 드라이브 상품 폴더에도 저장했습니다';}catch{saved=' · (드라이브 저장은 연결 후 가능)';}
      await log({file:file.name,decision:tag+'_zip',photos:1+chosen.length,detail:parts.length});
      regMsg.className='st ok';regMsg.textContent=`${title} 이미지 묶음을 내려받았습니다 (대표 1 · 추가 ${chosen.length} · 상세 ${parts.length})${saved}`;
    }catch(e){regMsg.className='st no';regMsg.textContent='만들기 실패: '+e.message;}btn.disabled=false;}});return btn;};
  const cpBtn=pack('쿠팡 이미지 묶음(ZIP) 만들기','coupang','쿠팡',undefined);
  const cpAuto=coupangCardSection({log,get:()=>({image:state.image,chosen,page:pageBlob.b,name:T.name.value.trim()||product.name,material:T.material.value,care:T.care.value,sizes:rows.map(r=>String(r.size||'').trim()).filter(Boolean),productId:product.id,file:file.name,garment:garment.value,color:item.color||''})});
  const nvBtn=pack('스마트스토어 이미지 묶음(ZIP) 만들기','naver','스마트스토어',NAVER_DETAIL);
  const nvAuto=naverCardSection({log,get:()=>({image:state.image,chosen,page:pageBlob.b,name:T.name.value.trim()||product.name,material:T.material.value,care:T.care.value,sizes:rows.map(r=>String(r.size||'').trim()).filter(Boolean),productId:product.id,file:file.name,color:item.color||''})});

  box.append(sec('등록 · 인스타·쿠팡·스마트스토어',false,null,
    el('div',{className:'sub'},'인스타그램',info('정면 + 모델컷 최대 2장 + 사이즈를 입력했으면 사이즈 카드까지 올립니다.')),el('div',{},igTags),el('div',{},igCap),el('div',{className:'act'},igPw,igDraft,igPost),
    cpAuto,el('div',{className:'act'},cpBtn,info('직접 올리실 때 쓰는 이미지 묶음입니다(대표·추가·상세 분할).')),
    nvAuto,el('div',{className:'act'},nvBtn,info('직접 올리실 때 쓰는 이미지 묶음입니다. 상세 이미지는 가로 860px로 4000px씩 나눕니다(최대 높이 규격은 확인 못 함).')),regMsg));
  actions.append(approve,reject,hold,reason,redo);
  async function run() {
    set('편집·검수 중… (보통 1~2분)');
    try{showAttempts(await call({image:original}));}catch(e){set('실패: '+e.message,'no');state.passed=false;}
    if(item.back&&state.image){
      try{const j=await call({image:item.back}),a=j.attempts.filter(x=>x.image).at(-1);
        if(a){state.back=a.image;row.append(fig(a.image,`뒷면 · ${a.pass?'채택 가능':'큰 결함'} · ${a.summary}`,a.pass?'ok':'no'));}
        if(j.status!=='passed'){state.passed=false;set('뒷면 편집에 큰 결함이 있습니다. 사장님 확인이 필요합니다.','no');}}
      catch(e){state.passed=false;set('뒷면 편집 실패: '+e.message,'no');}
    }
    return state.passed;
  }
  // 작업이 끝난 원본 사진(앞·뒤)을 '작업완료' 폴더로 옮겨 다음 작업과 섞이지 않게 합니다.
  async function finish() {
    try{const w=await workFolders();for(const id of item.ids||[])await moveFile(id,w.work.id,w.done.id);await log({file:file.name,decision:'finished'});
      set(`작업 완료 · 원본 ${item.ids?.length||0}장을 '작업완료' 폴더로 옮겼습니다.`,'ok');doneBtn.style.display='none';return true;}
    catch(e){set('원본 옮기기 실패: '+e.message,'no');return false;}
  }
  const doneBtn=el('button',{textContent:'작업 완료 처리',title:'원본을 작업완료 폴더로 옮깁니다',onclick:()=>finish(),style:item.ids?.length?'':'display:none'});
  actions.append(doneBtn);
  // 자동 진행: 편집·검수 → 승인 저장 → 모델컷 → 문구 → 상세페이지 → 저장 → 원본 이동. 어느 단계든 실패·큰 결함이면 멈추고 사장님 확인으로 넘깁니다.
  async function auto(opt) {
    const steps=[['편집·검수',run],['승인 저장',()=>doApprove(true)],...(opt.cuts?[['모델컷 3장',()=>cuts3(true)]]:[]),...(opt.copy?[['문구 작성',doCopy]]:[]),['상세페이지',doPage],['상세페이지 저장',doSavePage],['원본 완료 이동',finish]];
    for(const [i,[label,fn]] of steps.entries()){
      tick(i,steps.length,label+' 중');
      if(!await fn()){clearInterval(timer);barText.textContent=`${i}/${steps.length} 단계 · '${label}'에서 멈춤 — 아래에서 확인해 주세요`;barText.className='st no';return false;}
    }
    tick(steps.length,steps.length,'완료');barText.className='st ok';return true;
  }
  return {box,run,auto};
}

// ---- 대량 처리: 올리기 → 작업중 폴더 → 분류(같은 옷 앞·뒤 묶기) → 한 품목씩 자동 진행 → 원본은 작업완료 폴더로 ----
const seen=new Set(),items=[];let pending=[];
const thumb=blob=>new Promise((ok,no)=>{const i=new Image(),u=URL.createObjectURL(blob);i.onload=()=>{const k=Math.min(1,512/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',.7));};i.onerror=no;i.src=u;});
function drawProgress() {
  const p=progressText(items);$('allBar').max=Math.max(1,p.n);$('allBar').value=p.done+p.stop;$('allText').textContent=items.length?p.text:'';
}
async function refresh() {
  const w=await workFolders(),list=await listFolderImages(w.work.id);
  pending=list.filter(x=>!seen.has(x.id));
  $('qMsg').textContent=`'작업중' 폴더: 사진 ${list.length}장 · 그중 새로 분류할 사진 ${pending.length}장`;
  $('go').disabled=!pending.length;
}
$('refresh').onclick=()=>refresh().catch(e=>{$('qMsg').textContent=e.message;});
$('files').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';if(!files.length)return;
  try{const w=await workFolders();
    for(const [i,f] of files.entries()){$('qMsg').textContent=`'작업중' 폴더에 올리는 중 ${i+1}/${files.length}…`;await uploadImage(w.work.id,f);}
    await refresh();
  }catch(err){$('qMsg').textContent='올리기 실패: '+err.message;}
};
async function classify(photos) {
  // 24장씩 나눠 분류하고, 앞 묶음에서 찾은 옷의 대표 사진을 참고로 함께 보내 같은 옷을 이어 붙입니다.
  const all={garments:[],photos:[]},refs=[];
  for(let i=0;i<photos.length;i+=24){
    $('qMsg').textContent=`옷 종류·앞뒤 분류 중 ${Math.min(i+24,photos.length)}/${photos.length}장…`;
    const r=await fetch('/api/studio?action=classify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'hanger',photos:photos.slice(i,i+24).map(p=>({id:p.id,image:p.thumb})),references:refs.slice(-24)})}),j=await r.json();
    if(!r.ok)throw new Error(j.error||'분류 실패');
    all.garments.push(...j.garments);all.photos.push(...j.photos);
    for(const g of j.garments){const p=j.photos.find(x=>x.garment===g.id);if(p)refs.push({id:g.id,description:g.description,image:photos.find(x=>x.id===p.id).thumb});}
  }
  return all;
}
$('go').onclick=async()=>{
  if(!pending.length)return;
  const opt={cuts:$('optCuts').checked,copy:$('optCopy').checked};
  if(!confirm(`사진 ${pending.length}장을 분류(Claude)한 뒤 품목마다 자동 진행합니다. 품목마다 편집(앞·뒤)·검수${opt.cuts?'·모델컷 3장과 검수':''}${opt.copy?'·문구 작성':''}가 유료로 진행됩니다. 진행할까요?`))return;
  $('go').disabled=true;$('refresh').disabled=true;
  try{
    const batch=pending;pending=[];
    const photos=[];
    for(const [i,f] of batch.entries()){$('qMsg').textContent=`사진 불러오는 중 ${i+1}/${batch.length}…`;const blob=await downloadFile(f.id);photos.push({id:f.id,name:f.name,blob,thumb:await thumb(blob)});}
    const groups=groupItems(await classify(photos));
    batch.forEach(f=>seen.add(f.id));
    const byId=new Map(photos.map(p=>[p.id,p]));
    const cards=[];
    for(const g of groups){
      const it={name:g.name,front:await shrink(byId.get(g.front).blob),back:g.back?await shrink(byId.get(g.back).blob):null,ids:g.ids,notes:g.notes,color:g.color,status:'waiting'};
      const c=card(it);items.push(it);cards.push([it,c]);$('out').append(c.box);
    }
    $('qMsg').textContent=`분류 끝 · ${groups.length}품목 (사진 ${photos.length}장)${groups.some(g=>g.review)?' · 일부는 분류 확인 필요 표시가 있습니다':''}`;drawProgress();
    for(const [it,c] of cards){it.status=await c.auto(opt)?'done':'stopped';drawProgress();}
    $('qMsg').textContent='자동 진행이 끝났습니다. 멈춘 품목은 카드에서 확인 후 버튼으로 이어서 진행해 주세요.';
  }catch(e){$('qMsg').textContent='실패: '+e.message;}
  $('refresh').disabled=false;await refresh().catch(()=>{});
};

// ---- 기본 모델 만들기: 모든 엔진이 같은 사람 사진으로 비교되도록 '기준 모델'을 먼저 정해 드라이브 모델보관함에 저장합니다 ----
const driveDeps=id=>({loadIndex:()=>loadBaseModels(id),saveIndex:v=>saveBaseModels(id,v),folder:()=>modelFolder(id),upload:(f,m)=>uploadModelImage(f,m),download:fid=>downloadModelImage(fid),trash:fid=>trashModelImage(fid)});
const MODEL_PROMPT={
  top:'Photo of a young Korean woman with a natural, friendly face, upper body shot from the top of her head down to the hips, looking at the camera, wearing a plain white fitted crew-neck t-shirt, arms relaxed at her sides, standing straight, plain light gray studio wall, soft natural light, realistic fashion e-commerce photo, no logos, no text.',
  bottom:'Full-body photo of a young Korean woman with a natural, friendly face, from head to feet, looking at the camera, wearing a plain white fitted t-shirt tucked into plain fitted neutral beige shorts, standing straight, plain white sneakers, plain light gray studio wall, soft natural light, realistic fashion e-commerce photo, no logos, no text.',
  dress:'Photo of a young Korean woman with a natural, friendly face, from the top of her head down to below the knees, looking at the camera, wearing a plain white fitted knee-length slip dress, arms relaxed at her sides, standing straight, plain light gray studio wall, soft natural light, realistic fashion e-commerce photo, no logos, no text.',
};
async function saveBaseModel(slot,image,name) {
  const f=await connect(),local=migrateLibrary(await loadBaseModels(f.id)||{});
  const {lib}=addModel(local,{slot,image,name});
  await syncLibrary(lib,driveDeps(f.id));
}
(function baseModelUI(){
  const slot=$('bmSlot'),out=$('bmOut'),msg=$('bmMsg');
  const show=src=>{const g=fig(src,'후보'),b=el('button',{textContent:'기본 모델로 저장',className:'primary',onclick:async()=>{
    b.disabled=true;msg.textContent='드라이브에 저장 중…';
    try{await saveBaseModel(slot.value,await toJpeg(src),$('bmName').value);msg.className='st ok';msg.textContent=`저장했습니다 · '${SLOT_LABEL[slot.value]}' 기본 모델이 드라이브 모델보관함에 들어갔습니다. 아래 모델컷은 가장 최근에 저장한 모델로 만들어지고, 얼굴 위쪽은 앱이 잘라 냅니다.`;}
    catch(e){msg.className='st no';msg.textContent='저장 실패: '+e.message;}b.disabled=false;}});g.append(b);out.append(g);};
  $('bmMake').onclick=async()=>{
    if(!confirm('나노바나나로 기본 모델 후보 3장을 만듭니다(유료). 진행할까요?'))return;
    $('bmMake').disabled=true;out.textContent='';msg.className='st';
    for(let i=1;i<=3;i++){
      msg.textContent=`후보 ${i}/3 만드는 중…`;
      try{const r=await fetch('/api/compare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({engine:'geminiText',prompt:MODEL_PROMPT[slot.value]})}),j=await r.json();
        if(!r.ok)throw new Error(j.error||'생성 실패');show(j.image);}
      catch(e){out.append(fig(null,`후보 ${i} 실패: ${e.message}`,'no'));}
    }
    msg.textContent='마음에 드는 후보를 고르세요. 얼굴이 자연스럽지 않거나 옷에 무늬가 있으면 다른 후보를 쓰세요.';$('bmMake').disabled=false;
  };
  $('bmFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f){out.textContent='';show(await shrink(f));msg.textContent='내 사진으로 등록합니다. 얼굴이 나오지 않는 구도인지 확인하세요.';}};
})();
