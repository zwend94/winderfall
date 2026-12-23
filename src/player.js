import * as THREE from 'three';
import { LANDMARKS, WATER_LEVEL } from './config.js';
import { clamp, heightAt } from './math.js';
import { createHumanoid } from './models.js';

const VILLAGE = LANDMARKS.find((landmark) => landmark.type === 'village') || { x: 0, z: 0 };
const WALK_SPEED = 5.2;
const SPRINT_SPEED = 8.2;
const SWIM_SPEED = 3.4;
const ATTACK_COST = 16;
const ATTACK_COOLDOWN = 0.48;
const ATTACK_ANIMATION_TIME = 0.38;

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

function playSound(audio, name) {
  if (audio && typeof audio.play === 'function') audio.play(name);
}

export class Player {
  constructor(scene, world, state, audio, events = {}) {
    this.scene = scene;
    this.world = world;
    this.state = state;
    this.audio = audio;
    this.events = events;

    const { group, parts } = createHumanoid({ sword: true });
    this.group = group;
    this.parts = parts;
    this.position = group.position;

    this.yaw = 0;
    this.swimming = false;
    this.isMoving = false;
    this.isSprinting = false;
    this.grounded = false;
    this.attackCooldown = 0;
    this.dead = false;

    this.velocity = new THREE.Vector3();
    this.verticalVelocity = 0;
    this.invulnerability = 0;
    this._attackTimer = 0;
    this._animationTime = 0;
    this._jumpHeld = false;
    this._staminaDelay = 0;

    scene.add(this.group);
    this.syncFromState();
  }

  get _maxStamina() {
    return finite(this.state.player.maxStamina, 100);
  }

  _syncStatePosition() {
    const player = this.state.player;
    player.x = this.position.x;
    player.y = this.position.y;
    player.z = this.position.z;
  }

