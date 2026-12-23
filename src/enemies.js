import * as THREE from 'three';
import { LANDMARKS, WATER_LEVEL } from './config.js';
import { clamp, heightAt } from './math.js';
import { createWarden, createWolf } from './models.js';

const VILLAGE = LANDMARKS.find((landmark) => landmark.type === 'village') || { x: 0, z: 0, radius: 34 };
const CROWN = LANDMARKS.find((landmark) => landmark.id === 'shattered-crown')
  || { x: -35, z: -235 };
const WOLF_CAP_DAY = 6;
const WOLF_CAP_NIGHT = 9;
const ATTACK_RANGE = 3.5;
const ATTACK_ARC_DOT = 0.3;

function finite(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function terrainHeight(world, x, z) {
  const height = world && typeof world.heightAt === 'function'
    ? world.heightAt(x, z)
    : heightAt(x, z);
  return Number.isFinite(height) ? height : heightAt(x, z);
}

function resolveCollisions(world, position, radius) {
  if (!world || typeof world.resolveCollisions !== 'function') return;
  const resolved = world.resolveCollisions(position, radius);
  if (!resolved || resolved === position) return;
  if (Number.isFinite(resolved.x) && Number.isFinite(resolved.z)) {
    position.set(
      resolved.x,
      Number.isFinite(resolved.y) ? resolved.y : position.y,
      resolved.z,
    );
  }
}

function shortestAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function horizontalDistance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function playSound(audio, name) {
  if (audio && typeof audio.play === 'function') audio.play(name);
}

function disposeHierarchy(root) {
  const geometries = new Set();
  const materials = new Set();
  root.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) {
      for (const surface of Array.isArray(object.material) ? object.material : [object.material]) materials.add(surface);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const surface of materials) surface.dispose();
}

export class EnemyManager {
  constructor(scene, world, state, audio, events = {}) {
    this.scene = scene;
    this.world = world;
    this.state = state;
    this.audio = audio;
    this.events = events;
    this.enemies = [];

    this._spawnTimer = 0;
    this._boss = null;
    this._bossSpawned = false;
  }

  get _isNight() {
    const time = finite(this.state.timeOfDay, 0.32);
    return time < 0.21 || time > 0.79;
  }

  _inVillage(position, padding = 0) {
    return Math.hypot(position.x - VILLAGE.x, position.z - VILLAGE.z)
      < finite(VILLAGE.radius, 34) + padding;
  }

  _bossData() {
    if (!this._boss || !this._boss.alive) return null;
    return {
      name: 'Hollow Warden',
      health: this._boss.health,
      maxHealth: this._boss.maxHealth,
    };
  }

  _emitBossUpdate() {
    if (typeof this.events.onBossUpdate === 'function') {
      this.events.onBossUpdate(this._bossData());
    }
  }

  update(dt, player, camera, active = true) {
    const delta = clamp(finite(dt, 0), 0, 0.1);
    if (!active || !player || !player.position) {
      for (const enemy of this.enemies) this._updateHealthBar(enemy, camera);
      return;
    }

    this._maybeSpawnBoss(player);
    this._spawnTimer -= delta;
    if (this._spawnTimer <= 0) {
      const wolves = this.enemies.filter((enemy) => enemy.type === 'wolf' && enemy.alive).length;
      const cap = this._isNight ? WOLF_CAP_NIGHT : WOLF_CAP_DAY;
      if (wolves < cap) this._spawnWolf(player);
      this._spawnTimer = this._isNight
        ? 1.3 + Math.random() * 1.4
        : 2.8 + Math.random() * 2.2;
    }

    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i];
      if (!enemy.alive) {
        this._updateDeath(enemy, delta);
        this._updateFlash(enemy, delta);
        if (enemy.deathTimer >= 0.8) {
          this._removeFromScene(enemy);
          this.enemies.splice(i, 1);
        }
        continue;
      }

      if (enemy.type === 'wolf' && horizontalDistance(enemy.position, player.position) > 140) {
        this._removeFromScene(enemy);
        this.enemies.splice(i, 1);
        continue;
      }

      enemy.attackCooldown = Math.max(0, finite(enemy.attackCooldown, 0) - delta);
      enemy.attackTimer = Math.max(0, finite(enemy.attackTimer, 0) - delta);
      enemy.moving = false;

