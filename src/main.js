import * as THREE from 'three';
import { DAY_LENGTH, LANDMARKS } from './config.js';
import { clamp, heightAt } from './math.js';
import {
  activateWaystone,
  addExperience,
  createNewState,
  deleteSave,
  hasSave,
  loadGame,
  recordWolfKill,
  saveGame,
} from './state.js';
import { World } from './world.js';
import { Player } from './player.js';
import { EnemyManager } from './enemies.js';
import { NPCManager } from './npcs.js';
import { AudioSystem } from './audio.js';
import { Effects } from './effects.js';
import { GameUI } from './ui.js';
import './style.css';

const app = document.querySelector('#app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.domElement.id = 'game-canvas';
renderer.domElement.setAttribute('aria-label', 'Wilderfall 3D game world');
app.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 650);
const keys = new Set();
let previousFrameTime = performance.now();
let scene;
let state = createNewState();
let world;
let player;
let enemies;
let npcs;
let effects;
let cameraYaw = Math.PI;
let cameraPitch = 0.34;
let elapsed = 0;
let hudTimer = 0;
let discoveryTimer = 0;
let autosaveTimer = 0;
let latestBoss = null;
let currentDialogueNpc = null;

const audio = new AudioSystem(state.settings.muted);
const ui = new GameUI({
  onNewGame: startNewGame,
  onContinue: continueGame,
  onResume: resumeGame,
  onSave: manualSave,
  onTitle: returnToTitle,
  onCraft: craftPotion,
  onBuyPotion: buyPotion,
  onFastTravel: fastTravel,
  onDialogueAction: handleDialogueAction,
  onMute: toggleMute,
});

function disposeCurrentScene() {
  if (!scene) return;
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  scene.traverse((object) => {
    if (object.isInstancedMesh) object.dispose();
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) {
      for (const surface of Array.isArray(object.material) ? object.material : [object.material]) {
        materials.add(surface);
        for (const value of Object.values(surface)) {
          if (value?.isTexture) textures.add(value);
        }
      }
    }
  });
  for (const texture of textures) texture.dispose();
  for (const surface of materials) surface.dispose();
  for (const geometry of geometries) geometry.dispose();
  renderer.renderLists.dispose();
}

function initializeGame(nextState) {
  disposeCurrentScene();
  state = nextState;
  scene = new THREE.Scene();
  world = new World(scene, state);
  effects = new Effects(scene);
  player = new Player(scene, world, state, audio, {
    onDeath: handleDeath,
    onDamage: () => ui.damageFlash(),
  });
  enemies = new EnemyManager(scene, world, state, audio, {
    onKill: handleEnemyKill,
    onBossUpdate: (boss) => { latestBoss = boss; },
  });
  npcs = new NPCManager(scene, state);
  audio.setMuted(state.settings.muted);
  ui.setMuted(state.settings.muted);
  cameraYaw = Math.PI;
  cameraPitch = 0.34;
  latestBoss = null;
  currentDialogueNpc = null;
  player.syncFromState();
  world.update(0, elapsed, player.position, state.timeOfDay);
  updateCamera(1, true);
}

function startNewGame() {
  deleteSave();
  initializeGame(createNewState());
  audio.ensure();
  ui.startPlaying();
  requestPointerLock();
  ui.notify('Welcome to Wilderfall', 'Follow the gold marker to Elder Mira, or wander wherever the road takes you.');
}

function continueGame() {
  const saved = loadGame() || createNewState();
  initializeGame(saved);
  if (player.dead) player.respawn();
  audio.ensure();
  ui.startPlaying();
  requestPointerLock();
  ui.notify('Journey restored', 'The wilds remember your footsteps.');
}

function requestPointerLock() {
  if (ui.mode !== 'playing') return;
  try {
    const result = renderer.domElement.requestPointerLock();
    if (result?.catch) result.catch(() => {});
  } catch {
    // Keyboard controls remain available if pointer lock is unavailable.
  }
}

function releasePointer() {
  if (document.pointerLockElement) document.exitPointerLock();
}

function resumeGame() {
  if (ui.mode === 'dead') player.respawn();
  ui.closeModal();
  ui.mode = 'playing';
  keys.clear();
  audio.ensure();
  requestPointerLock();
}

function manualSave() {
  const success = saveGame(state, player.position);
  ui.notify(success ? 'Journey saved' : 'Save unavailable', success ? 'Your progress is stored in this browser.' : 'Browser storage is currently unavailable.', success ? 'success' : 'warning');
}

