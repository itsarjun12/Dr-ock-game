import * as THREE from 'three';
import { ROAD_CENTERS, ROAD_WIDTH, SIDEWALK_HEIGHT, CITY_LIMIT, resolveBuildingHorizontal } from './city.js';

const CAR_COLORS = [
  '#d93b2e', // sports red
  '#f0b429', // taxi yellow
  '#2b7bd9', // cobalt blue
  '#f2f4f7', // pearl white
  '#2a9d8f', // vibrant teal
  '#e76f24', // burnt orange
  '#455261', // slate metallic
  '#7cb342', // lime sedan
];

const NPC_SHIRTS = ['#e63946', '#457b9d', '#f4a261', '#2a9d8f', '#e9c46a', '#f1f5f9', '#6d597a', '#3b82f6'];
const NPC_PANTS = ['#222933', '#3b4a5e', '#4d4138', '#2a332d', '#1f242d'];
const NPC_SKINS = ['#f1c7a7', '#d8a27c', '#b57852', '#8c5535', '#e8be9e'];

/**
 * Constructs a car cleanly split into TWO independent halves (front + rear)
 * around z = 0, each sealed with a glowing molten cut face revealed when sliced!
 */
function buildSplitCarMeshes(colorHex, style = 'sedan') {
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.58,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1b2836',
    roughness: 0.14,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1c1f24',
    roughness: 0.9,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#cfd6de',
    metalness: 0.85,
    roughness: 0.25,
  });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff5d4' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ff2e1f' });
  const cutMat = new THREE.MeshStandardMaterial({
    color: '#ff6e1f',
    emissive: new THREE.Color('#ff5514'),
    emissiveIntensity: 2.2,
    roughness: 0.4,
    metalness: 0.6,
  });

  const isSUV = style === 'suv';
  const w = isSUV ? 2.02 : 1.88;
  const hLow = isSUV ? 0.82 : 0.66;
  const hTop = isSUV ? 0.68 : 0.52;
  const halfLen = isSUV ? 2.3 : 2.15;

  const makeWheel = (x, z) => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12), tireMat);
    tire.rotation.z = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.28, 8), rimMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(tire, rim);
    wg.position.set(x, 0.36, z);
    return wg;
  };

  // FRONT HALF (z: 0 -> +halfLen)
  const frontHalf = new THREE.Group();
  const fChassis = new THREE.Mesh(new THREE.BoxGeometry(w, hLow, halfLen), bodyMat);
  fChassis.position.set(0, 0.36 + hLow / 2, halfLen / 2);
  fChassis.castShadow = true;
  fChassis.receiveShadow = true;
  frontHalf.add(fChassis);

  const fCabLen = isSUV ? 1.35 : 1.02;
  const fCab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, hTop, fCabLen), bodyMat);
  fCab.position.set(0, 0.36 + hLow + hTop / 2 - 0.04, fCabLen / 2);
  fCab.castShadow = true;
  frontHalf.add(fCab);

  // Windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, hTop * 0.78, 0.14), glassMat);
  windshield.position.set(0, 0.36 + hLow + hTop / 2 - 0.02, fCabLen + 0.05);
  windshield.rotation.x = -0.35;
  frontHalf.add(windshield);

  // Headlights
  const hlGeo = new THREE.BoxGeometry(0.36, 0.18, 0.08);
  const hlL = new THREE.Mesh(hlGeo, headMat);
  hlL.position.set(-w * 0.34, 0.36 + hLow * 0.56, halfLen + 0.02);
  const hlR = hlL.clone();
  hlR.position.x = w * 0.34;
  frontHalf.add(hlL, hlR);

  // Front wheels
  frontHalf.add(makeWheel(-w / 2 - 0.02, halfLen - 0.72), makeWheel(w / 2 + 0.02, halfLen - 0.72));

  // Glowing molten cross-section cap revealed when sliced (hidden until cut)
  const fCap = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, hLow + hTop * 0.88), cutMat);
  fCap.position.set(0, 0.36 + (hLow + hTop * 0.72) / 2, 0.01);
  fCap.rotation.y = Math.PI;
  fCap.visible = false;
  frontHalf.add(fCap);

  // REAR HALF (z: -halfLen -> 0)
  const rearHalf = new THREE.Group();
  const rChassis = new THREE.Mesh(new THREE.BoxGeometry(w, hLow, halfLen), bodyMat);
  rChassis.position.set(0, 0.36 + hLow / 2, -halfLen / 2);
  rChassis.castShadow = true;
  rChassis.receiveShadow = true;
  rearHalf.add(rChassis);

  const rCabLen = isSUV ? 1.85 : 1.05;
  const rCab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, hTop, rCabLen), bodyMat);
  rCab.position.set(0, 0.36 + hLow + hTop / 2 - 0.04, -rCabLen / 2);
  rCab.castShadow = true;
  rearHalf.add(rCab);

  // Rear window
  const rearWin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, hTop * 0.72, 0.12), glassMat);
  rearWin.position.set(0, 0.36 + hLow + hTop / 2 - 0.02, -rCabLen - 0.02);
  rearWin.rotation.x = 0.25;
  rearHalf.add(rearWin);

  // Taillights
  const tlGeo = new THREE.BoxGeometry(0.4, 0.16, 0.08);
  const tlL = new THREE.Mesh(tlGeo, tailMat);
  tlL.position.set(-w * 0.34, 0.36 + hLow * 0.56, -halfLen - 0.02);
  const tlR = tlL.clone();
  tlR.position.x = w * 0.34;
  rearHalf.add(tlL, tlR);

  // Rear wheels
  rearHalf.add(makeWheel(-w / 2 - 0.02, -halfLen + 0.72), makeWheel(w / 2 + 0.02, -halfLen + 0.72));

  const rCap = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, hLow + hTop * 0.88), cutMat);
  rCap.position.set(0, 0.36 + (hLow + hTop * 0.72) / 2, -0.01);
  rCap.visible = false;
  rearHalf.add(rCap);

  // Taxi roof sign
  if (style === 'taxi') {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.22, 0.28),
      new THREE.MeshBasicMaterial({ color: '#ffea80' })
    );
    sign.position.set(0, 0.36 + hLow + hTop + 0.08, 0.3);
    frontHalf.add(sign);
  }

  return { frontHalf, rearHalf, fCap, rCap, bodyMat, cutMat };
}

