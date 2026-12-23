import * as THREE from 'three';
import { LANDMARKS } from './config.js';
import { heightAt } from './math.js';
import { material, createTextSprite, createMarkerSprite } from './models.js';

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const GEOMETRY = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cylinder6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cylinder8: new THREE.CylinderGeometry(1, 1, 1, 8),
  tapered6: new THREE.CylinderGeometry(0.72, 1, 1, 6),
  tapered7: new THREE.CylinderGeometry(0.62, 1, 1, 7),
  cone5: new THREE.ConeGeometry(1, 1, 5),
  stone: new THREE.DodecahedronGeometry(1, 0),
  crystal: new THREE.OctahedronGeometry(1, 0),
  canopy: new THREE.IcosahedronGeometry(1, 1),
  mushroomCap: new THREE.SphereGeometry(1, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2),
};

const SURFACE = {
  plaster: material(0xc9b98f),
  plasterWarm: material(0xbfa77d),
  timber: material(0x59402d),
  timberLight: material(0x795638),
  timberDark: material(0x382c25),
  roof: material(0x6f3f35),
  roofAlt: material(0x4f5550),
  stone: material(0x777b72),
  stoneLight: material(0x969789),
  stoneDark: material(0x4e5652),
  iron: material(0x303735, { metalness: 0.45, roughness: 0.65 }),
  window: material(0xffd58a, { emissive: 0xffa63d, emissiveIntensity: 1.25, roughness: 0.45 }),
  lantern: material(0xffc66d, { emissive: 0xff8a32, emissiveIntensity: 2.2 }),
  bark: material(0x4a3b2d),
  barkLight: material(0x65503a),
  leaves: material(0x355d46),
  leavesLight: material(0x4f7650),
  leavesDark: material(0x29473d),
  mushroomStem: material(0xd2c5a4),
  mushroomCap: material(0x9b5f78),
  mushroomGlow: material(0x78b7a4, { emissive: 0x3b9c83, emissiveIntensity: 1.1 }),
  banner: material(0x713b3f, { side: THREE.DoubleSide }),
};

function createGableGeometry() {
  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.5, 0, -0.5, 0.5, 0, -0.5, 0, 1, -0.5,
    -0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5,
  ], 3));
  indexed.setIndex([
    0, 2, 1, 3, 4, 5,
    0, 3, 5, 0, 5, 2,
    1, 2, 5, 1, 5, 4,
    0, 1, 4, 0, 4, 3,
  ]);
  const geometry = indexed.toNonIndexed();
  indexed.dispose();
  geometry.computeVertexNormals();
  return geometry;
}

GEOMETRY.gable = createGableGeometry();

function addMesh(parent, geometry, surface, x, y, z, sx = 1, sy = 1, sz = 1, castShadow = false, receiveShadow = false) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(x, y, z);
  object.scale.set(sx, sy, sz);
  object.castShadow = castShadow;
  object.receiveShadow = receiveShadow;
  parent.add(object);
  return object;
}

function box(parent, surface, x, y, z, sx, sy, sz, castShadow = false, receiveShadow = false) {
  return addMesh(parent, GEOMETRY.box, surface, x, y, z, sx, sy, sz, castShadow, receiveShadow);
}

function beamBetween(parent, start, end, width, surface, depth = width, castShadow = false, geometry = GEOMETRY.box) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = b.clone().sub(a);
  const length = direction.length();
  const object = addMesh(parent, geometry, surface, 0, 0, 0, width, length, depth, castShadow);
  object.position.copy(a).add(b).multiplyScalar(0.5);
  object.quaternion.setFromUnitVectors(Y_AXIS, direction.normalize());
  return object;
}

function terrainOffset(x, z, originY) {
  return heightAt(x, z) - originY;
}

function addLabel(landmark, height) {
  const label = createTextSprite(landmark.name, { size: 30 });
  label.position.set(0, height, 0);
  label.scale.set(7.5, 1.875, 1);
  label.visible = false;
  landmark.group.add(label);
  landmark.label = label;
}

function addObstacle(obstacles, x, z, radius) {
  obstacles.push({ x, z, radius });
}

function addWindow(parent, x, y, z) {
  box(parent, SURFACE.timberDark, x, y, z, 1.02, 1.02, 0.13);
  box(parent, SURFACE.window, x, y, z + 0.075, 0.76, 0.76, 0.055);
  box(parent, SURFACE.timber, x, y, z + 0.11, 0.07, 0.82, 0.05);
  box(parent, SURFACE.timber, x, y, z + 0.11, 0.82, 0.07, 0.05);
}

