// 상세페이지 문구 초안(Claude 비전): 사진에서 보이는 사실만 씁니다. 소재·치수·기능성은 사진으로 알 수 없으므로 쓰지 않습니다(사장님이 직접 입력).
import Anthropic from '@anthropic-ai/sdk';
import {z} from 'zod';
import {betaZodOutputFormat} from '@anthropic-ai/sdk/helpers/beta/zod';

const MODEL='claude-opus-5-5';
const Copy=z.object({headline:z.string(),intro:z.string(),description:z.string()});
const fail=(message,status)=>Object.assign(new Error(message),{status});
const PROMPT=`You write Korean product-page copy for a young women's casual clothing shop (Korean, 20-40s). Look at the garment photo and write:
- headline: product name, at most 30 characters, no emojis
- intro: one short sentence under the name
- description: 2-3 sentences in a calm, tasteful tone
Use ONLY what is visible: color, silhouette, neckline/collar, buttons, pockets, hem, sleeves, knit or fabric look.
NEVER state fabric composition, thickness, warmth, stretch, measurements, washing, brand, or any claim you cannot see. No exaggeration, no "best", no discounts.`;

export async function writeCopy(body,env=process.env,client) {
  if(!env.ANTHROPIC_API_KEY&&!client)throw fail('ANTHROPIC_API_KEY가 서버에 없습니다.',503);
  const m=typeof body.image==='string'&&/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(body.image);
  if(!m)throw fail('이미지 형식이 올바르지 않습니다.',400);
  const hint=String(body.name||'').trim().slice(0,80),anthropic=client||new Anthropic({apiKey:env.ANTHROPIC_API_KEY,timeout:90000,maxRetries:1});
  const response=await anthropic.beta.messages.parse({
    model:MODEL,max_tokens:2000,
    output_config:{effort:'low',format:betaZodOutputFormat(Copy)},
    betas:['server-side-fallback-2026-07-01'],fallbacks:'default',
    messages:[{role:'user',content:[{type:'image',source:{type:'base64',media_type:`image/${m[1]}`,data:m[2]}},{type:'text',text:PROMPT+(hint?`\nThe owner calls this item: ${hint}`:'')}]}],
  });
  if(!response.parsed_output)throw fail('문구를 만들지 못했습니다. 다시 시도하세요.',502);
  return response.parsed_output;
}