      if (enemy.knockback && enemy.knockback.lengthSq() > 0.002) {
        this._displaceEnemy(enemy, enemy.knockback.x * delta, enemy.knockback.z * delta);
        enemy.knockback.multiplyScalar(Math.exp(-7 * delta));
      }

      if (enemy.type === 'boss') this._updateBoss(enemy, player, delta);
      else this._updateWolf(enemy, player, delta);

      enemy.position.y = terrainHeight(this.world, enemy.position.x, enemy.position.z);
      this._updateFacing(enemy, delta);
      this._animateEnemy(enemy, delta);
      this._updateFlash(enemy, delta);
      this._updateHealthBar(enemy, camera);
    }

    if (this._boss && this._boss.alive) this._emitBossUpdate();
  }

  _spawnWolf(player) {
    if (this._inVillage(player.position, 6)) return false;

    for (let attempt = 0; attempt < 14; attempt += 1) {
      const angle = Math.random() * Math.PI * 2;
      const distance = 28 + Math.random() * 25;
      const x = player.position.x + Math.sin(angle) * distance;
      const z = player.position.z + Math.cos(angle) * distance;
      const ground = terrainHeight(this.world, x, z);
      if (ground < WATER_LEVEL + 0.3 || this._inVillage({ x, z }, 12)) continue;

      const crowded = this.enemies.some((enemy) => enemy.alive
        && Math.hypot(enemy.position.x - x, enemy.position.z - z) < 3);
      if (crowded) continue;

      this._createEnemy('wolf', x, z);
      return true;
    }
    return false;
  }

  _maybeSpawnBoss(player) {
    const quests = this.state.quests;
    if (this._bossSpawned || !quests || quests.mainStage < 2 || quests.bossDefeated) return;
    if (Math.hypot(player.position.x - CROWN.x, player.position.z - CROWN.z) > 110) return;

    this._bossSpawned = true;
    this._boss = this._createEnemy('boss', CROWN.x, CROWN.z);
    playSound(this.audio, 'bossAwaken');
    this._emitBossUpdate();
  }

  _createEnemy(type, x, z) {
    const model = type === 'boss' ? createWarden() : createWolf();
    const group = model.group;
    const ground = terrainHeight(this.world, x, z);
    group.position.set(x, ground, z);
    this.scene.add(group);

    const maxHealth = type === 'boss' ? 320 : 58;
    const enemy = {
      type,
      name: type === 'boss' ? 'Hollow Warden' : 'Gloomwolf',
      group,
      parts: model.parts,
      position: group.position,
      home: group.position.clone(),
      yaw: type === 'wolf' ? Math.random() * Math.PI * 2 : 0,
      targetYaw: 0,
      health: maxHealth,
      maxHealth,
      alive: true,
      state: 'wander',
      radius: type === 'boss' ? 1.05 : 0.62,
      attackCooldown: 0.35 + Math.random() * 0.5,
      attackTimer: 0,
      attackCount: 0,
      aggroTimer: 0,
      wanderTarget: group.position.clone(),
      wanderTimer: 0,
      knockback: new THREE.Vector3(),
      flash: 0,
      flashMaterials: this._collectFlashMaterials(group),
      deathTimer: 0,
      deathDirection: Math.random() < 0.5 ? -1 : 1,
      baseScale: group.scale.x,
      phase: Math.random() * Math.PI * 2,
      moving: false,
    };
    enemy.targetYaw = enemy.yaw;
    group.rotation.y = enemy.yaw;
    enemy.bar = this._createHealthBar(type);
    enemy.healthBar = enemy.bar.group;
    this.enemies.push(enemy);
    return enemy;
  }

  _createHealthBar(type) {
    const width = type === 'boss' ? 3.4 : 1.45;
    const height = type === 'boss' ? 0.18 : 0.12;
    const group = new THREE.Group();
    const background = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: 0x15191a,
        transparent: true,
        opacity: 0.86,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const fill = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height * 0.68),
      new THREE.MeshBasicMaterial({
        color: type === 'boss' ? 0xe06448 : 0xa7c47a,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    fill.position.z = 0.01;
    background.renderOrder = 20;
    fill.renderOrder = 21;
    group.add(background, fill);
    group.visible = false;
    this.scene.add(group);
    return { group, fill, width, height: type === 'boss' ? 5.9 : 1.85 };
  }

  _updateHealthBar(enemy, camera) {
    if (!enemy.bar) return;
    const bar = enemy.bar;
    bar.group.visible = Boolean(enemy.alive);
    if (!enemy.alive) return;
    bar.group.position.set(
      enemy.position.x,
      enemy.position.y + bar.height,
      enemy.position.z,
    );
    if (camera && camera.quaternion) bar.group.quaternion.copy(camera.quaternion);
    const ratio = clamp(enemy.health / Math.max(1, enemy.maxHealth), 0, 1);
    bar.fill.scale.x = ratio;
    bar.fill.position.x = -bar.width * (1 - ratio) * 0.5;
  }

  _updateWolf(enemy, player, dt) {
    const distance = horizontalDistance(enemy.position, player.position);
    const playerAlive = !player.dead
      && (!player.state || !player.state.player || player.state.player.health > 0);
    const canEngage = playerAlive && !this._inVillage(player.position, 3) && distance < 46;
    const aggroRange = this._isNight ? 23 : 18;
    const engaged = enemy.state === 'aggro' || enemy.state === 'chase' || enemy.state === 'attack';

    if (!canEngage && engaged) {
      enemy.state = 'wander';
      enemy.wanderTimer = 0;
    }

    if (enemy.state === 'wander' && canEngage
      && (distance < aggroRange || (enemy.health < enemy.maxHealth && distance < 46))) {
      enemy.state = 'aggro';
      enemy.aggroTimer = 0.32;
      playSound(this.audio, 'wolfAggro');
    }

    if (enemy.state === 'aggro' && canEngage) {
      this._facePosition(enemy, player.position);
      enemy.aggroTimer -= dt;
      if (enemy.aggroTimer <= 0) enemy.state = 'chase';
      return;
    }

    if ((enemy.state === 'chase' || enemy.state === 'attack') && canEngage) {
      this._facePosition(enemy, player.position);
      if (distance > 1.72) {
        enemy.state = 'chase';
        const dx = (player.position.x - enemy.position.x) / Math.max(distance, 0.001);
        const dz = (player.position.z - enemy.position.z) / Math.max(distance, 0.001);
        this._moveEnemy(enemy, dx, dz, this._isNight ? 4.8 : 4.35, dt);
      } else {
        enemy.state = 'attack';
        if (enemy.attackCooldown <= 0 && typeof player.takeDamage === 'function') {
          enemy.attackCooldown = this._isNight ? 0.95 : 1.15;
          enemy.attackTimer = 0.36;
          player.takeDamage(this._isNight ? 10 : 8);
          playSound(this.audio, 'wolfAttack');
        }
      }
      return;
    }

    enemy.state = 'wander';
    if (this._inVillage(enemy.position, 1)) {
      const dx = enemy.position.x - VILLAGE.x;
      const dz = enemy.position.z - VILLAGE.z;
      const length = Math.max(0.001, Math.hypot(dx, dz));
      this._moveEnemy(enemy, dx / length, dz / length, 2.2, dt);
      return;
    }

    enemy.wanderTimer -= dt;
    const targetDistance = horizontalDistance(enemy.position, enemy.wanderTarget);
    if (enemy.wanderTimer <= 0 || targetDistance < 0.8) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 3 + Math.random() * 9;
      enemy.wanderTarget.set(
        enemy.home.x + Math.sin(angle) * radius,
        enemy.home.y,
        enemy.home.z + Math.cos(angle) * radius,
      );
      enemy.wanderTimer = 2.5 + Math.random() * 3.5;
    }

    const dx = enemy.wanderTarget.x - enemy.position.x;
    const dz = enemy.wanderTarget.z - enemy.position.z;
    const length = Math.max(0.001, Math.hypot(dx, dz));
    if (!this._moveEnemy(enemy, dx / length, dz / length, 1.25, dt)) {
      enemy.wanderTimer = 0;
    }
  }

  _updateBoss(enemy, player, dt) {
    const distance = horizontalDistance(enemy.position, player.position);
    const homeDistance = horizontalDistance(enemy.position, enemy.home);
    const playerHomeDistance = horizontalDistance(player.position, enemy.home);
    const playerAlive = !player.dead
      && (!player.state || !player.state.player || player.state.player.health > 0);
    const engaged = enemy.state === 'aggro' || enemy.state === 'chase' || enemy.state === 'attack';

    if (enemy.state !== 'leash' && (homeDistance > 58 || (engaged && playerHomeDistance > 82))) {
      enemy.state = 'leash';
    }

    if (enemy.state === 'leash') {
      if (homeDistance > 2) {
        const dx = (enemy.home.x - enemy.position.x) / Math.max(homeDistance, 0.001);
        const dz = (enemy.home.z - enemy.position.z) / Math.max(homeDistance, 0.001);
        this._moveEnemy(enemy, dx, dz, 4.1, dt);
      } else {
        enemy.health = enemy.maxHealth;
        enemy.state = 'wander';
        enemy.attackCooldown = 0.8;
      }
      return;
    }

    const canEngage = playerAlive && distance < 44 && playerHomeDistance < 82;
    if (enemy.state === 'wander' && canEngage) {
      enemy.state = 'aggro';
      enemy.aggroTimer = 0.48;
      playSound(this.audio, 'bossAggro');
    }

    if (enemy.state === 'aggro') {
      if (!canEngage) {
        enemy.state = 'wander';
        return;
      }
      this._facePosition(enemy, player.position);
      enemy.aggroTimer -= dt;
      if (enemy.aggroTimer <= 0) enemy.state = 'chase';
      return;
    }

    if ((enemy.state === 'chase' || enemy.state === 'attack') && canEngage) {
      this._facePosition(enemy, player.position);
      if (distance > 3.05) {
        enemy.state = 'chase';
        const dx = (player.position.x - enemy.position.x) / Math.max(distance, 0.001);
        const dz = (player.position.z - enemy.position.z) / Math.max(distance, 0.001);
        this._moveEnemy(enemy, dx, dz, 3.55, dt);
      } else {
        enemy.state = 'attack';
        if (enemy.attackCooldown <= 0 && typeof player.takeDamage === 'function') {
          enemy.attackCount += 1;
          const heavy = enemy.attackCount % 3 === 0;
          enemy.attackCooldown = heavy ? 1.65 : 1.3;
          enemy.attackTimer = heavy ? 0.62 : 0.44;
          player.takeDamage(heavy ? 26 : 20);
          playSound(this.audio, heavy ? 'bossHeavyAttack' : 'bossAttack');
        }
      }
      return;
    }

    enemy.state = 'wander';
    if (homeDistance > 3) {
      const dx = (enemy.home.x - enemy.position.x) / Math.max(homeDistance, 0.001);
      const dz = (enemy.home.z - enemy.position.z) / Math.max(homeDistance, 0.001);
      this._moveEnemy(enemy, dx, dz, 2.2, dt);
    }
  }

  _validEnemyPosition(enemy, oldX, oldZ) {
    const ground = terrainHeight(this.world, enemy.position.x, enemy.position.z);
    const oldGround = terrainHeight(this.world, oldX, oldZ);
    if (ground < WATER_LEVEL + 0.15 && ground <= oldGround + 0.015) return false;
    if (enemy.type === 'wolf') {
      const wasSafe = this._inVillage({ x: oldX, z: oldZ });
      if (!wasSafe && this._inVillage(enemy.position)) return false;
    }
    return true;
  }

  _moveEnemy(enemy, directionX, directionZ, speed, dt) {
    const length = Math.hypot(directionX, directionZ);
    if (length < 0.001 || speed <= 0 || dt <= 0) return false;
    const nx = directionX / length;
    const nz = directionZ / length;
    const turns = [0, Math.PI * 0.5, -Math.PI * 0.5];

    for (const turn of turns) {
      const cosine = Math.cos(turn);
      const sine = Math.sin(turn);
      const dx = nx * cosine - nz * sine;
      const dz = nx * sine + nz * cosine;
      const oldX = enemy.position.x;
      const oldZ = enemy.position.z;
      enemy.position.x += dx * speed * dt;
      enemy.position.z += dz * speed * dt;
      resolveCollisions(this.world, enemy.position, enemy.radius);

      if (!this._validEnemyPosition(enemy, oldX, oldZ)) {
        enemy.position.x = oldX;
        enemy.position.z = oldZ;
        continue;
      }

      enemy.position.y = terrainHeight(this.world, enemy.position.x, enemy.position.z);
      enemy.targetYaw = Math.atan2(dx, dz);
      enemy.moving = true;
      return true;
    }
    return false;
  }

  _displaceEnemy(enemy, dx, dz) {
    const oldX = enemy.position.x;
    const oldZ = enemy.position.z;
    enemy.position.x += dx;
    enemy.position.z += dz;
    resolveCollisions(this.world, enemy.position, enemy.radius);
    if (!this._validEnemyPosition(enemy, oldX, oldZ)) {
      enemy.position.x = oldX;
      enemy.position.z = oldZ;
    }
    enemy.position.y = terrainHeight(this.world, enemy.position.x, enemy.position.z);
  }

  _facePosition(enemy, position) {
    const dx = position.x - enemy.position.x;
    const dz = position.z - enemy.position.z;
    if (Math.hypot(dx, dz) > 0.001) enemy.targetYaw = Math.atan2(dx, dz);
  }

  _updateFacing(enemy, dt) {
    enemy.yaw += shortestAngle(enemy.yaw, enemy.targetYaw) * Math.min(1, dt * 9);
    enemy.yaw = Math.atan2(Math.sin(enemy.yaw), Math.cos(enemy.yaw));
    enemy.group.rotation.y = enemy.yaw;
  }

  _animateEnemy(enemy, dt) {
    enemy.phase += dt * (enemy.moving ? (enemy.type === 'boss' ? 6 : 10) : 2.2);
    const swing = Math.sin(enemy.phase) * (enemy.moving ? 1 : 0.06);
    const parts = enemy.parts;

    if (enemy.type === 'wolf') {
      for (let i = 0; i < parts.legs.length; i += 1) {
        const diagonal = i === 0 || i === 3 ? 0 : Math.PI;
        parts.legs[i].rotation.x = Math.sin(enemy.phase + diagonal) * (enemy.moving ? 0.58 : 0.025);
      }
      parts.tail.rotation.x = -1.1 + Math.sin(enemy.phase * 0.7) * 0.12;
      parts.tail.rotation.z = Math.sin(enemy.phase * 0.85) * 0.24;
      parts.body.position.y = 0.85 + (enemy.moving ? Math.abs(swing) * 0.035 : 0);
      parts.head.rotation.x = enemy.attackTimer > 0
        ? -Math.sin((1 - enemy.attackTimer / 0.36) * Math.PI) * 0.32
        : 0;
      return;
    }

    parts.legL.rotation.x = swing * 0.42;
    parts.legR.rotation.x = -swing * 0.42;
    parts.armL.rotation.x = -swing * 0.3;
    parts.armR.rotation.x = swing * 0.25;
    parts.armR.rotation.z = 0;
    if (enemy.attackTimer > 0) {
      const attackSwing = Math.sin(clamp(enemy.attackTimer / 0.62, 0, 1) * Math.PI);
      parts.armR.rotation.x = -1.55 * attackSwing;
      parts.armR.rotation.z = -0.45 * attackSwing;
    }
    parts.cloak.rotation.x = -0.08 - (enemy.moving ? 0.12 : 0)
      + Math.sin(enemy.phase * 0.8) * 0.035;
    parts.core.rotation.y += dt * 2.4;
    const pulse = 1 + Math.sin(enemy.phase * 1.7) * 0.09;
    parts.core.scale.setScalar(pulse);
  }

  _collectFlashMaterials(group) {
    const materials = [];
    const seen = new Set();
    group.traverse((object) => {
      if (!object.isMesh || !object.material) return;
      const list = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of list) {
        if (!material.emissive || seen.has(material)) continue;
        seen.add(material);
        materials.push({
          material,
          emissive: material.emissive.clone(),
          intensity: material.emissiveIntensity,
        });
      }
    });
    return materials;
  }

  _flashEnemy(enemy) {
    if (!enemy.flashMaterials) enemy.flashMaterials = this._collectFlashMaterials(enemy.group);
    enemy.flash = 0.13;
    for (const entry of enemy.flashMaterials) {
      entry.material.emissive.setHex(0xffffff);
      entry.material.emissiveIntensity = 0.85;
    }
  }

  _restoreFlash(enemy) {
    if (!enemy.flashMaterials) return;
    for (const entry of enemy.flashMaterials) {
      entry.material.emissive.copy(entry.emissive);
      entry.material.emissiveIntensity = entry.intensity;
    }
  }

  _updateFlash(enemy, dt) {
    if (!enemy.flash || enemy.flash <= 0) return;
    enemy.flash = Math.max(0, enemy.flash - dt);
    if (enemy.flash <= 0) this._restoreFlash(enemy);
  }

  performAttack(player, damage) {
    if (!player || !player.position) return 0;
    const yaw = finite(player.yaw, player.group ? player.group.rotation.y : 0);
    const forwardX = Math.sin(yaw);
    const forwardZ = Math.cos(yaw);
    let hits = 0;

    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.health <= 0) continue;
      const position = enemy.position || (enemy.group && enemy.group.position);
      if (!position) continue;
      const dx = position.x - player.position.x;
      const dz = position.z - player.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > ATTACK_RANGE) continue;
      if (distance > 0.001) {
        const facing = (dx * forwardX + dz * forwardZ) / distance;
        if (facing < ATTACK_ARC_DOT) continue;
      }

      hits += 1;
      enemy.health = Math.max(0, enemy.health - Math.max(0, finite(damage, 0)));
      enemy.flash = 0;
      this._flashEnemy(enemy);

      if (!enemy.knockback) enemy.knockback = new THREE.Vector3();
      if (distance > 0.001) {
        const force = enemy.type === 'boss' ? 2.1 : 5.2;
        enemy.knockback.set((dx / distance) * force, 0, (dz / distance) * force);
      }

      if (enemy.health <= 0) {
        this._killEnemy(enemy);
      } else if (enemy.type === 'wolf') {
        enemy.state = 'chase';
      } else if (enemy.state === 'wander') {
        enemy.state = 'aggro';
        enemy.aggroTimer = 0.25;
      }
    }

    if (hits > 0) playSound(this.audio, 'hit');
    if (this._boss && hits > 0) this._emitBossUpdate();
    return hits;
  }

  _killEnemy(enemy) {
    if (!enemy.alive) return;
    enemy.alive = false;
    enemy.health = 0;
    enemy.state = 'dead';
    enemy.deathTimer = 0;
    enemy.moving = false;
    if (enemy.bar) enemy.bar.group.visible = false;
    this._restoreFlash(enemy);
    playSound(this.audio, enemy.type === 'boss' ? 'bossDeath' : 'wolfDeath');

    if (typeof this.events.onKill === 'function') {
      const position = enemy.position && typeof enemy.position.clone === 'function'
        ? enemy.position.clone()
        : new THREE.Vector3(enemy.position.x, enemy.position.y, enemy.position.z);
      this.events.onKill(enemy.type, position);
    }

    if (enemy.type === 'boss') {
      if (this._boss === enemy) this._boss = null;
      if (typeof this.events.onBossUpdate === 'function') this.events.onBossUpdate(null);
    }
  }

  _updateDeath(enemy, dt) {
    enemy.deathTimer = finite(enemy.deathTimer, 0) + dt;
    if (enemy.knockback && enemy.knockback.lengthSq() > 0.002) {
      this._displaceEnemy(enemy, enemy.knockback.x * dt, enemy.knockback.z * dt);
      enemy.knockback.multiplyScalar(Math.exp(-6 * dt));
    }
    const progress = clamp(enemy.deathTimer / 0.8, 0, 1);
    enemy.group.rotation.z = enemy.deathDirection * progress * 1.35;
    const baseScale = finite(enemy.baseScale, 1);
    enemy.group.scale.setScalar(baseScale * (1 - progress * 0.3));
  }

  _removeFromScene(enemy) {
    this.scene.remove(enemy.group);
    disposeHierarchy(enemy.group);
    if (enemy.bar) {
      this.scene.remove(enemy.bar.group);
      disposeHierarchy(enemy.bar.group);
    } else if (enemy.healthBar) {
      this.scene.remove(enemy.healthBar);
      disposeHierarchy(enemy.healthBar);
    }
  }

  clear() {
    for (const enemy of this.enemies) this._removeFromScene(enemy);
    this.enemies.length = 0;
    this._boss = null;
    this._bossSpawned = false;
    this._spawnTimer = 0;
    if (typeof this.events.onBossUpdate === 'function') this.events.onBossUpdate(null);
  }
}
