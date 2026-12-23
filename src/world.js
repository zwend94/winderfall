import * as THREE from 'three';
import { CHUNK_RADIUS, CHUNK_SIZE, LANDMARKS, WATER_LEVEL } from './config.js';
import { biomeAt, clamp, hash2, heightAt, isNearLandmark, mulberry32, noise2, roadDistance, smoothstep } from './math.js';
import { createResource, material } from './models.js';
import { buildLandmarks } from './landmarks.js';

const TERRAIN_COLORS = {
  shore: new THREE.Color(0xb7a474),
  meadow: new THREE.Color(0x668552),
  forest: new THREE.Color(0x456b49),
  highlands: new THREE.Color(0x7b8178),
  road: new THREE.Color(0x8b7655),
};

export class World {
  constructor(scene, state) {
    this.scene = scene;
    this.state = state;
    this.chunks = new Map();
    this.chunkQueue = [];
    this.currentChunk = '';
    this.terrainMaterial = material(0xffffff, { vertexColors: true, roughness: 1 });
    this.treeTrunkGeometry = new THREE.CylinderGeometry(0.18, 0.3, 2.2, 6);
    this.treeCrownGeometry = new THREE.ConeGeometry(1.45, 3.5, 7);
    this.rockGeometry = new THREE.DodecahedronGeometry(0.85, 0);
    this.grassGeometry = new THREE.ConeGeometry(0.13, 0.75, 3);
    this.trunkMaterial = material(0x65472f);
    this.crownMaterial = material(0xffffff);
    this.rockMaterial = material(0xffffff);
    this.grassMaterial = material(0xffffff);
    this.temp = new THREE.Object3D();
    this.setupAtmosphere();
    this.landmarkSystem = buildLandmarks(scene, state);
    this.landmarks = this.landmarkSystem.landmarks;
    this.staticObstacles = this.landmarkSystem.obstacles;
  }