function returnToTitle() {
  if (player && ui.mode !== 'dead') saveGame(state, player.position);
  releasePointer();
  keys.clear();
  ui.showTitle(hasSave());
}

function toggleMute() {
  state.settings.muted = !state.settings.muted;
  audio.setMuted(state.settings.muted);
  ui.setMuted(state.settings.muted);
}

function awardExperience(amount) {
  const levels = addExperience(state, amount);
  if (levels > 0) {
    audio.play('level');
    ui.notify(`Level ${state.player.level}`, `Maximum health increased to ${state.player.maxHealth}.`, 'success');
    effects.burst(player.position, 0xffd66b, 28, 5);
  }
}

function craftPotion() {
  if (state.player.herbs < 3) {
    ui.notify('Not enough sunherbs', 'Gather 3 sunherbs to brew a potion.', 'warning');
    return;
  }
  state.player.herbs -= 3;
  state.player.potions += 1;
  audio.play('potion');
  ui.notify('Potion brewed', 'Use it with Q when your health runs low.', 'success');
  if (ui.mode === 'inventory') ui.openInventory(state);
}

function buyPotion() {
  if (state.player.gold < 15) {
    ui.notify('Not enough gold', 'A potion costs 15 gold.', 'warning');
    return;
  }
  state.player.gold -= 15;
  state.player.potions += 1;
  audio.play('pickup');
  ui.notify('Potion purchased', 'Tala wraps it carefully for the road.');
  if (ui.mode === 'inventory') ui.openInventory(state);
  if (ui.mode === 'dialogue' && currentDialogueNpc) openDialogue(currentDialogueNpc);
}

function fastTravel(id) {
  if (!state.quests.waystones.includes(id)) return;
  const landmark = LANDMARKS.find((item) => item.id === id);
  if (!landmark) return;
  player.position.set(landmark.x + 5, heightAt(landmark.x + 5, landmark.z + 5) + 0.1, landmark.z + 5);
  if (player.velocity) player.velocity.set(0, 0, 0);
  world.currentChunk = '';
  world.update(0, elapsed, player.position, state.timeOfDay);
  updateCamera(1, true);
  resumeGame();
  ui.notify(landmark.name, 'The old roads carry you in a breath of light.');
  audio.play('waystone');
}

function handleDeath() {
  releasePointer();
  keys.clear();
  audio.play('death');
  ui.showDeath();
}

function handleEnemyKill(type, position) {
  effects.burst(position, type === 'boss' ? 0xff684d : 0x8fd0b0, type === 'boss' ? 45 : 16, type === 'boss' ? 7 : 4);
  if (type === 'boss') {
    state.quests.bossDefeated = true;
    if (state.quests.mainStage === 2) state.quests.mainStage = 3;
    state.player.gold += 150;
    awardExperience(300);
    audio.play('quest');
    ui.notify('The Hollow Warden has fallen', 'Return to Elder Mira with news of the restored roads.', 'success');
  } else {
    state.player.gold += 6 + Math.floor(Math.random() * 6);
    awardExperience(25);
    if (recordWolfKill(state)) {
      audio.play('quest');
      ui.notify('Hunt complete', 'Return to Orin in Hearthaven.', 'success');
    }
  }
}

function getInteraction() {
  if (!player || ui.mode !== 'playing') return null;
  const npc = npcs.getNearest(player.position);
  const waystone = world.getNearestWaystone(player.position);
  const resource = world.getNearestResource(player.position);
  const candidates = [];
  if (npc) candidates.push({ type: 'npc', target: npc, distance: Math.hypot(player.position.x - npc.group.position.x, player.position.z - npc.group.position.z), text: `Talk to ${npc.name}` });
  if (waystone) {
    const activated = state.quests.waystones.includes(waystone.id);
    candidates.push({
      type: 'waystone',
      target: waystone,
      distance: Math.hypot(player.position.x - waystone.x, player.position.z - waystone.z),
      text: activated ? `${waystone.name} • attuned` : state.quests.mainStage === 1 ? `Awaken ${waystone.name}` : 'Read the dormant runes',
    });
  }
  if (resource) {
    const names = { herb: 'sunherb', wood: 'fallen timber', crystal: 'aether crystal' };
    candidates.push({ type: 'resource', target: resource, distance: Math.hypot(player.position.x - resource.x, player.position.z - resource.z), text: `Gather ${names[resource.type]}` });
  }
  candidates.sort((a, b) => a.distance - b.distance);
  return candidates[0] || null;
}

