import * as THREE from 'three';
import { createGlowSpriteTexture, createScorchTexture } from './textures.js';

/**
 * Handles high-performance visual effects:
 * - Bouncing sparks, smoke plumes, fiery embers, debris chunks
 * - Expanding shockwave rings & car explosion fireballs
 * - Glowing molten slash arc crescent
 * - Persistent scorch decals on buildings and asphalt
 * - Four volumetric tentacle laser beams + glowing tip flares + dynamic PointLight
 * - Propeller flight rotor wind rings & sparks
 */
export class VFXManager {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.rings = [];
    this.fireballs = [];
    this.slashes = [];
    this.scorches = [];

    this.maxParticles = 420;
    this.maxScorches = 48;

    // Shared geometries/materials
    this.sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.48);
    this.smokeGeo = new THREE.IcosahedronGeometry(0.55, 0);
    this.debrisGeo = new THREE.BoxGeometry(0.32, 0.16, 0.24);
    this.ringGeo = new THREE.RingGeometry(0.78, 1.0, 28);
    this.fireGeo = new THREE.SphereGeometry(1, 14, 10);
    this.scorchGeo = new THREE.PlaneGeometry(1.5, 1.5);
    this.scorchTex = createScorchTexture();

    this.sparkMats = [
      new THREE.MeshBasicMaterial({ color: '#fff2a6' }),
      new THREE.MeshBasicMaterial({ color: '#ff9d2e' }),
      new THREE.MeshBasicMaterial({ color: '#ff5224' }),
    ];
    this.debrisMat = new THREE.MeshStandardMaterial({
      color: '#22262c',
      roughness: 0.7,
      metalness: 0.4,
    });

    // Glow textures
    this.laserGlowTex = createGlowSpriteTexture('#ffffff', 'rgba(255,95,28,0.88)', 'rgba(255,20,0,0)');
    this.rotorGlowTex = createGlowSpriteTexture('rgba(255,244,210,0.85)', 'rgba(255,175,70,0.4)', 'rgba(255,120,20,0)');

    this._initLasers();
    this._initRotorDisc();
  }

  _initLasers() {
    this.lasers = [];
    const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    cylGeo.translate(0, 0.5, 0);
    cylGeo.rotateX(Math.PI / 2);

    const coreMat = new THREE.MeshBasicMaterial({
      color: '#fff8e8',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sheathMat = new THREE.MeshBasicMaterial({
      color: '#ff3b1a',
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (let i = 0; i < 4; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const core = new THREE.Mesh(cylGeo, coreMat);
      const sheath = new THREE.Mesh(cylGeo, sheathMat);
      group.add(core, sheath);

      const muzzle = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.laserGlowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      muzzle.scale.set(1.15, 1.15, 1);
      muzzle.visible = false;

      this.scene.add(group, muzzle);
      this.lasers.push({ group, core, sheath, muzzle });
    }

    this.laserImpactSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.laserGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.laserImpactSprite.visible = false;
    this.scene.add(this.laserImpactSprite);

    this.laserLight = new THREE.PointLight('#ff5e24', 0, 22, 1.6);
    this.scene.add(this.laserLight);
  }

  _initRotorDisc() {
    this.rotorGroup = new THREE.Group();
    this.rotorGroup.visible = false;

    const blurMat = new THREE.MeshBasicMaterial({
      color: '#ffca78',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const ringOuter = new THREE.Mesh(new THREE.RingGeometry(2.3, 4.15, 32), blurMat);
    const ringInner = new THREE.Mesh(new THREE.RingGeometry(0.95, 2.0, 28), blurMat.clone());
    ringInner.material.color = new THREE.Color('#fff2d2');

    // Blade streak arcs inside propeller disc
    const arcMat = new THREE.MeshBasicMaterial({
      color: '#fff6de',
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const arcs = [];
    for (let i = 0; i < 4; i++) {
      const arc = new THREE.Mesh(new THREE.RingGeometry(1.1, 4.05, 8, 1, (i * Math.PI) / 2, 0.45), arcMat);
      arcs.push(arc);
      this.rotorGroup.add(arc);
    }

    this.rotorGroup.add(ringOuter, ringInner);
    this.scene.add(this.rotorGroup);
    this.rotorBlurMat = blurMat;
    this.rotorInnerMat = ringInner.material;
    this.rotorArcMat = arcMat;
  }

  updateRotorDisc(visible, position, backDir, intensity, dt) {
    this.rotorGroup.visible = visible && intensity > 0.05;
    if (!this.rotorGroup.visible) return;
    this.rotorGroup.position.copy(position);
    const target = position.clone().add(backDir);
    this.rotorGroup.lookAt(target);
    this._rotorSpin = (this._rotorSpin || 0) + dt * (18 + intensity * 26);
    this.rotorGroup.rotation.z = this._rotorSpin;
    this.rotorBlurMat.opacity = intensity * 0.24;
    this.rotorInnerMat.opacity = intensity * 0.2;
    this.rotorArcMat.opacity = intensity * 0.34;
  }

  updateLasers(active, origins, target, pulseTime, hasImpact = true) {
    if (!active) {
      for (const l of this.lasers) {
        l.group.visible = false;
        l.muzzle.visible = false;
      }
      this.laserImpactSprite.visible = false;
      this.laserLight.intensity = 0;
      return;
    }

    const pulse = 1 + Math.sin(pulseTime * 55) * 0.18;
    const tmp = new THREE.Vector3();

    for (let i = 0; i < 4; i++) {
      const l = this.lasers[i];
      const o = origins[i];
      if (!o) {
        l.group.visible = false;
        l.muzzle.visible = false;
        continue;
      }
      tmp.subVectors(target, o);
      const len = Math.max(0.2, tmp.length());

      l.group.visible = true;
      l.group.position.copy(o);
      l.group.lookAt(target);
      l.core.scale.set(0.055 * pulse, 0.055 * pulse, len);
      l.sheath.scale.set(0.19 * pulse, 0.19 * pulse, len);

      l.muzzle.visible = true;
      l.muzzle.position.copy(o);
      const ms = (1.05 + Math.sin(pulseTime * 48 + i) * 0.22);
      l.muzzle.scale.set(ms, ms, 1);
    }

    if (hasImpact) {
      this.laserImpactSprite.visible = true;
      this.laserImpactSprite.position.copy(target);
      const is = 2.4 + Math.sin(pulseTime * 60) * 0.55;
      this.laserImpactSprite.scale.set(is, is, 1);
      this.laserLight.position.copy(target).add(new THREE.Vector3(0, 0.35, 0));
      this.laserLight.intensity = 10 + Math.sin(pulseTime * 42) * 3;
    } else {
      this.laserImpactSprite.visible = false;
      this.laserLight.intensity = 0;
    }
  }

  _spawnParticle(mesh, vel, life, gravity = 18, grow = 0, spin = 0, bounce = 0) {
    if (this.particles.length >= this.maxParticles) {
      const old = this.particles.shift();
      this.scene.remove(old.mesh);
    }
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel,
      life,
      maxLife: life,
      gravity,
      grow,
      spin,
      bounce,
    });
  }

  spawnSparks(pos, count = 14, speed = 11, normal = null) {
    for (let i = 0; i < count; i++) {
      const mat = this.sparkMats[i % this.sparkMats.length];
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.copy(pos);
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4,
        (Math.random() - 0.5) * 2
      ).normalize();
      if (normal) dir.addScaledVector(normal, 0.95).normalize();
      const vel = dir.multiplyScalar(speed * (0.45 + Math.random() * 0.85));
      m.lookAt(pos.clone().add(vel));
      m.scale.setScalar(0.65 + Math.random() * 0.95);
      this._spawnParticle(m, vel, 0.25 + Math.random() * 0.38, 22, -0.5, 0, 0.48);
    }
  }

  spawnSmoke(pos, count = 6, scale = 1.0, dark = true) {
    for (let i = 0; i < count; i++) {
      let c;
      if (dark) {
        const v = 0x24 + Math.floor(Math.random() * 0x24);
        c = ((v + 4) << 16) | (v << 8) | Math.max(0, v - 2);
      } else {
        const v = 0xae + Math.floor(Math.random() * 0x24);
        c = (v << 16) | (v << 8) | Math.max(0, v - 6);
      }
      const mat = new THREE.MeshBasicMaterial({
        color: c,
        transparent: true,
        opacity: dark ? 0.54 : 0.34,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.smokeGeo, mat);
      m.position.copy(pos).add(
        new THREE.Vector3((Math.random() - 0.5) * scale, Math.random() * 0.6 * scale, (Math.random() - 0.5) * scale)
      );
      m.scale.setScalar((0.55 + Math.random() * 0.55) * scale);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2.4,
        2.0 + Math.random() * 3.5,
        (Math.random() - 0.5) * 2.4
      );
      this._spawnParticle(m, vel, 0.7 + Math.random() * 0.8, -1.6, 1.45, 1.4, 0);
    }
  }

  spawnDebris(pos, count = 8, speed = 13) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.debrisGeo, this.debrisMat);
      m.position.copy(pos);
      m.scale.set(0.6 + Math.random() * 1.1, 0.6 + Math.random(), 0.6 + Math.random() * 1.1);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        0.7 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2
      ).normalize().multiplyScalar(speed * (0.45 + Math.random() * 0.85));
      this._spawnParticle(m, vel, 0.9 + Math.random() * 0.7, 26, 0, 8, 0.42);
    }
  }

  spawnShockwave(pos, maxRadius = 8, color = '#ffbc5e', horizontal = true) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.copy(pos);
    if (horizontal) {
      m.rotation.x = -Math.PI / 2;
      m.position.y += 0.15;
    }
    this.scene.add(m);
    this.rings.push({ mesh: m, mat, age: 0, dur: 0.42, maxRadius });
  }

  spawnExplosion(pos, scale = 1.0) {
    const coreMat = new THREE.MeshBasicMaterial({
      color: '#fff0b8',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#ff5d1c',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const core = new THREE.Mesh(this.fireGeo, coreMat);
    const outer = new THREE.Mesh(this.fireGeo, outerMat);
    core.position.copy(pos);
    outer.position.copy(pos);
    this.scene.add(core, outer);
    this.fireballs.push({ core, outer, age: 0, dur: 0.62, maxR: 5.2 * scale });

    this.spawnShockwave(pos, 13 * scale, '#ffae45', true);
    this.spawnSparks(pos, Math.round(28 * scale), 20);
    this.spawnSmoke(pos, Math.round(12 * scale), 2.1 * scale, true);
    this.spawnDebris(pos, Math.round(10 * scale), 15);
  }

  spawnSlashArc(origin, forwardDir, radius = 4.6, tilt = 0.22) {
    const geo = new THREE.RingGeometry(radius * 0.56, radius, 26, 1, -1.15, 2.3);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffcb6b',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin).addScaledVector(forwardDir, 0.8);
    mesh.rotation.order = 'YXZ';
    const yaw = Math.atan2(forwardDir.x, forwardDir.z);
    mesh.rotation.y = yaw - Math.PI / 2;
    mesh.rotation.x = Math.PI / 2 + tilt;
    this.scene.add(mesh);
    this.slashes.push({ mesh, mat, age: 0, dur: 0.24 });

    // Inner bright steel-hot edge
    const innerGeo = new THREE.RingGeometry(radius * 0.88, radius * 1.03, 26, 1, -1.1, 2.2);
    const innerMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.copy(mesh.position);
    inner.rotation.copy(mesh.rotation);
    this.scene.add(inner);
    this.slashes.push({ mesh: inner, mat: innerMat, age: 0, dur: 0.18 });
  }

  spawnScorch(pos, normal) {
    // Rate-limit overlapping scorch marks
    for (let i = this.scorches.length - 1; i >= Math.max(0, this.scorches.length - 8); i--) {
      if (this.scorches[i].mesh.position.distanceToSquared(pos) < 0.72) {
        this.scorches[i].age = 0; // refresh glow
        return;
      }
    }
    if (this.scorches.length >= this.maxScorches) {
      const old = this.scorches.shift();
      this.scene.remove(old.mesh);
      old.mat.dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      map: this.scorchTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const m = new THREE.Mesh(this.scorchGeo, mat);
    m.position.copy(pos).addScaledVector(normal, 0.045);
    const target = m.position.clone().add(normal);
    m.lookAt(target);
    m.rotation.z = Math.random() * Math.PI * 2;
    const s = 0.85 + Math.random() * 0.7;
    m.scale.setScalar(s);
    this.scene.add(m);
    this.scorches.push({ mesh: m, mat, age: 0 });
  }

  update(dt) {
    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        if (p.mesh.material && p.mesh.geometry === this.smokeGeo) p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      if (p.bounce > 0 && p.mesh.position.y < 0.08) {
        p.mesh.position.y = 0.08;
        p.vel.y = Math.abs(p.vel.y) * p.bounce;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
      }

      if (p.grow !== 0) {
        const s = Math.max(0.05, p.mesh.scale.x + p.grow * dt);
        p.mesh.scale.setScalar(s);
      }
      if (p.spin > 0) {
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * 0.8 * dt;
      }
      if (p.mesh.geometry === this.sparkGeo) {
        const next = p.mesh.position.clone().add(p.vel);
        p.mesh.lookAt(next);
      }
      if (p.mesh.geometry === this.smokeGeo) {
        const t = p.life / p.maxLife;
        p.mesh.material.opacity = t * 0.55;
      }
    }

    // Shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.dur) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.age / r.dur;
      const eased = 1 - Math.pow(1 - t, 3);
      r.mesh.scale.setScalar(0.5 + eased * r.maxRadius);
      r.mat.opacity = (1 - t) * 0.78;
    }

    // Fireballs
    for (let i = this.fireballs.length - 1; i >= 0; i--) {
      const f = this.fireballs[i];
      f.age += dt;
      if (f.age >= f.dur) {
        this.scene.remove(f.core, f.outer);
        f.core.material.dispose();
        f.outer.material.dispose();
        this.fireballs.splice(i, 1);
        continue;
      }
      const t = f.age / f.dur;
      const grow = 1 - Math.pow(1 - t, 3);
      f.core.scale.setScalar(0.4 + grow * f.maxR * 0.72);
      f.outer.scale.setScalar(0.5 + grow * f.maxR);
      f.core.material.opacity = Math.max(0, 1 - t * 1.4);
      f.outer.material.opacity = Math.max(0, (1 - t) * 0.9);
      f.outer.position.y += dt * 1.4;
      f.core.position.y += dt * 1.4;
    }

    // Slash arcs
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.age += dt;
      if (s.age >= s.dur) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mat.dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const t = s.age / s.dur;
      s.mesh.scale.setScalar(0.85 + t * 0.45);
      s.mesh.rotation.z += dt * 5.2;
      s.mat.opacity = (1 - t) * 0.95;
    }

    // Fade scorch marks slowly after 25s
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i];
      sc.age += dt;
      if (sc.age > 26) {
        sc.mat.opacity = Math.max(0, 0.92 * (1 - (sc.age - 26) / 6));
        if (sc.age > 32) {
          this.scene.remove(sc.mesh);
          sc.mat.dispose();
          this.scorches.splice(i, 1);
        }
      }
    }
  }
}
