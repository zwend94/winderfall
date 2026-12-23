import { MAIN_QUESTS, SAVE_KEY, WORLD_SEED } from './config.js';

export function createNewState() {
  return {
    version: 1,
    worldSeed: WORLD_SEED,
    player: {
      x: 0,
      y: 6,
      z: 12,
      health: 100,
      maxHealth: 100,
      stamina: 100,
      xp: 0,
      level: 1,
      gold: 0,
      potions: 2,
      herbs: 0,
      wood: 0,
      crystals: 0,
    },
    quests: {
      mainStage: 0,
      waystones: [],
      wolfQuest: 0,
      wolvesDefeated: 0,
      herbQuest: 0,
      bossDefeated: false,
    },
    discovered: ['hearthaven'],
    harvested: [],
    timeOfDay: 0.32,
    playTime: 0,
    settings: { muted: false },
  };
}

export function xpNeeded(level) {
  return 80 + (level - 1) * 60;
}

export function addExperience(state, amount) {
  state.player.xp += amount;
  let levels = 0;
  while (state.player.xp >= xpNeeded(state.player.level)) {
    state.player.xp -= xpNeeded(state.player.level);
    state.player.level += 1;
    state.player.maxHealth += 15;
    state.player.health = state.player.maxHealth;
    levels += 1;
  }
  return levels;
}

export function activateWaystone(state, id) {
  if (state.quests.mainStage !== 1 || state.quests.waystones.includes(id)) return false;
  state.quests.waystones.push(id);
  if (state.quests.waystones.length === 3) state.quests.mainStage = 2;
  return true;
}

export function recordWolfKill(state) {
  if (state.quests.wolfQuest !== 1) return false;
  state.quests.wolvesDefeated += 1;
  if (state.quests.wolvesDefeated >= 6) state.quests.wolfQuest = 2;
  return state.quests.wolfQuest === 2;
}

export function getMainObjective(state) {
  const quest = MAIN_QUESTS[state.quests.mainStage];
  if (state.quests.mainStage === 1) {
    return `${quest.objective} (${state.quests.waystones.length}/3)`;
  }
  return quest.objective;
}

export function serializeState(state, playerPosition) {
  return JSON.stringify({
    ...state,
    player: {
      ...state.player,
      x: playerPosition.x,
      y: playerPosition.y,
      z: playerPosition.z,
    },
  });
}

export function saveGame(state, playerPosition) {
  try {
    localStorage.setItem(SAVE_KEY, serializeState(state, playerPosition));
    return true;
  } catch {
    return false;
  }
}

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (saved.version !== 1 || !saved.player || !saved.quests) return null;
    const fresh = createNewState();
    return {
      ...fresh,
      ...saved,
      player: { ...fresh.player, ...saved.player },
      quests: { ...fresh.quests, ...saved.quests },
      settings: { ...fresh.settings, ...saved.settings },
    };
  } catch {
    return null;
  }
}

export function hasSave() {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function deleteSave() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage can be unavailable in private browsing; a new game still works.
  }
}
