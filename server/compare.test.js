import test from 'node:test';
import assert from 'node:assert/strict';
import {compare} from './compare.js';
const img='data:image/png;base64,AAAA',env={GEMINI_API_KEY:'g',FAL_KEY:'f'};
const res=(j,ok=true)=>({ok,status:ok?200:500,json:async()=>j});
const body=o=>({image:img,prompt:'p',...o});
test('compare: parses gemini and fal responses',async()=>{
 const g=await compare(body({engine:'gemini'}),env,async()=>res({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'QQ=='}}]}}]}));
 assert.equal(g.image,'data:image/png;base64,QQ==');
 const f=await compare(body({engine:'qwen'}),env,async(u,o)=>{assert.match(u,/qwen-image-edit/);assert.equal(o.headers.Authorization,'Key f');return res({images:[{url:'https://x/y.png'}]});});
 assert.equal(f.image,'https://x/y.png');
});
test('compare: provider failure and bad input become clean errors',async()=>{
 await assert.rejects(compare(body({engine:'flux'}),env,async()=>res({},false)),{status:502});
 await assert.rejects(compare(body({engine:'nope'}),env,async()=>res({})),{status:400});
 await assert.rejects(compare(body({engine:'flux',image:'http://evil'}),env,async()=>res({})),{status:400});
});
test('compare: gemini uses the requested model id and surfaces the provider message',async()=>{
 let url;
 await assert.rejects(compare(body({engine:'gemini',model:'my-model.1'}),env,async u=>{url=u;return res({error:{message:'model not found'}},false);}),e=>e.status===502&&/model not found/.test(e.message));
 assert.match(url,/models\/my-model\.1:generateContent/);
 await assert.rejects(compare(body({engine:'gemini',model:'a/b?x'}),env,async()=>res({})),{status:400});
});
test('compare: geminiTryon sends the person photo then the garment photo',async()=>{
 let parts;
 const r=await compare({engine:'geminiTryon',image:img,image2:'data:image/jpeg;base64,BBBB',prompt:'Pose: x'},env,async(u,o)=>{parts=JSON.parse(o.body).contents[0].parts;return res({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'QQ=='}}]}}]});});
 assert.match(parts[0].text,/Pose: x/);assert.equal(parts[1].inline_data.data,'AAAA');assert.equal(parts[2].inline_data.data,'BBBB');assert.ok(r.image.startsWith('data:image/png'));
 await assert.rejects(compare({engine:'geminiTryon',image:img,image2:'http://x',prompt:'x'},env,async()=>res({})),{status:400});
});
test('compare: geminiText needs no input photo',async()=>{
 const r=await compare({engine:'geminiText',prompt:'a model'},env,async(u,o)=>{assert.equal(JSON.parse(o.body).contents[0].parts.length,1);return res({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'QQ=='}}]}}]});});
 assert.ok(r.image.startsWith('data:image/png'));
});
test('compare: a temporary 503 from Gemini is retried and then succeeds',async()=>{
 let calls=0;
 const r=await compare(body({engine:'gemini'}),env,async()=>(++calls===1?{ok:false,status:503,json:async()=>({error:{message:'high demand'}})}:res({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'QQ=='}}]}}]})));
 assert.equal(calls,2);assert.equal(r.image,'data:image/png;base64,QQ==');
});
