import * as THREE from 'three';
import './style.css';
import {
  buildEnvironmentMap,
  buildCity,
  resolveBuildingHorizontal,
  getSupportHeight,
  CITY_LIMIT,
} from './city.js';
import { DocOckCharacter } from './tentacles.js';
import { EntityManager } from './entities.js';
import { VFXManager } from './vfx.js';
import { SoundEngine } from './audio.js';
import { DrDoomBoss } from './doom.js';

// --- DOM References ---
const canvas = document.getElementById('game-canvas');
const titleOverlay = document.getElementById('title-overlay');
const btnPlay = document.getElementById('btn-play');
const btnMute = document.getElementById('btn-mute');
const btnReset = document.getElementById('btn-reset');
const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');

const hudTop = document.getElementById('hud-top');
const hudControls = document.getElementById('hud-controls');
const hudCrosshair = document.getElementById('hud-crosshair');
const crosshairLabel = document.getElementById('crosshair-label');
const pointerHint = document.getElementById('pointer-hint');
const fxVignette = document.getElementById('fx-vignette');
const flashOverlay = document.getElementById('flash-overlay');

const modeBadge = document.getElementById('mode-badge');
const modeText = document.getElementById('mode-text');
const altChip = document.getElementById('alt-chip');
const altValue = document.getElementById('alt-value');
const spdChip = document.getElementById('spd-chip');
const spdValue = document.getElementById('spd-value');
const playerHpFill = document.getElementById('player-hp-fill');

const doomHud = document.getElementById('doom-hud');
const doomLvl = document.getElementById('doom-lvl');
const doomPower = document.getElementById('doom-power');
const doomHpFill = document.getElementById('doom-hp-fill');
const doomShieldFill = document.getElementById('doom-shield-fill');

const scoreValue = document.getElementById('score-value');
const comboBadge = document.getElementById('combo-badge');
const cntSliced = document.getElementById('cnt-sliced');
const cntBoom = document.getElementById('cnt-boom');
const cntThrown = document.getElementById('cnt-thrown');
const cntKo = document.getElementById('cnt-ko');
const eventFeed = document.getElementById('event-feed');

const ctrlGrabLbl = document.getElementById('ctrl-grab-lbl');
const ctrlGrab = document.getElementById('ctrl-grab');
const ctrlClimb = document.getElementById('ctrl-climb');
const ctrlFly = document.getElementById('ctrl-fly');
const ctrlSlice = document.getElementById('ctrl-slice');
const ctrlLaser = document.getElementById('ctrl-laser');

// --- Renderer, Scene, Camera ---
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#c89c78');
scene.fog = new THREE.FogExp2('#c4a48d', 0.0038);
scene.environment = buildEnvironmentMap(renderer);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 620);

// --- Game Systems ---
const audio = new SoundEngine();
const city = buildCity(scene);
const vfx = new VFXManager(scene);
const player = new DocOckCharacter(scene);
const entities = new EntityManager(scene, city, vfx, audio);
const doom = new DrDoomBoss(scene, city, vfx, audio);

// Initial heroic spawn on the wide sunlit central avenue facing traffic & skyline
const playerState = {
  pos: new THREE.Vector3(0, 0, -2),
  vel: new THREE.Vector3(),
  yaw: 0, // facing +Z down the boulevard toward oncoming cars & tall skyscrapers
  hp: 100,
  maxHp: 100,
  doomHitTimer: 0,
  onGround: true,
  isFlying: false,
  isClimbing: false,
  climbNormal: new THREE.Vector3(),
  climbCollider: null,
  grabbedNpc: null,
  grabStrikeTimer: 0,
  grabStrikeTarget: null,
  slashCooldown: 0,
  slashSide: 1,
  wasGrounded: true,
  stepTimer: 0,
  rotorParticleTimer: 0,
  laserFxTimer: 0,
  scorchTimer: 0,
};
player.setPosition(playerState.pos.x, playerState.pos.y, playerState.pos.z);
player.group.rotation.y = playerState.yaw;

// Camera state
const camState = {
  yaw: 0,        // orbits behind player (0 = looking toward +Z)
  pitch: 0.22,
  dist: 8.8,
  currentPos: new THREE.Vector3(0, 4.2, -11),
  currentLook: new THREE.Vector3(0, 2.2, 4),
  shake: 0,
  fov: 60,
};

// Gameplay & Score State
let gameStarted = false;
let hitstopTimer = 0;
let score = 0;
let combo = 0;
let comboTimer = 0;
let slicedCount = 0;
let boomCount = 0;
let thrownCount = 0;
let pointerLocked = false;
let titleAngle = 0;
let elapsedTime = 0;

// Input State
const keys = new Set();
let rmbHeld = false;
let lmbHeld = false;
let isDragging = false;
let lastPointerX = 0;
let lastPointerY = 0;

const raycaster = new THREE.Raycaster();
const _centerNDC = new THREE.Vector2(0, 0);
const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _aimPoint = new THREE.Vector3(0, 2, 20);
let aimHitNormal = new THREE.Vector3(0, 1, 0);
let aimHitSurface = null;
let aimHitCar = null;
let aimHitNpc = null;
let aimHitDoom = false;
let aimHasSurface = false;

function handleDoomDefeated(defeats, level) {
  hitstopTimer = 0.08;
  triggerFlash(0.75);
  addShake(1.25);
  cntKo.textContent = String(defeats);
  addScore(2000 * level, `DR. DOOM DEFEATED!`, true);
}