function createHouse(parent, obstacles, village, localX, localZ, index) {
  const worldX = village.x + localX;
  const worldZ = village.z + localZ;
  const house = new THREE.Group();
  house.position.set(localX, terrainOffset(worldX, worldZ, village.group.position.y), localZ);
  house.rotation.y = Math.atan2(-localX, -localZ);
  parent.add(house);

  const width = 4.4 + (index % 3) * 0.35;
  const depth = 4.0 + ((index + 1) % 2) * 0.55;
  const wallHeight = 2.8 + (index % 2) * 0.35;
  const roofHeight = 1.75 + (index % 3) * 0.12;
  const walls = index % 2 ? SURFACE.plasterWarm : SURFACE.plaster;
  const roof = index % 3 === 1 ? SURFACE.roofAlt : SURFACE.roof;

  box(house, SURFACE.stoneDark, 0, 0.18, 0, width + 0.35, 0.36, depth + 0.35, false, true);
  box(house, walls, 0, 0.36 + wallHeight / 2, 0, width, wallHeight, depth, true, true);
  addMesh(house, GEOMETRY.gable, roof, 0, 0.36 + wallHeight, 0, width + 0.75, roofHeight, depth + 0.8, true, true);

  for (const side of [-1, 1]) {
    box(house, SURFACE.timber, side * (width / 2 - 0.13), 0.36 + wallHeight / 2, depth / 2 + 0.035, 0.18, wallHeight, 0.16);
  }
  box(house, SURFACE.timber, 0, 0.36 + wallHeight - 0.18, depth / 2 + 0.04, width, 0.18, 0.16);

  box(house, SURFACE.timberDark, 0, 1.25, depth / 2 + 0.07, 1.08, 2.05, 0.16);
  box(house, SURFACE.timberLight, 0, 1.2, depth / 2 + 0.16, 0.82, 1.86, 0.09);
  addMesh(house, GEOMETRY.stone, SURFACE.iron, 0.27, 1.18, depth / 2 + 0.24, 0.07, 0.07, 0.07);
  addWindow(house, -width * 0.31, 1.85, depth / 2 + 0.08);
  addWindow(house, width * 0.31, 1.85, depth / 2 + 0.08);

  const chimney = box(house, SURFACE.stoneDark, width * 0.27, wallHeight + roofHeight * 0.72, -depth * 0.18, 0.65, 2.0, 0.65, true);
  chimney.rotation.y = 0.08 * index;
  box(house, SURFACE.stone, width * 0.27, wallHeight + roofHeight * 0.72 + 1.0, -depth * 0.18, 0.82, 0.18, 0.82);

  const lanternX = 0.82;
  const lanternZ = depth / 2 + 0.34;
  box(house, SURFACE.iron, lanternX, 2.15, lanternZ - 0.12, 0.07, 0.65, 0.07);
  box(house, SURFACE.lantern, lanternX, 1.91, lanternZ, 0.25, 0.34, 0.25);
  addMesh(house, GEOMETRY.cone5, SURFACE.iron, lanternX, 2.15, lanternZ, 0.24, 0.2, 0.24);

  addObstacle(obstacles, worldX, worldZ, Math.max(width, depth) * 0.57);
}

function createCampfire(parent, village, localX, localZ) {
  const group = new THREE.Group();
  const worldX = village.x + localX;
  const worldZ = village.z + localZ;
  group.position.set(localX, terrainOffset(worldX, worldZ, village.group.position.y), localZ);
  parent.add(group);

  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2;
    const stone = addMesh(group, GEOMETRY.stone, SURFACE.stone, Math.cos(angle) * 0.95, 0.2, Math.sin(angle) * 0.95, 0.3, 0.22, 0.25);
    stone.rotation.y = angle;
  }
  for (let i = 0; i < 3; i += 1) {
    const log = addMesh(group, GEOMETRY.cylinder6, SURFACE.timberDark, 0, 0.28, 0, 0.18, 1.45, 0.18);
    log.rotation.z = Math.PI / 2;
    log.rotation.y = (i / 3) * Math.PI;
  }

  const flameMaterials = [
    material(0xffb347, { emissive: 0xff6a24, emissiveIntensity: 3, transparent: true, opacity: 0.9, depthWrite: false }),
    material(0xff7040, { emissive: 0xff351c, emissiveIntensity: 2.5, transparent: true, opacity: 0.78, depthWrite: false }),
  ];
  const flames = [];
  for (let i = 0; i < 4; i += 1) {
    const flame = addMesh(group, GEOMETRY.cone5, flameMaterials[i % 2], (i - 1.5) * 0.18, 0.75, (i % 2 - 0.5) * 0.2, 0.34, 1.15 - i * 0.09, 0.34);
    flame.userData.baseY = flame.position.y;
    flame.userData.baseScaleY = flame.scale.y;
    flame.userData.phase = i * 1.73;
    flames.push(flame);
  }
  const light = new THREE.PointLight(0xff8b45, 2.2, 18, 2);
  light.position.set(0, 1.4, 0);
  group.add(light);
  return { flames, light };
}

