import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Generates crisp procedural glass / concrete / art-deco skyscraper facade textures
 * with matching emissive/roughness contrast so sunset light catches windows vividly.
 */
export function createBuildingFacadeTexture(style = 0) {
  const w = 256;
  const h = 512;
  const colCanvas = makeCanvas(w, h);
  const ctx = colCanvas.getContext('2d');

  const palettes = [
    { wall: '#3c4a5c', trim: '#293442', glassA: '#78b4d8', glassB: '#36587a', warm: '#ffd58f', cols: 6, rows: 14, padX: 7, padY: 6 },
    { wall: '#b8aa99', trim: '#8f8171', glassA: '#5f849c', glassB: '#2f4556', warm: '#ffca7a', cols: 5, rows: 12, padX: 9, padY: 8 },
    { wall: '#2e3f4f', trim: '#1d2934', glassA: '#8cc9e8', glassB: '#2b4f6e', warm: '#ffdd99', cols: 8, rows: 16, padX: 4, padY: 5 },
    { wall: '#6e5e56', trim: '#4f423c', glassA: '#89a7bc', glassB: '#344757', warm: '#ffc670', cols: 4, rows: 10, padX: 11, padY: 9 },
    { wall: '#465460', trim: '#708090', glassA: '#9ed2e6', glassB: '#3e627a', warm: '#ffe2a6', cols: 7, rows: 15, padX: 5, padY: 4 },
    { wall: '#c7b8a1', trim: '#a6967f', glassA: '#688ea8', glassB: '#2c4152', warm: '#ffd285', cols: 6, rows: 12, padX: 8, padY: 7 },
  ];

  const p = palettes[style % palettes.length];
  const emiCanvas = makeCanvas(w, h);
  const ectx = emiCanvas.getContext('2d');
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Base masonry / mullion color
  ctx.fillStyle = p.wall;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal floor band variation
  const cellW = w / p.cols;
  const cellH = h / p.rows;
  for (let r = 0; r < p.rows; r++) {
    ctx.fillStyle = r % 2 === 0 ? p.trim : p.wall;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(0, r * cellH, w, 4);
    ctx.globalAlpha = 1;
  }

  // Slight facade vertical streaks for realism
  for (let x = 0; x < w; x += 4) {
    const shade = (Math.sin(x * 0.37 + style * 2) * 0.5 + 0.5) * 0.06;
    ctx.fillStyle = `rgba(0,0,0,${shade.toFixed(3)})`;
    ctx.fillRect(x, 0, 2, h);
  }

  // Seeded pseudo-random
  let seed = 1337 + style * 919;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < p.rows; r++) {
    for (let c = 0; c < p.cols; c++) {
      const wx = c * cellW + p.padX;
      const wy = r * cellH + p.padY;
      const ww = cellW - p.padX * 2;
      const wh = cellH - p.padY * 2;

      const lit = rand() > 0.62;
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      if (lit) {
        grad.addColorStop(0, p.warm);
        grad.addColorStop(0.6, '#d99a4a');
        grad.addColorStop(1, p.glassB);
        ectx.fillStyle = rand() > 0.45 ? 'rgba(255, 206, 128, 0.72)' : 'rgba(255, 174, 88, 0.42)';
        ectx.fillRect(wx, wy, ww, wh);
      } else {
        const gMix = rand() > 0.5 ? p.glassA : '#5b82a1';
        grad.addColorStop(0, gMix);
        grad.addColorStop(0.45, p.glassB);
        grad.addColorStop(1, '#1f3042');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Diagonal glass sky reflection highlight
      ctx.fillStyle = 'rgba(255, 244, 224, 0.14)';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + ww * 0.55, wy);
      ctx.lineTo(wx, wy + wh * 0.58);
      ctx.closePath();
      ctx.fill();

      // Window frame bevel
      ctx.strokeStyle = 'rgba(12,18,26,0.45)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(wx, wy, ww, wh);
    }
  }

  // Horizontal ledge accent lines
  ctx.fillStyle = p.trim;
  for (let r = 0; r <= p.rows; r += 3) {
    ctx.fillRect(0, r * cellH - 2, w, 3);
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emiCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

export function createRoadTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');

  // Rich sunlit slate asphalt (bright enough for high silhouette contrast)
  ctx.fillStyle = '#474e59';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 58 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 8})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createSidewalkTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#b4b1a9';
  ctx.fillRect(0, 0, 256, 256);

  // Paver grid
  const step = 64;
  for (let y = 0; y < 256; y += step) {
    for (let x = 0; x < 256; x += step) {
      const tint = 166 + Math.floor(Math.random() * 18);
      ctx.fillStyle = `rgb(${tint + 2},${tint},${tint - 5})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }

  ctx.strokeStyle = 'rgba(70,68,64,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += step) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createScorchTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 58);
  g.addColorStop(0, 'rgba(255, 130, 36, 0.95)');
  g.addColorStop(0.18, 'rgba(255, 68, 18, 0.85)');
  g.addColorStop(0.36, 'rgba(22, 16, 14, 0.94)');
  g.addColorStop(0.7, 'rgba(18, 16, 16, 0.62)');
  g.addColorStop(1, 'rgba(18, 16, 16, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowSpriteTexture(inner = '#fff6dc', mid = '#ff9824', outer = 'rgba(255,90,10,0)') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.32, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoofHelipadTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4e555e';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(88, 72, 20, 112);
  ctx.fillRect(148, 72, 20, 112);
  ctx.fillRect(108, 118, 40, 20);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
