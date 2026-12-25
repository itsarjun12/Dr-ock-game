import * as THREE from 'three';
import {
  createBuildingFacadeTexture,
  createRoadTexture,
  createSidewalkTexture,
  createGlowSpriteTexture,
  createRoofHelipadTexture,
} from './textures.js';

export const ROAD_CENTERS = [-120, -60, 0, 60, 120];
export const ROAD_WIDTH = 16;
export const BLOCK_SPACING = 60;
export const BLOCK_CENTERS = [-90, -30, 30, 90];
export const SIDEWALK_HEIGHT = 0.22;
export const CITY_LIMIT = 148;

/**
 * Generates a rich sunset-sky + city-bounce PMREM environment map so chrome
 * metallic tentacles reflect golden sunlight above and cool steel sky around.
 */
export function buildEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Gradient sky sphere
  const skyGeo = new THREE.SphereGeometry(60, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#23558c') },
      midColor: { value: new THREE.Color('#e5925d') },
      horizonColor: { value: new THREE.Color('#ffd392') },
      groundColor: { value: new THREE.Color('#2a313c') },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 groundColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.28, h);
          float t2 = smoothstep(0.18, 0.85, h);
          col = mix(horizonColor, midColor, t1);
          col = mix(col, topColor, t2);
        } else {
          col = mix(horizonColor * 0.65, groundColor, smoothstep(0.0, -0.3, h));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // Bright sun disc reflection panel for razor-sharp metallic specular glints
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(4.5, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 3.2, 1.8) })
  );
  sunDisc.position.set(28, 20, -24);
  envScene.add(sunDisc);

  // Cool sky fill panel opposite the sun
  const fillPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 18),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.65, 1.05, 1.6), side: THREE.DoubleSide })
  );
  fillPanel.position.set(-28, 16, 22);
  fillPanel.lookAt(0, 0, 0);
  envScene.add(fillPanel);

  // Warm street reflection strip below
  const bounceStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.5, 0.34), side: THREE.DoubleSide })
  );
  bounceStrip.rotation.x = -Math.PI / 2;
  bounceStrip.position.y = -8;
  envScene.add(bounceStrip);

  const envRT = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  return envRT.texture;
}

export function createSkyDome() {
  const skyGeo = new THREE.SphereGeometry(440, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color('#235692') },
      midColor: { value: new THREE.Color('#7ca3c4') },
      horizonColor: { value: new THREE.Color('#f7b97c') },
      sunColor: { value: new THREE.Color('#fff2cf') },
      sunDir: { value: new THREE.Vector3(0.62, 0.42, -0.66).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.2, 0.82, h));
        float sunAmt = max(dot(vDir, sunDir), 0.0);
        col += sunColor * pow(sunAmt, 14.0) * 0.34;
        col += vec3(1.0, 0.96, 0.86) * smoothstep(0.9965, 0.9992, sunAmt) * 1.4;
        // Soft sunlit clouds band
        float cloud = sin(vDir.x * 9.0 + vDir.z * 5.0) * sin(vDir.z * 11.0 - vDir.x * 4.0);
        float cloudMask = smoothstep(0.06, 0.28, h) * (1.0 - smoothstep(0.32, 0.62, h));
        col = mix(col, vec3(1.0, 0.88, 0.74), clamp(cloud * 0.5 + 0.15, 0.0, 1.0) * cloudMask * 0.22);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(skyGeo, skyMat);
}

