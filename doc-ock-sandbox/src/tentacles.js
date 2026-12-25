import * as THREE from 'three';

const SEGMENTS = 13;
const NODE_COUNT = SEGMENTS + 1;
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * FABRIK (Forward And Backward Reaching Inverse Kinematics) solver.
 * Produces smooth, organic, articulated multi-joint tentacle curves.
 */
function solveFABRIK(nodes, rootPos, targetPos, segLen, poleBias, iterations = 6) {
  const n = nodes.length;
  const maxReach = (n - 1) * segLen;
  const toTarget = _vA.subVectors(targetPos, rootPos);
  const dist = toTarget.length();

  // Softly pull nodes toward pole bias so the curve bows naturally
  if (poleBias) {
    for (let i = 1; i < n - 1; i++) {
      const t = i / (n - 1);
      const w = Math.sin(t * Math.PI) * 0.14;
      nodes[i].addScaledVector(poleBias, w);
    }
  }

  // Always start root cleanly anchored
  nodes[0].copy(rootPos);

  if (dist >= maxReach * 0.998 && dist > 0.001) {
    _vDir.copy(toTarget).divideScalar(dist);
    for (let i = 1; i < n; i++) {
      nodes[i].copy(nodes[i - 1]).addScaledVector(_vDir, segLen);
    }
    return;
  }

  for (let it = 0; it < iterations; it++) {
    // Backward pass: end effector -> root
    nodes[n - 1].copy(targetPos);
    for (let i = n - 2; i >= 0; i--) {
      _vDir.subVectors(nodes[i], nodes[i + 1]);
      const d = _vDir.length();
      if (d > 0.0001) {
        nodes[i].copy(nodes[i + 1]).addScaledVector(_vDir, segLen / d);
      } else {
        nodes[i].set(nodes[i + 1].x, nodes[i + 1].y + segLen, nodes[i + 1].z);
      }
    }

    // Forward pass: root -> end effector
    nodes[0].copy(rootPos);
    for (let i = 1; i < n; i++) {
      _vDir.subVectors(nodes[i], nodes[i - 1]);
      const d = _vDir.length();
      if (d > 0.0001) {
        nodes[i].copy(nodes[i - 1]).addScaledVector(_vDir, segLen / d);
      } else {
        nodes[i].set(nodes[i - 1].x, nodes[i - 1].y + segLen, nodes[i - 1].z);
      }
    }
  }
}

export class DocOckCharacter {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this._buildMaterials();
    this._buildCharacterMesh();
    this._buildTentacles();

    // Animation state
    this.time = 0;
    this.walkPhase = 0;
    this.rotorAngle = 0;
    this.flightBlend = 0;
    this.slashTimer = 0;
    this.slashDir = 1;
    this.throwWhipTimer = 0;
    this.laserBlend = 0;
    this.climbStepPhase = 0;

    // Climb wall anchor points in world space
    this.climbAnchors = [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ];
    this.climbAnchorInit = false;

