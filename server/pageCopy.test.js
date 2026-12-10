import test from 'node:test';
import assert from 'node:assert/strict';
import {writeCopy,findCrop} from './pageCopy.js';
test('writeCopy: returns parsed copy, forwards the photo, rejects bad input',async()=>{
 let sent;const client={beta:{messages:{parse:async a=>{sent=a;return {parsed_output:{headline:'h',intro:'i',description:'d'}};}}}};
 const r=await writeCopy({image:'data:image/jpeg;base64,AAAA',name:'가디건'},{},client);
 assert.deepEqual(r,{headline:'h',intro:'i',description:'d'});
 assert.equal(sent.messages[0].content[0].source.data,'AAAA');assert.match(sent.messages[0].content[1].text,/가디건/);assert.match(sent.messages[0].content[1].text,/NEVER state fabric/);
 await assert.rejects(writeCopy({image:'http://x'},{},client),{status:400});
 await assert.rejects(writeCopy({image:'data:image/jpeg;base64,AAAA'},{}),{status:503});
});
test('findCrop: clamps the line to 0-1000, asks for the waist on bottoms and the chin otherwise',async()=>{
 let text;const client={beta:{messages:{parse:async a=>{text=a.messages[0].content[1].text;return {parsed_output:{faceVisible:true,y:1400}};}}}};
 const img='data:image/jpeg;base64,AAAA';
 assert.deepEqual(await findCrop({image:img,composition:'top'},{},client),{faceVisible:true,y:1000});assert.match(text,/chin/);
 await findCrop({image:img,composition:'bottom'},{},client);assert.match(text,/waist line/);
 await assert.rejects(findCrop({image:'x'},{},client),{status:400});
});