function createFenceLine(parent, village, points) {
  const originY = village.group.position.y;
  for (let i = 0; i < points.length; i += 1) {
    const [localX, localZ] = points[i];
    const ground = terrainOffset(village.x + localX, village.z + localZ, originY);
    box(parent, SURFACE.timberDark, localX, ground + 0.72, localZ, 0.2, 1.44, 0.2, true);
    addMesh(parent, GEOMETRY.cone5, SURFACE.timberLight, localX, ground + 1.52, localZ, 0.17, 0.25, 0.17);
    if (i === points.length - 1) continue;
    const [nextX, nextZ] = points[i + 1];
    const nextGround = terrainOffset(village.x + nextX, village.z + nextZ, originY);
    for (const railHeight of [0.55, 1.08]) {
      beamBetween(parent, [localX, ground + railHeight, localZ], [nextX, nextGround + railHeight, nextZ], 0.13, SURFACE.timberLight, 0.16);
    }
  }
}

function createVillage(landmark, obstacles) {
  const group = landmark.group;
  const houses = [
    [-13, -9], [12, -11], [-17, 7], [16, 9], [-6, 18], [6, -20],
  ];
  houses.forEach(([x, z], index) => createHouse(group, obstacles, landmark, x, z, index));
  const fire = createCampfire(group, landmark, 0, 5);
  addObstacle(obstacles, landmark.x, landmark.z + 5, 1.05);

  createFenceLine(group, landmark, [[-23, -5], [-23, 1], [-23, 7], [-22, 13]]);
  createFenceLine(group, landmark, [[20, 15], [14, 20], [8, 23], [2, 24]]);
  createFenceLine(group, landmark, [[-18, -17], [-13, -21], [-8, -24]]);

  const well = new THREE.Group();
  well.position.set(-5, terrainOffset(landmark.x - 5, landmark.z + 1, group.position.y), 1);
  group.add(well);
  addMesh(well, GEOMETRY.cylinder8, SURFACE.stone, 0, 0.45, 0, 1.05, 0.9, 1.05, false, true);
  addMesh(well, GEOMETRY.cylinder8, SURFACE.stoneDark, 0, 0.92, 0, 0.78, 0.08, 0.78);
  for (const side of [-1, 1]) {
    box(well, SURFACE.timber, side * 0.9, 1.65, 0, 0.16, 2.5, 0.16);
  }
  addMesh(well, GEOMETRY.gable, SURFACE.roofAlt, 0, 2.75, 0, 2.6, 0.85, 1.8, true);
  addObstacle(obstacles, landmark.x - 5, landmark.z + 1, 1.15);

  addLabel(landmark, 8.5);
  return fire;
}

function addRune(parent, surface, x, y, z, scale = 1, variant = 0) {
  const rune = new THREE.Group();
  rune.position.set(x, y, z);
  rune.scale.setScalar(scale);
  parent.add(rune);
  box(rune, surface, 0, 0, 0, 0.09, 1.0, 0.045);
  if (variant % 3 === 0) {
    const left = box(rune, surface, -0.18, 0.18, 0, 0.08, 0.55, 0.045);
    left.rotation.z = -0.72;
    const right = box(rune, surface, 0.18, 0.18, 0, 0.08, 0.55, 0.045);
    right.rotation.z = 0.72;
    box(rune, surface, 0, -0.28, 0, 0.48, 0.08, 0.045);
  } else if (variant % 3 === 1) {
    const upper = box(rune, surface, 0.16, 0.22, 0, 0.08, 0.58, 0.045);
    upper.rotation.z = 0.85;
    const lower = box(rune, surface, -0.16, -0.22, 0, 0.08, 0.58, 0.045);
    lower.rotation.z = 0.85;
  } else {
    for (const side of [-1, 1]) {
      const branch = box(rune, surface, side * 0.16, 0.05, 0, 0.08, 0.65, 0.045);
      branch.rotation.z = side * 0.65;
    }
    box(rune, surface, 0, 0.35, 0, 0.45, 0.08, 0.045);
  }
  return rune;
}