export class EntityManager {
  constructor(scene, city, vfx, audio) {
    this.scene = scene;
    this.city = city;
    this.vfx = vfx;
    this.audio = audio;

    this.cars = [];
    this.carHalves = [];
    this.npcs = [];

    this.spawnAll();
  }

  clearAll() {
    for (const c of this.cars) this.scene.remove(c.group);
    for (const h of this.carHalves) this.scene.remove(h.mesh);
    for (const n of this.npcs) this.scene.remove(n.group);
    this.cars = [];
    this.carHalves = [];
    this.npcs = [];
  }

  spawnAll() {
    this.clearAll();
    this._spawnCars();
    this._spawnNPCs();
  }

  _spawnCars() {
    // 1. Dynamic moving traffic cars along main avenues (especially right around center street for instant action!)
    const styles = ['sedan', 'suv', 'taxi', 'sedan'];
    let idx = 0;

    // Guaranteed hero cars right down central boulevard (x = 0 and z = 0)
    const heroSpawns = [
      { x: 4, z: 16, axis: 'z', dir: -1, speed: 9.5, color: '#f0b429', style: 'taxi' },
      { x: -4, z: 24, axis: 'z', dir: 1, speed: 8.5, color: '#d93b2e', style: 'sedan' },
      { x: 4, z: 36, axis: 'z', dir: -1, speed: 9.0, color: '#2b7bd9', style: 'suv' },
      { x: -4, z: 8, axis: 'z', dir: 1, speed: 0, parked: true, color: '#e76f24', style: 'sedan' },
      { x: 6.2, z: -12, axis: 'z', dir: 1, speed: 0, parked: true, color: '#2a9d8f', style: 'suv' },
      { x: -16, z: 4, axis: 'x', dir: 1, speed: 10, color: '#f2f4f7', style: 'sedan' },
      { x: 18, z: -4, axis: 'x', dir: -1, speed: 9, color: '#d93b2e', style: 'sedan' },
    ];

    for (const hs of heroSpawns) {
      this._createCar(hs.x, hs.z, hs.axis, hs.dir, hs.speed, hs.color, hs.style, !!hs.parked);
      idx++;
    }

    // Traffic across the rest of the road grid
    for (const rc of ROAD_CENTERS) {
      for (let k = 0; k < 2; k++) {
        const dir = k === 0 ? 1 : -1;
        const laneOffset = dir * 3.8;
        const zStart = (Math.random() - 0.5) * 200;
        if (Math.abs(rc) === 0 && Math.abs(zStart) < 42) continue;
        this._createCar(
          rc + laneOffset,
          zStart,
          'z',
          dir,
          7 + Math.random() * 5,
          CAR_COLORS[idx % CAR_COLORS.length],
          styles[idx % styles.length],
          false
        );
        idx++;
      }
      if (Math.abs(rc) <= 60) {
        for (let k = 0; k < 2; k++) {
          const dir = k === 0 ? 1 : -1;
          const laneOffset = -dir * 3.8;
          const xStart = (Math.random() - 0.5) * 200;
          if (Math.abs(rc) === 0 && Math.abs(xStart) < 30) continue;
          this._createCar(
            xStart,
            rc + laneOffset,
            'x',
            dir,
            7 + Math.random() * 5,
            CAR_COLORS[idx % CAR_COLORS.length],
            styles[idx % styles.length],
            false
          );
          idx++;
        }
      }
    }

    // Parked cars along curbs on central avenue
    const parkedSpots = [
      { x: -6.1, z: -22, axis: 'z', dir: 1 },
      { x: 6.1, z: 22, axis: 'z', dir: -1 },
      { x: -6.1, z: 46, axis: 'z', dir: 1 },
      { x: 6.1, z: -42, axis: 'z', dir: -1 },
      { x: -66.1, z: 18, axis: 'z', dir: 1 },
      { x: 66.1, z: -18, axis: 'z', dir: -1 },
    ];
    for (const ps of parkedSpots) {
      this._createCar(
        ps.x,
        ps.z,
        ps.axis,
        ps.dir,
        0,
        CAR_COLORS[idx % CAR_COLORS.length],
        styles[idx % styles.length],
        true
      );
      idx++;
    }
  }

