import * as THREE from 'three';

export function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...options });
}

function mesh(geometry, surface, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

export function createHumanoid({ bodyColor = 0x416b68, cloakColor = 0x263f3d, skinColor = 0xd6a77c, scale = 1, sword = false } = {}) {
  const group = new THREE.Group();
  const bodyMat = material(bodyColor);
  const cloakMat = material(cloakColor, { side: THREE.DoubleSide });
  const skinMat = material(skinColor);
  const darkMat = material(0x252b2b);

  const body = mesh(new THREE.CapsuleGeometry(0.4, 0.65, 3, 7), bodyMat, 0, 1.35, 0);
  group.add(body);

  const head = mesh(new THREE.IcosahedronGeometry(0.34, 1), skinMat, 0, 2.22, 0);
  group.add(head);
  const hair = mesh(new THREE.SphereGeometry(0.35, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.52), darkMat, 0, 2.29, 0);
  group.add(hair);

  const cloak = mesh(new THREE.ConeGeometry(0.55, 1.45, 5, 1, true, 0, Math.PI * 1.45), cloakMat, 0, 1.25, -0.2);
  cloak.rotation.y = Math.PI * 0.77;
  group.add(cloak);

  const armL = new THREE.Group();
  const armR = new THREE.Group();
  armL.position.set(-0.5, 1.72, 0);
  armR.position.set(0.5, 1.72, 0);
  armL.add(mesh(new THREE.BoxGeometry(0.22, 0.78, 0.24), bodyMat, 0, -0.34, 0));
  armR.add(mesh(new THREE.BoxGeometry(0.22, 0.78, 0.24), bodyMat, 0, -0.34, 0));
  group.add(armL, armR);

  const legL = new THREE.Group();
  const legR = new THREE.Group();
  legL.position.set(-0.22, 0.88, 0);
  legR.position.set(0.22, 0.88, 0);
  legL.add(mesh(new THREE.BoxGeometry(0.27, 0.85, 0.3), darkMat, 0, -0.4, 0));
  legR.add(mesh(new THREE.BoxGeometry(0.27, 0.85, 0.3), darkMat, 0, -0.4, 0));
  group.add(legL, legR);

  let swordGroup = null;
  if (sword) {
    swordGroup = new THREE.Group();
    swordGroup.position.set(0, -0.72, 0.12);
    const blade = mesh(new THREE.BoxGeometry(0.09, 1.15, 0.045), material(0xd7e2df, { metalness: 0.75, roughness: 0.25 }), 0, -0.55, 0);
    const tip = mesh(new THREE.ConeGeometry(0.065, 0.2, 4), blade.material, 0, -1.22, 0);
    tip.rotation.z = Math.PI;
    const guard = mesh(new THREE.BoxGeometry(0.42, 0.07, 0.09), material(0xd0a85d, { metalness: 0.55 }), 0, 0.02, 0);
    swordGroup.add(blade, tip, guard);
    armR.add(swordGroup);
  }

  group.scale.setScalar(scale);
  return { group, parts: { body, head, cloak, armL, armR, legL, legR, sword: swordGroup } };
}

export function createWolf() {
  const group = new THREE.Group();
  const fur = material(0x35413f);
  const dark = material(0x202827);
  const eye = material(0xff795f, { emissive: 0xff3822, emissiveIntensity: 2 });
  const body = mesh(new THREE.BoxGeometry(0.72, 0.68, 1.35), fur, 0, 0.85, 0);
  body.rotation.x = -0.08;
  group.add(body);
  const head = mesh(new THREE.BoxGeometry(0.58, 0.56, 0.62), fur, 0, 1.08, 0.82);
  group.add(head);
  group.add(mesh(new THREE.BoxGeometry(0.34, 0.25, 0.42), dark, 0, 0.96, 1.25));
  for (const side of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.14, 0.38, 4), dark, side * 0.2, 1.48, 0.75);
    group.add(ear);
    group.add(mesh(new THREE.BoxGeometry(0.07, 0.07, 0.04), eye, side * 0.18, 1.15, 1.14));
  }
  const legs = [];
  for (const x of [-0.25, 0.25]) {
    for (const z of [-0.43, 0.43]) {
      const leg = new THREE.Group();
      leg.position.set(x, 0.65, z);
      leg.add(mesh(new THREE.BoxGeometry(0.17, 0.65, 0.18), dark, 0, -0.3, 0));
      group.add(leg);
      legs.push(leg);
    }
  }
  const tail = mesh(new THREE.ConeGeometry(0.15, 0.85, 5), fur, 0, 1, -0.95);
  tail.rotation.x = -1.1;
  group.add(tail);
  return { group, parts: { body, head, legs, tail } };
}