function createPillar(parent, surface, x, z, height, radius, baseY = 0.45) {
  const pillar = new THREE.Group();
  pillar.position.set(x, 0, z);
  pillar.rotation.y = Math.atan2(x, z);
  parent.add(pillar);
  box(pillar, SURFACE.stoneDark, 0, baseY + 0.12, 0, radius * 2.5, 0.24, radius * 2.5);
  addMesh(pillar, GEOMETRY.tapered6, surface, 0, baseY + height / 2, 0, radius, height, radius, true, true);
  box(pillar, SURFACE.stoneLight, 0, baseY + height, 0, radius * 1.8, 0.2, radius * 1.8);
  return pillar;
}

function setWaystoneActive(visual, active) {
  visual.active = active;
  visual.landmark.active = active;
  visual.beam.visible = active;
  visual.light.visible = active;
  visual.light.intensity = active ? 3 : 0;
  visual.crystalMaterial.color.copy(active ? visual.brightColor : visual.dormantColor);
  visual.crystalMaterial.emissive.copy(visual.brightColor);
  visual.crystalMaterial.emissiveIntensity = active ? 2.8 : 0.08;
  visual.runeMaterial.color.copy(active ? visual.brightColor : visual.dormantColor);
  visual.runeMaterial.emissive.copy(visual.brightColor);
  visual.runeMaterial.emissiveIntensity = active ? 2 : 0.04;
  visual.marker.material.opacity = active ? 0.95 : 0.38;
}

function createWaystone(landmark) {
  const group = landmark.group;
  const color = landmark.color;
  const stone = landmark.id === 'waystone-tide' ? SURFACE.stoneLight : SURFACE.stone;
  addMesh(group, GEOMETRY.cylinder8, SURFACE.stoneDark, 0, 0.16, 0, 3.1, 0.32, 3.1, false, true);
  addMesh(group, GEOMETRY.cylinder8, stone, 0, 0.4, 0, 2.45, 0.22, 2.45, false, true);
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    const rock = addMesh(group, GEOMETRY.stone, SURFACE.stoneDark, Math.cos(angle) * 3.25, 0.22, Math.sin(angle) * 3.25, 0.42, 0.3, 0.5);
    rock.rotation.y = angle;
  }

  const runeMaterial = material(color, { emissive: color, emissiveIntensity: 0.04, roughness: 0.5 });
  const crystalMaterial = material(color, { emissive: color, emissiveIntensity: 0.08, metalness: 0.2, roughness: 0.24 });
  let crystalY = 5.8;
  let crystalScale = [0.68, 1.15, 0.68];
  const rings = [];
  const runeObjects = [];

  if (landmark.id === 'waystone-ember') {
    const monolith = createPillar(group, SURFACE.stoneDark, 0, 0, 4.7, 0.95);
    monolith.rotation.y = 0;
    runeObjects.push(addRune(monolith, runeMaterial, 0, 2.8, 0.79, 1.15, 0));
    runeObjects.push(addRune(monolith, runeMaterial, 0, 1.55, 0.86, 0.72, 1));
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2 + 0.35;
      const pillar = createPillar(group, stone, Math.cos(angle) * 1.9, Math.sin(angle) * 1.9, 1.5 + i * 0.35, 0.38);
      pillar.rotation.z = (i - 1) * 0.08;
    }
    crystalY = 6.0;
  } else if (landmark.id === 'waystone-tide') {
    const heights = [3.5, 4.25, 3.75];
    for (let i = 0; i < 3; i += 1) {
      const angle = (i / 3) * Math.PI * 2;
      const pillar = createPillar(group, stone, Math.cos(angle) * 1.65, Math.sin(angle) * 1.65, heights[i], 0.52);
      runeObjects.push(addRune(pillar, runeMaterial, 0, 2.0, 0.45, 0.8, i + 1));
    }
    crystalY = 3.65;
    crystalScale = [0.85, 0.85, 0.85];
    const ring = addMesh(group, new THREE.TorusGeometry(1.25, 0.065, 4, 18), runeMaterial, 0, crystalY, 0);
    ring.rotation.x = Math.PI / 2;
    rings.push(ring);
  } else {
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const pillar = createPillar(group, stone, Math.cos(angle) * 1.8, Math.sin(angle) * 1.8, 4.0 + (i % 2) * 0.45, 0.4);
      pillar.rotation.z = i % 2 ? -0.1 : 0.1;
      runeObjects.push(addRune(pillar, runeMaterial, 0, 2.25, 0.35, 0.78, i + 2));
    }
    crystalY = 4.9;
    crystalScale = [0.62, 1.35, 0.62];
    for (let i = 0; i < 2; i += 1) {
      const ring = addMesh(group, new THREE.TorusGeometry(1.15 + i * 0.35, 0.05, 4, 16), runeMaterial, 0, crystalY, 0);
      ring.rotation.x = Math.PI / 2 + (i ? 0.45 : -0.35);
      rings.push(ring);
    }
  }

  const crystal = addMesh(group, GEOMETRY.crystal, crystalMaterial, 0, crystalY, 0, ...crystalScale);
  const orbit = new THREE.Group();
  orbit.position.y = crystalY;
  group.add(orbit);
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2;
    const shard = addMesh(orbit, GEOMETRY.crystal, crystalMaterial, Math.cos(angle) * 1.25, (i % 2) * 0.35 - 0.15, Math.sin(angle) * 1.25, 0.14, 0.32, 0.14);
    shard.rotation.z = angle;
  }

  const beamMaterial = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const beam = addMesh(group, new THREE.CylinderGeometry(0.32, 0.65, 20, 8, 1, true), beamMaterial, 0, 10.4, 0);
  beam.renderOrder = 2;
  const light = new THREE.PointLight(color, 0, 28, 2);
  light.position.set(0, crystalY, 0);
  group.add(light);

  const marker = createMarkerSprite('◆', `#${new THREE.Color(color).getHexString()}`);
  marker.position.set(0, crystalY + 2.1, 0);
  marker.scale.set(1.05, 1.05, 1.05);
  group.add(marker);

  const visual = {
    landmark,
    crystal,
    crystalMaterial,
    crystalBaseY: crystalY,
    runeMaterial,
    runes: runeObjects,
    beam,
    light,
    marker,
    markerBaseY: marker.position.y,
    orbit,
    rings,
    brightColor: new THREE.Color(color),
    dormantColor: new THREE.Color(color).multiplyScalar(0.32),
    phase: landmark.x * 0.017 + landmark.z * 0.013,
    active: false,
  };
  landmark.crystal = crystal;
  landmark.beam = beam;
  landmark.light = light;
  landmark.runes = visual.runes;
  landmark.waystone = visual;
  addLabel(landmark, crystalY + 3.5);
  return visual;
}