  _createCar(x, z, axis, dir, speed, colorHex, style, parked) {
    const group = new THREE.Group();
    const parts = buildSplitCarMeshes(colorHex, style);
    group.add(parts.frontHalf, parts.rearHalf);

    let yaw = 0;
    if (axis === 'z') yaw = dir > 0 ? 0 : Math.PI;
    else yaw = dir > 0 ? Math.PI / 2 : -Math.PI / 2;

    group.position.set(x, 0, z);
    group.rotation.y = yaw;
    this.scene.add(group);

    this.cars.push({
      group,
      ...parts,
      axis,
      dir,
      speed,
      baseSpeed: speed,
      parked,
      alive: true,
      sliced: false,
      heat: 0,
      ignited: false,
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      freePhysics: false,
      smokeTimer: 0,
    });
  }

  _spawnNPCs() {
    const zones = this.city.sidewalkWalkZones;
    // Place guaranteed lively pedestrians right around central avenue sidewalks!
    const heroNpcSpots = [
      { x: -10.5, z: 8 },
      { x: -10.8, z: 13 },
      { x: -10.2, z: 19 },
      { x: 10.6, z: 9 },
      { x: 10.4, z: 16 },
      { x: 10.8, z: 22 },
      { x: -10.6, z: -6 },
      { x: 10.5, z: -8 },
      { x: -14.5, z: 10.2 },
      { x: 14.5, z: 10.4 },
    ];

    for (const s of heroNpcSpots) {
      this._createNPC(s.x, s.z);
    }

    for (let i = 0; i < 42; i++) {
      const z = zones[i % zones.length];
      const side = Math.floor(Math.random() * 4);
      let x, pz;
      if (side === 0) { x = z.minX; pz = z.minZ + Math.random() * (z.maxZ - z.minZ); }
      else if (side === 1) { x = z.maxX; pz = z.minZ + Math.random() * (z.maxZ - z.minZ); }
      else if (side === 2) { pz = z.minZ; x = z.minX + Math.random() * (z.maxX - z.minX); }
      else { pz = z.maxZ; x = z.minX + Math.random() * (z.maxX - z.minX); }
      this._createNPC(x, pz, z);
    }
  }

