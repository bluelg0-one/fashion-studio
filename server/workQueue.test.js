import test from 'node:test';
import assert from 'node:assert/strict';
import {groupItems,progressText} from '../src/utils/workQueue.js';
test('groupItems: front+back of the same garment become one item; odd cases are flagged',()=>{
 const items=groupItems({garments:[{id:'g1',description:'아이보리 니트'},{id:'g2',description:'청바지'}],photos:[
  {id:'a',garment:'g1',shot:'back'},{id:'b',garment:'g1',shot:'front'},{id:'c',garment:'g2',shot:'back',review:true,note:'앞뒤 불분명'}]});
 assert.deepEqual(items[0],{garment:'g1',name:'아이보리 니트',color:'',front:'b',back:'a',ids:['a','b'],review:false,notes:[]});
 assert.equal(items[1].front,'c');assert.equal(items[1].back,null);assert.equal(items[1].review,true);assert.deepEqual(items[1].notes,['앞뒤 불분명']);
});
test('progressText counts done, stopped and remaining',()=>{
 assert.equal(progressText([{status:'done'},{status:'stopped'},{},{}]).text,'전체 4품목 · 완료 1 · 확인 필요 1 · 남음 2');
});
import {sizeList} from '../src/utils/productDefaults.js';
test('sizeList splits common size text',()=>{assert.deepEqual(sizeList('S, M/L  XL'),['S','M','L','XL']);assert.deepEqual(sizeList(''),[]);});
import {syncProfile} from '../src/utils/productDefaults.js';
test('syncProfile fills the empty side, never overwrites, merges done maps',()=>{
 const {remote,local,push}=syncProfile({naver:{asPhone:'010'},coupang:{},guide:'',done:{a:1}},{naver:{},coupang:{leadDays:'1'},guide:'7일',done:{b:2}},['done']);
 assert.deepEqual(local,{naver:{asPhone:'010'},coupang:{leadDays:'1'},guide:'7일',done:{a:1,b:2}});
 assert.deepEqual(remote,{naver:{asPhone:'010'},coupang:{leadDays:'1'},guide:'7일',done:{a:1,b:2}});
 assert.equal(push,true);
 const same=syncProfile({guide:'x'},{guide:'y'});assert.equal(same.local.guide,'y');assert.equal(same.remote.guide,'x');assert.equal(same.push,false);
});
import {coupangCheck} from '../src/utils/channelHelper.js';
test('coupang auth failure shows the Coupang message, not the Naver one',async()=>{
 const req=async()=>({ok:false,json:async()=>({ok:false,error:'AUTH_FAILED',detail:'[403]'})});
 await assert.rejects(coupangCheck('http://x',req),e=>/쿠팡 인증/.test(e.message)&&!/네이버/.test(e.message));
});
