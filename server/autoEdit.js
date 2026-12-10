// 1단계 자동 편집: 나노바나나로 누끼·옷걸이 삭제 → Claude가 원본과 비교 검수 → 반려면 사유를 붙여 재편집(최대 3회) → 그래도 안 되면 사장님께 넘김.
// 재편집은 매번 '원본'에서 다시 시작합니다(결과물 위에 덧칠하면 옷이 점점 변하기 때문).
import Anthropic from '@anthropic-ai/sdk';
import {z} from 'zod';
import {betaZodOutputFormat} from '@anthropic-ai/sdk/helpers/beta/zod';
import {compare} from './compare.js';

// 결과가 3회 모두 거의 같았던 실제 시험(사장님 확인)에 따라 재편집은 큰 결함일 때 1번만 합니다.
export const MAX_ATTEMPTS=2;
const MODEL='claude-opus-5-5';
export const BASE_PROMPT="Remove the hanger and the background and place the garment on a plain white background. Fill in the small areas that the hanger covered by continuing the surrounding fabric knit and pattern. Keep the garment's exact shape, color, pattern, buttons, stitching and proportions unchanged. Do not add, remove or redraw any detail.";
const Fix=z.object({fix:z.string()});
const Verdict=z.object({pass:z.boolean(),summary:z.string(),fixes:z.array(z.string()),notes:z.array(z.string())});
const fail=(message,status)=>Object.assign(new Error(message),{status});
const dataParts=url=>{const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(url||'');if(!m)throw fail('이미지 형식이 올바르지 않습니다.',400);return {type:'image',source:{type:'base64',media_type:m[1],data:m[2]}};};
const REVIEW=`You are a strict QA reviewer for a clothing shop. Image 1 is the ORIGINAL photo (garment on a hanger against a wall). Image 2 is the EDITED result (hanger and background removed, white background).
Compare image 2 with image 1 carefully, zooming mentally into sleeves, hem, collar, drawstrings and buttons.
pass=false ONLY for a MAJOR defect, one that is worth a costly re-edit:
- parts of the hanger or wall remain, or the background is not clean plain white
- holes, see-through gaps or missing patches inside the garment
- buttons, drawstrings, pockets, collars or hoods added, removed, duplicated or redrawn
- the silhouette, sleeve length or proportions clearly changed
- the garment is cut off by the frame, clearly off-center, tiny in the frame, or a strong gray shadow remains (marketplaces require a pure white background with the product centered)
- color, pattern or fabric look changed from the original, or fine details (logo, text, stitching) were altered
Otherwise pass=true. Neck labels and wrinkles may be ignored.
notes: also mention a faint shadow, slight off-center placement, or low sharpness. List EVERY smaller difference you can see (texture smoothed, color slightly shifted, edge halo or blur, stitch pattern altered, hanger-covered area filled unnaturally). Short Korean phrases. Be strict here: an empty list only if you truly see nothing.
summary: one Korean sentence for the shop owner. fixes: only if pass=false, short English instructions an image editor can follow to correct exactly the major defects (empty when passing).`;

