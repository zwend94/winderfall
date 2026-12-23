export const WORLD_SEED = 74193;
export const CHUNK_SIZE = 64;
export const CHUNK_RADIUS = 3;
export const WATER_LEVEL = 2.2;
export const DAY_LENGTH = 360;
export const SAVE_KEY = 'wilderfall-save-v1';

export const LANDMARKS = [
  { id: 'hearthaven', name: 'Hearthaven', type: 'village', x: 0, z: 0, height: 6, radius: 34, description: 'A small refuge at the edge of the wild.' },
  { id: 'waystone-ember', name: 'Ember Waystone', type: 'waystone', x: 145, z: -95, height: 11, radius: 22, color: 0xff9b62, description: 'An ancient road-stone, cold and silent.' },
  { id: 'waystone-tide', name: 'Tide Waystone', type: 'waystone', x: -155, z: -115, height: 8, radius: 22, color: 0x6fd8e8, description: 'Salt clings to the weathered runes.' },
  { id: 'waystone-gale', name: 'Gale Waystone', type: 'waystone', x: 105, z: 165, height: 14, radius: 22, color: 0xc5a7ff, description: 'The wind sings through the old stone.' },
  { id: 'shattered-crown', name: 'The Shattered Crown', type: 'ruins', x: -35, z: -235, height: 13, radius: 34, description: 'A broken court where something old still lingers.' },
  { id: 'whispering-grove', name: 'Whispering Grove', type: 'grove', x: 220, z: 80, height: 10, radius: 30, description: 'The leaves murmur though the air is still.' },
  { id: 'ravenwatch', name: 'Ravenwatch', type: 'tower', x: -220, z: 120, height: 17, radius: 24, description: 'An old watchtower above the western wilds.' },
];

export const ROADS = [
  [[0, 0], [55, -30], [100, -65], [145, -95]],
  [[0, 0], [-55, -35], [-105, -75], [-155, -115]],
  [[0, 0], [35, 55], [70, 110], [105, 165]],
  [[-155, -115], [-110, -165], [-70, -205], [-35, -235]],
];

export const NPCS = [
  { id: 'mira', name: 'Elder Mira', role: 'Keeper of Hearthaven', x: 1, z: -3, color: 0x8d5f9f },
  { id: 'orin', name: 'Orin', role: 'Scout of the Wilds', x: -9, z: 5, color: 0x4f7860 },
  { id: 'tala', name: 'Tala', role: 'Herbalist', x: 9, z: 4, color: 0xb77b4d },
];

export const MAIN_QUESTS = [
  { title: 'A Spark in the Wild', objective: 'Speak with Elder Mira in Hearthaven.' },
  { title: 'The Sleeping Roads', objective: 'Awaken the three ancient waystones.' },
  { title: 'The Hollow Warden', objective: 'Defeat the Warden at the Shattered Crown.' },
  { title: 'Homecoming', objective: 'Return to Elder Mira.' },
  { title: 'The Open Road', objective: 'The roads are alive. Explore Wilderfall at your own pace.' },
];

export const CONTROLS = [
  ['W A S D', 'Move'],
  ['Mouse', 'Look'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump'],
  ['Click / F', 'Attack'],
  ['E', 'Interact'],
  ['Q', 'Use potion'],
  ['M', 'World map'],
  ['J', 'Quests'],
  ['I', 'Inventory'],
  ['Esc', 'Pause'],
];
