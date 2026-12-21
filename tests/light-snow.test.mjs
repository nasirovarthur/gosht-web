import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const component = read('../components/LightSnow.tsx');
const css = read('../components/LightSnow.module.css');
const layout = read('../app/layout.tsx');

test('one decorative snow layer is shared by all routes without client code', () => {
  assert.equal((layout.match(/<LightSnow\s*\/>/g) || []).length, 1);
  assert.match(component, /aria-hidden="true"/);
  assert.match(component, /data-seasonal-snow/);
  assert.doesNotMatch(component, /use client|useEffect|Math\.random|requestAnimationFrame|fetch\(/);
});

test('snow uses a bounded deterministic particle count and fewer particles on phones', () => {
  assert.match(component, /length:\s*24/);
  assert.match(css, /max-width:\s*640px/);
  assert.match(css, /nth-child\(n\+13\)\s*\{\s*display:\s*none/);
});

test('the fixed layer does not intercept input or cause page overflow', () => {
  assert.match(css, /position:\s*fixed/);
  assert.match(css, /pointer-events:\s*none/);
  assert.match(css, /overflow:\s*hidden/);
  assert.match(css, /translate3d/);
  assert.doesNotMatch(css, /filter:|backdrop-filter:|box-shadow:/);
});

test('reduced-motion and printing disable the decorative layer', () => {
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\),\s*print\s*\{\s*\.snow\s*\{\s*display:\s*none/);
});
