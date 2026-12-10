// 엔진 비교 테스트(유료 호출). 같은 사진·같은 지시문을 엔진별로 돌려 결과만 돌려줍니다. 키는 서버 환경변수만 읽습니다.
// 각 엔진의 요청·응답 형식은 기억에 따른 것이라 공식 문서로 확인하지 못했습니다(실제 호출로 첫 확인 필요).

// 구글이 '수요 급증'(503)을 돌려주면 잠시 쉬었다가 최대 3번까지 다시 시도합니다. 실패한 호출은 보통 과금되지 않습니다(확인 못 함).
const RETRY_MS=[3000,8000];
async function gfetch(request,url,init) {
  for(let i=0;;i++){
    const r=await request(url,init);
    if(r.status!==503||i>=RETRY_MS.length)return r;
    await new Promise(ok=>setTimeout(ok,RETRY_MS[i]));
  }
}
const fail=(message,status)=>Object.assign(new Error(message),{status});
const dataParts=url=>{const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url||'');if(!m)throw fail('이미지 형식이 올바르지 않습니다.',400);return {mime:m[1],data:m[2]};};
const fal=path=>async({image,prompt},env,request)=>{
  if(!env.FAL_KEY)throw fail('FAL_KEY가 서버에 없습니다.',503);
  const r=await request(`https://fal.run/${path}`,{method:'POST',headers:{Authorization:`Key ${env.FAL_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({prompt,image_url:image}),signal:AbortSignal.timeout(240000)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.images?.[0]?.url)throw fail(`fal 호출 실패(${r.status})${j.detail?' · '+String(typeof j.detail==='string'?j.detail:JSON.stringify(j.detail)).slice(0,200):''}`,502);
  return j.images[0].url;
};
// 사람 사진(image) + 옷 사진(image2)을 받아 입혀 주는 나노바나나 방식(모델컷 비교용)
const TRYON_PROMPT="Dress the person in image 1 with the garment shown in image 2. Keep the person's face, hair, body, skin and the background of image 1 exactly as they are. The garment must keep its exact color, knit texture, pattern, buttons, drawstrings, pockets and proportions from image 2. Do not add or remove any detail.";
export const ENGINES={
  gemini:async({image,prompt,model:pick},env,request)=>{
    if(!env.GEMINI_API_KEY)throw fail('GEMINI_API_KEY가 서버에 없습니다.',503);
    const {mime,data}=dataParts(image),model=pick||env.GEMINI_IMAGE_MODEL||'gemini-nano-banana-3';
    const r=await gfetch(request,`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',headers:{'x-goog-api-key':env.GEMINI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:mime,data}}]}]}),signal:AbortSignal.timeout(240000)});
    const j=await r.json().catch(()=>({}));
    const p=j.candidates?.[0]?.content?.parts?.find(x=>(x.inlineData||x.inline_data)?.data),d=p&&(p.inlineData||p.inline_data);
    if(!r.ok||!d)throw fail(`Gemini 호출 실패(${r.status}) · 모델 ${model}${j.error?.message?' · '+String(j.error.message).slice(0,200):''}`,502);
    return `data:${d.mimeType||d.mime_type||'image/png'};base64,${d.data}`;
  },
  // 사진 없이 글만으로 만듭니다(기본 모델 후보 생성용)
  geminiText:async({prompt,model:pick},env,request)=>{
    if(!env.GEMINI_API_KEY)throw fail('GEMINI_API_KEY가 서버에 없습니다.',503);
    const model=pick||env.GEMINI_IMAGE_MODEL||'gemini-nano-banana-3';
    const r=await gfetch(request,`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',headers:{'x-goog-api-key':env.GEMINI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}]}),signal:AbortSignal.timeout(240000)});
    const j=await r.json().catch(()=>({}));
    const p=j.candidates?.[0]?.content?.parts?.find(x=>(x.inlineData||x.inline_data)?.data),d=p&&(p.inlineData||p.inline_data);
    if(!r.ok||!d)throw fail(`Gemini 호출 실패(${r.status}) · 모델 ${model}${j.error?.message?' · '+String(j.error.message).slice(0,200):''}`,502);
    return `data:${d.mimeType||d.mime_type||'image/png'};base64,${d.data}`;
  },
  geminiTryon:async({image,image2,prompt,model:pick},env,request)=>{
    if(!env.GEMINI_API_KEY)throw fail('GEMINI_API_KEY가 서버에 없습니다.',503);
    const a=dataParts(image),b=dataParts(image2),model=pick||env.GEMINI_IMAGE_MODEL||'gemini-nano-banana-3';
    const r=await gfetch(request,`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',headers:{'x-goog-api-key':env.GEMINI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt&&prompt!=='try-on'?`${TRYON_PROMPT} ${prompt}`:TRYON_PROMPT},{inline_data:{mime_type:a.mime,data:a.data}},{inline_data:{mime_type:b.mime,data:b.data}}]}]}),signal:AbortSignal.timeout(240000)});
    const j=await r.json().catch(()=>({}));
    const p=j.candidates?.[0]?.content?.parts?.find(x=>(x.inlineData||x.inline_data)?.data),d=p&&(p.inlineData||p.inline_data);
    if(!r.ok||!d)throw fail(`Gemini 호출 실패(${r.status}) · 모델 ${model}${j.error?.message?' · '+String(j.error.message).slice(0,200):''}`,502);
    return `data:${d.mimeType||d.mime_type||'image/png'};base64,${d.data}`;
  },
  flux:fal('fal-ai/flux-pro/kontext'),
  qwen:fal('fal-ai/qwen-image-edit'),
};

export async function compare(body,env=process.env,request=fetch) {
  const run=ENGINES[body.engine];
  if(!run)throw fail('알 수 없는 엔진입니다.',400);
  const prompt=String(body.prompt||'').slice(0,2000);
  if(!prompt)throw fail('지시문이 비어 있습니다.',400);
  if(body.engine!=='geminiText')dataParts(body.image);
  if(body.image2)dataParts(body.image2);
  const model=body.model?String(body.model):undefined;
  if(model&&!/^[\w.-]{1,80}$/.test(model))throw fail('모델 ID 형식이 올바르지 않습니다.',400);
  const t=Date.now(),image=await run({image:body.image,image2:body.image2,prompt,model},env,request);
  return {engine:body.engine,image,seconds:Math.round((Date.now()-t)/100)/10};
}
