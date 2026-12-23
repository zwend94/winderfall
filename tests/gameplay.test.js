import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Player } from '../src/player.js';
import { EnemyManager } from '../src/enemies.js';
import { createNewState } from '../src/state.js';

function testWorld() {
  return { heightAt: () => 6, resolveCollisions: () => {} };
}

test('D strafes toward screen-right relative to the camera', () => {
  const player = new Player(new THREE.Scene(), testWorld(), createNewState(), null);
  player.update(0.1, new Set(['KeyD']), Math.PI);
  assert.ok(player.velocity.x > 0, `expected positive X velocity, got ${player.velocity.x}`);
  assert.ok(Math.abs(player.velocity.z) < 0.001);
});

test('enemy cleanup releases model and health-bar GPU resources', () => {
  const scene = new THREE.Scene();
  const manager = new EnemyManager(scene, testWorld(), createNewState(), null);
  const enemy = manager._createEnemy('wolf', 50, 50);
  let geometryDisposals = 0;
  let materialDisposals = 0;
  enemy.group.traverse((object) => {
    if (object.geometry) object.geometry.addEventListener('dispose', () => { geometryDisposals += 1; });
    if (object.material) object.material.addEventListener('dispose', () => { materialDisposals += 1; });
  });
  enemy.bar.group.traverse((object) => {
    if (object.geometry) object.geometry.addEventListener('dispose', () => { geometryDisposals += 1; });
    if (object.material) object.material.addEventListener('dispose', () => { materialDisposals += 1; });
  });
  manager.clear();
  assert.ok(geometryDisposals > 0);
  assert.ok(materialDisposals > 0);
  assert.equal(scene.children.length, 0);
  assert.equal(manager.enemies.length, 0);
});