function createColumn(parent, obstacles, landmark, localX, localZ, height, baseY = 0.45) {
  const column = new THREE.Group();
  column.position.set(localX, baseY, localZ);
  parent.add(column);
  box(column, SURFACE.stoneDark, 0, 0.16, 0, 1.45, 0.32, 1.45, false, true);
  addMesh(column, GEOMETRY.tapered6, SURFACE.stone, 0, 0.32 + height / 2, 0, 0.58, height, 0.58, height > 3, true);
  if (height > 4.2) {
    box(column, SURFACE.stoneLight, 0, height + 0.42, 0, 1.35, 0.3, 1.35, true);
  } else {
    const broken = addMesh(column, GEOMETRY.stone, SURFACE.stoneLight, 0.12, height + 0.35, 0, 0.55, 0.25, 0.5);
    broken.rotation.z = 0.25;
  }
  if (obstacles) addObstacle(obstacles, landmark.x + localX, landmark.z + localZ, 0.78);
  return column;
}

function createArch(parent, obstacles, landmark, localX, localZ, rotation, broken = false) {
  const arch = new THREE.Group();
  arch.position.set(localX, 0, localZ);
  arch.rotation.y = rotation;
  parent.add(arch);
  const radius = 2.15;
  const columnHeight = broken ? 3.4 : 3.8;
  createColumn(arch, null, landmark, -radius, 0, broken ? 1.5 : columnHeight);
  createColumn(arch, null, landmark, radius, 0, columnHeight);
  for (const side of [-1, 1]) {
    const columnX = side * radius;
    addObstacle(
      obstacles,
      landmark.x + localX + Math.cos(rotation) * columnX,
      landmark.z + localZ - Math.sin(rotation) * columnX,
      0.78,
    );
  }
  const arc = broken ? Math.PI * 0.6 : Math.PI;
  const crown = addMesh(arch, new THREE.TorusGeometry(radius, 0.4, 4, broken ? 7 : 12, arc), SURFACE.stoneLight, 0, columnHeight + 0.75, 0, 1, 1, 1, true, true);
  if (broken) crown.rotation.z = 0.08;
  if (!broken) {
    const keystone = box(arch, SURFACE.stoneDark, 0, columnHeight + radius + 0.78, 0, 0.72, 0.85, 0.9, true);
    keystone.rotation.z = 0.08;
  }
}