    // Tip world positions (for lasers, claws, grabbing)
    this.tipPositions = [
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
      new THREE.Vector3(),
    ];
  }

  _buildMaterials() {
    this.coatMat = new THREE.MeshStandardMaterial({
      color: '#314235', // Signature rich olive-charcoal Doc Ock trench coat
      roughness: 0.56,
      metalness: 0.18,
    });
    this.coatTrimMat = new THREE.MeshStandardMaterial({
      color: '#191e1c',
      roughness: 0.48,
      metalness: 0.25,
    });
    this.shirtMat = new THREE.MeshStandardMaterial({
      color: '#17191c',
      roughness: 0.78,
      metalness: 0.05,
    });
    this.skinMat = new THREE.MeshStandardMaterial({
      color: '#e0b394',
      roughness: 0.62,
      metalness: 0.02,
    });
    this.hairMat = new THREE.MeshStandardMaterial({
      color: '#27211d',
      roughness: 0.88,
    });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: '#ff9d2e',
      emissive: new THREE.Color('#ff8818'),
      emissiveIntensity: 1.5,
      roughness: 0.12,
      metalness: 0.88,
    });
    this.steelMat = new THREE.MeshStandardMaterial({
      color: '#c8d2dc',
      metalness: 0.94,
      roughness: 0.17,
    });
    this.darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#323a44',
      metalness: 0.84,
      roughness: 0.34,
    });
    this.seamGlowMat = new THREE.MeshStandardMaterial({
      color: '#ff9d2e',
      emissive: new THREE.Color('#ff8018'),
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.4,
    });
    this.plasmaCoreMat = new THREE.MeshBasicMaterial({
      color: '#ffb668',
    });
  }

  _buildCharacterMesh() {
    // Torso (trench coat upper body)
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.76, 10), this.coatMat);
    torso.position.y = 1.18;
    torso.scale.set(1.16, 1, 0.82);
    torso.castShadow = true;
    this.bodyGroup.add(torso);

    // Belt
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.46), this.coatTrimMat);
    belt.position.y = 0.86;
    this.bodyGroup.add(belt);

    // High dramatic trench coat collar
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.29, 0.22, 10, 1, true, Math.PI * 0.15, Math.PI * 1.7),
      this.coatTrimMat
    );
    collar.position.set(0, 1.59, -0.02);
    collar.rotation.y = Math.PI;
    this.bodyGroup.add(collar);

    // Animated flowing trench coat tails (4 panels around waist)
    this.coatTails = [];
    const tailDefs = [
      { x: 0, z: -0.2, w: 0.52, h: 0.78, rotY: 0 },       // back center
      { x: -0.24, z: -0.1, w: 0.28, h: 0.72, rotY: -0.55 }, // back-left
      { x: 0.24, z: -0.1, w: 0.28, h: 0.72, rotY: 0.55 },   // back-right
      { x: 0, z: 0.2, w: 0.46, h: 0.58, rotY: Math.PI },    // front split flap
    ];
    for (const d of tailDefs) {
      const pivot = new THREE.Group();
      pivot.position.set(d.x, 0.86, d.z);
      pivot.rotation.y = d.rotY;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(d.w, d.h, 0.055), this.coatMat);
      panel.position.y = -d.h / 2;
      panel.castShadow = true;
      pivot.add(panel);
      this.bodyGroup.add(pivot);
      this.coatTails.push({ pivot, baseRotY: d.rotY, isFront: d.z > 0 });
    }

    // Shoulders & articulated arms
    this.armL = new THREE.Group();
    this.armL.position.set(-0.37, 1.46, 0);
    const sleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.62, 8), this.coatMat);
    sleeveL.position.y = -0.3;
    sleeveL.castShadow = true;
    const gloveL = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), this.coatTrimMat);
    gloveL.position.y = -0.62;
    this.armL.add(sleeveL, gloveL);
    this.bodyGroup.add(this.armL);

    this.armR = new THREE.Group();
    this.armR.position.set(0.37, 1.46, 0);
    const sleeveR = sleeveL.clone();
    const gloveR = gloveL.clone();
    this.armR.add(sleeveR, gloveR);
    this.bodyGroup.add(this.armR);

    // Legs & heavy boots
    this.legL = new THREE.Group();
    this.legL.position.set(-0.15, 0.82, 0);
    const thighL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.72, 8), this.shirtMat);
    thighL.position.y = -0.36;
    thighL.castShadow = true;
    const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.28), this.coatTrimMat);
    bootL.position.set(0, -0.74, 0.04);
    this.legL.add(thighL, bootL);
    this.bodyGroup.add(this.legL);

    this.legR = new THREE.Group();
    this.legR.position.set(0.15, 0.82, 0);
    const thighR = thighL.clone();
    const bootR = bootL.clone();
    this.legR.add(thighR, bootR);
    this.bodyGroup.add(this.legR);

    // Head + iconic amber goggles/visor
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.72, 0);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), this.skinMat);
    skull.scale.set(0.95, 1.08, 1);
    skull.castShadow = true;
    this.headGroup.add(skull);

    // Swept villain hair cap
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
      this.hairMat
    );
    hair.position.set(0, 0.03, -0.02);
    hair.rotation.x = -0.22;
    this.headGroup.add(hair);

    // Glowing wraparound amber glasses/visor
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.085, 0.12), this.darkSteelMat);
    visorFrame.position.set(0, 0.015, 0.14);
    const lensL = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.04, 10), this.visorMat);
    lensL.rotation.x = Math.PI / 2;
    lensL.position.set(-0.08, 0.015, 0.195);
    const lensR = lensL.clone();
    lensR.position.x = 0.08;
    this.headGroup.add(visorFrame, lensL, lensR);
    this.bodyGroup.add(this.headGroup);

    // Dorsal Mechanical Spine Harness on back
    this.harnessGroup = new THREE.Group();
    this.harnessGroup.position.set(0, 1.24, -0.28);
    const spinePlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.18), this.darkSteelMat);
    spinePlate.castShadow = true;
    this.harnessGroup.add(spinePlate);

    const fusionRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 8, 18), this.seamGlowMat);
    fusionRing.position.set(0, 0.02, -0.1);
    this.harnessGroup.add(fusionRing);

    const fusionCore = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), this.plasmaCoreMat);
    fusionCore.position.set(0, 0.02, -0.105);
    fusionCore.rotation.y = Math.PI;
    this.harnessGroup.add(fusionCore);

    // 4 socket mounting offsets on the back harness
    this.socketLocals = [
      new THREE.Vector3(-0.22, 0.22, -0.06), // 0: upper-left
      new THREE.Vector3(0.22, 0.22, -0.06),  // 1: upper-right
      new THREE.Vector3(-0.22, -0.16, -0.06), // 2: lower-left
      new THREE.Vector3(0.22, -0.16, -0.06),  // 3: lower-right
    ];

    for (const s of this.socketLocals) {
      const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.14, 10), this.steelMat);
      mount.rotation.x = Math.PI / 2;
      mount.position.copy(s);
      this.harnessGroup.add(mount);
    }

    this.bodyGroup.add(this.harnessGroup);
  }

  _buildTentacles() {
    this.tentacles = [];

    // Shared geometries for high 60 FPS performance
    const segBodyGeo = new THREE.CylinderGeometry(0.095, 0.112, 1.0, 8);
    segBodyGeo.translate(0, 0.5, 0);
    segBodyGeo.rotateX(Math.PI / 2);

    const segCollarGeo = new THREE.CylinderGeometry(0.128, 0.128, 0.22, 8);
    segCollarGeo.rotateX(Math.PI / 2);

    const seamRingGeo = new THREE.TorusGeometry(0.118, 0.017, 6, 10);

    const clawBaseGeo = new THREE.CylinderGeometry(0.15, 0.11, 0.34, 8);
    clawBaseGeo.translate(0, 0.17, 0);
    clawBaseGeo.rotateX(Math.PI / 2);

    const prongLowerGeo = new THREE.BoxGeometry(0.055, 0.065, 0.42);
    prongLowerGeo.translate(0, 0, 0.21);

    const prongTipGeo = new THREE.ConeGeometry(0.042, 0.34, 5);
    prongTipGeo.rotateX(Math.PI / 2);
    prongTipGeo.translate(0, 0, 0.17);

    const emitterGeo = new THREE.SphereGeometry(0.085, 8, 6);

    // Tentacles live in WORLD space so IK chains flow seamlessly independent of body turn!
    for (let i = 0; i < 4; i++) {
      const segMeshes = [];
      for (let s = 0; s < SEGMENTS; s++) {
        const taper = 1.0 - (s / SEGMENTS) * 0.28;
        const sg = new THREE.Group();

        const body = new THREE.Mesh(segBodyGeo, this.steelMat);
        body.scale.set(taper, taper, 1);
        body.castShadow = s % 2 === 0;
        sg.add(body);

        const collar = new THREE.Mesh(segCollarGeo, this.darkSteelMat);
        collar.scale.set(taper, taper, 1);
        sg.add(collar);

        if (s % 2 === 1) {
          const seam = new THREE.Mesh(seamRingGeo, this.seamGlowMat);
          seam.scale.setScalar(taper);
          seam.position.z = 0.02;
          sg.add(seam);
        }

        this.scene.add(sg);
        segMeshes.push(sg);
      }

      // 3-prong mechanical claw head
      const clawGroup = new THREE.Group();
      const base = new THREE.Mesh(clawBaseGeo, this.darkSteelMat);
      base.castShadow = true;
      clawGroup.add(base);

      const collarTip = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 12), this.seamGlowMat);
      collarTip.position.z = 0.3;
      clawGroup.add(collarTip);

      const emitter = new THREE.Mesh(emitterGeo, this.plasmaCoreMat);
      emitter.position.z = 0.28;
      clawGroup.add(emitter);

      const prongs = [];
      for (let p = 0; p < 3; p++) {
        const holder = new THREE.Group();
        holder.position.z = 0.31;
        holder.rotation.z = (p / 3) * Math.PI * 2;

        const hinge = new THREE.Group();
        hinge.position.y = 0.12;

        const lower = new THREE.Mesh(prongLowerGeo, this.steelMat);
        lower.rotation.x = -0.35;
        const tip = new THREE.Mesh(prongTipGeo, this.steelMat);
        tip.position.set(0, 0.13, 0.36);
        tip.rotation.x = 0.42;

        hinge.add(lower, tip);
        holder.add(hinge);
        clawGroup.add(holder);
        prongs.push(hinge);
      }

      this.scene.add(clawGroup);

      const nodes = [];
      for (let k = 0; k < NODE_COUNT; k++) {
        nodes.push(new THREE.Vector3(0, 1.5, -k * 0.4));
      }

      this.tentacles.push({
        index: i,
        nodes,
        segMeshes,
        clawGroup,
        prongs,
        emitter,
        currentTarget: new THREE.Vector3(),
        currentLength: 5.8,
        clawOpen: 0.35,
      });
    }
  }

  triggerSlash(dirSign = 1) {
    this.slashTimer = 0.34;
    this.slashDir = dirSign;
  }

  triggerThrowWhip() {
    this.throwWhipTimer = 0.28;
  }

  setPosition(x, y, z) {
    this.group.position.set(x, y, z);
    // Reset tentacle node clusters near player to avoid stretching across world on spawn
    for (let i = 0; i < 4; i++) {
      const root = this.getSocketWorldPos(i, new THREE.Vector3());
      for (let k = 0; k < NODE_COUNT; k++) {
        this.tentacles[i].nodes[k].copy(root).add(new THREE.Vector3((i % 2 === 0 ? -1 : 1) * 0.25 * k, 0.15 * k, -0.25 * k));
      }
      this.tentacles[i].currentTarget.copy(this.tentacles[i].nodes[NODE_COUNT - 1]);
    }
  }

  getSocketWorldPos(idx, out) {
    this.group.updateMatrixWorld(true);
    out.copy(this.socketLocals[idx]);
    this.harnessGroup.localToWorld(out);
    return out;
  }

  getForwardDir(out) {
    return out.set(Math.sin(this.group.rotation.y), 0, Math.cos(this.group.rotation.y)).normalize();
  }

  getRightDir(out) {
    return out.set(Math.cos(this.group.rotation.y), 0, -Math.sin(this.group.rotation.y)).normalize();
  }

  update(dt, state) {
    this.time += dt;
    const {
      moveSpeed = 0,
      isFlying = false,
      isClimbing = false,
      climbNormal = null,
      isLaser = false,
      aimPoint = null,
      grabbedNpc = null,
      grabWorldTarget = null,
      isTitleIdle = false,
      groundY = 0,
      velY = 0,
      strafeInput = 0,
    } = state;

    // Smooth blend factors
    this.flightBlend = THREE.MathUtils.lerp(this.flightBlend, isFlying ? 1 : 0, Math.min(1, dt * 8));
    this.laserBlend = THREE.MathUtils.lerp(this.laserBlend, isLaser ? 1 : 0, Math.min(1, dt * 14));
    if (this.slashTimer > 0) this.slashTimer = Math.max(0, this.slashTimer - dt);
    if (this.throwWhipTimer > 0) this.throwWhipTimer = Math.max(0, this.throwWhipTimer - dt);

    // Character body pose (lean forward during flight/sprint, hug wall while climbing)
    const targetPitch = isFlying ? 0.36 + Math.min(0.24, moveSpeed * 0.014) : isClimbing ? -0.14 : Math.min(0.18, moveSpeed * 0.015);
    const targetRoll = isFlying ? -strafeInput * 0.24 : 0;
    this.bodyGroup.rotation.x = THREE.MathUtils.lerp(this.bodyGroup.rotation.x, targetPitch, Math.min(1, dt * 10));
    this.bodyGroup.rotation.z = THREE.MathUtils.lerp(this.bodyGroup.rotation.z, targetRoll, Math.min(1, dt * 10));

    // Walk / run limb cycle
    if (moveSpeed > 0.3 && !isFlying && !isClimbing) {
      this.walkPhase += dt * Math.min(13, 4.5 + moveSpeed * 0.65);
      const swing = Math.sin(this.walkPhase) * Math.min(0.75, moveSpeed * 0.075);
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing * 0.65;
      this.armR.rotation.x = swing * 0.65;
      this.bodyGroup.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.06;
    } else if (isFlying) {
      this.legL.rotation.x = THREE.MathUtils.lerp(this.legL.rotation.x, -0.34, dt * 8);
      this.legR.rotation.x = THREE.MathUtils.lerp(this.legR.rotation.x, -0.18, dt * 8);
      this.armL.rotation.x = THREE.MathUtils.lerp(this.armL.rotation.x, -0.42, dt * 8);
      this.armR.rotation.x = THREE.MathUtils.lerp(this.armR.rotation.x, -0.42, dt * 8);
      this.armL.rotation.z = THREE.MathUtils.lerp(this.armL.rotation.z, -0.32, dt * 8);
      this.armR.rotation.z = THREE.MathUtils.lerp(this.armR.rotation.z, 0.32, dt * 8);
      this.bodyGroup.position.y = Math.sin(this.time * 4.5) * 0.04;
    } else if (isClimbing) {
      this.climbStepPhase += dt * (moveSpeed > 0.2 ? 9.5 : 1.0);
      this.legL.rotation.x = -0.3 + Math.sin(this.climbStepPhase) * 0.28;
      this.legR.rotation.x = -0.3 - Math.sin(this.climbStepPhase) * 0.28;
      this.armL.rotation.x = -1.1 - Math.sin(this.climbStepPhase) * 0.22;
      this.armR.rotation.x = -1.1 + Math.sin(this.climbStepPhase) * 0.22;
      this.bodyGroup.position.y = 0;
    } else {
      // Heroic villain breathing idle
      this.legL.rotation.x = THREE.MathUtils.lerp(this.legL.rotation.x, 0, dt * 8);
      this.legR.rotation.x = THREE.MathUtils.lerp(this.legR.rotation.x, 0, dt * 8);
      this.armL.rotation.x = THREE.MathUtils.lerp(this.armL.rotation.x, isLaser ? -1.1 : 0.08, dt * 10);
      this.armR.rotation.x = THREE.MathUtils.lerp(this.armR.rotation.x, isLaser ? -1.1 : 0.08, dt * 10);
      this.armL.rotation.z = THREE.MathUtils.lerp(this.armL.rotation.z, -0.1, dt * 8);
      this.armR.rotation.z = THREE.MathUtils.lerp(this.armR.rotation.z, 0.1, dt * 8);
      this.bodyGroup.position.y = Math.sin(this.time * 2.2) * 0.025;
    }

    // Trench coat tail billow physics
    const billow = isFlying ? 0.58 + Math.min(0.45, Math.abs(velY) * 0.03 + moveSpeed * 0.015) : Math.min(0.5, moveSpeed * 0.045);
    for (let i = 0; i < this.coatTails.length; i++) {
      const t = this.coatTails[i];
      const flutter = Math.sin(this.time * (isFlying ? 18 : 4.2 + moveSpeed * 0.4) + i * 1.4) * (isFlying ? 0.16 : 0.05);
      const targetRot = t.isFront ? -billow * 0.22 + flutter * 0.5 : billow + flutter;
      t.pivot.rotation.x = THREE.MathUtils.lerp(t.pivot.rotation.x, targetRot, Math.min(1, dt * 10));
    }

    // Seam glow intensifies dramatically during laser / slash / propeller
    const glowBoost = isLaser ? 3.2 : this.slashTimer > 0 ? 3.0 : isFlying ? 1.75 : 0.85;
    this.seamGlowMat.emissiveIntensity = THREE.MathUtils.lerp(this.seamGlowMat.emissiveIntensity, glowBoost, Math.min(1, dt * 14));
    this.seamGlowMat.emissive.set(isLaser ? '#ff3a1a' : '#ff8a1c');
    this.visorMat.emissiveIntensity = isLaser ? 2.8 : 1.5;

    // Propeller rotor spin speed ramps rapidly!
    if (this.flightBlend > 0.02) {
      this.rotorAngle += dt * (12 + this.flightBlend * 32 + moveSpeed * 0.4);
    }

    const fwd = this.getForwardDir(new THREE.Vector3());
    const right = this.getRightDir(new THREE.Vector3());
    const back = fwd.clone().negate();
    const playerPos = this.group.position;

    // Update world matrices once before reading socket positions
    this.group.updateMatrixWorld(true);

    // Compute rotor hub position right behind/above the harness
    const rotorHub = new THREE.Vector3(0, 1.48, -0.58);
    this.bodyGroup.localToWorld(rotorHub);

    // Update all 4 mechanical tentacles
    for (let i = 0; i < 4; i++) {
      const tent = this.tentacles[i];
      const rootPos = this.getSocketWorldPos(i, new THREE.Vector3());
      const side = i % 2 === 0 ? -1 : 1;
      const isUpper = i < 2;

      const target = new THREE.Vector3();
      const pole = new THREE.Vector3(side * 1.4, isUpper ? 1.8 : -0.35, -0.5);
      let desiredLen = 5.6;
      let desiredClawOpen = 0.42;

      // Priority 1: PROPELLER FLIGHT SPIN (all 4 arms act as rapid spinning rotor blades!)
      if (this.flightBlend > 0.45 && !isLaser && !grabbedNpc) {
        const armAngle = this.rotorAngle + (i * Math.PI) / 2;
        // Build orthonormal basis perpendicular to back/up tilt axis
        const spinRadius = 3.55;
        const axis = back.clone().multiplyScalar(0.84).add(new THREE.Vector3(0, 0.54, 0)).normalize();
        const basisA = right.clone();
        const basisB = new THREE.Vector3().crossVectors(axis, basisA).normalize();

        target.copy(rotorHub)
          .addScaledVector(basisA, Math.cos(armAngle) * spinRadius)
          .addScaledVector(basisB, Math.sin(armAngle) * spinRadius);

        // Curve slightly outward in spin direction for sweeping turbine blades
        pole.copy(basisA).multiplyScalar(-Math.sin(armAngle) * 1.8)
          .addScaledVector(basisB, Math.cos(armAngle) * 1.8)
          .addScaledVector(axis, 0.9);
        desiredLen = 4.65;
        desiredClawOpen = 0.65;
      }
      // Priority 2: LASER BARRAGE (all 4 fan open around character & lock straight onto crosshair!)
      else if (isLaser && aimPoint) {
        const aimDir = aimPoint.clone().sub(rootPos).normalize();
        const aimRight = new THREE.Vector3().crossVectors(aimDir, _up).normalize();
        if (aimRight.lengthSq() < 0.01) aimRight.copy(right);
        const aimUp = new THREE.Vector3().crossVectors(aimRight, aimDir).normalize();

        const spreadX = side * (isUpper ? 1.55 : 2.15);
        const spreadY = isUpper ? 1.35 : -0.15;
        target.copy(rootPos)
          .addScaledVector(aimDir, 2.95)
          .addScaledVector(aimRight, spreadX)
          .addScaledVector(aimUp, spreadY);

        pole.copy(aimRight).multiplyScalar(side * 2.2).addScaledVector(aimUp, isUpper ? 1.6 : -0.8);
        desiredLen = 5.2;
        desiredClawOpen = 1.05; // WIDE OPEN exposing plasma emitter core!
      }
      // Priority 3: CAR SLASH (fast sweeping molten crescent arc across front!)
      else if (this.slashTimer > 0 && isUpper) {
        const p = 1 - this.slashTimer / 0.34;
        const swing = (-1.45 + p * 2.9) * this.slashDir * (i === 0 ? 1 : -1);
        target.copy(playerPos)
          .add(new THREE.Vector3(0, 1.35 + (i === 0 ? 0.25 : -0.15), 0))
          .addScaledVector(fwd, 4.4 + Math.sin(p * Math.PI) * 1.6)
          .addScaledVector(right, Math.sin(swing) * 3.8);
        pole.copy(fwd).multiplyScalar(-1.2).addScaledVector(right, side * 2.0);
        desiredLen = 6.8;
        desiredClawOpen = 0.2;
      }
      // Priority 4: BUILDING CLIMBING (all 4 anchor onto the wall face and step smoothly!)
      else if (isClimbing && climbNormal) {
        const wallRight = new THREE.Vector3().crossVectors(_up, climbNormal).normalize();
        const stepOff = Math.sin(this.climbStepPhase + i * 1.57) * (moveSpeed > 0.2 ? 0.65 : 0.08);
        target.copy(playerPos)
          .add(new THREE.Vector3(0, (isUpper ? 2.5 : -0.35) + stepOff, 0))
          .addScaledVector(wallRight, side * (isUpper ? 2.1 : 1.75))
          .addScaledVector(climbNormal, -0.35);

        pole.copy(climbNormal).multiplyScalar(2.4).addScaledVector(wallRight, side * 1.4);
        desiredLen = 5.4;
        desiredClawOpen = 0.14;
      }
      // Priority 5: GRABBED NPC (tentacle #1 stretches/holds NPC in front of villain!)
      else if (grabbedNpc && i === 1) {
        const np = grabbedNpc.group.position;
        target.set(np.x, np.y + 1.05, np.z);
        pole.copy(right).multiplyScalar(2.2).add(new THREE.Vector3(0, 1.8, 0));
        const dist = rootPos.distanceTo(target);
        desiredLen = Math.max(5.5, Math.min(26, dist + 1.15));
        desiredClawOpen = 0.1;
      }
      // Priority 6: Throw whip / punch strike toward cursor
      else if (this.throwWhipTimer > 0 && i === 1 && aimPoint) {
        const dir = aimPoint.clone().sub(rootPos).normalize();
        const dist = Math.min(20, Math.max(5.5, rootPos.distanceTo(aimPoint)));
        target.copy(rootPos).addScaledVector(dir, dist);
        pole.set(side * 0.8, 1.5, 0);
        desiredLen = Math.max(6.2, dist + 0.5);
        desiredClawOpen = 0.85;
      }
      // Priority 7: Dynamic NPC/world stretch when aiming at something close or title heroic pose
      else {
        const bob = Math.sin(this.time * (isTitleIdle ? 1.8 : 2.6) + i * 1.55) * 0.38;
        const sway = Math.cos(this.time * 1.9 + i * 2.1) * 0.32;

        if (isUpper) {
          // Menacing raised cobra stance leaning slightly toward aim direction
          const reachX = side * (1.85 + sway * 0.6);
          const reachY = 2.65 + bob;
          const reachZ = isTitleIdle ? 1.4 : 1.75;
          target.copy(playerPos)
            .add(new THREE.Vector3(0, reachY, 0))
            .addScaledVector(right, reachX)
            .addScaledVector(fwd, reachZ);

          if (grabWorldTarget && i === 1) {
            target.copy(grabWorldTarget);
            desiredLen = Math.min(26, Math.max(5.5, rootPos.distanceTo(target) + 1.2));
          } else if (aimPoint && !isTitleIdle) {
            const lookDir = aimPoint.clone().sub(rootPos).normalize();
            target.addScaledVector(lookDir, 0.85);
          }

          pole.copy(back).multiplyScalar(1.6).addScaledVector(right, side * 1.8).add(new THREE.Vector3(0, 2.0, 0));
          desiredClawOpen = 0.45 + Math.sin(this.time * 2.4 + i) * 0.12;
        } else {
          // Lower tentacles brace near the flanks / asphalt menacingly
          const walkTap = moveSpeed > 0.4 ? Math.sin(this.walkPhase + (i === 2 ? 0 : Math.PI)) * 0.75 : 0;
          const braceY = Math.max(groundY + 0.32, playerPos.y + 0.35 + (moveSpeed > 0.4 ? Math.max(0, walkTap * 0.55) : bob * 0.35));
          target.copy(playerPos)
            .addScaledVector(right, side * (2.25 + sway * 0.35))
            .addScaledVector(fwd, 0.85 + walkTap);
          target.y = braceY;

          pole.copy(right).multiplyScalar(side * 2.2).add(new THREE.Vector3(0, 1.35, 0)).addScaledVector(back, 1.0);
          desiredClawOpen = 0.25;
        }
      }

      // Smoothly interpolate target & length (instant snap during propeller spin & slash!)
      if (this.flightBlend > 0.45 || this.slashTimer > 0) {
        tent.currentTarget.copy(target);
      } else {
        const lerpRate = grabbedNpc && i === 1 ? 24 : isLaser ? 18 : this.throwWhipTimer > 0 ? 28 : 11;
        tent.currentTarget.lerp(target, Math.min(1, dt * lerpRate));
      }

      tent.currentLength = THREE.MathUtils.lerp(tent.currentLength, desiredLen, Math.min(1, dt * 16));
      tent.clawOpen = THREE.MathUtils.lerp(tent.clawOpen, desiredClawOpen, Math.min(1, dt * 16));

      // Solve multi-segment Inverse Kinematics
      const segLen = tent.currentLength / SEGMENTS;
      solveFABRIK(tent.nodes, rootPos, tent.currentTarget, segLen, pole, this.flightBlend > 0.45 ? 4 : 6);

      // Update segment mesh transforms
      for (let s = 0; s < SEGMENTS; s++) {
        const p0 = tent.nodes[s];
        const p1 = tent.nodes[s + 1];
        const sm = tent.segMeshes[s];
        sm.position.copy(p0);
        sm.lookAt(p1);
        const len = p0.distanceTo(p1);
        sm.scale.z = Math.max(0.05, len);
      }

      // Position and orient 3-prong mechanical claw at tip
      const last = tent.nodes[NODE_COUNT - 1];
      const prev = tent.nodes[NODE_COUNT - 2];
      tent.clawGroup.position.copy(last);

      if (isLaser && aimPoint) {
        tent.clawGroup.lookAt(aimPoint);
      } else {
        _vB.subVectors(last, prev).add(last);
        tent.clawGroup.lookAt(_vB);
      }

      // Open/close all 3 talons
      const openAngle = 0.08 + tent.clawOpen * 0.68;
      for (let p = 0; p < 3; p++) {
        tent.prongs[p].rotation.x = -openAngle;
      }

      // Glow central plasma iris
      tent.emitter.scale.setScalar(isLaser ? 1.35 : 0.72);
      tent.emitter.material.color.set(isLaser ? '#fff2d2' : '#ff8c28');

      // Record exact laser/tip world origin
      _vB.set(0, 0, 0.36);
      tent.clawGroup.localToWorld(_vB);
      this.tipPositions[i].copy(_vB);
    }

    return { rotorHub, rotorBackDir: back.clone().multiplyScalar(0.84).add(new THREE.Vector3(0, 0.54, 0)).normalize() };
  }
}
