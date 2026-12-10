// 엔진 비교 테스트(유료 호출). 같은 사진·같은 지시문을 엔진별로 돌려 결과만 돌려줍니다. 키는 서버 환경변수만 읽습니다.
// 각 엔진의 요청·응답 형식은 기억에 따른 것이라 공식 문서로 확인하지 못했습니다(실제 호출로 첫 확인 필요).
import {createHash, timingSafeEqual} from 'node:crypto';

const fail=(message,status)=>Object.assign(new Error(message),{status});
const dataParts=url=>{const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url||'');if(!m)throw fail('이미지 형식이 올바르지 않습니다.',400);return {mime:m[1],data:m[2]};};
const fal=path=>async({image,prompt},env,request)=>{
  if(!env.FAL_KEY)throw fail('FAL_KEY가 서버에 없습니다.',503);
  const r=await request(`https://fal.run/${path}`,{method:'POST',headers:{Authorization:`Key ${env.FAL_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({prompt,image_url:image}),signal:AbortSignal.timeout(240000)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.images?.[0]?.url)throw fail(`fal 호출 실패(${r.status})${j.detail?' · '+String(typeof j.detail==='string'?j.detail:JSON.stringify(j.detail)).slice(0,200):''}`,502);
  return j.images[0].url;
};
export const ENGINES={
  gemini:async({image,prompt,model:pick},env,request)=>{
    if(!env.GEMINI_API_KEY)throw fail('GEMINI_API_KEY가 서버에 없습니다.',503);
    const {mime,data}=dataParts(image),model=pick||env.GEMINI_IMAGE_MODEL||'gemini-nano-banana-3';
    const r=await request(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',headers:{'x-goog-api-key':env.GEMINI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:mime,data}}]}]}),signal:AbortSignal.timeout(240000)});
    const j=await r.json().catch(()=>({}));
    const p=j.candidates?.[0]?.content?.parts?.find(x=>(x.inlineData||x.inline_data)?.data),d=p&&(p.inlineData||p.inline_data);
    if(!r.ok||!d)throw fail(`Gemini 호출 실패(${r.status}) · 모델 ${model}${j.error?.message?' · '+String(j.error.message).slice(0,200):''}`,502);
    return `data:${d.mimeType||d.mime_type||'image/png'};base64,${d.data}`;
  },
  flux:fal('fal-ai/flux-pro/kontext'),
  qwen:fal('fal-ai/qwen-image-edit'),
};

export async function compare(body,env=process.env,request=fetch,delay=ms=>new Promise(r=>setTimeout(r,ms))) {
  if(!env.INSTAGRAM_POST_PASSWORD)throw fail('서버에 비밀번호(INSTAGRAM_POST_PASSWORD)가 없어 쓸 수 없습니다.',503);
  const h=v=>createHash('sha256').update(String(v??'')).digest();
  if(!timingSafeEqual(h(body.password),h(env.INSTAGRAM_POST_PASSWORD))){await delay(800);throw fail('비밀번호가 맞지 않습니다.',401);}
  const run=ENGINES[body.engine];
  if(!run)throw fail('알 수 없는 엔진입니다.',400);
  const prompt=String(body.prompt||'').slice(0,2000);
  if(!prompt)throw fail('지시문이 비어 있습니다.',400);
  dataParts(body.image);
  const model=body.model?String(body.model):undefined;
  if(model&&!/^[\w.-]{1,80}$/.test(model))throw fail('모델 ID 형식이 올바르지 않습니다.',400);
  const t=Date.now(),image=await run({image:body.image,prompt,model},env,request);
  return {engine:body.engine,image,seconds:Math.round((Date.now()-t)/100)/10};
}