const CUT_REVIEW=`You are a strict QA reviewer for an online clothing shop. Image 1 is the real GARMENT photo (the product). Image 2 is an AI-generated MODEL CUT meant to show a model wearing that exact garment. Face may be cropped out, that is intended.
pass=false ONLY for a MAJOR defect:
- color, pattern, print direction or fabric look differs from the garment
- buttons, zippers, drawstrings, pockets, collar, hem or sleeve length added, missing, moved or redrawn
- logo or text broken or invented
- garment shape or fit clearly differs (length, neckline, silhouette)
- distorted hands, fingers, limbs or body proportions; garment blended into the body or background
- hides or invents a flaw (stain, tear) compared with the garment photo
Otherwise pass=true. Wrinkles and neck labels may be ignored.
notes: every smaller difference, short Korean phrases. summary: one Korean sentence for the shop owner. fixes: leave empty.`;
export async function reviewCut(garment,cut,env,client) {
  if(!env.ANTHROPIC_API_KEY&&!client)throw fail('ANTHROPIC_API_KEY가 서버에 없습니다.',503);
  const anthropic=client||new Anthropic({apiKey:env.ANTHROPIC_API_KEY,timeout:120000,maxRetries:1});
  const response=await anthropic.beta.messages.parse({
    model:MODEL,max_tokens:4000,
    output_config:{effort:'medium',format:betaZodOutputFormat(Verdict)},
    betas:['server-side-fallback-2026-07-01'],fallbacks:'default',
    messages:[{role:'user',content:[dataParts(garment),dataParts(cut),{type:'text',text:CUT_REVIEW}]}],
  });
  if(!response.parsed_output)throw fail('모델컷 검수 결과를 읽지 못했습니다.',502);
  const {pass,summary,notes}=response.parsed_output;
  return {pass,summary,notes};
}
export const cutReview=body=>reviewCut(body.garment,body.image,process.env);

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

// 사장님의 한글 반려 사유를 이미지 편집 AI가 따를 영어 지시문으로 바꿉니다.
export async function translateReason(reason,env,client) {
  if(!env.ANTHROPIC_API_KEY&&!client)throw fail('ANTHROPIC_API_KEY가 서버에 없습니다.',503);
  const anthropic=client||new Anthropic({apiKey:env.ANTHROPIC_API_KEY,timeout:60000,maxRetries:1});
  const response=await anthropic.beta.messages.parse({
    model:MODEL,max_tokens:1000,
    output_config:{effort:'low',format:betaZodOutputFormat(Fix)},
    betas:['server-side-fallback-2026-07-01'],fallbacks:'default',
    messages:[{role:'user',content:`A clothing shop owner rejected an edited product photo. Convert the Korean reason below into one or two short, concrete English instructions for an image editor (what to fix, keeping the garment otherwise unchanged).\n\nReason: ${reason}`}],
  });
  if(!response.parsed_output)throw fail('반려 사유를 변환하지 못했습니다.',502);
  return response.parsed_output.fix;
}

// body.reason(사장님이 반려한 사유)이 있으면 그 사유로 원본에서 딱 1번만 다시 편집합니다(자동 반복 없음).
export async function autoEdit(body,env=process.env,deps={}) {
  const {request=fetch,client}=deps;
  dataParts(body.image);
  const reason=String(body.reason||'').trim().slice(0,500),limit=reason?1:MAX_ATTEMPTS;
  const lessons=(Array.isArray(body.lessons)?body.lessons:[]).map(x=>String(x).slice(0,300)).filter(Boolean).slice(-5);
  const base=lessons.length?`${BASE_PROMPT} The owner previously rejected results for these reasons, avoid them: ${lessons.join(' ')}`:BASE_PROMPT;
  const attempts=[];let fixes=reason?[await translateReason(reason,env,client)]:[];
  const fixEn=fixes[0];
  for(let n=1;n<=limit;n++) {
    const prompt=fixes.length?`${base} The previous attempt had these problems, fix them: ${fixes.join(' ')}`:base;
    let image;
    try {
      image=(await compare({engine:'gemini',image:body.image,prompt,model:body.model},env,request)).image;
      if(!image.startsWith('data:'))throw fail('편집 결과 형식이 올바르지 않습니다.',502);
      const v=await review(body.image,image,env,client);
      attempts.push({n,image,pass:v.pass,summary:v.summary,fixes:v.fixes,notes:v.notes});
      if(v.pass)return {status:'passed',attempts,...(reason?{fix:fixEn}:{})};
      fixes=v.fixes;
    } catch(e) {
      attempts.push({n,image,error:e.status?e.message:'처리 중 오류가 발생했습니다.'});
      break;
    }
  }
  return {status:'needs_owner',attempts,...(reason?{fix:fixEn}:{})};
}
