import assert from 'node:assert/strict';
import { test } from 'node:test';
import { payloadDelToken } from './pedirToken.js';

test('n8n a veces envuelve el token en un array', () => {
  const parsed = payloadDelToken([
    { token: 'eyJabc', caller_number: '+13217324066' },
  ]);
  assert.equal(parsed.token, 'eyJabc');
  assert.equal(parsed.callerNumber, '+13217324066');
});

test('también acepta un objeto suelto', () => {
  const parsed = payloadDelToken({ token: 'eyJxyz', caller_number: '+13217324066' });
  assert.equal(parsed.token, 'eyJxyz');
});

test('sin token no sirve', () => {
  assert.equal(payloadDelToken({}), null);
  assert.equal(payloadDelToken([]), null);
  assert.equal(payloadDelToken(null), null);
});
