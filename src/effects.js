import * as THREE from 'three';

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
  }

  burst(position, color = 0xffc36b, count = 14, speed = 3.5) {
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = position.x;
      positions[i * 3 + 1] = position.y + 0.8;
      positions[i * 3 + 2] = position.z;
      const direction = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.25, Math.random() - 0.5).normalize();
      velocities.push(direction.multiplyScalar(speed * (0.45 + Math.random() * 0.7)));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const surface = new THREE.PointsMaterial({ color, size: 0.16, transparent: true, opacity: 1, depthWrite: false });
    const points = new THREE.Points(geometry, surface);
    this.scene.add(points);
    this.particles.push({ points, velocities, life: 0.85, maxLife: 0.85 });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i];
      particle.life -= dt;
      const positions = particle.points.geometry.attributes.position;
      for (let j = 0; j < positions.count; j += 1) {
        const velocity = particle.velocities[j];
        velocity.y -= 5 * dt;
        positions.setXYZ(
          j,
          positions.getX(j) + velocity.x * dt,
          positions.getY(j) + velocity.y * dt,
          positions.getZ(j) + velocity.z * dt,
        );
      }
      positions.needsUpdate = true;
      particle.points.material.opacity = Math.max(0, particle.life / particle.maxLife);
      if (particle.life <= 0) {
        this.scene.remove(particle.points);
        particle.points.geometry.dispose();
        particle.points.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }
}