function handlePlayerHitByDoom(dmg, knockVec, label) {
  if (!gameStarted) return;
  playerState.hp = Math.max(0, playerState.hp - dmg);
  playerState.doomHitTimer = 0.24;
  addShake(dmg > 10 ? 0.45 : 0.14);

  if (knockVec && !playerState.isClimbing) {
    playerState.vel.add(knockVec);
  }
  if (label) {
    const toast = document.createElement('div');
    toast.className = 'event-toast hot';
    toast.style.borderRightColor = '#34ff98';
    toast.textContent = `${label} -${Math.round(dmg)}`;
    eventFeed.prepend(toast);
    while (eventFeed.children.length > 4) eventFeed.removeChild(eventFeed.lastChild);
    setTimeout(() => { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 1400);
  }
  if (playerState.hp <= 0) {
    // Dramatic reboot surge keeps sandbox flowing seamlessly
    playerState.hp = playerState.maxHp;
    vfx.spawnShockwave(playerState.pos.clone(), 10, '#ffae45', true);
    audio.playExplosion(0.7);
    addScore(0, 'ARMOR REBOOTED', false);
  }
}

// --- Scoring & UI Feedback Helpers ---
function addScore(points, label, hot = false) {
  combo = Math.min(12, combo + 1);
  comboTimer = 4.2;
  const total = Math.round(points * (1 + (combo - 1) * 0.25));
  score += total;

  scoreValue.textContent = score.toLocaleString();
  scoreValue.classList.remove('bump');
  void scoreValue.offsetWidth;
  scoreValue.classList.add('bump');
  setTimeout(() => scoreValue.classList.remove('bump'), 120);

  if (combo > 1) {
    comboBadge.textContent = `x${combo}`;
    comboBadge.classList.remove('hidden');
  }

  const toast = document.createElement('div');
  toast.className = `event-toast${hot ? ' hot' : ''}`;
  toast.textContent = `${label} +${total}`;
  eventFeed.prepend(toast);
  while (eventFeed.children.length > 4) {
    eventFeed.removeChild(eventFeed.lastChild);
  }
  setTimeout(() => {
    if (toast.parentNode) toast.parentNode.removeChild(toast);
  }, 1850);
}

function triggerFlash(strength = 0.45) {
  flashOverlay.style.opacity = String(strength);
  requestAnimationFrame(() => {
    setTimeout(() => {
      flashOverlay.style.opacity = '0';
    }, 55);
  });
}

function addShake(amount) {
  camState.shake = Math.min(1.6, camState.shake + amount);
}

// --- Raycast Crosshair Targeting ---
function updateAimTarget() {
  raycaster.setFromCamera(_centerNDC, camera);
  const ray = raycaster.ray;

  aimHitSurface = null;
  aimHitCar = null;
  aimHitNpc = null;
  aimHitDoom = false;
  aimHasSurface = false;

  // Check city geometry (buildings & ground)
  const hits = raycaster.intersectObjects(city.raycastMeshes, false);
  let minDist = 110;

  if (hits.length > 0 && hits[0].distance < minDist) {
    minDist = hits[0].distance;
    _aimPoint.copy(hits[0].point);
    aimHitSurface = hits[0].object.userData.surface || 'ground';
    aimHasSurface = true;
    if (hits[0].face) {
      aimHitNormal.copy(hits[0].face.normal).transformDirection(hits[0].object.matrixWorld).normalize();
    } else {
      aimHitNormal.set(0, 1, 0);
    }
  } else {
    _aimPoint.copy(ray.origin).addScaledVector(ray.direction, minDist);
  }

  // Check cars along ray (bounding sphere approximation for blazing speed)
  const cp = new THREE.Vector3();
  for (const car of entities.cars) {
    if (!car.alive) continue;
    cp.copy(car.group.position).add(new THREE.Vector3(0, 0.95, 0));
    const dCam = cp.distanceTo(ray.origin);
    if (dCam < minDist + 1.5 && dCam > 1.5) {
      const dRay = ray.distanceToPoint(cp);
      if (dRay < 2.35) {
        minDist = dCam;
        _aimPoint.copy(cp);
        aimHitCar = car;
        aimHitSurface = 'car';
        aimHasSurface = true;
        aimHitNormal.copy(ray.direction).negate();
      }
    }
  }

  // Check Dr. Doom boss along ray (generous hit sphere so aerial laser clashes feel awesome!)
  if (doom.alive) {
    const dc = doom.getCenter(new THREE.Vector3());
    const dCam = dc.distanceTo(ray.origin);
    const hitRad = doom.shieldActive ? 2.65 : 2.15;
    if (dCam < minDist + 1.5 && dCam > 1.2 && ray.distanceToPoint(dc) < hitRad) {
      minDist = dCam;
      _aimPoint.copy(dc);
      aimHitDoom = true;
      aimHitCar = null;
      aimHitSurface = 'doom';
      aimHasSurface = true;
      aimHitNormal.copy(ray.direction).negate();
    }
  }

  // Check NPCs along ray (with generous grab cone)
  const np = new THREE.Vector3();
  for (const npc of entities.npcs) {
    if (!npc.alive || npc.state === 'grabbed') continue;
    np.copy(npc.group.position).add(new THREE.Vector3(0, 1.05, 0));
    const dCam = np.distanceTo(ray.origin);
    if (dCam < minDist + 0.5 && dCam > 1.2) {
      if (ray.distanceToPoint(np) < 0.85) {
        aimHitNpc = npc;
        aimHitDoom = false;
        aimHitSurface = 'npc';
        aimHasSurface = true;
        _aimPoint.copy(np);
      }
    }
  }
}

// --- Core Actions ---

function handleGrabOrThrow() {
  if (!gameStarted) return;
  audio.unlock();

  // If already holding an NPC -> LAUNCH / THROW THEM!
  if (playerState.grabbedNpc) {
    const npc = playerState.grabbedNpc;
    playerState.grabbedNpc = null;

    const throwDir = _aimPoint.clone().sub(npc.group.position).normalize();
    // Slight heroic upward arc
    throwDir.y = Math.max(-0.1, Math.min(0.68, throwDir.y + 0.16));
    throwDir.normalize();

    entities.launchNPC(npc, throwDir.multiplyScalar(32));
    entities.panicNearby(playerState.pos, 18);
    player.triggerThrowWhip();
    audio.playThrow();
    vfx.spawnShockwave(npc.group.position.clone(), 2.8, '#ffd27a', false);
    addShake(0.28);
    thrownCount++;
    cntThrown.textContent = String(thrownCount);
    addScore(150, 'NPC LAUNCHED', false);
    return;
  }

  // Try to find best NPC along crosshair ray within generous range
  raycaster.setFromCamera(_centerNDC, camera);
  const candidate = entities.findBestGrabNPC(raycaster.ray, playerState.pos, 26);

  if (candidate) {
    candidate.state = 'grabbed';
    candidate.vel.set(0, 0, 0);
    playerState.grabbedNpc = candidate;
    audio.playTentacleStretch(1.1);
    audio.playClawClank(0.95);
    vfx.spawnSparks(candidate.group.position.clone().add(new THREE.Vector3(0, 1.0, 0)), 8, 6);
    addShake(0.14);
    entities.panicNearby(candidate.group.position, 14);
    return;
  }

  // Otherwise fire a badass quick tentacle claw strike toward the crosshair!
  playerState.grabStrikeTimer = 0.24;
  playerState.grabStrikeTarget = _aimPoint.clone();
  player.triggerThrowWhip();
  audio.playTentacleStretch(1.0);

  const strikeDist = playerState.pos.distanceTo(_aimPoint);
  if (strikeDist < 26 && aimHitDoom && doom.alive) {
    const push = _aimPoint.clone().sub(playerState.pos).normalize();
    const res = doom.takeDamage(95, _aimPoint.clone(), push, handleDoomDefeated, false);
    vfx.spawnSparks(_aimPoint, 16, 12, aimHitNormal);
    audio.playClawClank(1.15);
    addShake(0.24);
    addScore(res.shieldBroken ? 300 : 120, res.shieldBroken ? 'SHIELD BROKEN!' : 'DOOM PUNCH', true);
  } else if (strikeDist < 24 && aimHitCar && aimHitCar.alive) {
    // Punch car hard!
    const push = _aimPoint.clone().sub(playerState.pos).normalize();
    aimHitCar.freePhysics = true;
    aimHitCar.vel.add(new THREE.Vector3(push.x * 16, 6.2, push.z * 16));
    aimHitCar.angVel.set((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4);
    vfx.spawnSparks(_aimPoint, 14, 12, aimHitNormal);
    audio.playClawClank(1.1);
    audio.playImpact(0.9);
    addShake(0.24);
    addScore(80, 'CAR SLAM', false);
  } else if (strikeDist < 24 && aimHasSurface) {
    vfx.spawnSparks(_aimPoint, 10, 9, aimHitNormal);
    audio.playClawClank(0.75);
  }
}

function handleSliceCar() {
  if (!gameStarted || playerState.slashCooldown > 0) return;
  audio.unlock();

  playerState.slashCooldown = 0.36;
  playerState.slashSide *= -1;
  player.triggerSlash(playerState.slashSide);

  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 0.001) fwd.set(0, 0, 1);
  fwd.normalize();

  // Face slash direction immediately
  playerState.yaw = Math.atan2(fwd.x, fwd.z);
  player.group.rotation.y = playerState.yaw;

  const slashOrigin = playerState.pos.clone().add(new THREE.Vector3(0, 1.35, 0));
  vfx.spawnSlashArc(slashOrigin, fwd, 5.2, playerState.slashSide * 0.22);

  // Slice ALL cars inside forward reach cone!
  let slicedAny = 0;
  for (const car of entities.cars) {
    if (!car.alive) continue;
    const to = car.group.position.clone().sub(playerState.pos);
    const dist = to.length();
    if (dist > 10.2) continue;
    const flat = new THREE.Vector3(to.x, 0, to.z).normalize();
    const dot = flat.dot(fwd);
    if (dist < 5.4 || dot > 0.08) {
      if (entities.sliceCar(car, slashOrigin, fwd)) {
        slicedAny++;
      }
    }
  }

  // Heavy tentacle slash cleaves Dr. Doom if within melee/mid reach!
  let hitDoomSlash = false;
  if (doom.alive) {
    const dc = doom.getCenter(new THREE.Vector3());
    const distD = dc.distanceTo(playerState.pos);
    if (distD < 11.5) {
      const res = doom.takeDamage(280, dc, fwd.clone().add(new THREE.Vector3(0, 0.3, 0)), handleDoomDefeated, true);
      vfx.spawnSparks(dc, 28, 17);
      vfx.spawnShockwave(dc, 6.8, '#ffae45', false);
      audio.playSlash(true);
      hitDoomSlash = true;
      addScore(res.shieldBroken ? 400 : 280, res.shieldBroken ? 'SHIELD SHATTERED!' : 'DOOM SLASHED', true);
    }
  }

  // Also knock away NPCs caught in slash wind
  for (const n of entities.npcs) {
    if (n.state === 'grabbed') continue;
    const d = n.group.position.distanceTo(playerState.pos);
    if (d < 6.4) {
      const push = n.group.position.clone().sub(playerState.pos).normalize();
      push.y = 0.55;
      entities.launchNPC(n, push.multiplyScalar(15));
    }
  }

  if (slicedAny > 0 || hitDoomSlash) {
    hitstopTimer = 0.042; // Crisp action-movie hitstop!
    triggerFlash(0.42);
    addShake(0.65);
    if (slicedAny > 0) {
      slicedCount += slicedAny;
      cntSliced.textContent = String(slicedCount);
      addScore(250 * slicedAny, slicedAny > 1 ? `MULTI-SLICE x${slicedAny}` : 'CAR SLICED', true);
    }
  } else {
    audio.playSlash(false);
    addShake(0.12);
  }
}

function tryAttachClimb() {
  if (playerState.isClimbing) return true;

  // 1. Check raycasted building wall first within generous 28m
  raycaster.setFromCamera(_centerNDC, camera);
  const hits = raycaster.intersectObjects(city.raycastMeshes, false);
  for (const h of hits) {
    if (h.object.userData.surface !== 'building') continue;
    if (h.distance > 34) break;
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).normalize() : new THREE.Vector3(0, 0, 1);
    if (Math.abs(n.y) < 0.45) {
      // It's a vertical wall! Latch onto it and pull player smoothly toward anchor!
      playerState.isClimbing = true;
      playerState.isFlying = false;
      playerState.climbNormal.copy(n);
      playerState.vel.set(0, 0, 0);
      // Place player snugly just off wall surface
      const targetPos = h.point.clone().addScaledVector(n, 0.92);
      if (playerState.pos.distanceTo(targetPos) > 6.5) {
        // Elastic zip halfway closer for responsive feel
        playerState.pos.lerp(targetPos, 0.65);
      } else {
        playerState.pos.copy(targetPos);
      }
      audio.playTentacleStretch(0.92);
      audio.playClawClank(1.0);
      vfx.spawnSparks(h.point, 12, 10, n);
      addShake(0.16);
      return true;
    }
  }

  // 2. Fallback: find closest vertical wall within 5.5m around player
  let bestDist = 5.5;
  let bestNormal = null;
  let bestPoint = null;
  for (const c of city.colliders) {
    if (playerState.pos.y >= c.height - 0.5) continue;
    const cx = Math.max(c.minX, Math.min(playerState.pos.x, c.maxX));
    const cz = Math.max(c.minZ, Math.min(playerState.pos.z, c.maxZ));
    const dx = playerState.pos.x - cx;
    const dz = playerState.pos.z - cz;
    const dist = Math.hypot(dx, dz);
    if (dist < bestDist && dist > 0.01) {
      bestDist = dist;
      bestNormal = new THREE.Vector3(dx / dist, 0, dz / dist);
      bestPoint = new THREE.Vector3(cx, playerState.pos.y + 1.2, cz);
    }
  }
  if (bestNormal) {
    playerState.isClimbing = true;
    playerState.isFlying = false;
    playerState.climbNormal.copy(bestNormal);
    playerState.vel.set(0, 0, 0);
    audio.playClawClank(0.95);
    vfx.spawnSparks(bestPoint, 10, 8, bestNormal);
    return true;
  }
  return false;
}