function createRuins(landmark, obstacles) {
  const group = landmark.group;
  addMesh(group, new THREE.CylinderGeometry(1, 1, 1, 16), SURFACE.stoneDark, 0, 0.12, 0, 10.5, 0.24, 10.5, false, true);
  addMesh(group, new THREE.CylinderGeometry(1, 1, 1, 16), SURFACE.stone, 0, 0.32, 0, 8.9, 0.22, 8.9, false, true);

  const heights = [5.4, 2.1, 4.7, 1.4, 5.7, 3.0, 4.9, 1.8, 3.7];
  for (let i = 0; i < heights.length; i += 1) {
    const angle = (i / heights.length) * Math.PI * 2;
    createColumn(group, obstacles, landmark, Math.cos(angle) * 7.1, Math.sin(angle) * 7.1, heights[i]);
  }
  createArch(group, obstacles, landmark, 0, -5.4, 0, false);
  createArch(group, obstacles, landmark, 5.2, 1.2, Math.PI / 2, true);

  let seed = 91827;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 24; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 3.5 + random() * 8.5;
    const localX = Math.cos(angle) * radius;
    const localZ = Math.sin(angle) * radius;
    const size = 0.25 + random() * 0.55;
    const ground = radius > 8.5 ? terrainOffset(landmark.x + localX, landmark.z + localZ, group.position.y) : 0.42;
    const rubble = addMesh(group, GEOMETRY.stone, i % 3 ? SURFACE.stone : SURFACE.stoneDark, localX, ground + size * 0.35, localZ, size, size * 0.65, size * 0.85);
    rubble.rotation.set(random(), random() * Math.PI, random());
  }
  addLabel(landmark, 9.5);
}

function createGrove(landmark, obstacles) {
  const group = landmark.group;
  const trunkPoints = [[0, 0, 0], [0.35, 3.8, 0.1], [-0.35, 7.1, 0.35], [0.45, 10.2, 0]];
  const widths = [1.55, 1.2, 0.88];
  for (let i = 0; i < trunkPoints.length - 1; i += 1) {
    beamBetween(group, trunkPoints[i], trunkPoints[i + 1], widths[i], i % 2 ? SURFACE.barkLight : SURFACE.bark, widths[i], true, GEOMETRY.tapered7);
  }

  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2 + 0.2;
    const localX = Math.cos(angle) * 3.4;
    const localZ = Math.sin(angle) * 3.4;
    const ground = terrainOffset(landmark.x + localX, landmark.z + localZ, group.position.y);
    beamBetween(group, [0, 0.65, 0], [localX, ground + 0.12, localZ], 0.38, SURFACE.bark, 0.32, false, GEOMETRY.tapered7);
  }

  const branchEnds = [
    [-4.8, 10.5, 0.8], [4.5, 11.8, 1.4], [-2.4, 13.4, -3.8],
    [2.8, 13.0, -3.2], [0.4, 15.0, 0.2], [-4.0, 11.5, 3.4], [4.1, 10.8, 3.5],
  ];
  branchEnds.forEach((end, index) => {
    const start = index < 2 ? trunkPoints[1] : trunkPoints[2];
    beamBetween(group, start, end, 0.55 - (index % 3) * 0.07, SURFACE.bark, 0.5, true, GEOMETRY.tapered7);
    const canopy = addMesh(group, GEOMETRY.canopy, [SURFACE.leaves, SURFACE.leavesLight, SURFACE.leavesDark][index % 3], ...end, 3.4 + (index % 2) * 0.5, 2.6 + (index % 3) * 0.3, 3.2, index < 4, true);
    canopy.rotation.y = index * 0.83;
  });
  const crown = addMesh(group, GEOMETRY.canopy, SURFACE.leavesLight, 0.3, 14.2, 0, 4.1, 3.0, 3.8, true, true);
  crown.rotation.y = 0.45;

  const mushroomPositions = [
    [-4, 2], [-5, 3], [-3.2, 3.4], [4, -2], [5.2, -2.8], [3.7, -3.5],
    [6, 3], [7.1, 3.8], [-7, -3], [-8, -2.1], [1.5, 5], [2.4, 5.7],
    [-1.5, -5], [-2.4, -5.8], [8, -0.5], [-6, 6],
  ];
  mushroomPositions.forEach(([localX, localZ], index) => {
    const mushroom = new THREE.Group();
    mushroom.position.set(localX, terrainOffset(landmark.x + localX, landmark.z + localZ, group.position.y), localZ);
    mushroom.rotation.y = index * 1.7;
    group.add(mushroom);
    const height = 0.45 + (index % 4) * 0.18;
    const radius = 0.38 + (index % 3) * 0.16;
    addMesh(mushroom, GEOMETRY.tapered6, SURFACE.mushroomStem, 0, height / 2, 0, 0.12, height, 0.12);
    const cap = addMesh(mushroom, GEOMETRY.mushroomCap, index % 4 === 0 ? SURFACE.mushroomGlow : SURFACE.mushroomCap, 0, height, 0, radius, radius * 0.48, radius, index % 5 === 0);
    cap.rotation.z = (index % 3 - 1) * 0.12;
    if (index % 3 === 0) {
      addMesh(mushroom, GEOMETRY.stone, SURFACE.mushroomStem, radius * 0.25, height + radius * 0.43, 0, 0.07, 0.045, 0.07);
    }
  });
  const glow = new THREE.PointLight(0x69b99b, 0.75, 12, 2);
  glow.position.set(3, 1.4, 2);
  group.add(glow);
  addObstacle(obstacles, landmark.x, landmark.z, 1.85);
  addLabel(landmark, 18.5);
  return { glow };
}

