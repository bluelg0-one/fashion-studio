// 1단계 자동 편집: 나노바나나로 누끼·옷걸이 삭제 → Claude가 원본과 비교 검수 → 반려면 사유를 붙여 재편집(최대 3회) → 그래도 안 되면 사장님께 넘김.
// 재편집은 매번 '원본'에서 다시 시작합니다(결과물 위에 덧칠하면 옷이 점점 변하기 때문).
import Anthropic from '@anthropic-ai/sdk';
import {z} from 'zod';
import {betaZodOutputFormat} from '@anthropic-ai/sdk/helpers/beta/zod';
import {compare} from './compare.js';

export const MAX_ATTEMPTS=3;
const MODEL='claude-opus-5-5';
export const BASE_PROMPT="Remove the hanger and the background and place the garment on a plain white background. Fill in the small areas that the hanger covered by continuing the surrounding fabric knit and pattern. Keep the garment's exact shape, color, pattern, buttons, stitching and proportions unchanged. Do not add, remove or redraw any detail.";
const Verdict=z.object({pass:z.boolean(),summary:z.string(),fixes:z.array(z.string())});
const fail=(message,status)=>Object.assign(new Error(message),{status});
const dataParts=url=>{const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url||'');if(!m)throw fail('이미지 형식이 올바르지 않습니다.',400);return {type:'image',source:{type:'base64',media_type:m[1],data:m[2]}};};
const REVIEW=`You are a strict QA reviewer for a clothing shop. Image 1 is the ORIGINAL photo (garment on a hanger against a wall). Image 2 is the EDITED result (hanger and background removed, white background).
Judge image 2 against image 1. FAIL if any of these is true:
- the garment's shape, silhouette, sleeve length or proportions differ from the original
- color, knit/weave texture or pattern visibly changed
- buttons, drawstrings, pockets, collars, hoods or seams were added, removed, duplicated or redrawn (neck labels may be ignored)
- any part of the hanger or wall remains, or the background is not clean plain white
- there are holes, see-through gaps or missing patches inside the garment, or hanger-covered areas are filled unnaturally
Wrinkles may stay; do not fail for wrinkles. Pass only when none applies.
summary: one Korean sentence for the shop owner. fixes: if failing, short English instructions an image editor can follow to correct exactly those problems (empty list when passing).`;

export async function review(original,edited,env,client) {
  if(!env.ANTHROPIC_API_KEY&&!client)throw fail('ANTHROPIC_API_KEY가 서버에 없습니다.',503);
  const anthropic=client||new Anthropic({apiKey:env.ANTHROPIC_API_KEY,timeout:120000,maxRetries:1});
  const response=await anthropic.beta.messages.parse({
    model:MODEL,max_tokens:4000,
    output_config:{effort:'medium',format:betaZodOutputFormat(Verdict)},
    betas:['server-side-fallback-2026-07-01'],fallbacks:'default',
    messages:[{role:'user',content:[dataParts(original),dataParts(edited),{type:'text',text:REVIEW}]}],
  });
  if(!response.parsed_output)throw fail('검수 결과를 읽지 못했습니다.',502);
  return response.parsed_output;
}

export async function autoEdit(body,env=process.env,deps={}) {
  const {request=fetch,client}=deps;
  dataParts(body.image);
  const attempts=[];let fixes=[];
  for(let n=1;n<=MAX_ATTEMPTS;n++) {
    const prompt=fixes.length?`${BASE_PROMPT} The previous attempt had these problems, fix them: ${fixes.join(' ')}`:BASE_PROMPT;
    let image;
    try {
      image=(await compare({engine:'gemini',image:body.image,prompt,model:body.model},env,request)).image;
      if(!image.startsWith('data:'))throw fail('편집 결과 형식이 올바르지 않습니다.',502);
      const v=await review(body.image,image,env,client);
      attempts.push({n,image,pass:v.pass,summary:v.summary,fixes:v.fixes});
      if(v.pass)return {status:'passed',attempts};
      fixes=v.fixes;
    } catch(e) {
      attempts.push({n,image,error:e.status?e.message:'처리 중 오류가 발생했습니다.'});
      break;
    }
  }
  return {status:'needs_owner',attempts};
}
