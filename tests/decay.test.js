import test from 'node:test';
import assert from 'node:assert/strict';
import { DECAY_MATERIALS, calculateDecay } from '../assets/decay-data.js';

test('decay materials expose expected Rust building tiers', () => {
  assert.deepEqual(DECAY_MATERIALS.map(item => item.id), ['twig', 'wood', 'stone', 'sheet-metal', 'armored']);
});

test('decay time scales linearly with current health', () => {
  const stone = DECAY_MATERIALS.find(item => item.id === 'stone');
  assert.equal(calculateDecay(stone, 500, 1).hours, 5);
  assert.equal(calculateDecay(stone, 250, 1).hours, 2.5);
  assert.equal(calculateDecay(stone, 250, 2).hours, 1.25);
});

test('decay clamps health and rejects invalid speed multipliers', () => {
  const wood = DECAY_MATERIALS.find(item => item.id === 'wood');
  assert.equal(calculateDecay(wood, 9999, 1).hours, 3);
  assert.equal(calculateDecay(wood, -10, 1).hours, 0);
  assert.equal(calculateDecay(wood, 100, 0), null);
  assert.equal(calculateDecay(wood, Number.NaN, 1), null);
});
