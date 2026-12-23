import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDMARKS, WATER_LEVEL } from '../src/config.js';
import { biomeAt, distanceToSegment, hash2, heightAt, noise2, roadDistance } from '../src/math.js';

test('world generation is deterministic across evaluations', () => {
  for (const [x, z] of [[0, 0], [145, -95], [-500, 800], [12345, -9876]]) {
    assert.equal(heightAt(x, z), heightAt(x, z));
    assert.equal(noise2(x, z), noise2(x, z));
    assert.equal(hash2(x, z), hash2(x, z));
  }
});

test('landmark centers retain their authored elevation', () => {
  for (const landmark of LANDMARKS) {
    assert.ok(Math.abs(heightAt(landmark.x, landmark.z) - landmark.height) < 0.3, landmark.name);
  }
});

test('terrain produces varied elevations and biomes', () => {
  const heights = new Set();
  const biomes = new Set();
  for (let x = -300; x <= 300; x += 75) {
    for (let z = -300; z <= 300; z += 75) {
      heights.add(Math.round(heightAt(x, z)));
      biomes.add(biomeAt(x, z));
    }
  }
  assert.ok(heights.size > 15);
  assert.ok(biomes.size >= 3);
});

test('distance and road helpers identify paths', () => {
  assert.equal(distanceToSegment(5, 5, 0, 0, 10, 0), 5);
  assert.equal(distanceToSegment(-5, 0, 0, 0, 10, 0), 5);
  assert.ok(roadDistance(0, 0) < 0.001);
  assert.ok(roadDistance(145, -95) < 0.001);
  assert.ok(roadDistance(300, 300) > 20);
});

test('water level is below the village', () => {
  assert.ok(heightAt(0, 0) > WATER_LEVEL + 2);
});
