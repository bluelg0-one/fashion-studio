import test from 'node:test';
import assert from 'node:assert/strict';
import {writeCopy} from './pageCopy.js';
test('writeCopy: returns parsed copy, forwards the photo, rejects bad input',async()=>{
 let sent;const client={beta:{messages:{parse:async a=>{sent=a;return {parsed_output:{headline:'h',intro:'i',description:'d'}};}}}};
 const r=await writeCopy({image:'data:image/jpeg;base64,AAAA',name:'가디건'},{},client);
 assert.deepEqual(r,{headline:'h',intro:'i',description:'d'});
 assert.equal(sent.messages[0].content[0].source.data,'AAAA');assert.match(sent.messages[0].content[1].text,/가디건/);assert.match(sent.messages[0].content[1].text,/NEVER state fabric/);
 await assert.rejects(writeCopy({image:'http://x'},{},client),{status:400});
 await assert.rejects(writeCopy({image:'data:image/jpeg;base64,AAAA'},{}),{status:503});
});