export function createWarden() {
  const { group, parts } = createHumanoid({ bodyColor: 0x4b5154, cloakColor: 0x252a30, skinColor: 0x60696b, scale: 2.05, sword: true });
  const core = mesh(new THREE.OctahedronGeometry(0.24), material(0xff684d, { emissive: 0xff2d18, emissiveIntensity: 3 }), 0, 1.45, 0.39);
  group.add(core);
  for (const side of [-1, 1]) {
    const horn = mesh(new THREE.ConeGeometry(0.12, 0.65, 5), material(0x303638), side * 0.25, 2.65, 0);
    horn.rotation.z = side * -0.35;
    group.add(horn);
  }
  const light = new THREE.PointLight(0xff4d32, 2, 12, 2);
  light.position.set(0, 1.5, 0.5);
  group.add(light);
  return { group, parts: { ...parts, core } };
}

export function createResource(type) {
  const group = new THREE.Group();
  if (type === 'herb') {
    const stemMat = material(0x4c813e);
    const flowerMat = material(0xffd66b, { emissive: 0x8a5a12, emissiveIntensity: 0.7 });
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      const stem = mesh(new THREE.ConeGeometry(0.07, 0.65, 4), stemMat, Math.cos(angle) * 0.2, 0.32, Math.sin(angle) * 0.2);
      stem.rotation.z = Math.cos(angle) * 0.2;
      group.add(stem);
      group.add(mesh(new THREE.IcosahedronGeometry(0.12, 0), flowerMat, Math.cos(angle) * 0.25, 0.68, Math.sin(angle) * 0.25));
    }
  } else if (type === 'wood') {
    const log = mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.5, 7), material(0x6f4b30), 0, 0.3, 0);
    log.rotation.z = Math.PI / 2;
    group.add(log);
    for (const x of [-0.76, 0.76]) {
      const end = mesh(new THREE.CircleGeometry(0.27, 7), material(0xb18a58), x, 0.3, 0);
      end.rotation.y = x > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(end);
    }
  } else {
    const crystalMat = material(0x79d9d0, { emissive: 0x1c817d, emissiveIntensity: 1.2, metalness: 0.15, roughness: 0.3 });
    group.add(mesh(new THREE.OctahedronGeometry(0.48), crystalMat, 0, 0.55, 0));
    group.add(mesh(new THREE.OctahedronGeometry(0.25), crystalMat, 0.42, 0.28, 0.1));
    group.add(mesh(new THREE.OctahedronGeometry(0.2), crystalMat, -0.35, 0.23, -0.12));
  }
  return group;
}

export function createTextSprite(text, { color = '#f4e8ca', background = 'rgba(12,22,22,.78)', size = 34 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.beginPath();
  context.roundRect(30, 22, 452, 82, 18);
  context.fill();
  context.font = `600 ${size}px Georgia, serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = color;
  context.fillText(text, 256, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(4, 1, 1);
  return sprite;
}

export function createMarkerSprite(symbol = '!', color = '#f2c66d') {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.shadowColor = color;
  context.shadowBlur = 18;
  context.fillStyle = color;
  context.font = 'bold 92px Georgia, serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(symbol, 64, 60);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(0.85, 0.85, 0.85);
  return sprite;
}