export function buildCity(scene) {
  const colliders = [];
  const raycastMeshes = [];
  const sidewalkWalkZones = [];
  const streetLampPoles = [];

  // Lighting — vibrant golden-hour dusk with strong readability & metallic shine
  const hemiLight = new THREE.HemisphereLight('#a8d2ff', '#5f4938', 0.92);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffd7a1', 2.4);
  sunLight.position.set(110, 130, -118);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 2048;
  sunLight.shadow.mapSize.height = 2048;
  sunLight.shadow.camera.near = 20;
  sunLight.shadow.camera.far = 420;
  const sc = 118;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight('#7bbcff', 0.72);
  rimLight.position.set(-90, 55, 95);
  scene.add(rimLight);

  scene.add(createSkyDome());

  // Base road asphalt plane
  const roadTex = createRoadTexture();
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.88,
    metalness: 0.08,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), roadMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.surface = 'ground';
  scene.add(ground);
  raycastMeshes.push(ground);

  // Road markings (yellow double centerlines + crosswalks)
  const yellowLineMat = new THREE.MeshBasicMaterial({ color: '#e6b843' });
  const whiteLineMat = new THREE.MeshBasicMaterial({ color: '#e4e8ec' });
  const markingGroup = new THREE.Group();

  const dashGeoZ = new THREE.PlaneGeometry(0.28, 3.6);
  const dashGeoX = new THREE.PlaneGeometry(3.6, 0.28);
  const cwGeoZ = new THREE.PlaneGeometry(0.9, 3.0);
  const cwGeoX = new THREE.PlaneGeometry(3.0, 0.9);

  for (const rc of ROAD_CENTERS) {
    // Straight segments between intersections
    for (let s = -150; s <= 150; s += 8) {
      const nearInt = ROAD_CENTERS.some((ic) => Math.abs(s - ic) < ROAD_WIDTH * 0.62);
      if (nearInt) continue;

      const d1 = new THREE.Mesh(dashGeoZ, yellowLineMat);
      d1.rotation.x = -Math.PI / 2;
      d1.position.set(rc - 0.26, 0.02, s);
      markingGroup.add(d1);

      const d2 = new THREE.Mesh(dashGeoZ, yellowLineMat);
      d2.rotation.x = -Math.PI / 2;
      d2.position.set(rc + 0.26, 0.02, s);
      markingGroup.add(d2);

      const dx1 = new THREE.Mesh(dashGeoX, yellowLineMat);
      dx1.rotation.x = -Math.PI / 2;
      dx1.position.set(s, 0.02, rc - 0.26);
      markingGroup.add(dx1);

      const dx2 = new THREE.Mesh(dashGeoX, yellowLineMat);
      dx2.rotation.x = -Math.PI / 2;
      dx2.position.set(s, 0.02, rc + 0.26);
      markingGroup.add(dx2);
    }

    // Crosswalks at intersections
    for (const ic of ROAD_CENTERS) {
      for (let off = -5.5; off <= 5.5; off += 2.2) {
        for (const side of [-1, 1]) {
          const cw1 = new THREE.Mesh(cwGeoZ, whiteLineMat);
          cw1.rotation.x = -Math.PI / 2;
          cw1.position.set(rc + off, 0.025, ic + side * (ROAD_WIDTH * 0.5 + 1.4));
          markingGroup.add(cw1);

          const cw2 = new THREE.Mesh(cwGeoX, whiteLineMat);
          cw2.rotation.x = -Math.PI / 2;
          cw2.position.set(rc + side * (ROAD_WIDTH * 0.5 + 1.4), 0.025, ic + off);
          markingGroup.add(cw2);
        }
      }
    }
  }
  scene.add(markingGroup);

  // Shared materials
  const sidewalkTex = createSidewalkTexture();
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex,
    roughness: 0.92,
    metalness: 0.04,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#464d56',
    roughness: 0.85,
    metalness: 0.12,
  });
  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: '#2d343d',
    roughness: 0.5,
    metalness: 0.55,
  });
  const helipadMat = new THREE.MeshStandardMaterial({
    map: createRoofHelipadTexture(),
    roughness: 0.78,
    metalness: 0.05,
  });
  const lampPoleMat = new THREE.MeshStandardMaterial({
    color: '#283038',
    metalness: 0.78,
    roughness: 0.32,
  });
  const lampBulbMat = new THREE.MeshBasicMaterial({ color: '#ffdf9a' });
  const glowTex = createGlowSpriteTexture('#fff7df', 'rgba(255,198,104,0.65)', 'rgba(255,160,40,0)');
  const lampGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.7,
  });
  const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#5c4330', roughness: 0.95 });
  const foliageMats = [
    new THREE.MeshStandardMaterial({ color: '#4c8c4a', roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: '#5fa04b', roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: '#d49a3c', roughness: 0.82 }), // subtle autumn sunset tree
  ];
  const signColors = ['#ff9838', '#38d6ff', '#ff5238', '#ffd84d'];

  // Create 6 reusable building facade material sets
  const facadeMaterials = [];
  for (let i = 0; i < 6; i++) {
    const { map, emissiveMap } = createBuildingFacadeTexture(i);
    facadeMaterials.push(
      new THREE.MeshStandardMaterial({
        map,
        emissive: new THREE.Color('#ffbe6b'),
        emissiveMap,
        emissiveIntensity: 0.36,
        roughness: 0.32,
        metalness: 0.42,
      })
    );
  }

  // Deterministic PRNG for clean repeatable skyline
  let seed = 4207;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  function addBuilding(cx, cz, w, d, h, styleIdx, withHelipad = false) {
    const mat = facadeMaterials[styleIdx % facadeMaterials.length].clone();
    // Clone texture repeat so windows keep consistent real-world scale!
    if (mat.map) {
      const m = mat.map.clone();
      m.needsUpdate = true;
      m.repeat.set(Math.max(1, Math.round(w / 14)), Math.max(1, Math.round(h / 28)));
      mat.map = m;
    }
    if (mat.emissiveMap) {
      const em = mat.emissiveMap.clone();
      em.needsUpdate = true;
      em.repeat.set(Math.max(1, Math.round(w / 14)), Math.max(1, Math.round(h / 28)));
      mat.emissiveMap = em;
    }

    const geo = new THREE.BoxGeometry(w, h, d);
    const mats = [mat, mat, withHelipad ? helipadMat : roofMat, roofMat, mat, mat];
    const mesh = new THREE.Mesh(geo, mats);
    mesh.position.set(cx, SIDEWALK_HEIGHT + h / 2, cz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.surface = 'building';
    scene.add(mesh);
    raycastMeshes.push(mesh);

    const collider = {
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      height: SIDEWALK_HEIGHT + h,
      cx,
      cz,
      w,
      d,
      mesh,
    };
    colliders.push(collider);

    // Parapet cornice lip around roofline
    const lip = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.8, 0.9, d + 0.8),
      trimDarkMat
    );
    lip.position.set(cx, SIDEWALK_HEIGHT + h + 0.15, cz);
    scene.add(lip);

    // Rooftop details: stepped penthouse, AC units, spire, glowing neon sign bar
    const roofY = SIDEWALK_HEIGHT + h;
    if (!withHelipad && rand() > 0.35) {
      const pw = w * (0.45 + rand() * 0.2);
      const pd = d * (0.45 + rand() * 0.2);
      const ph = 4 + rand() * 10;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), trimDarkMat);
      tier.position.set(cx, roofY + ph / 2, cz);
      tier.castShadow = true;
      tier.receiveShadow = true;
      tier.userData.surface = 'building';
      scene.add(tier);
      raycastMeshes.push(tier);

      if (rand() > 0.45) {
        const spireH = 8 + rand() * 16;
        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.45, spireH, 6),
          lampPoleMat
        );
        spire.position.set(cx, roofY + ph + spireH / 2, cz);
        scene.add(spire);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 8, 8),
          new THREE.MeshBasicMaterial({ color: '#ff3b24' })
        );
        beacon.position.set(cx, roofY + ph + spireH + 0.2, cz);
        scene.add(beacon);
      }
    } else if (!withHelipad) {
      // HVAC boxes
      for (let i = 0; i < 3; i++) {
        const bx = cx + (rand() - 0.5) * (w * 0.55);
        const bz = cz + (rand() - 0.5) * (d * 0.55);
        const hvac = new THREE.Mesh(
          new THREE.BoxGeometry(2.8 + rand() * 2, 1.8 + rand() * 1.6, 2.8 + rand() * 2),
          trimDarkMat
        );
        hvac.position.set(bx, roofY + 1.1, bz);
        scene.add(hvac);
      }
    }

    // Sleek rooftop accent light bar facing the street on taller towers
    if (h > 42 && rand() > 0.35) {
      const sCol = signColors[Math.floor(rand() * signColors.length)];
      const signMat = new THREE.MeshBasicMaterial({ color: sCol });
      const signBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.65, 0.45), signMat);
      signBar.position.set(cx, roofY - 1.2, cz + d / 2 + 0.24);
      scene.add(signBar);

      const signBarBack = signBar.clone();
      signBarBack.position.z = cz - d / 2 - 0.24;
      scene.add(signBarBack);
    }
  }

  function addStreetLamp(x, z, armDirX, armDirZ) {
    const g = new THREE.Group();
    g.position.set(x, SIDEWALK_HEIGHT, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 6.2, 6), lampPoleMat);
    pole.position.y = 3.1;
    pole.castShadow = true;
    g.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(armDirX !== 0 ? 1.8 : 0.18, 0.16, armDirZ !== 0 ? 1.8 : 0.18), lampPoleMat);
    arm.position.set(armDirX * 0.85, 6.1, armDirZ * 0.85);
    g.add(arm);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), lampBulbMat);
    bulb.position.set(armDirX * 1.65, 5.95, armDirZ * 1.65);
    g.add(bulb);

    const sprite = new THREE.Sprite(lampGlowMat);
    sprite.position.set(armDirX * 1.65, 5.9, armDirZ * 1.65);
    sprite.scale.set(3.2, 3.2, 1);
    g.add(sprite);

    scene.add(g);
    streetLampPoles.push({ x, z, r: 0.28 });
  }

  function addTree(x, z) {
    const g = new THREE.Group();
    g.position.set(x, SIDEWALK_HEIGHT, z);
    const planter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 2.2), trimDarkMat);
    planter.position.y = 0.18;
    g.add(planter);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.8, 6), treeTrunkMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    g.add(trunk);

    const fm = foliageMats[Math.floor(rand() * foliageMats.length)];
    const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 0), fm);
    crown1.position.set(0, 3.7, 0);
    crown1.castShadow = true;
    g.add(crown1);

    const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.25, 0), fm);
    crown2.position.set(0.6, 4.4, -0.35);
    g.add(crown2);

    scene.add(g);
  }

  // Build every city block in the 4x4 grid
  const blockSize = BLOCK_SPACING - ROAD_WIDTH; // 44m
  for (let bxIdx = 0; bxIdx < BLOCK_CENTERS.length; bxIdx++) {
    for (let bzIdx = 0; bzIdx < BLOCK_CENTERS.length; bzIdx++) {
      const bx = BLOCK_CENTERS[bxIdx];
      const bz = BLOCK_CENTERS[bzIdx];

      // Sidewalk slab
      const sw = new THREE.Mesh(
        new THREE.BoxGeometry(blockSize, SIDEWALK_HEIGHT, blockSize),
        sidewalkMat
      );
      sw.position.set(bx, SIDEWALK_HEIGHT / 2, bz);
      sw.receiveShadow = true;
      sw.userData.surface = 'ground';
      scene.add(sw);
      raycastMeshes.push(sw);

      // Register sidewalk pedestrian patrol perimeter
      sidewalkWalkZones.push({
        minX: bx - blockSize / 2 + 2.1,
        maxX: bx + blockSize / 2 - 2.1,
        minZ: bz - blockSize / 2 + 2.1,
        maxZ: bz + blockSize / 2 - 2.1,
      });

      // Streetlights at corners of every block
      const co = blockSize / 2 - 1.2;
      addStreetLamp(bx - co, bz - co, -1, 0);
      addStreetLamp(bx + co, bz - co, 1, 0);
      addStreetLamp(bx - co, bz + co, -1, 0);
      addStreetLamp(bx + co, bz + co, 1, 0);

      // Trees along the wide main avenues
      if (Math.abs(bx) < 60 || Math.abs(bz) < 60) {
        addTree(bx - co + 0.8, bz);
        addTree(bx + co - 0.8, bz);
      }

      // Buildings inside block (inset 5.5m from curb for generous sidewalks)
      const distFromCenter = Math.hypot(bx, bz);
      const isCentralBlock = distFromCenter < 50;

      if (isCentralBlock && rand() > 0.35) {
        // Tall heroic centerpiece skyscraper with helipad or spire
        const w = 24 + rand() * 6;
        const d = 24 + rand() * 6;
        const h = 46 + rand() * 34;
        addBuilding(bx, bz, w, d, h, Math.floor(rand() * 6), bx > 0 && bz < 0);
      } else if (rand() > 0.42) {
        // Twin towers separated by a climbable alley
        const horiz = rand() > 0.5;
        const h1 = 26 + rand() * 36;
        const h2 = 22 + rand() * 32;
        if (horiz) {
          addBuilding(bx - 8.8, bz, 14, 28, h1, Math.floor(rand() * 6));
          addBuilding(bx + 8.8, bz, 14, 28, h2, Math.floor(rand() * 6));
        } else {
          addBuilding(bx, bz - 8.8, 28, 14, h1, Math.floor(rand() * 6));
          addBuilding(bx, bz + 8.8, 28, 14, h2, Math.floor(rand() * 6));
        }
      } else {
        const w = 26 + rand() * 5;
        const d = 26 + rand() * 5;
        const h = 28 + rand() * 44;
        addBuilding(bx, bz, w, d, h, Math.floor(rand() * 6));
      }
    }
  }

  // Distant skyline silhouette ring (keep central avenue sightline open to sunset!)
  const bgTowerMat = facadeMaterials[0].clone();
  bgTowerMat.emissiveIntensity = 0.2;
  bgTowerMat.roughness = 0.6;
  bgTowerMat.color.set('#7a8da3');

  for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * Math.PI * 2 + (rand() - 0.5) * 0.08;
    const dist = 195 + rand() * 55;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    // Leave wide cinematic boulevard canyon open along central +Z sunset corridor
    if (Math.abs(tx) < 28 && tz > 120) continue;

    const w = 18 + rand() * 20;
    const d = 18 + rand() * 20;
    const h = 34 + rand() * 82;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bgTowerMat);
    m.position.set(tx, h / 2 - 1, tz);
    scene.add(m);
  }

  return {
    colliders,
    raycastMeshes,
    sidewalkWalkZones,
    streetLampPoles,
    sunLight,
    ground,
  };
}

