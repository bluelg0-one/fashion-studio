import test from 'node:test';
import assert from 'node:assert/strict';
import {autoEdit,MAX_ATTEMPTS} from './autoEdit.js';
const img='data:image/png;base64,AAAA',env={GEMINI_API_KEY:'g',ANTHROPIC_API_KEY:'a'};
const gem=prompts=>async(u,o)=>{prompts.push(JSON.parse(o.body).contents[0].parts[0].text);return {ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'QQ=='}}]}}]})};};
const judge=verdicts=>({beta:{messages:{parse:async()=>({parsed_output:verdicts.shift()})}}});
test('autoEdit: passes on the first review without re-editing',async()=>{
 const prompts=[],r=await autoEdit({image:img},env,{request:gem(prompts),client:judge([{pass:true,summary:'ok',fixes:[],notes:[]}])});
 assert.equal(r.status,'passed');assert.equal(r.attempts.length,1);assert.equal(prompts.length,1);
});
test('autoEdit: a rejection feeds its fixes into the next attempt, which restarts from the original',async()=>{
 const prompts=[],r=await autoEdit({image:img},env,{request:gem(prompts),client:judge([{pass:false,summary:'단추 부족',fixes:['Keep all three buttons.'],notes:[]},{pass:true,summary:'ok',fixes:[],notes:[]}])});
 assert.equal(r.status,'passed');assert.equal(r.attempts.length,2);
 assert.match(prompts[1],/Keep all three buttons\./);assert.doesNotMatch(prompts[0],/previous attempt/);
});
test('autoEdit: after the single re-edit it hands over to the owner; a provider error stops without more spending',async()=>{
 const bad=()=>({pass:false,summary:'x',fixes:['f'],notes:[]});
 const prompts=[],r=await autoEdit({image:img},env,{request:gem(prompts),client:judge([bad(),bad(),bad()])});
 assert.equal(r.status,'needs_owner');assert.equal(r.attempts.length,MAX_ATTEMPTS);assert.equal(MAX_ATTEMPTS,2);
 const e=await autoEdit({image:img},env,{request:async()=>({ok:false,status:500,json:async()=>({})}),client:judge([])});
 assert.equal(e.status,'needs_owner');assert.equal(e.attempts.length,1);assert.ok(e.attempts[0].error);
 await assert.rejects(autoEdit({image:'http://x'},env,{}),{status:400});
});
test('autoEdit: an owner rejection reason is translated and used for exactly one re-edit',async()=>{
 const prompts=[],r=await autoEdit({image:img,reason:'소매가 너무 짧아졌어요'},env,{request:gem(prompts),client:judge([{fix:'Keep the sleeves long.'},{pass:false,summary:'x',fixes:['f'],notes:[]}])});
 assert.equal(r.attempts.length,1);assert.match(prompts[0],/Keep the sleeves long\./);
});
test('autoEdit: past rejection lessons go into the first prompt, and a reason returns its English fix',async()=>{
 const prompts=[];
 await autoEdit({image:img,lessons:['Keep sleeves long.']},env,{request:gem(prompts),client:judge([{pass:true,summary:'ok',fixes:[],notes:[]}])});
 assert.match(prompts[0],/Keep sleeves long\./);
 const r=await autoEdit({image:img,reason:'단추'},env,{request:gem([]),client:judge([{fix:'Keep buttons.'},{pass:false,summary:'x',fixes:['f'],notes:[]}])});
 assert.equal(r.fix,'Keep buttons.');
});
import {reviewCut} from './autoEdit.js';
test('reviewCut: returns the verdict without fixes and rejects bad images',async()=>{
 const r=await reviewCut(img,img,env,judge([{pass:false,summary:'주머니 사라짐',fixes:['x'],notes:['색 조금 다름']}]));
 assert.deepEqual(r,{pass:false,summary:'주머니 사라짐',notes:['색 조금 다름']});
 await assert.rejects(reviewCut('http://x',img,env,judge([])),{status:400});
});
