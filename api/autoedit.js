import {autoEdit,cutReview} from '../server/autoEdit.js';
import {writeCopy,findCrop} from '../server/pageCopy.js';
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
  const origin=req.headers.origin;
  if(origin){try{if(new URL(origin).host!==req.headers.host)return res.status(403).json({error:'허용되지 않은 요청입니다.'});}catch{return res.status(403).json({error:'허용되지 않은 요청입니다.'});}}
  try {return res.status(200).json(await ({copy:writeCopy,crop:findCrop,cutreview:cutReview}[req.body?.action]||autoEdit)(req.body||{}));}
  catch(e) {return res.status(e.status||500).json({error:e.status?e.message:'처리 중 오류가 발생했습니다.'});}
}
export const config={api:{bodyParser:{sizeLimit:'4.5mb'}},maxDuration:300};
