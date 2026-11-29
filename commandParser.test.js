'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { parseCommand } = require('../src/core/commandParser');

test('command, argumen, dan huruf besar', () => {
  assert.deepEqual(parseCommand('.Help  ping  x', '.'), { command: 'help', args: ['ping', 'x'], argText: 'ping  x' });
  assert.equal(parseCommand('.ping\nteks', '.').command, 'ping');
  assert.equal(parseCommand('!!ping', '!!').command, 'ping');
});

test('bukan command', () => {
  for (const text of ['ping', '...', '. ping', '', '.', '!ping', `.${'a'.repeat(40)}`]) {
    assert.equal(parseCommand(text, '.'), null, text);
  }
});