function createTower(landmark, obstacles) {
  const group = landmark.group;
  const platformY = 7.3;
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of corners) {
    const bottomX = sx * 2.35;
    const bottomZ = sz * 2.35;
    const ground = terrainOffset(landmark.x + bottomX, landmark.z + bottomZ, group.position.y);
    beamBetween(group, [bottomX, ground, bottomZ], [sx * 1.75, platformY + 0.25, sz * 1.75], 0.42, SURFACE.timberDark, 0.42, true);
    box(group, SURFACE.stoneDark, bottomX, ground + 0.18, bottomZ, 0.85, 0.36, 0.85, false, true);
  }

  for (let i = 0; i < corners.length; i += 1) {
    const [ax, az] = corners[i];
    const [bx, bz] = corners[(i + 1) % corners.length];
    beamBetween(group, [ax * 2.15, 1.2, az * 2.15], [bx * 1.85, 6.7, bz * 1.85], 0.2, SURFACE.timberLight, 0.16);
    beamBetween(group, [bx * 2.15, 1.2, bz * 2.15], [ax * 1.85, 6.7, az * 1.85], 0.2, SURFACE.timberLight, 0.16);
  }

  box(group, SURFACE.timberDark, 0, platformY, 0, 4.8, 0.38, 4.8, true, true);
  for (let i = -3; i <= 3; i += 1) {
    box(group, SURFACE.timberLight, i * 0.65, platformY + 0.22, 0, 0.56, 0.09, 4.65);
  }
  for (const [sx, sz] of corners) {
    box(group, SURFACE.timber, sx * 1.85, 9.05, sz * 1.85, 0.25, 3.5, 0.25, true);
    box(group, SURFACE.timberLight, sx * 2.05, platformY + 0.85, sz * 2.05, 0.18, 1.45, 0.18);
  }
  for (const z of [-2.05, 2.05]) {
    box(group, SURFACE.timberLight, 0, platformY + 1.25, z, 4.25, 0.16, 0.16);
  }
  for (const x of [-2.05, 2.05]) {
    box(group, SURFACE.timberLight, x, platformY + 1.25, 0, 0.16, 0.16, 4.25);
  }
  addMesh(group, GEOMETRY.gable, SURFACE.roofAlt, 0, 10.65, 0, 5.6, 1.9, 5.5, true, true);

  const ladderBottomZ = 3.0;
  const ladderTopZ = 2.0;
  for (const x of [-0.58, 0.58]) {
    beamBetween(group, [x, 0.1, ladderBottomZ], [x, platformY + 0.35, ladderTopZ], 0.14, SURFACE.timberLight, 0.14);
  }
  for (let i = 0; i < 11; i += 1) {
    const t = (i + 0.5) / 11;
    box(group, SURFACE.timberLight, 0, 0.1 + t * (platformY + 0.25), ladderBottomZ + (ladderTopZ - ladderBottomZ) * t, 1.3, 0.12, 0.14);
  }

  box(group, SURFACE.timberDark, 0, 12.25, 0, 0.12, 2.4, 0.12);
  const flagGeometry = new THREE.BufferGeometry();
  flagGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1.65, -0.35, 0, 0, -0.9, 0], 3));
  flagGeometry.computeVertexNormals();
  const banner = new THREE.Mesh(flagGeometry, SURFACE.banner);
  banner.position.set(0, 13.25, 0);
  group.add(banner);

  addObstacle(obstacles, landmark.x, landmark.z, 2.65);
  addLabel(landmark, 15);
  return { banner };
}