  update(dt, keys, cameraYaw, active = true) {
    const delta = clamp(finite(dt, 0), 0, 0.1);
    const pressed = keys instanceof Set ? keys : new Set(keys || []);
    const player = this.state.player;

    if (!active || this.dead) {
      this.isMoving = false;
      this.isSprinting = false;
      this.velocity.x = 0;
      this.velocity.z = 0;
      this._jumpHeld = pressed.has('Space');
      return;
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - delta);
    this.invulnerability = Math.max(0, this.invulnerability - delta);
    this._attackTimer = Math.max(0, this._attackTimer - delta);
    this._staminaDelay = Math.max(0, this._staminaDelay - delta);

    const forwardInput = Number(pressed.has('KeyW')) - Number(pressed.has('KeyS'));
    const sideInput = Number(pressed.has('KeyD')) - Number(pressed.has('KeyA'));
    const inputLength = Math.hypot(forwardInput, sideInput);
    const viewYaw = finite(cameraYaw, this.yaw);
    const forwardX = Math.sin(viewYaw);
    const forwardZ = Math.cos(viewYaw);
    const rightX = -Math.cos(viewYaw);
    const rightZ = Math.sin(viewYaw);

    let moveX = 0;
    let moveZ = 0;
    if (inputLength > 0) {
      const normalizer = 1 / Math.max(1, inputLength);
      moveX = (forwardX * forwardInput + rightX * sideInput) * normalizer;
      moveZ = (forwardZ * forwardInput + rightZ * sideInput) * normalizer;
    }

    this.isMoving = inputLength > 0;
    const initialGround = terrainHeight(this.world, this.position.x, this.position.z);
    this.swimming = initialGround < WATER_LEVEL - 0.35 && this.position.y <= WATER_LEVEL + 0.3;

    const sprintHeld = pressed.has('ShiftLeft') || pressed.has('ShiftRight');
    this.isSprinting = Boolean(
      sprintHeld && this.isMoving && !this.swimming && player.stamina > 0,
    );

    if (this.isSprinting) {
      player.stamina = Math.max(0, player.stamina - 21 * delta);
      this._staminaDelay = 0.7;
      if (player.stamina <= 0) this.isSprinting = false;
    } else if (this._staminaDelay <= 0) {
      const regeneration = this.swimming ? 10 : 17;
      player.stamina = Math.min(this._maxStamina, player.stamina + regeneration * delta);
    }

    const speed = this.swimming ? SWIM_SPEED : (this.isSprinting ? SPRINT_SPEED : WALK_SPEED);
    const responsiveness = this.grounded || this.swimming ? 15 : 5;
    const blend = Math.min(1, responsiveness * delta);
    this.velocity.x += (moveX * speed - this.velocity.x) * blend;
    this.velocity.z += (moveZ * speed - this.velocity.z) * blend;

    this.position.x += this.velocity.x * delta;
    this.position.z += this.velocity.z * delta;
    resolveCollisions(this.world, this.position, 0.55);

    if (this.isMoving) {
      const targetYaw = Math.atan2(moveX, moveZ);
      this.yaw += shortestAngle(this.yaw, targetYaw) * Math.min(1, delta * 13);
      this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
      this.group.rotation.y = this.yaw;
    }

    const ground = terrainHeight(this.world, this.position.x, this.position.z);
    const wasGrounded = this.grounded;
    this.swimming = ground < WATER_LEVEL - 0.35 && this.position.y <= WATER_LEVEL + 0.3;
    const jumpPressed = pressed.has('Space');
    const jumpStarted = jumpPressed && !this._jumpHeld;
    let jumped = false;

    if (this.swimming) {
      this.grounded = false;
      this.verticalVelocity = 0;
      const surfaceHeight = Math.max(ground, WATER_LEVEL - 0.9);
      this.position.y += (surfaceHeight - this.position.y) * Math.min(1, delta * 7);
      if (jumpPressed) {
        this.position.y = Math.min(WATER_LEVEL - 0.55, this.position.y + 1.8 * delta);
      }
    } else {
      if (jumpStarted && wasGrounded) {
        this.verticalVelocity = 7.4;
        this.grounded = false;
        jumped = true;
        playSound(this.audio, 'jump');
      }

      this.verticalVelocity -= 19 * delta;
      this.position.y += this.verticalVelocity * delta;

      const canFollowSlope = wasGrounded && !jumped && this.verticalVelocity <= 0
        && this.position.y <= ground + 0.6;
      if (this.position.y <= ground || canFollowSlope) {
        this.position.y = ground;
        this.verticalVelocity = 0;
        this.grounded = true;
      } else {
        this.grounded = false;
      }
    }

    this._jumpHeld = jumpPressed;
    player.stamina = clamp(finite(player.stamina, this._maxStamina), 0, this._maxStamina);
    this._syncStatePosition();
    this._animate(delta);
  }

  _animate(dt) {
    this._animationTime += dt;
    const parts = this.parts;
    const pace = this.isSprinting ? 13 : (this.swimming ? 7 : 9);
    const phase = this._animationTime * pace;
    const movementAmount = this.isMoving ? 1 : 0;
    const swing = Math.sin(phase) * movementAmount;
    const limbAmount = this.swimming ? 0.75 : (this.isSprinting ? 0.85 : 0.58);

    parts.legL.rotation.x = swing * limbAmount;
    parts.legR.rotation.x = -swing * limbAmount;
    parts.armL.rotation.x = -swing * limbAmount * 0.72;
    parts.armR.rotation.x = swing * limbAmount * 0.55;
    parts.armL.rotation.z = this.swimming ? -0.35 + Math.sin(phase * 0.5) * 0.25 : 0;
    parts.armR.rotation.z = 0;

    if (this._attackTimer > 0) {
      const progress = 1 - this._attackTimer / ATTACK_ANIMATION_TIME;
      const attackSwing = Math.sin(clamp(progress, 0, 1) * Math.PI);
      parts.armR.rotation.x = -1.65 * attackSwing + 0.2 * (1 - progress);
      parts.armR.rotation.z = -0.65 * attackSwing;
      if (parts.sword) parts.sword.rotation.z = -0.35 * attackSwing;
    } else if (parts.sword) {
      parts.sword.rotation.z = 0;
    }

    const idleBreath = Math.sin(this._animationTime * 2.1);
    parts.body.position.y = 1.35 + (this.isMoving ? Math.abs(Math.sin(phase)) * 0.045 : idleBreath * 0.012);
    parts.body.rotation.x = this.swimming ? -0.42 : 0;
    parts.head.rotation.y = this.isMoving ? 0 : Math.sin(this._animationTime * 0.65) * 0.035;
    parts.cloak.rotation.x = -0.04 - movementAmount * (this.isSprinting ? 0.22 : 0.1)
      + Math.sin(this._animationTime * (this.isMoving ? 8 : 2.4)) * (this.isMoving ? 0.045 : 0.018);
  }

