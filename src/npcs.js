import * as THREE from 'three';
import { NPCS } from './config.js';
import { heightAt } from './math.js';
import { createHumanoid, createMarkerSprite, createTextSprite } from './models.js';

export class NPCManager {
  constructor(scene, state) {
    this.scene = scene;
    this.state = state;
    this.npcs = NPCS.map((definition) => {
      const { group, parts } = createHumanoid({ bodyColor: definition.color, cloakColor: 0x3b3435, scale: 0.96 });
      group.position.set(definition.x, heightAt(definition.x, definition.z), definition.z);
      const name = createTextSprite(definition.name, { size: 32 });
      name.position.y = 3.15;
      name.scale.set(3.4, 0.85, 1);
      group.add(name);
      const available = createMarkerSprite('!', '#f2c66d');
      const ready = createMarkerSprite('?', '#7de0c2');
      available.position.y = 3.9;
      ready.position.y = 3.9;
      group.add(available, ready);
      scene.add(group);
      return { ...definition, group, parts, nameSprite: name, available, ready };
    });
  }

  markerFor(id) {
    const quests = this.state.quests;
    if (id === 'mira') {
      if (quests.mainStage === 0) return 'available';
      if (quests.mainStage === 3) return 'ready';
    }
    if (id === 'orin') {
      if (quests.wolfQuest === 0) return 'available';
      if (quests.wolfQuest === 2) return 'ready';
    }
    if (id === 'tala') {
      if (quests.herbQuest === 0) return 'available';
      if (quests.herbQuest === 1 && this.state.player.herbs >= 5) return 'ready';
    }
    return null;
  }

  update(elapsed, playerPosition) {
    for (const npc of this.npcs) {
      const distance = Math.hypot(playerPosition.x - npc.group.position.x, playerPosition.z - npc.group.position.z);
      npc.group.visible = distance < 130;
      npc.nameSprite.visible = distance < 20;
      const marker = this.markerFor(npc.id);
      npc.available.visible = marker === 'available';
      npc.ready.visible = marker === 'ready';
      npc.available.position.y = 3.85 + Math.sin(elapsed * 2.2) * 0.12;
      npc.ready.position.y = 3.85 + Math.sin(elapsed * 2.2) * 0.12;
      if (distance < 7) {
        const targetYaw = Math.atan2(playerPosition.x - npc.group.position.x, playerPosition.z - npc.group.position.z);
        npc.group.rotation.y += Math.atan2(Math.sin(targetYaw - npc.group.rotation.y), Math.cos(targetYaw - npc.group.rotation.y)) * 0.08;
      }
      npc.parts.cloak.rotation.z = Math.sin(elapsed * 1.4 + npc.group.position.x) * 0.025;
    }
  }

  getNearest(position, maxDistance = 4) {
    let nearest = null;
    let best = maxDistance;
    for (const npc of this.npcs) {
      const distance = Math.hypot(position.x - npc.group.position.x, position.z - npc.group.position.z);
      if (distance < best) {
        best = distance;
        nearest = npc;
      }
    }
    return nearest;
  }
}