function detachClimb() {
  if (!playerState.isClimbing) return;
  playerState.isClimbing = false;
  // Gentle push off wall
  playerState.vel.addScaledVector(playerState.climbNormal, 5.5);
  playerState.vel.y = Math.max(playerState.vel.y, 3.5);
  audio.playTentacleStretch(1.2);
}

// --- Event Listeners ---
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
    e.preventDefault();
  }
  const firstPress = !keys.has(e.code);
  keys.add(e.code);

  if (!gameStarted && (e.code === 'Space' || e.code === 'Enter')) {
    startGame();
    return;
  }
  if (!gameStarted) return;

  audio.unlock();

  if (firstPress) {
    if (e.code === 'KeyQ' || e.code === 'KeyC') {
      handleSliceCar();
    } else if (e.code === 'KeyE') {
      if (playerState.isClimbing) detachClimb();
      else tryAttachClimb();
    } else if (e.code === 'KeyM') {
      toggleMute();
    } else if (e.code === 'KeyP') {
      resetCity();
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  rmbHeld = false;
  lmbHeld = false;
  isDragging = false;
});

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvas;
  updatePointerHint();
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  if (!gameStarted) return;
  audio.unlock();

  // Left click: grab/throw (or Shift+Click laser)
  if (e.button === 0) {
    lmbHeld = true;
    isDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    if (!pointerLocked && canvas.requestPointerLock) {
      try { canvas.requestPointerLock(); } catch { /* ignore */ }
    }
    if (!e.shiftKey) {
      handleGrabOrThrow();
    }
  }

  // Right click: attach & climb building wall
  if (e.button === 2) {
    rmbHeld = true;
    if (!playerState.isClimbing) {
      tryAttachClimb();
    }
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    lmbHeld = false;
    isDragging = false;
  }
  if (e.button === 2) {
    rmbHeld = false;
    if (playerState.isClimbing) {
      detachClimb();
    }
  }
});

