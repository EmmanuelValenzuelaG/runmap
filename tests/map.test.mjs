import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('la ficha delega la destrucción a un único controlador', () => {
  const source = readFileSync(new URL('../js/detail.js', import.meta.url),'utf8');
  assert.equal(/map\.remove\(\)/.test(source), false);
});
