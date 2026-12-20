import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localVideo} from '../web/local-video.js';

test('reference video wraps only the hashed binary under a fixed media type',async()=>{
  const file=readFileSync(new URL('../examples/reference.mp4',import.meta.url));
  const bytes=Uint8Array.from(file).buffer;
  const media=localVideo(bytes,'video/mp4');
  assert.equal(media.type,'video/mp4');
  assert.deepEqual(Buffer.from(await media.arrayBuffer()),file);
  for(const type of ['text/html','image/svg+xml','video/mp4;text/html','video/mp4\n','',null])
    assert.equal(localVideo(bytes,type),null);
  assert.equal(localVideo('data:text/html,example','video/mp4'),null);
  assert.equal(localVideo(new File([file],'video.mp4'),'video/mp4'),null);
  assert.equal(localVideo(new ArrayBuffer(0),'video/mp4'),null);
});
