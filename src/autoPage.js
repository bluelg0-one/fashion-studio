// 1단계 자동 편집·검수 화면(/auto.html): 결과마다 승인·반려·보류, 승인하면 구글 드라이브에 저장, 모든 결정은 검수 기록에 남김.
import {signIn,hasToken,savedFolder,rememberFolder,checkFolder,listFolders,createFolder,uploadFinalPhotos,appendReviewLog} from './utils/googleDrive.js';

const $=id=>document.getElementById(id);
let clientId=null,folder=null;
fetch('/api/studio?action=status').then(r=>r.json()).then(j=>{clientId=j.googleClientId;}).catch(()=>{});

const shrink=f=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const s=Math.min(1,1024/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*s);c.height=Math.round(i.height*s);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.9));};i.onerror=no;i.src=URL.createObjectURL(f);});
const el=(tag,props={},...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e;};
const fig=(src,cap,cls)=>{const f=el('figure');if(src)f.append(el('img',{src}));f.append(el('figcaption',{textContent:cap,className:cls||''}));return f;};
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
  $('drive').textContent=`구글 드라이브 연결됨 · 폴더: ${folder.name}`;
  return folder;
}
$('connect').onclick=()=>connect().catch(e=>{$('drive').textContent=e.message;});

// 결정 기록은 드라이브 연결 중일 때만 남깁니다(연결 전이면 기록하지 않았다고 표시).
async function log(record) {
  if(!hasToken()||!folder)return false;
  try{await appendReviewLog(folder.id,{time:new Date().toISOString(),...record});return true;}catch{return false;}
}

function card(file,original) {
  const state={image:null,notes:[]},product={id:'auto-'+hash(file.name),name:file.name.replace(/\.[^.]+$/,'')};
  const head=el('div',{className:'hd',textContent:`${file.name}`}),row=el('div',{className:'row'},fig(original,'원본'));
  const status=el('div',{className:'st'}),actions=el('div',{className:'act'}),box=el('div',{},head,row,status,actions);
  const set=(t,cls='')=>{status.textContent=t;status.className='st '+cls;};
  function showAttempts(j) {
    for(const a of j.attempts){
      row.append(a.error?fig(null,`${a.n}회차 오류: ${a.error}`,'no'):fig(a.image,`${a.pass?'채택 가능':'큰 결함'} · ${a.summary}${a.notes?.length?' · 메모: '+a.notes.join(', '):''}${a.pass?'':' · '+a.fixes.join(' ')}`,a.pass?'ok':'no'));
      if(a.image){state.image=a.image;state.notes=a.notes||[];}
    }
    set(j.status==='passed'?'채택 가능 · 승인하시겠습니까?':'큰 결함이 남았거나 오류가 있습니다. 사장님 확인이 필요합니다.',j.status==='passed'?'ok':'no');
  }
  async function call(body) {
    const r=await fetch('/api/autoedit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json();
    if(!r.ok)throw new Error(j.error||'처리 실패');return j;
  }
  const approve=el('button',{textContent:'승인(드라이브 저장)',onclick:async()=>{
    if(!state.image)return set('저장할 결과가 없습니다.','no');
    try{
      const f=await connect();set('드라이브에 저장 중…');
      await uploadFinalPhotos(f.id,product,[{slotId:'step1',label:'1단계 편집',image:state.image}]);
      await log({file:file.name,decision:'approved',notes:state.notes});
      set(`승인됨 · 드라이브 '${f.name}' 폴더에 저장했습니다.`,'ok');actions.textContent='';
    }catch(e){set('저장 실패: '+e.message,'no');}
  }});
  const hold=el('button',{textContent:'보류',onclick:async()=>{const ok=await log({file:file.name,decision:'hold',notes:state.notes});set(ok?'보류로 기록했습니다.':'보류(드라이브 연결 전이라 기록은 남기지 않았습니다).');}});
  const reason=el('textarea',{placeholder:'반려 사유를 한글로 적어 주세요 (예: 소매 끝이 잘려 보여요)',rows:2,style:'display:none;width:100%'});
  const redo=el('button',{textContent:'이 사유로 다시 편집(요금 발생)',style:'display:none',onclick:async()=>{
    const text=reason.value.trim();if(!text)return set('반려 사유를 적어 주세요.','no');
    redo.disabled=true;set('사유를 반영해 다시 편집 중…');
    try{await log({file:file.name,decision:'rejected',reason:text,notes:state.notes});showAttempts(await call({image:original,reason:text}));}
    catch(e){set('다시 편집 실패: '+e.message,'no');}redo.disabled=false;
  }});
  const reject=el('button',{textContent:'반려',onclick:()=>{reason.style.display='block';redo.style.display='inline';reason.focus();}});
  actions.append(approve,reject,hold,reason,redo);
  return {box,run:async()=>{set('편집·검수 중… (1~2분)');try{showAttempts(await call({image:original}));}catch(e){set('실패: '+e.message,'no');}}};
}

$('go').onclick=async()=>{
  const files=[...$('files').files];
  if(!files.length)return $('msg').textContent='사진을 고르세요.';
  if(!confirm(`${files.length}장을 처리합니다. 사진마다 편집 1~2회와 검수가 유료로 진행됩니다. 진행할까요?`))return;
  $('go').disabled=true;$('out').textContent='';
  for(const [n,f] of files.entries()){
    $('msg').textContent=`${n+1}/${files.length} 처리 중…`;
    const c=card(f,await shrink(f));$('out').append(c.box);await c.run();
  }
  $('msg').textContent='끝났습니다. 아래 사진마다 승인·반려·보류를 눌러 주세요.';$('go').disabled=false;
};