export function buildLandmarks(scene, state) {
  const landmarks = [];
  const obstacles = [];
  const waystones = new Map();
  let villageAnimation;
  let groveAnimation;
  let towerAnimation;

  for (const config of LANDMARKS) {
    const landmark = { ...config, group: new THREE.Group() };
    landmark.group.name = `landmark-${landmark.id}`;
    landmark.group.position.set(landmark.x, heightAt(landmark.x, landmark.z), landmark.z);
    landmark.viewDistance = landmark.type === 'waystone' ? 240 : 185;
    scene.add(landmark.group);
    landmarks.push(landmark);

    if (landmark.type === 'village') {
      villageAnimation = createVillage(landmark, obstacles);
    } else if (landmark.type === 'waystone') {
      const visual = createWaystone(landmark);
      waystones.set(landmark.id, visual);
      const activeIds = state?.quests?.waystones;
      const active = typeof activeIds?.includes === 'function' && activeIds.includes(landmark.id);
      setWaystoneActive(visual, active);
      addObstacle(obstacles, landmark.x, landmark.z, 2.15);
    } else if (landmark.type === 'ruins') {
      createRuins(landmark, obstacles);
    } else if (landmark.type === 'grove') {
      groveAnimation = createGrove(landmark, obstacles);
    } else if (landmark.type === 'tower') {
      towerAnimation = createTower(landmark, obstacles);
    }
  }

  function activateWaystone(id) {
    const visual = waystones.get(id);
    if (!visual) return false;
    setWaystoneActive(visual, true);
    return true;
  }

  function getNearestWaystone(position, maxDistance = 5) {
    if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z) || maxDistance < 0) return null;
    let nearest = null;
    let nearestDistanceSq = maxDistance * maxDistance;
    for (const landmark of landmarks) {
      if (landmark.type !== 'waystone') continue;
      const dx = position.x - landmark.x;
      const dz = position.z - landmark.z;
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq <= nearestDistanceSq) {
        nearest = landmark;
        nearestDistanceSq = distanceSq;
      }
    }
    return nearest;
  }

  function update(elapsed = 0, playerPosition) {
    const playerX = playerPosition?.x ?? 0;
    const playerZ = playerPosition?.z ?? 0;
    for (const landmark of landmarks) {
      const distance = Math.hypot(playerX - landmark.x, playerZ - landmark.z);
      const visible = distance <= landmark.viewDistance;
      landmark.group.visible = visible;
      if (landmark.label) landmark.label.visible = visible && distance < 58;
      if (!visible) continue;

      if (landmark.type === 'waystone') {
        const visual = waystones.get(landmark.id);
        visual.light.visible = visual.active && distance < 100;
        visual.marker.visible = distance < 95;
        if (distance > 175) continue;
        const wave = Math.sin(elapsed * 2.1 + visual.phase);
        if (visual.active) {
          visual.crystal.position.y = visual.crystalBaseY + 0.32 + wave * 0.16;
          visual.crystal.rotation.y = elapsed * 0.85 + visual.phase;
          visual.crystal.rotation.x = 0.12 * Math.sin(elapsed * 1.3 + visual.phase);
          visual.crystalMaterial.emissiveIntensity = 2.65 + wave * 0.35;
          visual.runeMaterial.emissiveIntensity = 1.85 + wave * 0.35;
          visual.beam.material.opacity = 0.17 + wave * 0.035;
          visual.beam.scale.x = 1 + wave * 0.08;
          visual.beam.scale.z = 1 + wave * 0.08;
          visual.light.intensity = 2.9 + wave * 0.45;
          visual.orbit.rotation.y = elapsed * 0.65;
          visual.rings.forEach((ring, index) => {
            ring.rotation.z = elapsed * (index % 2 ? -0.32 : 0.26);
          });
        } else {
          visual.crystal.position.y = visual.crystalBaseY;
        }
        visual.marker.position.y = visual.markerBaseY + Math.sin(elapsed * 1.6 + visual.phase) * 0.12;
      } else if (landmark.type === 'village' && villageAnimation && distance < 145) {
        villageAnimation.flames.forEach((flame) => {
          const wave = Math.sin(elapsed * 8 + flame.userData.phase);
          flame.scale.y = flame.userData.baseScaleY * (0.88 + wave * 0.16);
          flame.scale.x = 0.34 * (1 - wave * 0.08);
          flame.scale.z = flame.scale.x;
          flame.position.y = flame.userData.baseY + wave * 0.06;
          flame.rotation.y = elapsed * 1.8 + flame.userData.phase;
        });
        villageAnimation.light.intensity = 2.1 + Math.sin(elapsed * 9.3) * 0.25;
        villageAnimation.light.visible = distance < 95;
      } else if (landmark.type === 'grove' && groveAnimation) {
        groveAnimation.glow.visible = distance < 85;
      } else if (landmark.type === 'tower' && towerAnimation && distance < 145) {
        towerAnimation.banner.rotation.y = Math.sin(elapsed * 1.7) * 0.16;
        towerAnimation.banner.scale.x = 0.96 + Math.sin(elapsed * 2.3) * 0.04;
      }
    }
  }

  return { landmarks, obstacles, update, activateWaystone, getNearestWaystone };
}
