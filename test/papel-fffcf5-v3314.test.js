import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const css=fs.readFileSync(new URL('../src/index.css',import.meta.url),'utf8');
test('papel #FFFCF5 sem bege/creme',()=>{assert.match(css,/--background: #FFFCF5/);assert.doesNotMatch(css,/#FFF8EC|#FBE5BF/i)});