window.addEventListener('mousemove', (e) => {
  if (!gameStarted) return;
  const sens = 0.0028;

  if (pointerLocked) {
    camState.yaw -= e.movementX * sens;
    camState.pitch = THREE.MathUtils.clamp(camState.pitch + e.movementY * sens, -0.58, 1.12);
  } else if (isDragging || rmbHeld) {
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    camState.yaw -= dx * sens * 1.45;
    camState.pitch = THREE.MathUtils.clamp(camState.pitch + dy * sens * 1.35, -0.58, 1.12);
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  }
});

function updatePointerHint() {
  if (!gameStarted || pointerLocked) {
    pointerHint.classList.add('hidden');
  } else {
    pointerHint.classList.remove('hidden');
  }
}

function toggleMute() {
  audio.unlock();
  const next = !audio.muted;
  audio.setMuted(next);
  iconSoundOn.classList.toggle('hidden', next);
  iconSoundOff.classList.toggle('hidden', !next);
}

function resetCity() {
  entities.spawnAll();
  doom.clearProjectiles();
  doom.level = 0;
  doom.defeats = 0;
  doom.respawnNear(playerState.pos);
  playerState.hp = playerState.maxHp;
  playerState.grabbedNpc = null;
  score = 0;
  combo = 0;
  slicedCount = 0;
  boomCount = 0;
  thrownCount = 0;
  scoreValue.textContent = '0';
  cntSliced.textContent = '0';
  cntBoom.textContent = '0';
  cntThrown.textContent = '0';
  cntKo.textContent = '0';
  comboBadge.classList.add('hidden');
  audio.playClawClank(0.7);
}