  attack(enemyManager) {
    const player = this.state.player;
    if (this.dead || this.attackCooldown > 0 || player.stamina < ATTACK_COST) return 0;

    player.stamina = Math.max(0, player.stamina - ATTACK_COST);
    this.attackCooldown = ATTACK_COOLDOWN;
    this._attackTimer = ATTACK_ANIMATION_TIME;
    this._staminaDelay = 0.75;
    playSound(this.audio, 'attack');

    if (!enemyManager || typeof enemyManager.performAttack !== 'function') return 0;
    const level = Math.max(1, finite(player.level, 1));
    const hits = enemyManager.performAttack(this, 22 + (level - 1) * 3);
    return Number.isFinite(hits) ? hits : 0;
  }

  takeDamage(amount) {
    const player = this.state.player;
    const damage = Math.max(0, finite(amount, 0));
    if (this.dead || this.invulnerability > 0 || damage <= 0) return false;

    player.health = clamp(player.health - damage, 0, player.maxHealth);
    this.invulnerability = 0.65;
    playSound(this.audio, 'hurt');
    if (typeof this.events.onDamage === 'function') this.events.onDamage(damage, player.health);

    if (player.health <= 0) {
      this.dead = true;
      this.isMoving = false;
      this.isSprinting = false;
      this.velocity.set(0, 0, 0);
      this.verticalVelocity = 0;
      if (typeof this.events.onDeath === 'function') this.events.onDeath();
    }
    return true;
  }

  heal(amount) {
    const player = this.state.player;
    if (this.dead) return 0;
    const previous = player.health;
    player.health = clamp(previous + Math.max(0, finite(amount, 0)), 0, player.maxHealth);
    return player.health - previous;
  }

  usePotion() {
    const player = this.state.player;
    if (this.dead || player.potions <= 0 || player.health >= player.maxHealth) return false;
    player.potions -= 1;
    this.heal(55);
    return true;
  }

  respawn() {
    const player = this.state.player;
    player.health = player.maxHealth;
    player.stamina = this._maxStamina;
    player.x = VILLAGE.x;
    player.z = VILLAGE.z + 12;
    player.y = terrainHeight(this.world, player.x, player.z);

    this.position.set(player.x, player.y, player.z);
    this.yaw = 0;
    this.group.rotation.set(0, 0, 0);
    this.group.visible = true;
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.grounded = true;
    this.swimming = false;
    this.isMoving = false;
    this.isSprinting = false;
    this.dead = false;
    this.attackCooldown = 0;
    this.invulnerability = 1;
    this._attackTimer = 0;
    this._staminaDelay = 0;
    this._syncStatePosition();
  }

  syncFromState() {
    const player = this.state.player;
    player.maxHealth = Math.max(1, finite(player.maxHealth, 100));
    player.health = clamp(finite(player.health, player.maxHealth), 0, player.maxHealth);
    player.stamina = clamp(finite(player.stamina, this._maxStamina), 0, this._maxStamina);

    const x = finite(player.x, VILLAGE.x);
    const z = finite(player.z, VILLAGE.z + 12);
    const ground = terrainHeight(this.world, x, z);
    const y = Math.max(ground, finite(player.y, ground));
    this.position.set(x, y, z);
    this.grounded = y <= ground + 0.001;
    this.swimming = ground < WATER_LEVEL - 0.35 && y <= WATER_LEVEL + 0.3;
    this.dead = player.health <= 0;
    this.isMoving = false;
    this.isSprinting = false;
    this.velocity.set(0, 0, 0);
    this.verticalVelocity = 0;
    this.attackCooldown = 0;
    this.invulnerability = 0;
    this._attackTimer = 0;
    this._staminaDelay = 0;
    this._jumpHeld = false;
    this.group.rotation.y = this.yaw;
    this._syncStatePosition();
  }
}