function interact() {
  const interaction = getInteraction();
  if (!interaction) return;
  if (interaction.type === 'npc') {
    openDialogue(interaction.target);
  } else if (interaction.type === 'resource') {
    harvest(interaction.target);
  } else if (interaction.type === 'waystone') {
    attuneWaystone(interaction.target);
  }
}

function harvest(resource) {
  const type = world.harvestResource(resource);
  if (!type) return;
  if (type === 'herb') state.player.herbs += 1;
  if (type === 'wood') state.player.wood += 1;
  if (type === 'crystal') state.player.crystals += 1;
  const labels = { herb: 'Sunherb', wood: 'Timber', crystal: 'Aether crystal' };
  audio.play('pickup');
  effects.burst(resource.group.position, type === 'crystal' ? 0x79d9d0 : 0xffd66b, 10, 2.5);
  ui.notify(`+1 ${labels[type]}`, type === 'herb' && state.quests.herbQuest === 1 ? `${Math.min(state.player.herbs, 5)}/5 gathered for Tala` : 'Added to your pack.');
  if (type === 'herb' && state.quests.herbQuest === 1 && state.player.herbs === 5) {
    ui.notify('Herbs gathered', 'Return to Tala in Hearthaven.', 'success');
  }
}

function attuneWaystone(waystone) {
  if (state.quests.waystones.includes(waystone.id)) {
    ui.notify('Waystone attuned', 'Open the world map with M to fast travel between awakened stones.');
    return;
  }
  if (state.quests.mainStage === 0) {
    ui.notify('The stone is silent', 'Elder Mira in Hearthaven may know how to wake it.');
    return;
  }
  if (!activateWaystone(state, waystone.id)) return;
  world.activateWaystone(waystone.id);
  audio.play('waystone');
  effects.burst(new THREE.Vector3(waystone.x, heightAt(waystone.x, waystone.z) + 2, waystone.z), waystone.color, 45, 7);
  awardExperience(60);
  if (state.quests.mainStage === 2) {
    ui.discovery('The roads awaken', 'Something stirs beneath the Shattered Crown. Defeat the Hollow Warden.');
  } else {
    ui.notify(`${waystone.name} awakened`, `${state.quests.waystones.length}/3 waystones • Fast travel unlocked`, 'success');
  }
  saveGame(state, player.position);
}

function openDialogue(npc) {
  currentDialogueNpc = npc;
  releasePointer();
  keys.clear();
  const quests = state.quests;
  let text = '';
  const actions = [];
  if (npc.id === 'mira') {
    if (quests.mainStage === 0) {
      text = 'The old roads once joined every corner of Wilderfall. Now their waystones sleep, and the wilds grow bold. Will you wake the three stones and see what answers?';
      actions.push({ id: 'accept-main', label: 'I will wake the waystones' });
    } else if (quests.mainStage === 1) {
      text = `The stones answer to a willing heart. You have awakened ${quests.waystones.length} of 3. Follow the old roads—or make your own.`;
    } else if (quests.mainStage === 2) {
      text = 'So the Crown has a keeper after all. The Hollow Warden was once its guardian. End its long sorrow, and the roads may finally be free.';
    } else if (quests.mainStage === 3) {
      text = 'The light has returned, and with it, hope. You have given Hearthaven more than safe roads. You have given us a tomorrow.';
      actions.push({ id: 'complete-main', label: 'Accept Hearthaven’s thanks' });
    } else {
      text = 'The world is wider than any map, traveler. Keep following the questions only you can hear.';
    }
  } else if (npc.id === 'orin') {
    if (quests.wolfQuest === 0) {
      text = 'Gloomwolves press closer every night. I can track them, but I cannot thin the pack alone. Bring down six and I will make it worth your while.';
      actions.push({ id: 'accept-wolves', label: 'I will hunt the pack' });
    } else if (quests.wolfQuest === 1) {
      text = `The pack is still out there. ${quests.wolvesDefeated}/6 gloomwolves defeated. Listen for them beyond the village lights.`;
    } else if (quests.wolfQuest === 2) {
      text = 'Six fewer shadows in the brush. You fight well. Take this—and know Hearthaven sleeps easier.';
      actions.push({ id: 'complete-wolves', label: 'Collect 40 gold & 120 XP' });
    } else {
      text = 'The roads are safer with you on them. If you ever want a real challenge, look beyond the mapped paths.';
    }
  } else if (npc.id === 'tala') {
    if (quests.herbQuest === 0) {
      text = 'Sunherbs glow like little pieces of morning. Bring me five and I will brew something to keep you standing when the wilds turn unfriendly.';
      actions.push({ id: 'accept-herbs', label: 'I will gather sunherbs' });
    } else if (quests.herbQuest === 1 && state.player.herbs < 5) {
      text = `You have ${state.player.herbs}/5 sunherbs. Look for golden flowers in open grass, away from the roads.`;
    } else if (quests.herbQuest === 1) {
      text = 'Perfect. Still warm with sunlight. Let me work—there. These will mend more than a scratch.';
      actions.push({ id: 'complete-herbs', label: 'Trade 5 herbs for 3 potions' });
    } else {
      text = 'A traveler can never carry too much sunshine. I can sell you a potion whenever you need one.';
      actions.push({ id: 'buy-potion', label: 'Buy potion • 15 gold', disabled: state.player.gold < 15 });
    }
  }
  actions.push({ id: 'close', label: 'Farewell' });
  audio.play('ui');
  ui.showDialogue({ name: npc.name, role: npc.role, text, actions });
}