function startGame() {
  if (gameStarted) return;
  gameStarted = true;
  audio.unlock();
  titleOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudControls.classList.remove('hidden');
  hudCrosshair.classList.remove('hidden');
  updatePointerHint();
  audio.playTentacleStretch(0.95);
  try {
    if (canvas.requestPointerLock) canvas.requestPointerLock();
  } catch { /* fallback drag works */ }
}

btnPlay.addEventListener('click', startGame);
btnMute.addEventListener('click', toggleMute);
btnReset.addEventListener('click', resetCity);

// --- Physics & Gameplay Step ---
function updatePlayer(dt) {
  const flightHeld = keys.has('Space') || keys.has('KeyF');
  const laserHeld = keys.has('KeyR') || (lmbHeld && (keys.has('ShiftLeft') || keys.has('ShiftRight')));

  const inFwd = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  const inRight = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);

  if (playerState.slashCooldown > 0) playerState.slashCooldown = Math.max(0, playerState.slashCooldown - dt);
  if (playerState.grabStrikeTimer > 0) playerState.grabStrikeTimer = Math.max(0, playerState.grabStrikeTimer - dt);

  // Camera horizontal basis
  camera.getWorldDirection(_camDir);
  _camDir.y = 0;
  if (_camDir.lengthSq() < 0.0001) _camDir.set(0, 0, 1);
  _camDir.normalize();
  _camRight.crossVectors(_camDir, _up).normalize();

  // Hold Space/F to ignite Tentacle Propeller Flight!
  if (flightHeld) {
    if (playerState.isClimbing) detachClimb();
    playerState.isFlying = true;
  } else {
    playerState.isFlying = false;
  }

  let moveSpeed = 0;

  if (playerState.isClimbing) {
    // Smooth vertical/horizontal wall climbing along building facade!
    const wallNormal = playerState.climbNormal;
    const wallRight = new THREE.Vector3().crossVectors(_up, wallNormal).normalize();
    const climbSpeed = 12.5;

    playerState.vel.set(0, inFwd * climbSpeed, 0).addScaledVector(wallRight, inRight * climbSpeed);
    playerState.pos.addScaledVector(playerState.vel, dt);
    moveSpeed = playerState.vel.length();

    // Face into the wall while climbing
    playerState.yaw = THREE.MathUtils.lerp(
      playerState.yaw,
      Math.atan2(-wallNormal.x, -wallNormal.z),
      Math.min(1, dt * 12)
    );

    // Check if player climbed right above the roof edge -> smoothly vault on top!
    let stillNearWall = false;
    for (const c of city.colliders) {
      const cx = Math.max(c.minX, Math.min(playerState.pos.x, c.maxX));
      const cz = Math.max(c.minZ, Math.min(playerState.pos.z, c.maxZ));
      const d = Math.hypot(playerState.pos.x - cx, playerState.pos.z - cz);
      if (d < 2.2) {
        if (playerState.pos.y >= c.height - 0.85 && inFwd > 0) {
          // Vault onto roof!
          playerState.isClimbing = false;
          playerState.pos.y = c.height + 0.1;
          playerState.pos.addScaledVector(wallNormal, -1.6);
          playerState.vel.set(0, 5.5, 0);
          audio.playThrow();
          break;
        }
        stillNearWall = true;
      }
    }
    if (!stillNearWall && playerState.isClimbing) {
      detachClimb();
    }

    if (moveSpeed > 1.0) {
      playerState.stepTimer -= dt;
      if (playerState.stepTimer <= 0) {
        playerState.stepTimer = 0.24;
        audio.playStepTap();
      }
    }
    if (playerState.pos.y < 0.22) {
      playerState.pos.y = 0.22;
      if (inFwd < 0) detachClimb();
    }
  } else if (playerState.isFlying) {
    // Tentacle Propeller Flight — lift smoothly & fly fast over skyscrapers!
    const wish = new THREE.Vector3()
      .addScaledVector(_camDir, inFwd)
      .addScaledVector(_camRight, inRight);
    if (wish.lengthSq() > 0.01) wish.normalize();

    const flySpeed = 24.5;
    playerState.vel.x = THREE.MathUtils.lerp(playerState.vel.x, wish.x * flySpeed, Math.min(1, dt * 4.5));
    playerState.vel.z = THREE.MathUtils.lerp(playerState.vel.z, wish.z * flySpeed, Math.min(1, dt * 4.5));

    // Smooth climb lift; holding Shift descends gently? Keep Space/F pure upward + pitch steer!
    const targetVy = inFwd !== 0 ? 11.5 + Math.sin(camState.pitch) * -10.0 : 12.2;
    const clampedTargetVy = Math.max(-6, Math.min(18.5, targetVy));
    playerState.vel.y = THREE.MathUtils.lerp(playerState.vel.y, clampedTargetVy, Math.min(1, dt * 4.2));

    playerState.pos.addScaledVector(playerState.vel, dt);
    if (playerState.pos.y > 118) playerState.pos.y = 118;

    moveSpeed = Math.hypot(playerState.vel.x, playerState.vel.z);

    // Rotate character smoothly toward travel direction (or camera aim when laser firing)
    if (laserHeld) {
      playerState.yaw = Math.atan2(_camDir.x, _camDir.z);
    } else if (wish.lengthSq() > 0.04) {
      const targetYaw = Math.atan2(wish.x, wish.z);
      playerState.yaw = lerpAngle(playerState.yaw, targetYaw, Math.min(1, dt * 10));
    }

    // Wind rings & metallic turbine spark bursts beneath spinning rotor!
    playerState.rotorParticleTimer -= dt;
    if (playerState.rotorParticleTimer <= 0) {
      playerState.rotorParticleTimer = 0.085;
      const hubPos = playerState.pos.clone().add(new THREE.Vector3(0, 1.35, 0)).addScaledVector(_camDir, -0.5);
      if (Math.random() > 0.35) {
        vfx.spawnSparks(hubPos, 2, 7);
      }
      if (Math.random() > 0.52) {
        vfx.spawnShockwave(playerState.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 3.8, '#ffe2a6', true);
      }
    }
  } else {
    // Ground walking / sprinting / falling
    const wish = new THREE.Vector3()
      .addScaledVector(_camDir, inFwd)
      .addScaledVector(_camRight, inRight);
    if (wish.lengthSq() > 0.01) wish.normalize();

    const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const maxSpd = sprint && !laserHeld ? 16.5 : 10.6;
    const accel = playerState.onGround ? 14 : 5.5;
    playerState.vel.x = THREE.MathUtils.lerp(playerState.vel.x, wish.x * maxSpd, Math.min(1, dt * accel));
    playerState.vel.z = THREE.MathUtils.lerp(playerState.vel.z, wish.z * maxSpd, Math.min(1, dt * accel));

    playerState.vel.y -= 28 * dt;
    playerState.pos.addScaledVector(playerState.vel, dt);

    moveSpeed = Math.hypot(playerState.vel.x, playerState.vel.z);

    if (laserHeld || playerState.grabbedNpc) {
      playerState.yaw = lerpAngle(playerState.yaw, Math.atan2(_camDir.x, _camDir.z), Math.min(1, dt * 14));
    } else if (wish.lengthSq() > 0.04) {
      const targetYaw = Math.atan2(wish.x, wish.z);
      playerState.yaw = lerpAngle(playerState.yaw, targetYaw, Math.min(1, dt * 11));
    }
  }

  // Clamp city outer perimeter
  playerState.pos.x = THREE.MathUtils.clamp(playerState.pos.x, -CITY_LIMIT + 6, CITY_LIMIT - 6);
  playerState.pos.z = THREE.MathUtils.clamp(playerState.pos.z, -CITY_LIMIT + 6, CITY_LIMIT - 6);

  // Building horizontal collisions
  if (!playerState.isClimbing) {
    resolveBuildingHorizontal(playerState.pos, 0.72, city.colliders, 1.8);
  }

  // Ground / Rooftop vertical landing support
  const floorY = getSupportHeight(playerState.pos.x, playerState.pos.z, playerState.pos.y, city.colliders, 0.45);
  if (playerState.pos.y <= floorY && !playerState.isClimbing) {
    const impactVy = Math.abs(playerState.vel.y);
    if (!playerState.wasGrounded && impactVy > 9.5) {
      // Superhero heavy landing thud!
      vfx.spawnShockwave(new THREE.Vector3(playerState.pos.x, floorY, playerState.pos.z), Math.min(7, impactVy * 0.3), '#e6d8be', true);
      vfx.spawnSmoke(new THREE.Vector3(playerState.pos.x, floorY + 0.3, playerState.pos.z), 5, 0.9, false);
      audio.playImpact(Math.min(1.1, impactVy / 16));
      addShake(Math.min(0.42, impactVy * 0.018));
    }
    playerState.pos.y = floorY;
    playerState.vel.y = 0;
    playerState.onGround = true;
  } else if (!playerState.isClimbing) {
    playerState.onGround = false;
  }
  playerState.wasGrounded = playerState.onGround;

  // Update character transform & articulated IK tentacles
  player.group.position.copy(playerState.pos);
  player.group.rotation.y = playerState.yaw;

  // Keep grabbed NPC dangling smoothly right in front of the villain's right shoulder!
  if (playerState.grabbedNpc) {
    const holdPos = playerState.pos.clone()
      .add(new THREE.Vector3(0, 1.55, 0))
      .addScaledVector(_camDir, 3.1)
      .addScaledVector(_camRight, 1.1);
    playerState.grabbedNpc.group.position.lerp(holdPos, Math.min(1, dt * 16));
    playerState.grabbedNpc.group.rotation.set(0.35, playerState.yaw + Math.PI, Math.sin(elapsedTime * 7) * 0.28);
  }

  const tentInfo = player.update(dt, {
    moveSpeed,
    isFlying: playerState.isFlying,
    isClimbing: playerState.isClimbing,
    climbNormal: playerState.isClimbing ? playerState.climbNormal : null,
    isLaser: laserHeld,
    aimPoint: _aimPoint,
    grabbedNpc: playerState.grabbedNpc,
    grabWorldTarget: playerState.grabStrikeTimer > 0 ? playerState.grabStrikeTarget : null,
    isTitleIdle: false,
    groundY: floorY,
    velY: playerState.vel.y,
    strafeInput: inRight,
  });

  // Update spinning propeller blur disc behind harness
  vfx.updateRotorDisc(
    playerState.isFlying || player.flightBlend > 0.15,
    tentInfo.rotorHub,
    tentInfo.rotorBackDir,
    player.flightBlend,
    dt
  );

  // Continuous helicopter rotor wind SFX
  audio.updateFlightRotor(player.flightBlend, Math.min(1, moveSpeed / 24));

  // --- LASER BEAMS ---
  let laserBurning = false;
  if (laserHeld) {
    vfx.updateLasers(true, player.tipPositions, _aimPoint, elapsedTime, aimHasSurface);
    playerState.laserFxTimer -= dt;
    playerState.scorchTimer -= dt;

    if (aimHasSurface) {
      laserBurning = true;

      if (playerState.laserFxTimer <= 0) {
        playerState.laserFxTimer = 0.055;
        vfx.spawnSparks(_aimPoint, 4, 11, aimHitNormal);
        vfx.spawnSmoke(_aimPoint, 1, 0.55, true);
      }

      if (aimHitSurface === 'building' || aimHitSurface === 'ground') {
        if (playerState.scorchTimer <= 0) {
          playerState.scorchTimer = 0.095;
          vfx.spawnScorch(_aimPoint, aimHitNormal);
        }
      }

      if (aimHitDoom && doom.alive) {
        const res = doom.takeDamage(dt * 340, _aimPoint.clone(), null, handleDoomDefeated, false);
        if (res.shieldBroken) {
          addScore(350, 'SHIELD BROKEN!', true);
        }
        if (playerState.laserFxTimer <= 0) {
          vfx.spawnSparks(_aimPoint, 6, 12);
        }
      }

      if (aimHitCar && aimHitCar.alive) {
        aimHitCar.heat += dt * 1.95; // Ignites & explodes in ~0.52s!
        if (aimHitCar.heat >= 1.0) {
          const exPos = aimHitCar.group.position.clone();
          entities.explodeCar(aimHitCar, (pts, lbl, hot) => {
            boomCount++;
            cntBoom.textContent = String(boomCount);
            addShake(0.85);
            triggerFlash(0.55);
            addScore(pts, lbl, hot);
          });
          if (doom.alive && doom.pos.distanceTo(exPos) < 16) {
            const kd = doom.pos.clone().sub(exPos).normalize();
            doom.takeDamage(260, doom.getCenter(new THREE.Vector3()), kd, handleDoomDefeated, true);
            addScore(260, 'BLAST ON DOOM', true);
          }
        }
      }

      if (aimHitNpc && aimHitNpc.alive && aimHitNpc.state !== 'grabbed') {
        const push = aimHitNpc.group.position.clone().sub(playerState.pos).normalize();
        push.y = 0.65;
        entities.launchNPC(aimHitNpc, push.multiplyScalar(21));
        vfx.spawnSparks(_aimPoint, 10, 10);
        addScore(100, 'LASER BLAST', true);
      }

      // Splash burn around laser impact point
      for (const n of entities.npcs) {
        if (n.state === 'grabbed' || n.state === 'thrown') continue;
        if (n.group.position.distanceToSquared(_aimPoint) < 5.2) {
          const push = n.group.position.clone().sub(_aimPoint).normalize();
          push.y = 0.65;
          entities.launchNPC(n, push.multiplyScalar(15));
          addScore(90, 'SCORCHED', false);
        }
      }
      addShake(0.03);
    }
  } else {
    vfx.updateLasers(false);
  }
  audio.updateLaserBeam(laserHeld, laserBurning);

  // Decay Doom hit vignette timer
  if (playerState.doomHitTimer > 0) playerState.doomHitTimer = Math.max(0, playerState.doomHitTimer - dt);

  // --- Update HUD Telemetry & Crosshair ---
  updateHUD(moveSpeed, flightHeld, laserHeld);
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function updateHUD(moveSpeed, flightHeld, laserHeld) {
  // Active Mode Badge
  let mode = 'GROUND';
  if (laserHeld) mode = 'LASER';
  else if (playerState.isFlying) mode = 'FLIGHT';
  else if (playerState.isClimbing) mode = 'CLIMB';
  else if (playerState.grabbedNpc) mode = 'GRAB';
  modeBadge.dataset.mode = mode;
  modeText.textContent = mode === 'FLIGHT' ? 'PROPELLER FLIGHT' : mode === 'CLIMB' ? 'WALL CLIMB' : mode;

  // Altitude & speed chips when airborne/climbing
  const showAlt = playerState.pos.y > 0.8 || playerState.isFlying || playerState.isClimbing;
  altChip.classList.toggle('hidden', !showAlt);
  spdChip.classList.toggle('hidden', !playerState.isFlying && moveSpeed < 12);
  altValue.textContent = `${Math.round(playerState.pos.y)}m`;
  spdValue.textContent = `${Math.round(moveSpeed * 3.6)} km/h`;

  // Player armor integrity bar
  const hpPct = Math.max(0, Math.min(100, (playerState.hp / playerState.maxHp) * 100));
  playerHpFill.style.width = `${hpPct}%`;
  playerHpFill.classList.toggle('low', hpPct < 30);

  // Dr. Doom boss bar
  doomHud.classList.toggle('defeated', !doom.alive);
  doomLvl.textContent = `LV.${doom.level}`;
  doomHpFill.style.width = `${doom.alive ? (doom.hp / doom.maxHp) * 100 : 0}%`;
  doomShieldFill.style.width = `${doom.alive && doom.shieldActive ? (doom.shield / doom.maxShield) * 100 : 0}%`;
  doomPower.textContent = doom.alive
    ? (doom.activePowerLabel || (doom.shieldActive ? 'SHIELDED' : ''))
    : `RESPAWN ${Math.ceil(doom.respawnTimer)}s`;

  // Edge vignette
  fxVignette.classList.toggle('flight', playerState.isFlying);
  fxVignette.classList.toggle('laser', laserHeld);
  fxVignette.classList.toggle('doom-hit', playerState.doomHitTimer > 0);

  // Active keycap highlights
  ctrlGrab.classList.toggle('active', !!playerState.grabbedNpc);
  ctrlGrabLbl.textContent = playerState.grabbedNpc ? 'Throw!' : 'Grab';
  ctrlClimb.classList.toggle('active', playerState.isClimbing);
  ctrlFly.classList.toggle('active', playerState.isFlying);
  ctrlSlice.classList.toggle('active', playerState.slashCooldown > 0.12);
  ctrlLaser.classList.toggle('active', laserHeld);

  // Smart Contextual Crosshair
  let chMode = 'default';
  let chText = '';
  if (laserHeld) {
    chMode = 'laser';
    chText = aimHitDoom ? 'BURNING DR. DOOM' : 'LASER';
  } else if (playerState.grabbedNpc) {
    chMode = 'holding';
    chText = aimHitDoom ? 'LMB · HURL AT DOOM' : 'LMB · THROW';
  } else if (aimHitDoom && doom.alive) {
    chMode = 'doom';
    const dDist = doom.pos.distanceTo(playerState.pos);
    chText = dDist < 11.5 ? 'Q · SLASH DOOM' : 'R · LASER / LMB · STRIKE';
  } else {
    const nearCar = entities.findCarForSlash(playerState.pos, _camDir, 10.0);
    if (nearCar) {
      chMode = 'slice';
      chText = 'Q · SLICE CAR';
    } else if (aimHitNpc && aimHitNpc.group.position.distanceTo(playerState.pos) < 26) {
      chMode = 'grab';
      chText = 'LMB · GRAB NPC';
    } else if (aimHitSurface === 'building' && playerState.pos.distanceTo(_aimPoint) < 32 && Math.abs(aimHitNormal.y) < 0.45) {
      chMode = 'climb';
      chText = 'RMB / E · CLIMB';
    }
  }
  hudCrosshair.dataset.mode = chMode;
  crosshairLabel.textContent = chText;
}

