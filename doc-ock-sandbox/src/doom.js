import * as THREE from 'three';
import { createGlowSpriteTexture } from './textures.js';
import { CITY_LIMIT, resolveBuildingHorizontal } from './city.js';

const _vTmp = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * Generates a crisp emerald arcane rune ring canvas texture for Dr. Doom's
 * mystic hover sigil, portals, teleport flashes, and ground eruption traps.
 */
function createArcaneRuneTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.translate(128, 128);
  ctx.strokeStyle = '#38ff9c';
  ctx.shadowColor = '#1eff80';
  ctx.shadowBlur = 12;

  // Outer rings
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 88, 0, Math.PI * 2);
  ctx.stroke();

  // Inner hexagram (two rotated triangles)
  for (let t = 0; t < 2; t++) {
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + t * Math.PI;
      const x = Math.cos(a) * 84;
      const y = Math.sin(a) * 84;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Radial rune ticks
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 90, Math.sin(a) * 90);
    ctx.lineTo(Math.cos(a) * 106, Math.sin(a) * 106);
    ctx.stroke();
  }

  // Inner bright core ring
  ctx.strokeStyle = '#e8ff9c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dr. Doom Boss Character & Magical Powers AI:
 * - Iconic Latverian titanium armor, iron mask with glowing emerald eyes,
 *   royal emerald cloak & deep hood, golden clasps, arcane rune belt.
 * - Full arsenal of magical powers:
 *   1. Mystic Eldritch Bolts (homing-assisted plasma spheres)
 *   2. Doom Chain Lightning (jagged emerald 3D lightning bolts)
 *   3. Arcane Sorcerer Beam (sustained emerald-gold beam clashing with lasers!)
 *   4. Mystic Force-Field Shield (hexagonal energy dome blocking hits until broken)
 *   5. Arcane Teleport Blink (vanishes through rune portal to flank player)
 *   6. Rune Sigil Eruption (spawns pulsing emerald traps that erupt into sky pillars)
 */
export class DrDoomBoss {
  constructor(scene, city, vfx, audio) {
    this.scene = scene;
    this.city = city;
    this.vfx = vfx;
    this.audio = audio;

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.runeTex = createArcaneRuneTexture();
    this.greenGlowTex = createGlowSpriteTexture('#e6fff0', 'rgba(40,255,140,0.88)', 'rgba(10,160,70,0)');

    this._buildMaterials();
    this._buildModel();
    this._buildMagicFXPools();

    // Boss stats & combat state
    this.maxHp = 1200;
    this.hp = this.maxHp;
    this.maxShield = 380;
    this.shield = this.maxShield;
    this.alive = true;
    this.respawnTimer = 0;
    this.level = 1;
    this.defeats = 0;

    this.pos = new THREE.Vector3(0, 4.2, 26);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI; // facing Doc Ock at spawn
    this.hoverBaseY = 4.5;
    this.time = 0;
    this.staggerTimer = 0;
    this.hitFlashTimer = 0;

    // AI attack choreography
    this.state = 'hover'; // hover | cast_bolts | lightning | beam | runes | teleport
    this.stateTimer = 0;
    this.attackCooldown = 2.4;
    this.boltBurstLeft = 0;
    this.boltTimer = 0;
    this.activePowerLabel = '';
    this.shieldActive = false;
    this.shieldFlash = 0;
    this.shieldCooldown = 9.0;
    this.lastPattern = -1;

    // Active projectiles, runes, pillars, and lightning bolts
    this.bolts = [];
    this.runes = [];
    this.pillars = [];
    this.lightningTimer = 0;
    this.teleportFlashTimer = 0;

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
  }

