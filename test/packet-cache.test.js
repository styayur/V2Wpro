import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileSemantic,verifySemantic,createVerifier} from '../sdk.js';

test('session verification is identical to cold geometry across local edits, undo and global changes',()=>{
  const doc=JSON.parse(readFileSync('examples/fusion/basin/project.json')).sources[0].graph;
  const cache=createVerifier();
  function check(){
    const {project}=compileSemantic(doc);
    const hot=cache.verify(project);
    assert.deepEqual(hot,verifySemantic(project));
    return cache.stats();
  }
  const first=check();
  doc.objects[14].scale[1]+=4;
  const local=check();
  assert.equal(local.builds-first.builds,1);
  assert(local.hits>=8);
  doc.objects[14].scale[1]-=4;
  assert.equal(check().builds,local.builds);
  doc.objects[6].scale[0]=52;
  assert(check().builds>local.builds);
  doc.seed++;
  const other=check();
  assert(other.resident<=32*1024*1024);
  cache.clear();
  assert.equal(cache.stats().resident,0);
  const off=createVerifier({bytes:0});
  off.verify(compileSemantic(doc).project);
  assert.equal(off.stats().entries,0);
});