function updateCamera(dt) {
  if (!gameStarted) {
    // Dramatic golden-hour wide face-off framing BOTH Doc Ock & Dr. Doom!
    titleAngle += dt * 0.1;
    const sway = Math.sin(titleAngle) * 1.8;
    camera.position.set(7.6 + sway, 4.4 + Math.sin(titleAngle * 1.4) * 0.25, -11.8);
    camera.lookAt(-1.2, 2.2, 6.2);
    player.update(dt, {
      moveSpeed: 0,
      isTitleIdle: true,
      groundY: 0,
    });
    doom.update(dt, playerState.pos, entities, null, true);
    return;
  }

  // Dynamic camera distance & FOV boost for flight/action punch!
  const targetDist = playerState.isFlying ? 11.4 : playerState.isClimbing ? 8.2 : 8.8;
  camState.dist = THREE.MathUtils.lerp(camState.dist, targetDist, Math.min(1, dt * 6));

  const speedHoriz = Math.hypot(playerState.vel.x, playerState.vel.z);
  const targetFov = playerState.isFlying ? 72 + Math.min(10, speedHoriz * 0.35) : playerState.grabbedNpc ? 57 : 60;
  camState.fov = THREE.MathUtils.lerp(camState.fov, targetFov, Math.min(1, dt * 6));
  if (Math.abs(camera.fov - camState.fov) > 0.05) {
    camera.fov = camState.fov;
    camera.updateProjectionMatrix();
  }

  // Anchor slightly above shoulders
  const pivot = playerState.pos.clone().add(new THREE.Vector3(0, playerState.isFlying ? 2.2 : 2.35, 0));

  // Offset camera backwards around yaw/pitch
  const cosP = Math.cos(camState.pitch);
  const sinP = Math.sin(camState.pitch);
  const backX = -Math.sin(camState.yaw) * cosP;
  const backZ = -Math.cos(camState.yaw) * cosP;
  const backY = sinP;

  const desiredPos = new THREE.Vector3(
    pivot.x + backX * camState.dist,
    Math.max(0.85, pivot.y + backY * camState.dist),
    pivot.z + backZ * camState.dist
  );

  // Subtle over-the-right-shoulder framing for crystal-clear crosshair visibility!
  const rightVec = new THREE.Vector3(Math.cos(camState.yaw), 0, -Math.sin(camState.yaw));
  desiredPos.addScaledVector(rightVec, -1.05);

  // Prevent camera from clipping inside skyscraper walls
  raycaster.set(pivot, desiredPos.clone().sub(pivot).normalize());
  const maxD = pivot.distanceTo(desiredPos);
  const hits = raycaster.intersectObjects(city.raycastMeshes, false);
  if (hits.length > 0 && hits[0].distance < maxD) {
    desiredPos.copy(pivot).addScaledVector(raycaster.ray.direction, Math.max(2.2, hits[0].distance - 0.55));
  }

  camState.currentPos.lerp(desiredPos, Math.min(1, dt * 13));

  // Apply punchy decaying screen shake
  let shakeX = 0, shakeY = 0;
  if (camState.shake > 0.005) {
    shakeX = (Math.random() - 0.5) * camState.shake * 0.65;
    shakeY = (Math.random() - 0.5) * camState.shake * 0.65;
    camState.shake = Math.max(0, camState.shake - dt * 2.8);
  }

  camera.position.set(camState.currentPos.x + shakeX, camState.currentPos.y + shakeY, camState.currentPos.z);

  const lookAhead = pivot.clone()
    .add(new THREE.Vector3(Math.sin(camState.yaw) * cosP * 14, -sinP * 14, Math.cos(camState.yaw) * cosP * 14));
  camState.currentLook.lerp(lookAhead, Math.min(1, dt * 16));
  camera.lookAt(camState.currentLook);
}