function handleDialogueAction(action) {
  const quests = state.quests;
  if (action === 'accept-main') {
    quests.mainStage = 1;
    audio.play('quest');
    ui.notify('Main quest • The Sleeping Roads', 'Awaken the Ember, Tide, and Gale waystones.', 'success');
  } else if (action === 'complete-main' && quests.mainStage === 3) {
    quests.mainStage = 4;
    state.player.gold += 100;
    awardExperience(250);
    audio.play('quest');
    ui.discovery('The Open Road', 'Main journey complete • Wilderfall remains yours to explore.');
  } else if (action === 'accept-wolves') {
    quests.wolfQuest = 1;
    audio.play('quest');
    ui.notify('Side quest • Wolves at the Door', 'Defeat 6 gloomwolves in the wilds.');
  } else if (action === 'complete-wolves' && quests.wolfQuest === 2) {
    quests.wolfQuest = 3;
    state.player.gold += 40;
    awardExperience(120);
    audio.play('quest');
    ui.notify('Wolves at the Door complete', '+40 gold • +120 XP', 'success');
  } else if (action === 'accept-herbs') {
    quests.herbQuest = 1;
    audio.play('quest');
    ui.notify('Side quest • A Little Green', 'Gather 5 sunherbs for Tala.');
  } else if (action === 'complete-herbs' && quests.herbQuest === 1 && state.player.herbs >= 5) {
    state.player.herbs -= 5;
    state.player.potions += 3;
    quests.herbQuest = 2;
    awardExperience(100);
    audio.play('quest');
    ui.notify('A Little Green complete', '+3 potions • +100 XP', 'success');
  } else if (action === 'buy-potion') {
    buyPotion();
    return;
  }
  resumeGame();
}

function updateCamera(dt, immediate = false) {
  if (!player) return;
  const target = player.position.clone().add(new THREE.Vector3(0, 1.45, 0));
  const forward = new THREE.Vector3(Math.sin(cameraYaw), 0, Math.cos(cameraYaw));
  const distance = 7.6;
  const desired = target.clone()
    .addScaledVector(forward, -Math.cos(cameraPitch) * distance)
    .add(new THREE.Vector3(0, Math.sin(cameraPitch) * distance + 0.55, 0));
  const ray = desired.clone().sub(target);
  for (let i = 2; i <= 12; i += 1) {
    const t = i / 12;
    const sample = target.clone().addScaledVector(ray, t);
    if (sample.y < heightAt(sample.x, sample.z) + 0.55) {
      desired.copy(target).addScaledVector(ray, Math.max(0.12, t - 0.12));
      break;
    }
  }
  desired.y = Math.max(desired.y, heightAt(desired.x, desired.z) + 0.65);
  if (immediate) camera.position.copy(desired);
  else camera.position.lerp(desired, 1 - Math.exp(-dt * 11));
  camera.lookAt(target);
}

function checkDiscoveries() {
  for (const landmark of LANDMARKS) {
    if (state.discovered.includes(landmark.id)) continue;
    if (Math.hypot(player.position.x - landmark.x, player.position.z - landmark.z) < landmark.radius * 1.25) {
      state.discovered.push(landmark.id);
      audio.play('quest');
      ui.discovery(landmark.name, landmark.description);
      awardExperience(30);
    }
  }
}

function updateHUD() {
  const interaction = getInteraction();
  const info = {
    yaw: cameraYaw,
    location: world.getLocation(player.position),
    interaction: interaction?.text || '',
    boss: latestBoss,
    playerPosition: player.position,
    enemies: enemies.enemies,
    npcs: npcs.npcs,
  };
  ui.updateHUD(state, info);
  ui.updateMinimap(state, info);
}

