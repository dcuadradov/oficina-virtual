import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAIN_TAB_ROW, MAIN_TAB_SCROLLER, mainTabClass } from './mainTabs.js';

test('el carril de pestañas se desliza y no ensancha la página', () => {
  assert.match(MAIN_TAB_SCROLLER, /\bw-full\b/);
  assert.match(MAIN_TAB_SCROLLER, /\boverflow-x-auto\b/);
  assert.match(MAIN_TAB_SCROLLER, /\boverscroll-x-contain\b/);
  assert.doesNotMatch(MAIN_TAB_SCROLLER, /\bw-fit\b/);
  assert.doesNotMatch(MAIN_TAB_ROW, /\bw-fit\b/);
  assert.match(MAIN_TAB_ROW, /\binline-flex\b/);
});

test('cada pestaña queda en una sola línea, activa o no', () => {
  for (const active of [true, false]) {
    const className = mainTabClass(active);
    assert.match(className, /\bwhitespace-nowrap\b/);
    assert.match(className, /\bshrink-0\b/);
  }
  assert.match(mainTabClass(true), /\bbg-white\b/);
  assert.doesNotMatch(mainTabClass(false), /\bbg-white\b/);
});
