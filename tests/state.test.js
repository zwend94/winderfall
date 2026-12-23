import test from 'node:test';
import assert from 'node:assert/strict';
import { activateWaystone, addExperience, createNewState, getMainObjective, recordWolfKill, serializeState, xpNeeded } from '../src/state.js';

test('main quest advances only after three unique waystones', () => {
  const state = createNewState();
  assert.equal(activateWaystone(state, 'waystone-ember'), false);
  state.quests.mainStage = 1;
  assert.equal(activateWaystone(state, 'waystone-ember'), true);
  assert.equal(activateWaystone(state, 'waystone-ember'), false);
  activateWaystone(state, 'waystone-tide');
  assert.equal(state.quests.mainStage, 1);
  activateWaystone(state, 'waystone-gale');
  assert.equal(state.quests.mainStage, 2);
  assert.equal(state.quests.waystones.length, 3);
});

test('wolf hunt completes at six defeats and cannot advance before acceptance', () => {
  const state = createNewState();
  assert.equal(recordWolfKill(state), false);
  assert.equal(state.quests.wolvesDefeated, 0);
  state.quests.wolfQuest = 1;
  for (let i = 0; i < 5; i += 1) recordWolfKill(state);
  assert.equal(state.quests.wolfQuest, 1);
  assert.equal(recordWolfKill(state), true);
  assert.equal(state.quests.wolfQuest, 2);
  assert.equal(state.quests.wolvesDefeated, 6);
});

test('experience can grant multiple levels and increases maximum health', () => {
  const state = createNewState();
  const required = xpNeeded(1) + xpNeeded(2);
  const levels = addExperience(state, required);
  assert.equal(levels, 2);
  assert.equal(state.player.level, 3);
  assert.equal(state.player.maxHealth, 130);
  assert.equal(state.player.health, 130);
  assert.equal(state.player.xp, 0);
});

test('save serialization includes the live player position', () => {
  const state = createNewState();
  const saved = JSON.parse(serializeState(state, { x: 42, y: 9, z: -17 }));
  assert.equal(saved.player.x, 42);
  assert.equal(saved.player.y, 9);
  assert.equal(saved.player.z, -17);
  assert.equal(saved.version, 1);
});

test('main objective reports waystone progress', () => {
  const state = createNewState();
  state.quests.mainStage = 1;
  state.quests.waystones = ['waystone-ember'];
  assert.match(getMainObjective(state), /1\/3/);
});