function openModal(mode) {
  if (ui.mode !== 'playing') return;
  releasePointer();
  keys.clear();
  const info = { playerPosition: player.position, yaw: cameraYaw };
  if (mode === 'map') ui.openMap(state, info);
  if (mode === 'inventory') ui.openInventory(state);
  if (mode === 'quests') ui.openQuests(state);
}

function handleKeyDown(event) {
  if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
  if (event.repeat && ['KeyE', 'KeyF', 'KeyQ', 'KeyM', 'KeyJ', 'KeyI', 'Escape'].includes(event.code)) return;
  if (event.code === 'Escape') {
    if (['map', 'inventory', 'quests', 'dialogue', 'paused'].includes(ui.mode)) resumeGame();
    else if (ui.mode === 'playing' && !document.pointerLockElement) ui.showPause();
    return;
  }
  if (event.code === 'KeyM') {
    if (ui.mode === 'map') resumeGame();
    else openModal('map');
    return;
  }
  if (event.code === 'KeyJ') {
    if (ui.mode === 'quests') resumeGame();
    else openModal('quests');
    return;
  }
  if (event.code === 'KeyI') {
    if (ui.mode === 'inventory') resumeGame();
    else openModal('inventory');
    return;
  }
  if (ui.mode !== 'playing') return;
  keys.add(event.code);
  if (event.code === 'KeyE') interact();
  if (event.code === 'KeyF') player.attack(enemies);
  if (event.code === 'KeyQ') {
    if (player.usePotion()) {
      audio.play('potion');
      effects.burst(player.position, 0x7de0c2, 16, 3);
    } else if (state.player.health >= state.player.maxHealth) {
      ui.notify('Already at full health', 'Save your potion for when you need it.');
    } else {
      ui.notify('No potion available', 'Brew one from 3 sunherbs in your inventory.', 'warning');
    }
  }
}

window.addEventListener('keydown', handleKeyDown);
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== renderer.domElement || ui.mode !== 'playing') return;
  cameraYaw -= event.movementX * 0.0022;
  cameraPitch = clamp(cameraPitch - event.movementY * 0.0019, -0.12, 1.12);
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && ui.mode === 'playing') {
    keys.clear();
    ui.showPause();
  }
});
renderer.domElement.addEventListener('mousedown', (event) => {
  if (ui.mode !== 'playing') return;
  audio.ensure();
  if (!document.pointerLockElement) requestPointerLock();
  else if (event.button === 0) player.attack(enemies);
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
window.addEventListener('beforeunload', () => {
  if (player && ui.mode !== 'title') saveGame(state, player.position);
});

function frame() {
  const now = performance.now();
  const dt = Math.min((now - previousFrameTime) / 1000, 0.05);
  previousFrameTime = now;
  elapsed += dt;
  if (!scene) return;

  if (ui.mode === 'playing') {
    state.playTime += dt;
    state.timeOfDay = (state.timeOfDay + dt / DAY_LENGTH) % 1;
    player.update(dt, keys, cameraYaw, true);
    enemies.update(dt, player, camera, true);
    npcs.update(elapsed, player.position);
    world.update(dt, elapsed, player.position, state.timeOfDay);
    effects.update(dt);
    updateCamera(dt);
    hudTimer += dt;
    discoveryTimer += dt;
    autosaveTimer += dt;
    if (hudTimer >= 0.1) {
      updateHUD();
      hudTimer = 0;
    }
    if (discoveryTimer >= 0.5) {
      checkDiscoveries();
      discoveryTimer = 0;
    }
    if (autosaveTimer >= 30) {
      saveGame(state, player.position);
      autosaveTimer = 0;
    }
  } else {
    world.update(0, elapsed, player.position, ui.mode === 'title' ? 0.34 : state.timeOfDay);
    npcs.update(elapsed, player.position);
    effects.update(dt);
    if (ui.mode === 'title') {
      const angle = elapsed * 0.055;
      camera.position.set(player.position.x + Math.sin(angle) * 30, player.position.y + 18, player.position.z + Math.cos(angle) * 30 + 4);
      camera.lookAt(player.position.x, player.position.y + 1.5, player.position.z);
    } else {
      updateCamera(dt);
    }
  }
  renderer.render(scene, camera);
}

initializeGame(state);
ui.showTitle(hasSave());
renderer.setAnimationLoop(frame);