  _createNPC(x, z, zone = null) {
    const g = new THREE.Group();
    const shirt = new THREE.MeshStandardMaterial({
      color: NPC_SHIRTS[Math.floor(Math.random() * NPC_SHIRTS.length)],
      roughness: 0.78,
    });
    const pants = new THREE.MeshStandardMaterial({
      color: NPC_PANTS[Math.floor(Math.random() * NPC_PANTS.length)],
      roughness: 0.85,
    });
    const skin = new THREE.MeshStandardMaterial({
      color: NPC_SKINS[Math.floor(Math.random() * NPC_SKINS.length)],
      roughness: 0.68,
    });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), shirt);
    torso.position.y = 1.12;
    torso.castShadow = true;
    g.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 8, 7), skin);
    head.position.y = 1.56;
    head.castShadow = true;
    g.add(head);

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.72, 0.16), pants);
    legL.position.set(-0.11, 0.44, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.11;
    g.add(legL, legR);

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), shirt);
    armL.position.set(-0.29, 1.12, 0);
    const armR = armL.clone();
    armR.position.x = 0.29;
    g.add(armL, armR);

    g.position.set(x, SIDEWALK_HEIGHT, z);
    this.scene.add(g);

    const angle = Math.random() > 0.5 ? 0 : Math.PI;
    this.npcs.push({
      group: g,
      legL,
      legR,
      armL,
      armR,
      zone,
      dirX: Math.sin(angle),
      dirZ: Math.cos(angle),
      speed: 1.5 + Math.random() * 1.1,
      walkPhase: Math.random() * Math.PI * 2,
      state: 'walk', // walk | panic | grabbed | thrown | down
      panicTimer: 0,
      vel: new THREE.Vector3(),
      angVel: new THREE.Vector3(),
      downTimer: 0,
      alive: true,
    });
  }

  /**
   * Cleanly slice a car into two glowing halves flying apart with physics & sparks!
   */
  sliceCar(car, slashOrigin, slashForward) {
    if (!car || !car.alive || car.sliced) return false;
    car.alive = false;
    car.sliced = true;

    const worldPos = car.group.position.clone();
    const worldQuat = car.group.getWorldQuaternion(new THREE.Quaternion());
    const carFwd = new THREE.Vector3(0, 0, 1).applyQuaternion(worldQuat);
    const carRight = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQuat);

    // Reveal glowing molten cross-section caps!
    car.fCap.visible = true;
    car.rCap.visible = true;

    // Detach both halves cleanly into world space
    car.group.updateMatrixWorld(true);
    const frontHalf = car.frontHalf;
    const rearHalf = car.rearHalf;

    const fPos = new THREE.Vector3();
    const fQuat = new THREE.Quaternion();
    frontHalf.getWorldPosition(fPos);
    frontHalf.getWorldQuaternion(fQuat);

    const rPos = new THREE.Vector3();
    const rQuat = new THREE.Quaternion();
    rearHalf.getWorldPosition(rPos);
    rearHalf.getWorldQuaternion(rQuat);

    this.scene.remove(car.group);
    this.scene.add(frontHalf, rearHalf);
    frontHalf.position.copy(fPos);
    frontHalf.quaternion.copy(fQuat);
    rearHalf.position.copy(rPos);
    rearHalf.quaternion.copy(rQuat);

    const launchFwd = slashForward ? slashForward.clone().normalize() : carRight.clone();

    // Front half blasts forward & left/up
    const fVel = carFwd.clone().multiplyScalar(8.5)
      .addScaledVector(launchFwd, 6.2)
      .addScaledVector(carRight, -3.5)
      .add(new THREE.Vector3(0, 8.8, 0));

    // Rear half blasts backward & right/up
    const rVel = carFwd.clone().multiplyScalar(-8.5)
      .addScaledVector(launchFwd, 5.4)
      .addScaledVector(carRight, 3.8)
      .add(new THREE.Vector3(0, 7.6, 0));

    this.carHalves.push(
      {
        mesh: frontHalf,
        cutMat: car.cutMat,
        vel: fVel,
        angVel: new THREE.Vector3((Math.random() - 0.5) * 6, 3.8, (Math.random() - 0.5) * 5.2),
        age: 0,
        smokeTimer: 0,
      },
      {
        mesh: rearHalf,
        cutMat: car.cutMat,
        vel: rVel,
        angVel: new THREE.Vector3((Math.random() - 0.5) * 6, -4.1, (Math.random() - 0.5) * 5.2),
        age: 0,
        smokeTimer: 0,
      }
    );

    // Big cinematic spark fountain + smoke burst + shockwave ring
    const sparkOrigin = worldPos.clone().add(new THREE.Vector3(0, 0.9, 0));
    this.vfx.spawnSparks(sparkOrigin, 34, 17);
    this.vfx.spawnSmoke(sparkOrigin, 8, 1.35, true);
    this.vfx.spawnDebris(sparkOrigin, 7, 13);
    this.vfx.spawnShockwave(worldPos, 6.8, '#ffae45', true);
    this.audio.playSlash(true);

    // Scare nearby pedestrians
    this.panicNearby(worldPos, 24);
    return true;
  }

  /**
   * Ignite/explode a car from laser beams or massive impact.
   */
  explodeCar(car, onScore) {
    if (!car || !car.alive) return false;
    const pos = car.group.position.clone().add(new THREE.Vector3(0, 0.85, 0));

    // Also split it into charred flying halves for maximum spectacle!
    car.bodyMat.color.multiplyScalar(0.32);
    car.bodyMat.roughness = 0.92;
    this.sliceCar(car, pos, new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5));

    // Override halves to fly outward even harder!
    const lastA = this.carHalves[this.carHalves.length - 2];
    const lastB = this.carHalves[this.carHalves.length - 1];
    if (lastA && lastB) {
      lastA.vel.y += 6.5;
      lastB.vel.y += 5.5;
    }

    this.vfx.spawnExplosion(pos, 1.25);
    this.vfx.spawnScorch(new THREE.Vector3(pos.x, 0.05, pos.z), new THREE.Vector3(0, 1, 0));
    this.audio.playExplosion(1.1);
    this.panicNearby(pos, 32);

    // Blast wave launches nearby NPCs and jolts nearby cars!
    for (const n of this.npcs) {
      if (n.state === 'grabbed') continue;
      const d = n.group.position.distanceTo(pos);
      if (d < 15) {
        const push = n.group.position.clone().sub(pos).normalize();
        push.y = 0.72;
        this.launchNPC(n, push.multiplyScalar(22 * (1 - d / 17)));
      }
    }
    for (const other of this.cars) {
      if (!other.alive) continue;
      const d = other.group.position.distanceTo(pos);
      if (d < 14 && d > 0.2) {
        const push = other.group.position.clone().sub(pos).normalize();
        other.freePhysics = true;
        other.vel.add(new THREE.Vector3(push.x * 13, 6.5, push.z * 13));
        other.angVel.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
      }
    }

    if (onScore) onScore(400, 'CAR EXPLODED', true);
    return true;
  }

  launchNPC(npc, velocity) {
    if (!npc) return;
    npc.state = 'thrown';
    npc.vel.copy(velocity);
    npc.angVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 14);
    npc.downTimer = 0;
  }

  panicNearby(pos, radius = 20) {
    for (const n of this.npcs) {
      if (n.state === 'grabbed' || n.state === 'thrown') continue;
      const dx = n.group.position.x - pos.x;
      const dz = n.group.position.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius && dist > 0.1) {
        n.state = 'panic';
        n.panicTimer = 4.5 + Math.random() * 2.5;
        n.dirX = dx / dist;
        n.dirZ = dz / dist;
      }
    }
  }

  findCarForSlash(playerPos, forwardDir, maxRange = 6.8) {
    let best = null;
    let bestScore = Infinity;
    for (const c of this.cars) {
      if (!c.alive) continue;
      const to = c.group.position.clone().sub(playerPos);
      const dist = to.length();
      if (dist > maxRange) continue;
      const flat = new THREE.Vector3(to.x, 0, to.z).normalize();
      const dot = flat.dot(new THREE.Vector3(forwardDir.x, 0, forwardDir.z).normalize());
      if (dist < 3.4 || dot > 0.18) {
        const s = dist - dot * 2.0;
        if (s < bestScore) {
          bestScore = s;
          best = c;
        }
      }
    }
    return best;
  }

  findBestGrabNPC(aimRay, playerPos, maxRange = 24) {
    let best = null;
    let bestScore = Infinity;
    const p = new THREE.Vector3();

    for (const n of this.npcs) {
      if (n.state === 'grabbed' || !n.alive) continue;
      p.copy(n.group.position).add(new THREE.Vector3(0, 1.0, 0));
      const distPlayer = p.distanceTo(playerPos);
      if (distPlayer > maxRange) continue;

      const distRay = aimRay.distanceToPoint(p);
      // Generous magnetic lock-on cone so grabbing moving pedestrians feels effortless & badass!
      if (distRay < 2.6 + distPlayer * 0.08) {
        const score = distRay * 3.0 + distPlayer * 0.18;
        if (score < bestScore) {
          bestScore = score;
          best = n;
        }
      }
    }
    return best;
  }

  update(dt, playerPos, onScore, doom = null, onDoomDefeat = null) {
    // Update intact cars
    for (const c of this.cars) {
      if (!c.alive) continue;

      if (c.freePhysics) {
        c.vel.y -= 24 * dt;
        c.group.position.addScaledVector(c.vel, dt);
        c.group.rotation.x += c.angVel.x * dt;
        c.group.rotation.y += c.angVel.y * dt;
        c.group.rotation.z += c.angVel.z * dt;
        const cTilt = Math.abs(Math.sin(c.group.rotation.x)) + Math.abs(Math.sin(c.group.rotation.z));
        const minCarY = Math.min(0.68, cTilt * 0.45);
        if (c.group.position.y < minCarY) {
          c.group.position.y = minCarY;
          if (Math.abs(c.vel.y) > 3.5) {
            c.vel.y = Math.abs(c.vel.y) * 0.35;
            this.audio.playImpact(0.5);
            this.vfx.spawnSparks(c.group.position.clone().add(new THREE.Vector3(0, 0.3, 0)), 6, 6);
          } else {
            c.vel.y = 0;
            c.vel.x *= 0.85;
            c.vel.z *= 0.85;
            c.angVel.multiplyScalar(0.84);
            c.group.rotation.x *= 0.88;
            c.group.rotation.z *= 0.88;
            if (c.vel.lengthSq() < 0.25 && cTilt < 0.08) {
              c.group.position.y = 0;
              c.group.rotation.x = 0;
              c.group.rotation.z = 0;
              c.freePhysics = false;
            }
          }
        }
        resolveBuildingHorizontal(c.group.position, 1.5, this.city.colliders, 1.5);
      } else if (!c.parked && c.speed > 0.1) {
        // Gentle traffic AI movement
        if (c.axis === 'z') {
          c.group.position.z += c.dir * c.speed * dt;
          if (c.group.position.z > CITY_LIMIT) c.group.position.z = -CITY_LIMIT;
          if (c.group.position.z < -CITY_LIMIT) c.group.position.z = CITY_LIMIT;
        } else {
          c.group.position.x += c.dir * c.speed * dt;
          if (c.group.position.x > CITY_LIMIT) c.group.position.x = -CITY_LIMIT;
          if (c.group.position.x < -CITY_LIMIT) c.group.position.x = CITY_LIMIT;
        }
      }

      // If heated by lasers, emit sizzling smoke/embers and cool down slowly when unhit
      if (c.heat > 0) {
        c.smokeTimer -= dt;
        if (c.smokeTimer <= 0) {
          c.smokeTimer = 0.12;
          this.vfx.spawnSmoke(c.group.position.clone().add(new THREE.Vector3(0, 1.1, 0)), 1, 0.85, true);
        }
        c.bodyMat.emissive.set('#ff4e14');
        c.bodyMat.emissiveIntensity = c.heat * 1.45;
        if (c.heat >= 1.0) {
          this.explodeCar(c, onScore);
          continue;
        }
        c.heat = Math.max(0, c.heat - dt * 0.22);
      }
    }

    // Update sliced flying car halves
    for (let i = this.carHalves.length - 1; i >= 0; i--) {
      const h = this.carHalves[i];
      h.age += dt;
      h.vel.y -= 24 * dt;
      h.mesh.position.addScaledVector(h.vel, dt);
      h.mesh.rotation.x += h.angVel.x * dt;
      h.mesh.rotation.y += h.angVel.y * dt;
      h.mesh.rotation.z += h.angVel.z * dt;

      // Prevent flipped/sideways car halves from sinking into asphalt
      const tilt = Math.abs(Math.sin(h.mesh.rotation.x)) + Math.abs(Math.sin(h.mesh.rotation.z));
      const minFloorY = 0.08 + Math.min(0.62, tilt * 0.42);
      if (h.mesh.position.y < minFloorY) {
        h.mesh.position.y = minFloorY;
        if (Math.abs(h.vel.y) > 2.2) {
          h.vel.y = Math.abs(h.vel.y) * 0.34;
          h.vel.x *= 0.72;
          h.vel.z *= 0.72;
          h.angVel.multiplyScalar(0.65);
          this.audio.playImpact(0.45);
          this.vfx.spawnSparks(h.mesh.position.clone().add(new THREE.Vector3(0, 0.2, 0)), 5, 6);
        } else {
          h.vel.y = 0;
          h.vel.x *= 0.88;
          h.vel.z *= 0.88;
          h.angVel.multiplyScalar(0.75);
        }
      }

      const res = resolveBuildingHorizontal(h.mesh.position, 1.1, this.city.colliders, 1.2);
      if (res.hitWall) {
        h.vel.x *= -0.4;
        h.vel.z *= -0.4;
        this.vfx.spawnSparks(h.mesh.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 4, 5);
      }

      // Cool down molten glowing cut face over 6 seconds
      if (h.cutMat && h.age < 7) {
        h.cutMat.emissiveIntensity = Math.max(0.15, 2.2 * (1 - h.age / 7));
      }

      // Rising wisp of smoke from hot sliced car edge
      h.smokeTimer -= dt;
      if (h.age < 12 && h.smokeTimer <= 0) {
        h.smokeTimer = 0.28 + Math.random() * 0.2;
        this.vfx.spawnSmoke(h.mesh.position.clone().add(new THREE.Vector3(0, 0.7, 0)), 1, 0.72, true);
      }

      // Clean up oldest halves after 38s to keep city crisp at 60 FPS
      if (h.age > 38) {
        this.scene.remove(h.mesh);
        this.carHalves.splice(i, 1);
      }
    }

    // Update NPCs
    for (const n of this.npcs) {
      if (n.state === 'grabbed') {
        // Flail limbs wildly while held in mechanical claw!
        n.walkPhase += dt * 22;
        n.legL.rotation.x = Math.sin(n.walkPhase) * 0.7;
        n.legR.rotation.x = -Math.sin(n.walkPhase) * 0.7;
        n.armL.rotation.x = -2.2 + Math.cos(n.walkPhase * 1.1) * 0.5;
        n.armR.rotation.x = -2.2 - Math.cos(n.walkPhase * 1.1) * 0.5;
        continue;
      }

      if (n.state === 'thrown') {
        n.vel.y -= 22 * dt;
        n.group.position.addScaledVector(n.vel, dt);
        n.group.rotation.x += n.angVel.x * dt;
        n.group.rotation.y += n.angVel.y * dt;
        n.group.rotation.z += n.angVel.z * dt;

        // Bowling check against other NPCs!
        for (const other of this.npcs) {
          if (other === n || other.state === 'grabbed' || other.state === 'thrown') continue;
          if (other.group.position.distanceToSquared(n.group.position) < 1.8) {
            const kDir = other.group.position.clone().sub(n.group.position).normalize();
            kDir.y = 0.65;
            this.launchNPC(other, kDir.multiplyScalar(11));
            this.audio.playImpact(0.4);
            if (onScore) onScore(75, 'STRIKE!', false);
          }
        }

        // Slamming thrown NPC into a car dents/launches it slightly with sparks!
        for (const car of this.cars) {
          if (!car.alive) continue;
          if (car.group.position.distanceToSquared(n.group.position) < 6.2 && Math.abs(n.group.position.y - car.group.position.y) < 2.1) {
            const spd = n.vel.length();
            if (spd > 9) {
              car.freePhysics = true;
              car.vel.addScaledVector(n.vel, 0.25);
              car.vel.y += 2.2;
              this.vfx.spawnSparks(n.group.position.clone(), 12, 9);
              this.audio.playImpact(0.9);
              n.vel.multiplyScalar(-0.35);
              if (onScore) onScore(150, 'CAR IMPACT', false);
            }
          }
        }

        // Slamming a thrown pedestrian directly into Dr. Doom!
        if (doom && doom.alive) {
          const dc = doom.getCenter(new THREE.Vector3());
          if (n.group.position.distanceTo(dc) < 2.8) {
            const kd = n.vel.clone().normalize();
            const res = doom.takeDamage(180, n.group.position.clone(), kd, onDoomDefeat, true);
            n.vel.multiplyScalar(-0.45);
            n.vel.y += 4;
            this.vfx.spawnSparks(n.group.position.clone(), 16, 13);
            this.vfx.spawnShockwave(dc, 5.2, '#ffcf6e', false);
            this.audio.playImpact(1.0);
            if (onScore) onScore(res.shieldBroken ? 320 : 200, res.shieldBroken ? 'SHIELD BROKEN!' : 'DOOM SLAM!', true);
          }
        }

        const wallHit = resolveBuildingHorizontal(n.group.position, 0.48, this.city.colliders, 1.5);
        if (wallHit.hitWall) {
          const vn = n.vel.x * wallHit.nx + n.vel.z * wallHit.nz;
          if (vn < 0) {
            n.vel.x -= 1.5 * vn * wallHit.nx;
            n.vel.z -= 1.5 * vn * wallHit.nz;
          }
          n.vel.multiplyScalar(0.55);
          this.vfx.spawnSmoke(n.group.position.clone(), 3, 0.55, false);
          this.audio.playImpact(0.75);
        }

        if (n.group.position.y <= SIDEWALK_HEIGHT) {
          n.group.position.y = SIDEWALK_HEIGHT;
          if (Math.abs(n.vel.y) > 4.2) {
            n.vel.y = Math.abs(n.vel.y) * 0.34;
            n.vel.x *= 0.65;
            n.vel.z *= 0.65;
            this.vfx.spawnSmoke(n.group.position.clone(), 3, 0.5, false);
            this.audio.playImpact(0.6);
          } else {
            n.state = 'down';
            n.downTimer = 2.4;
            n.vel.set(0, 0, 0);
            n.group.rotation.set(Math.PI / 2, n.group.rotation.y, 0);
          }
        }
        continue;
      }

      if (n.state === 'down') {
        n.downTimer -= dt;
        if (n.downTimer <= 0) {
          n.group.rotation.set(0, n.group.rotation.y, 0);
          n.state = 'panic';
          n.panicTimer = 3.5;
        }
        continue;
      }

      // Walk or Panic run
      const isPanic = n.state === 'panic';
      const spd = isPanic ? 5.6 : n.speed;
      if (isPanic) {
        n.panicTimer -= dt;
        if (n.panicTimer <= 0) n.state = 'walk';
      }

      n.group.position.x += n.dirX * spd * dt;
      n.group.position.z += n.dirZ * spd * dt;
      n.group.position.y = SIDEWALK_HEIGHT;
      n.group.rotation.y = Math.atan2(n.dirX, n.dirZ);

      // Keep inside city & sidewalk block bounds if strolling
      if (n.zone && !isPanic) {
        const z = n.zone;
        const margin = 0.4;
        if (
          n.group.position.x < z.minX - margin ||
          n.group.position.x > z.maxX + margin ||
          n.group.position.z < z.minZ - margin ||
          n.group.position.z > z.maxZ + margin
        ) {
          // Turn cleanly around sidewalk corner
          n.group.position.x = Math.max(z.minX, Math.min(z.maxX, n.group.position.x));
          n.group.position.z = Math.max(z.minZ, Math.min(z.maxZ, n.group.position.z));
          const tmp = n.dirX;
          n.dirX = -n.dirZ;
          n.dirZ = tmp;
        }
      } else {
        if (Math.abs(n.group.position.x) > CITY_LIMIT - 8) n.dirX *= -1;
        if (Math.abs(n.group.position.z) > CITY_LIMIT - 8) n.dirZ *= -1;
      }

      const wh = resolveBuildingHorizontal(n.group.position, 0.4, this.city.colliders, 1.5);
      if (wh.hitWall) {
        n.dirX = wh.nx;
        n.dirZ = wh.nz;
      }

      // Limb walk/run animation
      n.walkPhase += dt * (isPanic ? 15 : 6.2);
      const sw = Math.sin(n.walkPhase) * (isPanic ? 0.72 : 0.42);
      n.legL.rotation.x = sw;
      n.legR.rotation.x = -sw;
      n.armL.rotation.x = isPanic ? -2.4 + sw * 0.4 : -sw * 0.6;
      n.armR.rotation.x = isPanic ? -2.4 - sw * 0.4 : sw * 0.6;
    }
  }
}