/**
 * Push a circle (radius r) horizontally out of any building collider whose height >= y.
 */
export function resolveBuildingHorizontal(pos, r, colliders, playerHeight = 1.8) {
  let hitWall = false;
  let hitNormalX = 0;
  let hitNormalZ = 0;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (pos.y >= c.height - 0.15 || pos.y + playerHeight <= 0) continue;

    const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
    const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - closestX;
    const dz = pos.z - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < r * r) {
      hitWall = true;
      if (distSq > 0.00001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        pos.x = closestX + nx * r;
        pos.z = closestZ + nz * r;
        hitNormalX = nx;
        hitNormalZ = nz;
      } else {
        // Inside box: push out nearest face
        const left = pos.x - c.minX;
        const right = c.maxX - pos.x;
        const top = pos.z - c.minZ;
        const bot = c.maxZ - pos.z;
        const m = Math.min(left, right, top, bot);
        if (m === left) { pos.x = c.minX - r; hitNormalX = -1; }
        else if (m === right) { pos.x = c.maxX + r; hitNormalX = 1; }
        else if (m === top) { pos.z = c.minZ - r; hitNormalZ = -1; }
        else { pos.z = c.maxZ + r; hitNormalZ = 1; }
      }
    }
  }

  return { hitWall, nx: hitNormalX, nz: hitNormalZ };
}

/**
 * Returns the floor/rooftop Y height underneath (x, z) given current feet height.
 */
export function getSupportHeight(x, z, feetY, colliders, radius = 0.45) {
  let maxY = 0;
  // Check sidewalk slabs (any area outside road corridors)
  const onRoadX = ROAD_CENTERS.some((rc) => Math.abs(x - rc) < ROAD_WIDTH / 2);
  const onRoadZ = ROAD_CENTERS.some((rc) => Math.abs(z - rc) < ROAD_WIDTH / 2);
  if (!onRoadX && !onRoadZ && Math.abs(x) < 142 && Math.abs(z) < 142) {
    maxY = SIDEWALK_HEIGHT;
  }

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ
    ) {
      if (feetY >= c.height - 0.85 && c.height > maxY) {
        maxY = c.height;
      }
    }
  }
  return maxY;
}