// --- Main 60 FPS Animation Loop ---
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  elapsedTime += rawDt;

  // Brief impact freeze-frame (hitstop) for ultra-crunchy car slices!
  if (hitstopTimer > 0) {
    hitstopTimer -= rawDt;
    renderer.render(scene, camera);
    return;
  }

  // Combo decay
  if (comboTimer > 0) {
    comboTimer -= rawDt;
    if (comboTimer <= 0) {
      combo = 0;
      comboBadge.classList.add('hidden');
    }
  }

  // Move sunlight shadow frustum smoothly with player for crisp shadows everywhere in city!
  city.sunLight.position.set(playerState.pos.x + 110, playerState.pos.y + 130, playerState.pos.z - 118);
  city.sunLight.target.position.copy(playerState.pos);
  city.sunLight.target.updateMatrixWorld();

  if (gameStarted) {
    updateAimTarget();
    updatePlayer(rawDt);
    doom.update(rawDt, playerState.pos, entities, handlePlayerHitByDoom, false);
  }

  entities.update(rawDt, playerState.pos, (pts, lbl, hot) => {
    if (lbl === 'CAR EXPLODED') {
      boomCount++;
      cntBoom.textContent = String(boomCount);
      addShake(0.8);
      triggerFlash(0.5);
    }
    addScore(pts, lbl, hot);
  }, doom, handleDoomDefeated);

  vfx.update(rawDt);
  updateCamera(rawDt);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