  setupAtmosphere() {
    this.scene.background = new THREE.Color(0x9db5a4);
    this.scene.fog = new THREE.Fog(0x9db5a4, 55, 225);
    this.hemisphere = new THREE.HemisphereLight(0xc9e0d5, 0x34402f, 1.1);
    this.scene.add(this.hemisphere);
    this.sun = new THREE.DirectionalLight(0xffe4b5, 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -70;
    this.sun.shadow.camera.right = 70;
    this.sun.shadow.camera.top = 70;
    this.sun.shadow.camera.bottom = -70;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 350;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.025;
    this.scene.add(this.sun, this.sun.target);

    this.water = new THREE.Mesh(
      new THREE.PlaneGeometry(720, 720, 1, 1),
      new THREE.MeshPhysicalMaterial({
        color: 0x3c7f89,
        roughness: 0.22,
        metalness: 0.12,
        transparent: true,
        opacity: 0.76,
        depthWrite: false,
      }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER_LEVEL;
    this.water.receiveShadow = true;
    this.scene.add(this.water);

    const starPositions = [];
    const random = mulberry32(918273);
    for (let i = 0; i < 700; i += 1) {
      const angle = random() * Math.PI * 2;
      const elevation = random() * Math.PI * 0.48 + 0.04;
      const radius = 330 + random() * 40;
      starPositions.push(
        Math.cos(angle) * Math.cos(elevation) * radius,
        Math.sin(elevation) * radius,
        Math.sin(angle) * Math.cos(elevation) * radius,
      );
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xdce8ef, size: 0.85, transparent: true, opacity: 0, depthWrite: false }));
    this.scene.add(this.stars);

    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(7, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe4a3, fog: false }));
    this.moonDisc = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xc9d9e5, fog: false }));
    this.scene.add(this.sunDisc, this.moonDisc);
  }

  streamChunks(position) {
    const cx = Math.floor(position.x / CHUNK_SIZE);
    const cz = Math.floor(position.z / CHUNK_SIZE);
    const key = `${cx},${cz}`;
    if (key === this.currentChunk) return;
    this.currentChunk = key;
    const needed = new Set();
    const pending = [];
    for (let dx = -CHUNK_RADIUS; dx <= CHUNK_RADIUS; dx += 1) {
      for (let dz = -CHUNK_RADIUS; dz <= CHUNK_RADIUS; dz += 1) {
        const chunkKey = `${cx + dx},${cz + dz}`;
        needed.add(chunkKey);
        if (!this.chunks.has(chunkKey)) pending.push([cx + dx, cz + dz, dx * dx + dz * dz]);
      }
    }
    pending.sort((a, b) => a[2] - b[2]);
    this.chunkQueue = pending;
    for (const [chunkKey, chunk] of this.chunks) {
      const [chunkX, chunkZ] = chunkKey.split(',').map(Number);
      if (!needed.has(chunkKey) && Math.max(Math.abs(chunkX - cx), Math.abs(chunkZ - cz)) > CHUNK_RADIUS + 1) {
        this.scene.remove(chunk.group);
        this.disposeGroup(chunk.group);
        this.chunks.delete(chunkKey);
      }
    }
  }

  isSharedGeometry(geometry) {
    return [this.treeTrunkGeometry, this.treeCrownGeometry, this.rockGeometry, this.grassGeometry].includes(geometry);
  }

  isSharedMaterial(surface) {
    return [this.terrainMaterial, this.trunkMaterial, this.crownMaterial, this.rockMaterial, this.grassMaterial].includes(surface);
  }

  disposeGroup(root) {
    const geometries = new Set();
    const materials = new Set();
    root.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
      if (object.geometry && !this.isSharedGeometry(object.geometry)) geometries.add(object.geometry);
      if (object.material) {
        for (const surface of Array.isArray(object.material) ? object.material : [object.material]) {
          if (!this.isSharedMaterial(surface)) materials.add(surface);
        }
      }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const surface of materials) surface.dispose();
  }

  createChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const group = new THREE.Group();
    const geometry = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, 24, 24);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(cx * CHUNK_SIZE + CHUNK_SIZE / 2, 0, cz * CHUNK_SIZE + CHUNK_SIZE / 2);
    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const color = new THREE.Color();
    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const height = heightAt(x, z);
      positions.setY(i, height);
      const biome = biomeAt(x, z);
      color.copy(TERRAIN_COLORS[biome]);
      const variation = noise2(x * 0.18, z * 0.18) * 0.055;
      color.offsetHSL(0, 0, variation);
      const road = roadDistance(x, z);
      if (road < 3.4 && height > WATER_LEVEL + 0.4) {
        color.lerp(TERRAIN_COLORS.road, 1 - smoothstep(1.8, 3.4, road));
      }
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const terrain = new THREE.Mesh(geometry, this.terrainMaterial);
    terrain.receiveShadow = true;
    group.add(terrain);

    const chunk = { key, group, obstacles: [], resources: [] };
    this.populateChunk(chunk, cx, cz);
    this.chunks.set(key, chunk);
    this.scene.add(group);
  }

  populateChunk(chunk, cx, cz) {
    const random = mulberry32(Math.floor(hash2(cx, cz) * 4294967295));
    const trees = [];
    const rocks = [];
    const grass = [];
    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;

    for (let i = 0; i < 42; i += 1) {
      const x = originX + random() * CHUNK_SIZE;
      const z = originZ + random() * CHUNK_SIZE;
      const y = heightAt(x, z);
      const biome = biomeAt(x, z);
      const chance = biome === 'forest' ? 0.82 : biome === 'meadow' ? 0.18 : 0.05;
      if (random() > chance || y < WATER_LEVEL + 0.8 || roadDistance(x, z) < 4.5 || isNearLandmark(x, z, 2)) continue;
      const scale = 0.72 + random() * 0.85;
      const hue = random();
      trees.push({ x, y, z, scale, rotation: random() * Math.PI * 2, color: new THREE.Color().setHSL(0.29 + hue * 0.055, 0.3 + hue * 0.15, 0.27 + hue * 0.09) });
      chunk.obstacles.push({ x, z, radius: 0.48 * scale });
    }

    for (let i = 0; i < 10; i += 1) {
      const x = originX + random() * CHUNK_SIZE;
      const z = originZ + random() * CHUNK_SIZE;
      const y = heightAt(x, z);
      if (y < WATER_LEVEL + 0.25 || roadDistance(x, z) < 3 || isNearLandmark(x, z, 1) || random() < 0.35) continue;
      const scale = 0.45 + random() * 1.15;
      rocks.push({ x, y, z, scale, rotation: random() * Math.PI * 2, color: new THREE.Color().setHSL(0.12, 0.035, 0.38 + random() * 0.15) });
      if (scale > 0.8) chunk.obstacles.push({ x, z, radius: scale * 0.65 });
    }

    for (let i = 0; i < 75; i += 1) {
      const x = originX + random() * CHUNK_SIZE;
      const z = originZ + random() * CHUNK_SIZE;
      const y = heightAt(x, z);
      const biome = biomeAt(x, z);
      if (y < WATER_LEVEL + 0.5 || biome === 'highlands' || roadDistance(x, z) < 2.8 || isNearLandmark(x, z, 0) || random() < 0.25) continue;
      grass.push({ x, y, z, scale: 0.55 + random() * 0.85, rotation: random() * Math.PI * 2, color: new THREE.Color().setHSL(0.25 + random() * 0.07, 0.38, 0.34 + random() * 0.12) });
    }

    this.addInstances(chunk.group, this.treeTrunkGeometry, this.trunkMaterial, trees, 'trunk');
    this.addInstances(chunk.group, this.treeCrownGeometry, this.crownMaterial, trees, 'crown');
    this.addInstances(chunk.group, this.rockGeometry, this.rockMaterial, rocks, 'rock');
    this.addInstances(chunk.group, this.grassGeometry, this.grassMaterial, grass, 'grass');

    for (let i = 0; i < 5; i += 1) {
      const x = originX + 4 + random() * (CHUNK_SIZE - 8);
      const z = originZ + 4 + random() * (CHUNK_SIZE - 8);
      const y = heightAt(x, z);
      if (y < WATER_LEVEL + 0.6 || roadDistance(x, z) < 2.5 || isNearLandmark(x, z, -3) || random() < 0.42) continue;
      const roll = random();
      const type = roll < 0.52 ? 'herb' : roll < 0.82 ? 'wood' : 'crystal';
      const id = `${cx},${cz},${i}`;
      const rotation = random() * Math.PI * 2;
      if (this.state.harvested.includes(id)) continue;
      const object = createResource(type);
      object.position.set(x, y, z);
      object.rotation.y = rotation;
      chunk.group.add(object);
      chunk.resources.push({ id, type, x, y, z, group: object, chunkKey: chunk.key });
    }
  }

  addInstances(group, geometry, surface, items, kind) {
    if (!items.length) return;
    const instances = new THREE.InstancedMesh(geometry, surface, items.length);
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      let y = item.y;
      if (kind === 'trunk') y += 1.05 * item.scale;
      if (kind === 'crown') y += 3.15 * item.scale;
      if (kind === 'rock') y += 0.35 * item.scale;
      if (kind === 'grass') y += 0.32 * item.scale;
      this.temp.position.set(item.x, y, item.z);
      this.temp.rotation.set(kind === 'rock' ? item.rotation * 0.2 : 0, item.rotation, kind === 'rock' ? item.rotation * 0.12 : 0);
      this.temp.scale.setScalar(item.scale);
      this.temp.updateMatrix();
      instances.setMatrixAt(i, this.temp.matrix);
      if (item.color) instances.setColorAt(i, item.color);
    }
    instances.instanceMatrix.needsUpdate = true;
    if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
    instances.castShadow = kind === 'trunk' || kind === 'crown' || kind === 'rock';
    instances.receiveShadow = kind === 'rock';
    group.add(instances);
  }

  update(dt, elapsed, playerPosition, timeOfDay) {
    this.streamChunks(playerPosition);
    const budget = this.chunks.size === 0 ? 49 : 2;
    for (let i = 0; i < budget && this.chunkQueue.length; i += 1) {
      const [x, z] = this.chunkQueue.shift();
      if (!this.chunks.has(`${x},${z}`)) this.createChunk(x, z);
    }
    this.landmarkSystem.update(elapsed, playerPosition);
    this.water.position.x = playerPosition.x;
    this.water.position.z = playerPosition.z;
    this.water.position.y = WATER_LEVEL + Math.sin(elapsed * 0.65) * 0.045;

    const angle = (timeOfDay - 0.25) * Math.PI * 2;
    const sunHeight = Math.sin(angle);
    const daylight = clamp(sunHeight * 1.5 + 0.25, 0.04, 1);
    const night = 1 - smoothstep(-0.12, 0.22, sunHeight);
    const sunset = 1 - smoothstep(0.05, 0.48, Math.abs(sunHeight));
    const sky = new THREE.Color(0x091522).lerp(new THREE.Color(0x9db9b1), daylight);
    sky.lerp(new THREE.Color(0xd58e68), sunset * daylight * 0.38);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    this.hemisphere.intensity = 0.22 + daylight * 0.9;
    this.hemisphere.color.set(daylight > 0.3 ? 0xc9e0d5 : 0x627a9b);
    this.sun.intensity = daylight * 2.15;
    this.sun.color.set(0xffe4b5).lerp(new THREE.Color(0xff9a68), sunset * 0.65);
    const sunDirection = new THREE.Vector3(Math.cos(angle) * 0.75, sunHeight, 0.38).normalize();
    this.sun.position.copy(playerPosition).addScaledVector(sunDirection, 170);
    this.sun.target.position.copy(playerPosition);
    this.sunDisc.position.copy(playerPosition).addScaledVector(sunDirection, 310);
    this.moonDisc.position.copy(playerPosition).addScaledVector(sunDirection, -310);
    this.sunDisc.visible = sunHeight > -0.15;
    this.moonDisc.visible = sunHeight < 0.25;
    this.stars.material.opacity = night * 0.9;
    this.stars.position.set(playerPosition.x, 0, playerPosition.z);
    this.water.material.color.set(0x3c7f89).multiplyScalar(0.35 + daylight * 0.65);
  }

  resolveCollisions(position, radius = 0.45) {
    const resolve = (obstacle) => {
      const dx = position.x - obstacle.x;
      const dz = position.z - obstacle.z;
      const distance = Math.hypot(dx, dz);
      const minimum = radius + obstacle.radius;
      if (distance < minimum && distance > 0.0001) {
        position.x = obstacle.x + (dx / distance) * minimum;
        position.z = obstacle.z + (dz / distance) * minimum;
      }
    };
    for (const obstacle of this.staticObstacles) resolve(obstacle);
    const cx = Math.floor(position.x / CHUNK_SIZE);
    const cz = Math.floor(position.z / CHUNK_SIZE);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        const chunk = this.chunks.get(`${cx + dx},${cz + dz}`);
        if (chunk) for (const obstacle of chunk.obstacles) resolve(obstacle);
      }
    }
  }

  getNearestResource(position, maxDistance = 3.2) {
    let nearest = null;
    let best = maxDistance;
    for (const chunk of this.chunks.values()) {
      for (const resource of chunk.resources) {
        const distance = Math.hypot(position.x - resource.x, position.z - resource.z);
        if (distance < best) {
          best = distance;
          nearest = resource;
        }
      }
    }
    return nearest;
  }

  harvestResource(resource) {
    const chunk = this.chunks.get(resource.chunkKey);
    if (!chunk) return null;
    chunk.group.remove(resource.group);
    this.disposeGroup(resource.group);
    chunk.resources = chunk.resources.filter((item) => item.id !== resource.id);
    if (!this.state.harvested.includes(resource.id)) this.state.harvested.push(resource.id);
    return resource.type;
  }

  getNearestWaystone(position, maxDistance = 5) {
    return this.landmarkSystem.getNearestWaystone(position, maxDistance);
  }

  activateWaystone(id) {
    return this.landmarkSystem.activateWaystone(id);
  }

  getLocation(position) {
    let nearest = null;
    let best = Infinity;
    for (const landmark of LANDMARKS) {
      const distance = Math.hypot(position.x - landmark.x, position.z - landmark.z);
      if (distance < landmark.radius * 1.6 && distance < best) {
        nearest = landmark;
        best = distance;
      }
    }
    if (nearest) return nearest.name;
    const biome = biomeAt(position.x, position.z);
    return { shore: 'The Shimmering Coast', meadow: 'Wilderfall Plains', forest: 'The Deepwood', highlands: 'The High Reaches' }[biome];
  }
}