  _buildMaterials() {
    this.armorMat = new THREE.MeshStandardMaterial({
      color: '#cfd8e0',
      metalness: 0.94,
      roughness: 0.19,
    });
    this.darkArmorMat = new THREE.MeshStandardMaterial({
      color: '#39424b',
      metalness: 0.85,
      roughness: 0.32,
    });
    this.cloakMat = new THREE.MeshStandardMaterial({
      color: '#0e6b3d', // Iconic royal Latverian emerald green
      roughness: 0.62,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    this.cloakTrimMat = new THREE.MeshStandardMaterial({
      color: '#0a4a2a',
      roughness: 0.72,
      metalness: 0.08,
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: '#e6b843',
      metalness: 0.92,
      roughness: 0.22,
    });
    this.eyeGlowMat = new THREE.MeshBasicMaterial({
      color: '#5dffad',
    });
    this.magicCoreMat = new THREE.MeshBasicMaterial({
      color: '#d9ffe8',
    });
    this.magicOuterMat = new THREE.MeshBasicMaterial({
      color: '#22ff88',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  _buildModel() {
    this.bodyGroup = new THREE.Group();
    this.bodyGroup.scale.setScalar(1.16); // Imposing villain presence
    this.group.add(this.bodyGroup);

    // Armored Torso & Tunic
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.27, 0.72, 10), this.armorMat);
    chest.position.y = 1.24;
    chest.scale.set(1.16, 1, 0.82);
    chest.castShadow = true;
    this.bodyGroup.add(chest);

    const tunicTop = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.31, 0.34, 10), this.cloakMat);
    tunicTop.position.y = 1.38;
    tunicTop.scale.set(1.14, 1, 0.84);
    this.bodyGroup.add(tunicTop);

    // Waist belt & glowing emerald buckle
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.48), this.darkArmorMat);
    belt.position.y = 0.88;
    this.bodyGroup.add(belt);
    const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8), this.goldMat);
    buckle.rotation.x = Math.PI / 2;
    buckle.position.set(0, 0.88, 0.25);
    this.bodyGroup.add(buckle);
    const buckleGem = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), this.eyeGlowMat);
    buckleGem.position.set(0, 0.88, 0.28);
    this.bodyGroup.add(buckleGem);

    // Royal tunic tabard flaps around waist
    const tabardFront = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.64, 0.05), this.cloakMat);
    tabardFront.position.set(0, 0.56, 0.23);
    const tabardBack = tabardFront.clone();
    tabardBack.position.z = -0.23;
    this.bodyGroup.add(tabardFront, tabardBack);

    // Twin Gold Cloak Medallion Clasps & Chain
    for (const side of [-1, 1]) {
      const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 12), this.goldMat);
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(side * 0.26, 1.54, 0.25);
      this.bodyGroup.add(clasp);

      // Layered armor pauldrons
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), this.armorMat);
      pauldron.scale.set(1.15, 0.72, 1.0);
      pauldron.position.set(side * 0.42, 1.56, 0);
      pauldron.castShadow = true;
      this.bodyGroup.add(pauldron);
    }

    // Articulated Flowing Emerald Cape (3 layered panels fluttering dramatically!)
    this.capePanels = [];
    const capeDefs = [
      { x: 0, w: 0.92, h: 1.56, rotY: 0 },
      { x: -0.36, w: 0.52, h: 1.48, rotY: -0.28 },
      { x: 0.36, w: 0.52, h: 1.48, rotY: 0.28 },
    ];
    for (const cd of capeDefs) {
      const pivot = new THREE.Group();
      pivot.position.set(cd.x, 1.58, -0.24);
      pivot.rotation.y = cd.rotY;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(cd.w, cd.h, 0.05), this.cloakMat);
      mesh.position.y = -cd.h / 2;
      mesh.castShadow = true;
      pivot.add(mesh);
      this.bodyGroup.add(pivot);
      this.capePanels.push(pivot);
    }

    // Armored Arms & Glowing Magic Palm Gauntlets
    const makeArm = (side) => {
      const g = new THREE.Group();
      g.position.set(side * 0.44, 1.48, 0);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.36, 8), this.cloakTrimMat);
      upper.position.y = -0.18;
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.36, 8), this.armorMat);
      forearm.position.y = -0.5;
      forearm.castShadow = true;
      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), this.armorMat);
      palm.position.y = -0.7;

      const palmGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.greenGlowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.55,
        })
      );
      palmGlow.position.set(0, -0.72, 0.06);
      palmGlow.scale.set(0.65, 0.65, 1);

      g.add(upper, forearm, palm, palmGlow);
      return { group: g, palmGlow };
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);
    this.armL = armL.group;
    this.armR = armR.group;
    this.palmGlowL = armL.palmGlow;
    this.palmGlowR = armR.palmGlow;
    this.bodyGroup.add(this.armL, this.armR);

    // Armored Legs & Sabatons
    const makeLeg = (side) => {
      const g = new THREE.Group();
      g.position.set(side * 0.16, 0.84, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.72, 8), this.armorMat);
      leg.position.y = -0.36;
      leg.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.3), this.darkArmorMat);
      boot.position.set(0, -0.74, 0.04);
      g.add(leg, boot);
      return g;
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);
    this.bodyGroup.add(this.legL, this.legR);

    // Iconic Iron Mask & Royal Emerald Hood
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.78, 0);

    // Deep draped hood shell
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.74), this.cloakMat);
    hood.position.set(0, 0.04, -0.02);
    hood.rotation.x = -0.25;
    hood.scale.set(1.05, 1.12, 1.18);
    this.headGroup.add(hood);

    // Sculpted Iron Faceplate Mask
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.22), this.armorMat);
    mask.position.set(0, 0.0, 0.06);
    mask.castShadow = true;
    this.headGroup.add(mask);

    // Fierce metallic brow & chin jaw guard
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.12), this.darkArmorMat);
    brow.position.set(0, 0.075, 0.15);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.06), this.darkArmorMat);
    grille.position.set(0, -0.075, 0.165);
    this.headGroup.add(brow, grille);

    // Vivid glowing emerald eyes inside recessed mask slits
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.026, 0.03), this.eyeGlowMat);
    eyeL.position.set(-0.055, 0.032, 0.175);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.055;
    this.headGroup.add(eyeL, eyeR);

    this.bodyGroup.add(this.headGroup);

    // Rotating Mystic Arcane Hover Sigil right underneath Doom's feet
    this.hoverRune = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({
        map: this.runeTex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.hoverRune.rotation.x = -Math.PI / 2;
    this.hoverRune.position.y = -0.15;
    this.group.add(this.hoverRune);

    // Translucent Hexagonal Mystic Force-Field Shield Sphere
    this.shieldMat = new THREE.MeshBasicMaterial({
      color: '#2aff8d',
      wireframe: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(2.35, 1), this.shieldMat);
    this.shieldMesh.position.y = 1.45;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    this.shieldFillMat = new THREE.MeshBasicMaterial({
      color: '#19e67a',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldFill = new THREE.Mesh(new THREE.SphereGeometry(2.3, 18, 14), this.shieldFillMat);
    this.shieldFill.position.y = 1.45;
    this.shieldFill.visible = false;
    this.group.add(this.shieldFill);

    // Dynamic emerald casting PointLight
    this.magicLight = new THREE.PointLight('#2bff8c', 3.5, 22, 1.4);
    this.magicLight.position.set(0, 1.7, 0.6);
    this.group.add(this.magicLight);
  }

  _buildMagicFXPools() {
    // Shared geometries for projectiles & pillars
    this.boltGeo = new THREE.SphereGeometry(0.42, 10, 8);
    this.boltCoreGeo = new THREE.SphereGeometry(0.24, 8, 6);
    this.runeGeo = new THREE.PlaneGeometry(5.6, 5.6);
    this.pillarGeo = new THREE.CylinderGeometry(1.85, 2.35, 28, 14, 1, true);
    this.pillarGeo.translate(0, 14, 0);

    // Sustained emerald-gold Arcane Sorcerer Beam
    const beamCyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    beamCyl.translate(0, 0.5, 0);
    beamCyl.rotateX(Math.PI / 2);

    this.beamGroup = new THREE.Group();
    this.beamGroup.visible = false;
    this.beamCore = new THREE.Mesh(
      beamCyl,
      new THREE.MeshBasicMaterial({
        color: '#ebfff2',
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.beamSheath = new THREE.Mesh(
      beamCyl,
      new THREE.MeshBasicMaterial({
        color: '#19ff82',
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.beamGroup.add(this.beamCore, this.beamSheath);
    this.scene.add(this.beamGroup);

    // 3D Jagged Emerald Lightning Bolts
    this.lightningLines = [];
    for (let i = 0; i < 3; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3), 3));
      const line = new THREE.Line(
        geo,
        new THREE.LineBasicMaterial({
          color: i === 0 ? '#eafff3' : '#26ff8c',
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
        })
      );
      line.visible = false;
      this.scene.add(line);
      this.lightningLines.push(line);
    }
  }

  getCenter(out) {
    return out.set(this.pos.x, this.pos.y + 1.45, this.pos.z);
  }

  getHandWorldPos(side, out) {
    this.group.updateMatrixWorld(true);
    out.set(0, -0.72, 0.08);
    (side < 0 ? this.armL : this.armR).localToWorld(out);
    return out;
  }

  takeDamage(amount, hitPoint, knockDir, onDefeat, isHeavy = false) {
    if (!this.alive) return { hit: false, blocked: false };

    const hpPos = hitPoint || this.getCenter(new THREE.Vector3());

    // Shield absorbs damage first unless hit with massive force!
    if (this.shieldActive && this.shield > 0) {
      const shieldDmg = isHeavy ? amount * 1.65 : amount;
      this.shield -= shieldDmg;
      this.shieldFlash = 1.0;
      this.vfx.spawnSparks(hpPos, 6, 8);
      if (this.shield <= 0) {
        this.shield = 0;
        this.shieldActive = false;
        this.shieldCooldown = 12.0;
        this.staggerTimer = 1.1;
        this.audio.playShieldHit(true);
        this.vfx.spawnShockwave(this.getCenter(new THREE.Vector3()), 7.5, '#36ff98', false);
        this.vfx.spawnSparks(hpPos, 24, 15);
        return { hit: true, blocked: false, shieldBroken: true };
      }
      if (!isHeavy) {
        this.audio.playShieldHit(false);
        return { hit: true, blocked: true };
      }
    }

    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.14;

    if (knockDir) {
      this.vel.addScaledVector(knockDir, isHeavy ? 15 : 4.5);
    }
    if (isHeavy) {
      this.staggerTimer = 0.55;
      this.state = 'hover';
      this.beamGroup.visible = false;
      this.activePowerLabel = '';
    }

    if (this.hp <= 0) {
      this.defeat(onDefeat);
      return { hit: true, blocked: false, defeated: true };
    }
    return { hit: true, blocked: false };
  }

  defeat(onDefeat) {
    this.alive = false;
    this.defeats++;
    this.respawnTimer = 6.5;
    this.beamGroup.visible = false;
    for (const l of this.lightningLines) l.visible = false;
    this.clearProjectiles();

    const c = this.getCenter(new THREE.Vector3());
    this.vfx.spawnExplosion(c, 2.2);
    this.vfx.spawnShockwave(c, 19, '#2dff98', true);
    this.vfx.spawnShockwave(c, 15, '#e6ff99', false);
    this.audio.playExplosion(1.6);
    this.audio.playShieldHit(true);
    this.group.visible = false;

    if (onDefeat) onDefeat(this.defeats, this.level);
  }

  clearProjectiles() {
    for (const b of this.bolts) {
      this.scene.remove(b.mesh);
    }
    for (const r of this.runes) {
      this.scene.remove(r.mesh);
    }
    for (const p of this.pillars) {
      this.scene.remove(p.mesh);
    }
    this.bolts = [];
    this.runes = [];
    this.pillars = [];
  }

  respawnNear(playerPos) {
    this.level++;
    this.maxHp = 1200 + (this.level - 1) * 350;
    this.hp = this.maxHp;
    this.shield = this.maxShield;
    this.shieldActive = false;
    this.alive = true;
    this.state = 'hover';
    this.attackCooldown = 1.6;

    const angle = Math.random() * Math.PI * 2;
    this.pos.set(
      THREE.MathUtils.clamp(playerPos.x + Math.sin(angle) * 24, -CITY_LIMIT + 18, CITY_LIMIT - 18),
      Math.max(4.5, playerPos.y + 4.0),
      THREE.MathUtils.clamp(playerPos.z + Math.cos(angle) * 24, -CITY_LIMIT + 18, CITY_LIMIT - 18)
    );
    this.group.position.copy(this.pos);
    this.group.visible = true;
    this._spawnTeleportPortal(this.pos);
    this.audio.playMagicTeleport();
  }

  _spawnTeleportPortal(atPos) {
    this.vfx.spawnShockwave(atPos.clone(), 5.5, '#34ff98', true);
    this.vfx.spawnShockwave(atPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 4.2, '#e6ffb8', false);
    this.vfx.spawnSparks(atPos.clone().add(new THREE.Vector3(0, 1.4, 0)), 18, 12);
    this.teleportFlashTimer = 0.35;
  }

  _fireEldritchBolt(side, playerPos) {
    const start = this.getHandWorldPos(side, new THREE.Vector3());
    const target = playerPos.clone().add(new THREE.Vector3(0, 1.35, 0));
    const dir = target.sub(start).normalize();

    const g = new THREE.Group();
    const core = new THREE.Mesh(this.boltCoreGeo, this.magicCoreMat);
    const outer = new THREE.Mesh(this.boltGeo, this.magicOuterMat);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.greenGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.set(2.2, 2.2, 1);
    g.add(core, outer, halo);
    g.position.copy(start);
    this.scene.add(g);

    this.bolts.push({
      mesh: g,
      vel: dir.multiplyScalar(25),
      age: 0,
      maxAge: 4.2,
    });
    this.audio.playMagicCast(side < 0 ? 0.95 : 1.12);
    this.vfx.spawnSparks(start, 6, 6);
  }

  _updateLightningGeometry(start, end) {
    for (let li = 0; li < this.lightningLines.length; li++) {
      const line = this.lightningLines[li];
      const attr = line.geometry.attributes.position;
      const arr = attr.array;
      const count = 12;
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const jitter = i === 0 || i === count - 1 ? 0 : 1.15 + li * 0.45;
        arr[i * 3 + 0] = THREE.MathUtils.lerp(start.x, end.x, t) + (Math.random() - 0.5) * jitter;
        arr[i * 3 + 1] = THREE.MathUtils.lerp(start.y, end.y, t) + (Math.random() - 0.5) * jitter;
        arr[i * 3 + 2] = THREE.MathUtils.lerp(start.z, end.z, t) + (Math.random() - 0.5) * jitter;
      }
      attr.needsUpdate = true;
      line.visible = true;
    }
  }

  _spawnRuneTraps(playerPos) {
    // Drop 3 pulsing emerald magic circles around player's street/rooftop footprint!
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + Math.random() * 0.8;
      const dist = i === 0 ? 0.8 : 4.2 + Math.random() * 3.0;
      const rx = THREE.MathUtils.clamp(playerPos.x + Math.cos(angle) * dist, -CITY_LIMIT + 10, CITY_LIMIT - 10);
      const rz = THREE.MathUtils.clamp(playerPos.z + Math.sin(angle) * dist, -CITY_LIMIT + 10, CITY_LIMIT - 10);
      const ry = Math.max(0.26, playerPos.y * 0.0 + 0.28);

      const mat = new THREE.MeshBasicMaterial({
        map: this.runeTex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.runeGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(rx, ry, rz);
      mesh.scale.setScalar(0.35);
      this.scene.add(mesh);

      this.runes.push({
        mesh,
        mat,
        age: 0,
        delay: 0.95 + i * 0.18,
      });
    }
    this.audio.playMagicCast(0.68);
  }

  _chooseNextAttack(distToPlayer) {
    // Cycle smoothly through all 5 distinct offensive/mobility magical powers
    let pick;
    do {
      const r = Math.random();
      if (this.shieldCooldown <= 0 && !this.shieldActive && this.hp < this.maxHp * 0.78 && r < 0.28) {
        pick = 'shield';
      } else if (distToPlayer > 36 || r < 0.2) {
        pick = 'teleport';
      } else if (r < 0.44) {
        pick = 'cast_bolts';
      } else if (r < 0.64) {
        pick = 'lightning';
      } else if (r < 0.82) {
        pick = 'beam';
      } else {
        pick = 'runes';
      }
    } while (pick === this.lastPattern && Math.random() > 0.25);

    this.lastPattern = pick;
    this.state = pick;

    if (pick === 'shield') {
      this.shieldActive = true;
      this.shield = this.maxShield;
      this.activePowerLabel = 'MYSTIC SHIELD';
      this.stateTimer = 0.85;
      this.audio.playMagicCast(1.3);
      this.vfx.spawnShockwave(this.getCenter(new THREE.Vector3()), 6.0, '#2dff98', false);
    } else if (pick === 'cast_bolts') {
      this.activePowerLabel = 'ELDRITCH BOLTS';
      this.boltBurstLeft = 4;
      this.boltTimer = 0.15;
      this.stateTimer = 2.0;
    } else if (pick === 'lightning') {
      this.activePowerLabel = 'DOOM LIGHTNING';
      this.stateTimer = 0.95;
      this.lightningTimer = 0.52;
      this.audio.playMagicLightning();
    } else if (pick === 'beam') {
      this.activePowerLabel = 'ARCANE BEAM';
      this.stateTimer = 2.15;
      this.audio.playMagicCast(0.8);
    } else if (pick === 'runes') {
      this.activePowerLabel = 'RUNE ERUPTION';
      this.stateTimer = 1.6;
      this._spawnRuneTraps(this._lastPlayerPos || new THREE.Vector3());
    } else if (pick === 'teleport') {
      this.activePowerLabel = 'ARCANE BLINK';
      this.stateTimer = 0.4;
      this._spawnTeleportPortal(this.pos);
      this.audio.playMagicTeleport();
      const targetP = this._lastPlayerPos || new THREE.Vector3();
      const flankAngle = Math.random() * Math.PI * 2;
      const dist = 16 + Math.random() * 12;
      this.pos.set(
        THREE.MathUtils.clamp(targetP.x + Math.cos(flankAngle) * dist, -CITY_LIMIT + 14, CITY_LIMIT - 14),
        Math.max(4.0, targetP.y + 3.5 + Math.random() * 5.0),
        THREE.MathUtils.clamp(targetP.z + Math.sin(flankAngle) * dist, -CITY_LIMIT + 14, CITY_LIMIT - 14)
      );
      this.group.position.copy(this.pos);
      this._spawnTeleportPortal(this.pos);
    }
  }

  update(dt, playerPos, entities, onPlayerHit, isTitleIdle = false) {
    this.time += dt;
    this._lastPlayerPos = playerPos;

    if (!this.alive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0 && !isTitleIdle) {
        this.respawnNear(playerPos);
      }
      this._updateFX(dt, playerPos, entities, onPlayerHit);
      return;
    }

    // Rotate hover sigil beneath Doom
    this.hoverRune.rotation.z += dt * 1.4;
    this.hoverRune.material.opacity = 0.52 + Math.sin(this.time * 4) * 0.2;

    // Animated billowing emerald cape
    for (let i = 0; i < this.capePanels.length; i++) {
      const p = this.capePanels[i];
      p.rotation.x = 0.28 + Math.sin(this.time * 3.8 + i * 1.1) * 0.14;
    }

    // Shield dome fade/pulse
    if (this.shieldCooldown > 0) this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt * 4.5);

    this.shieldMesh.visible = this.shieldActive;
    this.shieldFill.visible = this.shieldActive;
    if (this.shieldActive) {
      this.shieldMesh.rotation.y += dt * 0.65;
      this.shieldMesh.rotation.x = Math.sin(this.time * 1.4) * 0.2;
      this.shieldMat.opacity = 0.28 + this.shieldFlash * 0.55 + Math.sin(this.time * 6) * 0.06;
      this.shieldFillMat.opacity = 0.08 + this.shieldFlash * 0.22;
    }

    // Brief white/green damage hit flash on armor
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      this.armorMat.emissive.set('#66ffaa');
      this.armorMat.emissiveIntensity = 1.4;
    } else {
      this.armorMat.emissive.set('#000000');
      this.armorMat.emissiveIntensity = 0;
    }

    // Title screen dramatic hovering stance facing Doc Ock down the boulevard
    if (isTitleIdle) {
      this.pos.set(0, 3.8 + Math.sin(this.time * 1.9) * 0.3, 13);
      this.group.position.copy(this.pos);
      this.group.rotation.y = Math.PI;
      this.armL.rotation.x = -0.35 + Math.sin(this.time * 2) * 0.08;
      this.armR.rotation.x = -0.35 - Math.sin(this.time * 2) * 0.08;
      this.armL.rotation.z = -0.25;
      this.armR.rotation.z = 0.25;
      this.beamGroup.visible = false;
      return;
    }

    // Always face Doc Ock menacingly
    const toPlayer = _vTmp.subVectors(playerPos, this.pos);
    const flatDist = Math.hypot(toPlayer.x, toPlayer.z);
    const targetYaw = Math.atan2(toPlayer.x, toPlayer.z);
    let diff = ((targetYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 7);
    this.group.rotation.y = this.yaw;

    // Gentle hover strafing around player at ideal boss-duel range (14–22m)
    if (this.staggerTimer > 0) {
      this.staggerTimer -= dt;
      this.vel.multiplyScalar(0.9);
      this.armL.rotation.x = -0.9;
      this.armR.rotation.x = -0.9;
      this.beamGroup.visible = false;
    } else {
      const orbitDir = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
      const desiredVel = new THREE.Vector3().addScaledVector(orbitDir, Math.sin(this.time * 0.72) * 6.5);
      if (flatDist > 21) desiredVel.addScaledVector(toPlayer.clone().setY(0).normalize(), 9.0);
      else if (flatDist < 11) desiredVel.addScaledVector(toPlayer.clone().setY(0).normalize(), -8.0);

      const targetY = Math.max(3.6, Math.min(34, playerPos.y + 3.2 + Math.sin(this.time * 1.6) * 1.1));
      desiredVel.y = (targetY - this.pos.y) * 2.8;

      this.vel.lerp(desiredVel, Math.min(1, dt * 4.0));
    }

    this.pos.addScaledVector(this.vel, dt);
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -CITY_LIMIT + 10, CITY_LIMIT - 10);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -CITY_LIMIT + 10, CITY_LIMIT - 10);
    this.pos.y = Math.max(1.2, Math.min(68, this.pos.y));
    resolveBuildingHorizontal(this.pos, 1.35, this.city.colliders, 2.2);
    this.group.position.copy(this.pos);

    // State Machine: Execute active magical powers!
    if (this.staggerTimer <= 0) {
      if (this.state === 'hover') {
        this.activePowerLabel = '';
        this.attackCooldown -= dt;
        this.armL.rotation.x = THREE.MathUtils.lerp(this.armL.rotation.x, -0.22, dt * 6);
        this.armR.rotation.x = THREE.MathUtils.lerp(this.armR.rotation.x, -0.22, dt * 6);
        this.armL.rotation.z = THREE.MathUtils.lerp(this.armL.rotation.z, -0.2, dt * 6);
        this.armR.rotation.z = THREE.MathUtils.lerp(this.armR.rotation.z, 0.2, dt * 6);
        this.beamGroup.visible = false;
        this.magicLight.intensity = THREE.MathUtils.lerp(this.magicLight.intensity, 3.0, dt * 5);

        if (this.attackCooldown <= 0) {
          this._chooseNextAttack(flatDist);
        }
      } else {
        this.stateTimer -= dt;
        this.magicLight.intensity = 7.5 + Math.sin(this.time * 24) * 2.5;

        if (this.state === 'cast_bolts') {
          this.armL.rotation.x = -1.45;
          this.armR.rotation.x = -1.45;
          this.boltTimer -= dt;
          if (this.boltTimer <= 0 && this.boltBurstLeft > 0) {
            this.boltTimer = 0.34;
            this._fireEldritchBolt(this.boltBurstLeft % 2 === 0 ? -1 : 1, playerPos);
            this.boltBurstLeft--;
          }
        } else if (this.state === 'lightning') {
          this.armR.rotation.x = -2.45;
          this.armL.rotation.x = -0.8;
          const hand = this.getHandWorldPos(1, new THREE.Vector3());
          const target = playerPos.clone().add(new THREE.Vector3(0, 1.4, 0));
          this._updateLightningGeometry(hand, target);
          this.lightningTimer -= dt;
          if (this.lightningTimer <= 0) {
            this.lightningTimer = 0.24;
            this.vfx.spawnSparks(target, 14, 14);
            this.vfx.spawnShockwave(playerPos.clone(), 4.5, '#3cff98', true);
            if (onPlayerHit) onPlayerHit(11, toPlayer.clone().normalize().multiplyScalar(-9), 'LIGHTNING HIT');
          }
        } else if (this.state === 'beam') {
          this.armL.rotation.x = -1.52;
          this.armR.rotation.x = -1.52;
          const chest = this.pos.clone().add(new THREE.Vector3(0, 1.55, 0));
          const aimP = playerPos.clone().add(new THREE.Vector3(0, 1.35, 0));
          const len = Math.max(0.5, chest.distanceTo(aimP));
          this.beamGroup.visible = true;
          this.beamGroup.position.copy(chest);
          this.beamGroup.lookAt(aimP);
          const pulse = 1 + Math.sin(this.time * 48) * 0.22;
          this.beamCore.scale.set(0.11 * pulse, 0.11 * pulse, len);
          this.beamSheath.scale.set(0.36 * pulse, 0.36 * pulse, len);
          // Continuous chip damage + sparks on player
          if (Math.random() < dt * 9) {
            this.vfx.spawnSparks(aimP, 3, 9);
            if (onPlayerHit) onPlayerHit(4.5, null, null);
          }
        } else if (this.state === 'runes' || this.state === 'shield') {
          this.armL.rotation.x = -2.25;
          this.armR.rotation.x = -2.25;
        }

        if (this.stateTimer <= 0) {
          this.state = 'hover';
          this.attackCooldown = Math.max(1.3, 2.5 - this.level * 0.16);
          this.beamGroup.visible = false;
          for (const l of this.lightningLines) l.visible = false;
        }
      }
    }

    // Palm glow flares brightly during attacks
    const pScale = this.state !== 'hover' ? 1.45 + Math.sin(this.time * 22) * 0.25 : 0.72;
    this.palmGlowL.scale.set(pScale, pScale, 1);
    this.palmGlowR.scale.set(pScale, pScale, 1);

    this._updateFX(dt, playerPos, entities, onPlayerHit);
  }

  _updateFX(dt, playerPos, entities, onPlayerHit) {
    // 1. Update Eldritch Bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.age += dt;
      // Gentle homing curve so dodging/flying feels exhilarating!
      if (b.age < 1.35) {
        _vDir.subVectors(playerPos.clone().add(new THREE.Vector3(0, 1.35, 0)), b.mesh.position).normalize();
        b.vel.lerp(_vDir.multiplyScalar(26), Math.min(1, dt * 2.2));
      }
      b.mesh.position.addScaledVector(b.vel, dt);

      const dPlayer = b.mesh.position.distanceTo(playerPos.clone().add(new THREE.Vector3(0, 1.3, 0)));
      if (dPlayer < 1.9) {
        this.vfx.spawnSparks(b.mesh.position.clone(), 16, 13);
        this.vfx.spawnShockwave(b.mesh.position.clone(), 4.2, '#34ff98', false);
        this.audio.playImpact(0.85);
        if (onPlayerHit) onPlayerHit(13, b.vel.clone().normalize().multiplyScalar(11), 'ELDRITCH BLAST');
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
        continue;
      }

      // Check car impact (sends cars flying with green explosion!)
      let hitSomething = false;
      for (const car of entities.cars) {
        if (!car.alive) continue;
        if (car.group.position.distanceToSquared(b.mesh.position) < 6.0) {
          car.freePhysics = true;
          car.vel.add(b.vel.clone().multiplyScalar(0.35)).add(new THREE.Vector3(0, 5.5, 0));
          this.vfx.spawnSparks(b.mesh.position.clone(), 14, 12);
          this.audio.playImpact(0.7);
          hitSomething = true;
          break;
        }
      }

      if (hitSomething || b.mesh.position.y < 0.25 || b.age > b.maxAge) {
        this.vfx.spawnShockwave(b.mesh.position.clone(), 3.2, '#2eff92', true);
        this.scene.remove(b.mesh);
        this.bolts.splice(i, 1);
      }
    }

    // 2. Update Ground Rune Traps -> Erupt into towering emerald pillars!
    for (let i = this.runes.length - 1; i >= 0; i--) {
      const r = this.runes[i];
      r.age += dt;
      r.mesh.rotation.z += dt * (2.5 + r.age * 4);
      const grow = Math.min(1, r.age / 0.35);
      r.mesh.scale.setScalar(0.3 + grow * 0.85);
      r.mat.opacity = 0.65 + Math.sin(r.age * 24) * 0.3;

      if (r.age >= r.delay) {
        const ep = r.mesh.position.clone();
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.runes.splice(i, 1);

        // Spawn towering vertical emerald eruption pillar!
        const pMat = new THREE.MeshBasicMaterial({
          color: '#2aff8d',
          transparent: true,
          opacity: 0.88,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const pillar = new THREE.Mesh(this.pillarGeo, pMat);
        pillar.position.copy(ep);
        this.scene.add(pillar);
        this.pillars.push({ mesh: pillar, mat: pMat, age: 0, dur: 0.58 });

        this.vfx.spawnShockwave(ep, 8.5, '#3aff9a', true);
        this.vfx.spawnSparks(ep.clone().add(new THREE.Vector3(0, 1.5, 0)), 22, 16);
        this.audio.playRuneEruption();

        // Check player hit inside eruption column
        const dx = playerPos.x - ep.x;
        const dz = playerPos.z - ep.z;
        if (Math.hypot(dx, dz) < 3.4 && playerPos.y < 24) {
          if (onPlayerHit) onPlayerHit(18, new THREE.Vector3(0, 14, 0), 'RUNE ERUPTION');
        }
        // Launch nearby cars & pedestrians skyward!
        for (const car of entities.cars) {
          if (!car.alive) continue;
          if (Math.hypot(car.group.position.x - ep.x, car.group.position.z - ep.z) < 6.0) {
            car.freePhysics = true;
            car.vel.y += 14;
            car.angVel.set(2, 3, -2);
          }
        }
        entities.panicNearby(ep, 22);
      }
    }

    // 3. Fade emerald pillars
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i];
      p.age += dt;
      const t = p.age / p.dur;
      if (t >= 1) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.pillars.splice(i, 1);
        continue;
      }
      p.mesh.scale.set(1 + t * 0.45, 1, 1 + t * 0.45);
      p.mat.opacity = (1 - t) * 0.85;
    }
  }
}
