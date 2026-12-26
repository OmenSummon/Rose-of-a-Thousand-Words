import * as THREE from 'three';
import { LANGUAGES } from '../data/languages.js';

function createRng(seed = 20261231) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function drawFallbackPortraitCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#18100a';
  ctx.fillRect(0, 0, width, height);

  const cx = width * 0.5;
  const cy = height * 0.48;
  const scale = Math.min(width, height) * 0.34;
  const grad = ctx.createRadialGradient(cx, cy, scale * 0.08, cx, cy, scale * 1.45);
  grad.addColorStop(0, '#fff4d4');
  grad.addColorStop(0.55, '#e8a84c');
  grad.addColorStop(1, 'rgba(24, 16, 10, 0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let t = 0; t <= Math.PI * 2 + 0.05; t += 0.05) {
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
    const px = cx + (hx / 17) * scale;
    const py = cy + (hy / 17) * scale;
    if (t === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  return canvas;
}

/**
 * Loads /new-year-image.png (with /public/ fallback and graceful procedural heart fallback)
 * as a full-resolution SRGB texture with natural aspect ratio (Scene 1).
 */
export async function loadPortraitTexture() {
  const candidates = ['/new-year-image.png', '/public/new-year-image.png'];
  let img = null;

  for (const src of candidates) {
    img = await new Promise((resolve) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => (el.naturalWidth > 0 ? resolve(el) : resolve(null));
      el.onerror = () => resolve(null);
      el.src = src;
    });
    if (img) break;
  }

  const aspect = img && img.naturalWidth > 0 ? img.naturalWidth / img.naturalHeight : 0.75;
  let portraitTexture;

  if (img) {
    portraitTexture = new THREE.Texture(img);
  } else {
    const fallback = drawFallbackPortraitCanvas(768, Math.round(768 / aspect));
    portraitTexture = new THREE.CanvasTexture(fallback);
  }

  portraitTexture.colorSpace = THREE.SRGBColorSpace;
  portraitTexture.minFilter = THREE.LinearMipmapLinearFilter;
  portraitTexture.magFilter = THREE.LinearFilter;
  portraitTexture.generateMipmaps = true;
  portraitTexture.flipY = true;
  portraitTexture.needsUpdate = true;

  const worldH = 3.9;
  const worldW = worldH * aspect;
  return { portraitTexture, aspect, worldW, worldH };
}

/**
 * Generates a dense, bold, tightly packed tileable 1024x1024 canvas texture
 * filled edge-to-edge with "I love you" across multiple languages (Scene 1).
 */
export function createDenseTextTileTexture() {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: true });

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const featuredPhrases = [
    'আমি তোমাকে ভালোবাসি',
    'I love you',
    'मैं तुमसे प्यार करता हूँ',
    "Je t'aime",
    'Ti amo',
    'Te quiero',
    '愛してる',
    '사랑해',
    '我爱你',
    'أحبك',
    'Я тебя люблю',
    "Σ' αγαπώ",
    'Ich liebe dich',
    'Eu te amo',
    'I love you, Srijita',
    ...LANGUAGES.slice(15, 55).map((l) => l.phrase),
  ];

  ctx.font =
    '700 23px "Inter", "Noto Sans", "Noto Sans Bengali", "Noto Sans Devanagari", "Noto Sans Arabic", "Noto Sans JP", "Noto Sans KR", "Noto Sans SC", "Nirmala UI", system-ui, sans-serif';

  const rowHeight = 26;
  const rows = Math.ceil(size / rowHeight);
  let phraseIdx = 0;

  for (let r = 0; r < rows; r++) {
    const y = r * rowHeight + rowHeight * 0.5;
    let x = -((r * 73) % 180);
    while (x < size + 260) {
      const phrase = featuredPhrases[phraseIdx % featuredPhrases.length];
      phraseIdx++;
      const w = ctx.measureText(phrase).width;
      ctx.fillText(phrase, x, y);
      if (x < 0) {
        ctx.fillText(phrase, x + size, y);
      }
      x += w + 10;
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Swirling golden stardust constellation that sweeps inward as the Scene 1 portrait fades in.
 */
export function createPortraitSwirlGeometry(worldW, worldH, isMobile = false) {
  const rng = createRng(445566);
  const count = isMobile ? 1100 : 1800;
  const startPos = new Float32Array(count * 3);
  const targetPos = new Float32Array(count * 3);
  const meta = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const r = 3.2 + Math.pow(rng(), 0.7) * 4.8;
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    startPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    startPos[i * 3 + 1] = r * Math.cos(phi) * 0.8 + 0.1;
    startPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 0.5;

    const u = rng() * 2 - 1;
    const v = rng() * 2 - 1;
    targetPos[i * 3] = u * worldW * 0.45;
    targetPos[i * 3 + 1] = v * worldH * 0.45 + 0.08;
    targetPos[i * 3 + 2] = (rng() - 0.5) * 0.18;

    meta[i * 3] = rng();
    meta[i * 3 + 1] = 2.0 + rng() * 3.2;
    meta[i * 3 + 2] = rng();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(targetPos, 3));
  geo.setAttribute('aStartPos', new THREE.BufferAttribute(startPos, 3));
  geo.setAttribute('aSwirlMeta', new THREE.BufferAttribute(meta, 3));
  return geo;
}

// ============================================================================
// SCENE 3: CINEMATIC WINTER WONDERLAND LANDSCAPE, CABIN, ORGANIC PINES & BLOOMS
// ============================================================================

/**
 * Shared winding S-curve snow path leading from foreground to cabin porch.
 * Kept synchronized with getPathCenterX() in newYearTerrain.frag.glsl.
 */
export function getSnowPathCenter(z) {
  const cabinBlend = smoothstep(-1.5, -7.8, z);
  return -0.35 * Math.sin(z * 0.30 + 0.4) + 1.45 * cabinBlend;
}

/**
 * Rolling snowy landscape heightfield with snowdrifts, valley hills,
 * a subtle sunken winding trail, and cushioned foreground flower mounds.
 */
export function getSnowHeight(x, z) {
  const driftA = 0.13 * Math.sin(x * 0.36 + 0.4) * Math.cos(z * 0.30 - 0.2);
  const driftB = 0.07 * Math.cos(x * 0.72 - z * 0.46) + 0.04 * Math.sin(x * 1.15 + z * 0.9);
  const meadow = -1.26 + driftA + driftB;

  const hillMask = smoothstep(-1.4, -10.8, z);
  const hill =
    hillMask *
    (1.26 + 0.36 * Math.sin(x * 0.20 - 0.35) + 0.22 * Math.cos(x * 0.46 + z * 0.22));

  const sideBanks = Math.pow(Math.min(1, Math.abs(x) / 10.5), 2.0) * 0.62 * (1 - hillMask * 0.3);

  // Subtle depressed trail + slightly raised snow banks along the winding path
  const pathX = getSnowPathCenter(z);
  const distPath = Math.abs(x - pathX);
  const inTrailRange = smoothstep(4.5, 3.2, z) * (1 - smoothstep(-6.8, -8.2, z));
  const pathDepression = -0.075 * (1 - smoothstep(0.28, 0.72, distPath)) * inTrailRange;
  const pathRim =
    0.065 *
    Math.exp(-Math.pow((distPath - 0.88) * 2.3, 2)) *
    inTrailRange;

  // Cushioned natural snow mounds cradling the left and right foreground winter rose clusters
  const dLeft = Math.hypot((x + 1.92) / 1.28, (z - 1.92) / 0.86);
  const dRight = Math.hypot((x - 1.95) / 1.18, (z - 2.0) / 0.82);
  const leftMound = 0.14 * Math.exp(-dLeft * dLeft * 1.45);
  const rightMound = 0.13 * Math.exp(-dRight * dRight * 1.45);

  return meadow + hill + sideBanks + pathDepression + pathRim + leftMound + rightMound;
}

export function createSnowTerrainGeometry() {
  const geo = new THREE.PlaneGeometry(48, 44, 96, 88);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -12);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getSnowHeight(x, z));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Dramatic jagged snow-capped mountain ridges framing the cabin and night sky theater.
 */
export function createMountainRidgesGeometry() {
  const ridges = [
    { zBase: -18.5, width: 52, baseY: -0.6, amp: 4.1, seed: 1.35, depthLayer: 0.0, rightPeak: 1.0 },
    { zBase: -25.5, width: 66, baseY: -0.3, amp: 6.4, seed: 3.9, depthLayer: 1.0, rightPeak: 1.42 },
  ];

  const positions = [];
  const normals = [];
  const ridgeMeta = [];
  const indices = [];

  let vertCursor = 0;

  for (let r = 0; r < ridges.length; r++) {
    const cfg = ridges[r];
    const cols = 92;
    const rows = 14;

    for (let ir = 0; ir <= rows; ir++) {
      const v = ir / rows;
      for (let ic = 0; ic <= cols; ic++) {
        const u = ic / cols;
        const x = (u - 0.5) * cfg.width;

        // Sharp alpine ridgelines using abs(sin) folded ridges + towering right peak above cabin
        const foldA = 1.0 - Math.abs(Math.sin(x * 0.19 + cfg.seed));
        const foldB = 1.0 - Math.abs(Math.cos(x * 0.43 - cfg.seed * 0.8));
        const valleyDip = 1.0 - 0.42 * Math.exp(-Math.pow((x + 4.8) / 7.5, 2)); // Open sky for fireworks on upper-left
        const mainPeakBoost = 1.0 + cfg.rightPeak * 0.65 * Math.exp(-Math.pow((x - 9.5) / 8.0, 2));

        const crest = Math.max(0.28, (0.32 + 0.48 * foldA + 0.28 * foldB) * valleyDip * mainPeakBoost);
        const ridgeH = crest * cfg.amp;

        const y = cfg.baseY + v * ridgeH;
        const z = cfg.zBase - (1 - v) * 3.1 + 0.72 * Math.sin(x * 0.36 + v * 2.2);

        positions.push(x, y, z);
        normals.push(0.18 * Math.cos(x * 0.45), 0.52, 0.84);
        ridgeMeta.push(v, cfg.depthLayer);
      }
    }

    const stride = cols + 1;
    for (let ir = 0; ir < rows; ir++) {
      for (let ic = 0; ic < cols; ic++) {
        const a = vertCursor + ir * stride + ic;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    vertCursor += (rows + 1) * stride;
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('aRidgeMeta', new THREE.Float32BufferAttribute(ridgeMeta, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates a cupped obovate frost-rose / hellebore petal with rounded ruffled rim.
 */
function evalFrostRosePetal(u, v, maxW, maxL, cup, curl, out) {
  const vc = Math.max(0, Math.min(1, v));
  const lobe = Math.sin(Math.PI * Math.pow(vc, 0.44));
  const width = maxW * (0.14 * (1 - vc) + 0.86 * Math.pow(Math.max(0, lobe), 0.48));
  const tipArc = 1.0 - 0.25 * u * u * Math.pow(vc, 1.3);
  const ruffle = Math.sin(u * Math.PI * 2.5) * 0.016 * smoothstep(0.68, 1.0, vc) * maxL;
  const length = maxL * vc * tipArc + ruffle;

  const x = u * width;
  const bowl = (1 - u * u) * cup * Math.sin(Math.PI * vc);
  const arch = Math.sin(vc * Math.PI * 0.65) * maxL * 0.14;
  const reflex = Math.pow(smoothstep(0.54, 1.0, vc), 1.85) * curl * maxL;

  return out.set(x, length, bowl + arch - reflex);
}

function mergeSimpleGeometries(geos) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.index ? g.index.count : g.attributes.position.count;
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const idxArr = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const p = g.attributes.position;
    const n = g.attributes.normal;
    posArr.set(p.array, vOffset * 3);
    normArr.set(n.array, vOffset * 3);

    if (g.index) {
      const idx = g.index.array;
      for (let k = 0; k < idx.length; k++) {
        idxArr[iOffset + k] = idx[k] + vOffset;
      }
      iOffset += idx.length;
    } else {
      for (let k = 0; k < p.count; k++) {
        idxArr[iOffset + k] = vOffset + k;
      }
      iOffset += p.count;
    }
    vOffset += p.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setIndex(new THREE.BufferAttribute(idxArr, 1));
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  return merged;
}

function buildCurvedDroopingLeaf(origin, azimuth, length, width) {
  const nu = 5;
  const nv = 8;
  const positions = [];
  const normals = [];
  const indices = [];

  const dir = new THREE.Vector3(Math.cos(azimuth), 0.38, Math.sin(azimuth)).normalize();
  const right = new THREE.Vector3(-Math.sin(azimuth), 0, Math.cos(azimuth)).normalize();
  const up = new THREE.Vector3().crossVectors(right, dir).normalize();
  const tmp = new THREE.Vector3();

  for (let iv = 0; iv <= nv; iv++) {
    const v = iv / nv;
    const env = Math.sin(Math.PI * Math.pow(v, 0.54));
    const arch = Math.sin(v * Math.PI * 0.72) * 0.06 * length;
    const droop = -0.36 * Math.pow(v, 1.85) * length;
    // Slight serrated outer margin notch
    const tooth = 1.0 + 0.08 * Math.sin(v * Math.PI * 7.0) * smoothstep(0.15, 0.85, v);
    for (let iu = 0; iu <= nu; iu++) {
      const u = (iu / nu) * 2 - 1;
      const lat = u * width * 0.5 * env * tooth;
      const fold = Math.abs(u) * 0.02 * env;
      tmp
        .copy(origin)
        .addScaledVector(dir, v * length)
        .addScaledVector(right, lat)
        .addScaledVector(up, arch + droop + fold);
      positions.push(tmp.x, tmp.y, tmp.z);
      normals.push(up.x, up.y, up.z);
    }
  }

  const stride = nu + 1;
  for (let iv = 0; iv < nv; iv++) {
    for (let iu = 0; iu < nu; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds 7 foreground winter frost-roses flanking the winding snow path
 * (4 on left snow mound, 3 on right snow mound) matching 9htBNZJEE5.jpg.
 */
export function createGroundedWinterFlowers(isMobile = false) {
  const rng = createRng(771133);

  const flowerPlacements = [
    // Left snow bank cluster (4 blooms)
    { x: -2.28, z: 2.02, h: 0.56, scale: 0.92, tiltX: 0.42, tiltZ: 0.16, bendX: -0.14, bendZ: 0.08, tint: 0.08 },
    { x: -1.68, z: 1.70, h: 0.65, scale: 0.98, tiltX: 0.39, tiltZ: 0.06, bendX: 0.10, bendZ: 0.10, tint: 0.54 },
    { x: -1.30, z: 2.34, h: 0.48, scale: 0.86, tiltX: 0.46, tiltZ: -0.06, bendX: 0.14, bendZ: 0.09, tint: 0.96 },
    { x: -2.60, z: 1.44, h: 0.52, scale: 0.84, tiltX: 0.42, tiltZ: 0.22, bendX: -0.18, bendZ: 0.06, tint: 0.42 },
    // Right snow bank cluster (3 blooms)
    { x: 1.38, z: 2.28, h: 0.50, scale: 0.88, tiltX: 0.45, tiltZ: -0.06, bendX: -0.12, bendZ: 0.10, tint: 0.05 },
    { x: 1.96, z: 1.74, h: 0.64, scale: 0.96, tiltX: 0.40, tiltZ: -0.12, bendX: 0.08, bendZ: 0.09, tint: 0.94 },
    { x: 2.48, z: 2.06, h: 0.52, scale: 0.86, tiltX: 0.44, tiltZ: -0.18, bendX: 0.16, bendZ: 0.07, tint: 0.52 },
  ];

  const stemLeafGeos = [];
  const flowers = [];

  const nu = isMobile ? 6 : 8;
  const nv = isMobile ? 9 : 11;
  const zAxis = new THREE.Vector3(0, 0, 1);
  const flowerEuler = new THREE.Euler();
  const flowerQuat = new THREE.Quaternion();
  const azQuat = new THREE.Quaternion();
  const totalQuat = new THREE.Quaternion();
  const pTmp = new THREE.Vector3();
  const pU1 = new THREE.Vector3();
  const pU2 = new THREE.Vector3();
  const pV1 = new THREE.Vector3();
  const pV2 = new THREE.Vector3();
  const tU = new THREE.Vector3();
  const tV = new THREE.Vector3();
  const nVec = new THREE.Vector3();
  const hVec = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);

  for (let f = 0; f < flowerPlacements.length; f++) {
    const cfg = flowerPlacements[f];
    const groundY = getSnowHeight(cfg.x, cfg.z);

    // 1. Arching organic stem rooted deeply into snow mound
    const p0 = new THREE.Vector3(cfg.x, groundY - 0.10, cfg.z);
    const p1 = new THREE.Vector3(cfg.x + cfg.bendX * 0.25, groundY + cfg.h * 0.34, cfg.z + cfg.bendZ * 0.3);
    const p2 = new THREE.Vector3(cfg.x + cfg.bendX * 0.78, groundY + cfg.h * 0.72, cfg.z + cfg.bendZ * 0.75);
    const headPos = new THREE.Vector3(cfg.x + cfg.bendX, groundY + cfg.h, cfg.z + cfg.bendZ);

    const stemCurve = new THREE.CatmullRomCurve3([p0, p1, p2, headPos]);
    stemLeafGeos.push(new THREE.TubeGeometry(stemCurve, 12, 0.017 * cfg.scale, 6, false));

    // Tiny stem rose thorns along middle arc
    for (let th = 0; th < 3; th++) {
      const tPos = stemCurve.getPoint(0.28 + th * 0.22);
      const thGeo = new THREE.ConeGeometry(0.010 * cfg.scale, 0.032 * cfg.scale, 4);
      const az = f * 1.9 + th * 2.2;
      thGeo.rotateZ(-Math.PI * 0.38);
      thGeo.rotateY(az);
      thGeo.translate(tPos.x + Math.cos(az) * 0.014, tPos.y, tPos.z + Math.sin(az) * 0.014);
      stemLeafGeos.push(thGeo);
    }

    // 2. 4 natural drooping serrated frost-dusted leaves
    for (let l = 0; l < 4; l++) {
      const leafAz = f * 1.35 + l * 1.65 + 0.3;
      const leafBase = stemCurve.getPoint(0.18 + l * 0.13);
      stemLeafGeos.push(buildCurvedDroopingLeaf(leafBase, leafAz, 0.29 * cfg.scale, 0.115 * cfg.scale));
    }

    // 3. 4 nested layers of smooth cupped frost-rose petals + golden stamen core
    const pPos = [];
    const pNorm = [];
    const pCenter = [];
    const pHinge = [];
    const pBloom = [];
    const pCoord = [];
    const pIndices = [];

    const sPos = [];
    const sCenter = [];
    const sMeta = [];

    let pVertCursor = 0;

    flowerEuler.set(cfg.tiltX, (f % 2 === 0 ? 1 : -1) * 0.22, cfg.tiltZ, 'YXZ');
    flowerQuat.setFromEuler(flowerEuler);

    const rings = [
      { count: isMobile ? 5 : 6, rad: 0.022, w: 0.088, l: 0.15, cup: 0.034, curl: 0.05, closedAng: 0.04, openAng: 0.36, ringNorm: 0.20 },
      { count: isMobile ? 6 : 7, rad: 0.036, w: 0.115, l: 0.19, cup: 0.044, curl: 0.10, closedAng: 0.10, openAng: 0.62, ringNorm: 0.46 },
      { count: isMobile ? 7 : 8, rad: 0.048, w: 0.140, l: 0.23, cup: 0.050, curl: 0.16, closedAng: 0.16, openAng: 0.90, ringNorm: 0.74 },
      { count: isMobile ? 5 : 7, rad: 0.058, w: 0.156, l: 0.255, cup: 0.052, curl: 0.22, closedAng: 0.22, openAng: 1.18, ringNorm: 1.00 },
    ];

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const angleOffset = (r * Math.PI) / ring.count + f * 0.65;

      for (let p = 0; p < ring.count; p++) {
        const az = angleOffset + (p / ring.count) * Math.PI * 2;
        azQuat.setFromAxisAngle(zAxis, az);
        totalQuat.multiplyQuaternions(flowerQuat, azQuat);

        hVec.set(1, 0, 0).applyQuaternion(totalQuat).normalize();
        const phase = f * 1.1 + r * 0.65 + p * 0.45;
        const baseVert = pVertCursor;

        for (let iv = 0; iv <= nv; iv++) {
          const v = iv / nv;
          const v1 = Math.max(0, v - 0.02);
          const v2 = Math.min(1, v + 0.02);
          for (let iu = 0; iu <= nu; iu++) {
            const u = (iu / nu) * 2 - 1;
            const u1 = Math.max(-1, u - 0.04);
            const u2 = Math.min(1, u + 0.04);

            evalFrostRosePetal(u, v, ring.w * cfg.scale, ring.l * cfg.scale, ring.cup * cfg.scale, ring.curl, pTmp);
            pTmp.y += ring.rad * cfg.scale;
            pTmp.applyQuaternion(totalQuat).add(headPos);

            evalFrostRosePetal(u1, v, ring.w * cfg.scale, ring.l * cfg.scale, ring.cup * cfg.scale, ring.curl, pU1);
            evalFrostRosePetal(u2, v, ring.w * cfg.scale, ring.l * cfg.scale, ring.cup * cfg.scale, ring.curl, pU2);
            tU.subVectors(pU2, pU1);

            evalFrostRosePetal(u, v1, ring.w * cfg.scale, ring.l * cfg.scale, ring.cup * cfg.scale, ring.curl, pV1);
            evalFrostRosePetal(u, v2, ring.w * cfg.scale, ring.l * cfg.scale, ring.cup * cfg.scale, ring.curl, pV2);
            tV.subVectors(pV2, pV1);

            nVec.crossVectors(tU, tV).normalize().applyQuaternion(totalQuat).normalize();
            if (nVec.lengthSq() < 0.1) nVec.copy(upVec);

            pPos.push(pTmp.x, pTmp.y, pTmp.z);
            pNorm.push(nVec.x, nVec.y, nVec.z);
            pCenter.push(headPos.x, headPos.y, headPos.z);
            pHinge.push(hVec.x, hVec.y, hVec.z);
            pBloom.push(ring.ringNorm, ring.closedAng, ring.openAng, phase);

            const edge = Math.max(smoothstep(0.60, 1.0, Math.abs(u)), smoothstep(0.72, 1.0, v));
            pCoord.push(u, v, edge, ring.ringNorm);
            pVertCursor++;
          }
        }

        const stride = nu + 1;
        for (let iv = 0; iv < nv; iv++) {
          for (let iu = 0; iu < nu; iu++) {
            const a = baseVert + iv * stride + iu;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            pIndices.push(a, b, c, b, d, c);
          }
        }
      }
    }

    const stamenCount = isMobile ? 18 : 28;
    for (let s = 0; s < stamenCount; s++) {
      const ang = rng() * Math.PI * 2;
      const rad = (0.014 + Math.pow(rng(), 0.72) * 0.056) * cfg.scale;
      const lift = (0.032 + rng() * 0.048) * cfg.scale;
      pTmp.set(Math.cos(ang) * rad, Math.sin(ang) * rad, lift).applyQuaternion(flowerQuat).add(headPos);

      sPos.push(pTmp.x, pTmp.y, pTmp.z);
      sCenter.push(headPos.x, headPos.y, headPos.z);
      sMeta.push(f * 0.7 + rng() * 2.0, (2.6 + rng() * 2.4) * cfg.scale, rng());
    }

    const petalsGeometry = new THREE.BufferGeometry();
    petalsGeometry.setIndex(pIndices);
    petalsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
    petalsGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(pNorm, 3));
    petalsGeometry.setAttribute('aFlowerCenter', new THREE.Float32BufferAttribute(pCenter, 3));
    petalsGeometry.setAttribute('aHingeAxis', new THREE.Float32BufferAttribute(pHinge, 3));
    petalsGeometry.setAttribute('aBloomParams', new THREE.Float32BufferAttribute(pBloom, 4));
    petalsGeometry.setAttribute('aPetalCoord', new THREE.Float32BufferAttribute(pCoord, 4));

    const stamenGeometry = new THREE.BufferGeometry();
    stamenGeometry.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
    stamenGeometry.setAttribute('aFlowerCenter', new THREE.Float32BufferAttribute(sCenter, 3));
    stamenGeometry.setAttribute('aStamenMeta', new THREE.Float32BufferAttribute(sMeta, 3));

    flowers.push({
      id: f,
      tint: cfg.tint,
      headPos,
      hitRadius: 0.46 * cfg.scale + 0.12,
      petalsGeometry,
      stamenGeometry,
    });
  }

  const stemsLeavesGeometry = mergeSimpleGeometries(stemLeafGeos);
  for (const g of stemLeafGeos) g.dispose();

  return { stemsLeavesGeometry, flowers };
}

/**
 * Generates procedural warm log-plank cabin timber texture (zero external image files).
 */
function createCabinTimberTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#472a18';
  ctx.fillRect(0, 0, size, size);

  const logs = 8;
  const logH = size / logs;
  for (let i = 0; i < logs; i++) {
    const y = i * logH;
    const g = ctx.createLinearGradient(0, y, 0, y + logH);
    g.addColorStop(0.0, '#2a170c');
    g.addColorStop(0.22, '#5c3822');
    g.addColorStop(0.55, '#6e4429');
    g.addColorStop(0.86, '#432717');
    g.addColorStop(1.0, '#201008');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, size, logH);

    // Subtle woodgrain streaks
    ctx.strokeStyle = 'rgba(28, 14, 7, 0.25)';
    ctx.lineWidth = 1;
    for (let s = 0; s < 5; s++) {
      const sy = y + 6 + (s / 5) * (logH - 12);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.bezierCurveTo(size * 0.33, sy + 2, size * 0.66, sy - 2, size, sy + 1);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds an organic drooping pine bough spray + matching upper snow cushion (NO flat cones).
 */
function appendDroopingPineBough(posArr, normArr, idxArr, snowPos, snowNorm, snowIdx, origin, az, len, wid, droop) {
  const segs = 3;
  const dir = new THREE.Vector3(Math.cos(az), -0.18, Math.sin(az)).normalize();
  const right = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)).normalize();
  const up = new THREE.Vector3().crossVectors(right, dir).normalize();
  const p = new THREE.Vector3();

  // Needles bough (crossed spine + flared needle skirt)
  const baseV = posArr.length / 3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const widthT = wid * (1 - t * 0.85) * (t === 0 ? 0.45 : 1.0);
    const drop = -droop * Math.pow(t, 1.55) * len;
    for (const side of [-1, 0, 1]) {
      const lift = side === 0 ? 0.045 * len * (1 - t * 0.5) : -0.025 * len;
      p.copy(origin)
        .addScaledVector(dir, t * len)
        .addScaledVector(right, side * widthT * 0.5)
        .addScaledVector(up, drop + lift);
      posArr.push(p.x, p.y, p.z);
      normArr.push(side * right.x * 0.4 + up.x * 0.85, Math.max(0.25, up.y * 0.85), side * right.z * 0.4 + up.z * 0.85);
    }
  }
  for (let i = 0; i < segs; i++) {
    const r0 = baseV + i * 3;
    const r1 = r0 + 3;
    idxArr.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    idxArr.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }

  // Thick sculpted snow pad resting along the top surface of the bough
  const sBaseV = snowPos.length / 3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const sw = wid * 0.42 * Math.sin(Math.PI * (0.15 + t * 0.78));
    const drop = -droop * Math.pow(t, 1.55) * len + 0.052 * len * (1 - t * 0.4);
    for (const side of [-1, 0, 1]) {
      const crown = side === 0 ? 0.032 * len : 0.0;
      p.copy(origin)
        .addScaledVector(dir, t * len * 0.94)
        .addScaledVector(right, side * sw)
        .addScaledVector(up, drop + crown);
      snowPos.push(p.x, p.y, p.z);
      snowNorm.push(up.x * 0.3 + side * right.x * 0.25, 0.92, up.z * 0.3 + side * right.z * 0.25);
    }
  }
  for (let i = 0; i < segs; i++) {
    const r0 = sBaseV + i * 3;
    const r1 = r0 + 3;
    snowIdx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    snowIdx.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }
}

/**
 * Builds the detailed cozy timber cabin (log texture, dormer, heavy roof snow,
 * glistening icicles, mullioned windows, porch + lantern, wreath, chimney smoke),
 * rustic snow-trail lanterns, split-rail fence, ground flower lanterns,
 * and 15 organic snow-laden pine trees batched into minimal draw calls.
 */
export function createCabinAndPines(isMobile = false) {
  const rng = createRng(251226);
  const group = new THREE.Group();
  const disposables = [];

  const track = (item) => {
    disposables.push(item);
    return item;
  };

  // --- Cozy Timber Cabin positioned midground-right matching 9htBNZJEE5.jpg ---
  const cabinX = 2.05;
  const cabinZ = -7.8;
  const cabinY = getSnowHeight(cabinX, cabinZ) - 0.1;

  const cabinGroup = new THREE.Group();
  cabinGroup.position.set(cabinX, cabinY, cabinZ);
  cabinGroup.rotation.y = -0.44;

  const timberTex = track(createCabinTimberTexture());
  const timberMat = track(new THREE.MeshLambertMaterial({ color: 0xd0a27a, map: timberTex }));
  const darkWoodMat = track(new THREE.MeshLambertMaterial({ color: 0x26150c }));
  const roofSnowMat = track(new THREE.MeshLambertMaterial({ color: 0xdce8fa }));
  const icicleMat = track(
    new THREE.MeshBasicMaterial({ color: 0xcbe8ff, transparent: true, opacity: 0.78 })
  );
  const windowGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xffd078 }));
  const doorGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xf6a948 }));

  // Log cabin main body + front gable peak
  const bodyMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.96, 1.08, 1.56)), timberMat);
  bodyMesh.position.y = 0.54;
  cabinGroup.add(bodyMesh);

  const gableGeo = track(new THREE.ConeGeometry(0.7, 0.78, 4));
  gableGeo.rotateY(Math.PI / 4);
  gableGeo.scale(1.98, 1.05, 1.58);
  const gableMesh = new THREE.Mesh(gableGeo, timberMat);
  gableMesh.position.y = 1.32;
  cabinGroup.add(gableMesh);

  // Overhanging gabled roof + thick undulating snow cap
  const roofW = 2.48;
  const roofL = 1.34;
  const roofAngle = 0.60;
  const eavesGeo = track(new THREE.BoxGeometry(roofW, 0.08, roofL));
  const snowRoofGeo = track(new THREE.BoxGeometry(roofW + 0.10, 0.16, roofL + 0.08));

  for (const side of [-1, 1]) {
    const eaves = new THREE.Mesh(eavesGeo, darkWoodMat);
    eaves.position.set(0, 1.35, side * 0.54);
    eaves.rotation.x = side * roofAngle;
    cabinGroup.add(eaves);

    const snowCap = new THREE.Mesh(snowRoofGeo, roofSnowMat);
    snowCap.position.set(0, 1.44, side * 0.54);
    snowCap.rotation.x = side * roofAngle;
    cabinGroup.add(snowCap);
  }

  // Side dormer window with mini snow gable roof
  const dormerGroup = new THREE.Group();
  dormerGroup.position.set(0.45, 1.36, 0.58);
  const dormerBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.34, 0.42)), timberMat);
  dormerGroup.add(dormerBox);
  const dormerSnow = new THREE.Mesh(track(new THREE.ConeGeometry(0.34, 0.24, 4)), roofSnowMat);
  dormerSnow.rotation.y = Math.PI / 4;
  dormerSnow.position.set(0, 0.24, 0);
  dormerGroup.add(dormerSnow);
  const dormerPane = new THREE.Mesh(track(new THREE.PlaneGeometry(0.20, 0.18)), windowGlowMat);
  dormerPane.position.set(0, 0.01, 0.215);
  dormerGroup.add(dormerPane);
  cabinGroup.add(dormerGroup);

  // Illuminated Timber Front Porch (deck, roof, 4 pillars, railing, front steps)
  const porchGroup = new THREE.Group();
  porchGroup.position.set(0, 0, 1.02);

  const porchDeck = new THREE.Mesh(track(new THREE.BoxGeometry(1.98, 0.10, 0.56)), darkWoodMat);
  porchDeck.position.set(0, 0.05, 0);
  porchGroup.add(porchDeck);

  const porchRoof = new THREE.Mesh(track(new THREE.BoxGeometry(2.14, 0.06, 0.68)), darkWoodMat);
  porchRoof.position.set(0, 0.88, 0.02);
  porchRoof.rotation.x = 0.22;
  porchGroup.add(porchRoof);

  const porchRoofSnow = new THREE.Mesh(track(new THREE.BoxGeometry(2.20, 0.09, 0.72)), roofSnowMat);
  porchRoofSnow.position.set(0, 0.94, 0.02);
  porchRoofSnow.rotation.x = 0.22;
  porchGroup.add(porchRoofSnow);

  const postGeo = track(new THREE.CylinderGeometry(0.032, 0.036, 0.82, 6));
  for (const px of [-0.90, -0.32, 0.32, 0.90]) {
    const post = new THREE.Mesh(postGeo, darkWoodMat);
    post.position.set(px, 0.45, 0.22);
    porchGroup.add(post);
  }
  const railGeo = track(new THREE.BoxGeometry(0.58, 0.035, 0.035));
  for (const rx of [-0.61, 0.61]) {
    const rail = new THREE.Mesh(railGeo, darkWoodMat);
    rail.position.set(rx, 0.32, 0.22);
    porchGroup.add(rail);
  }
  // Porch steps facing path
  for (let st = 0; st < 2; st++) {
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.06, 0.14)), darkWoodMat);
    step.position.set(0, 0.02 - st * 0.05, 0.32 + st * 0.12);
    porchGroup.add(step);
  }
  cabinGroup.add(porchGroup);

  // Glistening Icicles hanging along front roof & porch eaves
  const icicleGeo = track(new THREE.ConeGeometry(0.016, 0.11, 5));
  icicleGeo.rotateX(Math.PI);
  for (let i = 0; i < 14; i++) {
    const ic = new THREE.Mesh(icicleGeo, icicleMat);
    const ix = -0.98 + (i / 13) * 1.96;
    const scaleY = 0.6 + rng() * 0.85;
    ic.scale.set(0.85, scaleY, 0.85);
    ic.position.set(ix, 0.78 - 0.04 * scaleY, 1.32);
    cabinGroup.add(ic);
  }

  // Warm glowing mullioned windows (upper attic, 2 front windows, side window, door)
  const addWindow = (parent, x, y, z, w, h, rotY = 0) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.03)), darkWoodMat);
    frame.position.z = -0.01;
    wg.add(frame);
    const pane = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), windowGlowMat);
    pane.position.z = 0.012;
    wg.add(pane);
    const mV = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, h + 0.01, 0.032)), darkWoodMat);
    mV.position.z = 0.016;
    wg.add(mV);
    const mH = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.01, 0.02, 0.032)), darkWoodMat);
    mH.position.z = 0.016;
    wg.add(mH);
    parent.add(wg);
  };

  addWindow(cabinGroup, -0.58, 0.54, 0.785, 0.32, 0.34);
  addWindow(cabinGroup, 0.58, 0.54, 0.785, 0.32, 0.34);
  addWindow(cabinGroup, 0, 1.24, 0.785, 0.28, 0.28);
  addWindow(cabinGroup, -0.985, 0.54, 0.1, 0.32, 0.32, -Math.PI / 2);

  // Front Door + Holiday Wreath above porch door
  const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.58, 0.04)), darkWoodMat);
  doorFrame.position.set(0, 0.31, 0.785);
  cabinGroup.add(doorFrame);

  const doorGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.24, 0.48)), doorGlowMat);
  doorGlow.position.set(0, 0.31, 0.81);
  cabinGroup.add(doorGlow);

  // Holiday Wreath (evergreen ring + festive crimson/gold bow accents)
  const wreathMat = track(new THREE.MeshLambertMaterial({ color: 0x1a472e }));
  const wreathGoldMat = track(new THREE.MeshBasicMaterial({ color: 0xffc65c }));
  const wreathRedMat = track(new THREE.MeshBasicMaterial({ color: 0xd9384a }));
  const wreath = new THREE.Mesh(track(new THREE.TorusGeometry(0.085, 0.028, 6, 14)), wreathMat);
  wreath.position.set(0, 0.68, 0.83);
  cabinGroup.add(wreath);
  const wreathRibbon = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.045, 0.02)), wreathRedMat);
  wreathRibbon.position.set(0, 0.59, 0.85);
  cabinGroup.add(wreathRibbon);
  for (let b = 0; b < 5; b++) {
    const ba = (b / 5) * Math.PI * 2;
    const berry = new THREE.Mesh(track(new THREE.SphereGeometry(0.014, 5, 5)), wreathGoldMat);
    berry.position.set(Math.cos(ba) * 0.085, 0.68 + Math.sin(ba) * 0.085, 0.855);
    cabinGroup.add(berry);
  }

  // Hanging porch lantern
  const lanternBulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.046, 8, 8)), windowGlowMat);
  lanternBulb.position.set(0.24, 0.68, 1.06);
  cabinGroup.add(lanternBulb);

  // Chimney + snow cap
  const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.72, 0.26)), darkWoodMat);
  chimney.position.set(-0.52, 1.62, -0.22);
  cabinGroup.add(chimney);
  const chimneySnow = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.08, 0.32)), roofSnowMat);
  chimneySnow.position.set(-0.52, 2.00, -0.22);
  cabinGroup.add(chimneySnow);

  // Eaves + porch roofline twinkling fairy lights
  const eavesCount = 26;
  const bulbPos = new Float32Array(eavesCount * 3);
  const bulbMeta = new Float32Array(eavesCount * 3);
  for (let b = 0; b < eavesCount; b++) {
    const t = b / (eavesCount - 1);
    if (b < 14) {
      const k = b / 13;
      bulbPos[b * 3] = (k - 0.5) * 2.34;
      bulbPos[b * 3 + 1] = 1.02 - Math.sin(k * Math.PI) * 0.04;
      bulbPos[b * 3 + 2] = 1.10;
    } else {
      const k = (b - 14) / 11;
      bulbPos[b * 3] = (k - 0.5) * 2.04;
      bulbPos[b * 3 + 1] = 0.80 - Math.sin(k * Math.PI) * 0.04;
      bulbPos[b * 3 + 2] = 1.33;
    }
    bulbMeta[b * 3] = b * 0.45;
    bulbMeta[b * 3 + 1] = 6.5;
    bulbMeta[b * 3 + 2] = rng();
  }
  const eavesLightsGeo = track(new THREE.BufferGeometry());
  eavesLightsGeo.setAttribute('position', new THREE.BufferAttribute(bulbPos, 3));
  eavesLightsGeo.setAttribute('aLightMeta', new THREE.BufferAttribute(bulbMeta, 3));

  // Chimney smoke particles
  const smokeWorldOrigin = new THREE.Vector3(-0.52, 2.05, -0.22)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), cabinGroup.rotation.y)
    .add(cabinGroup.position);

  const smokeCount = 32;
  const smokeSeeds = new Float32Array(smokeCount * 3);
  const smokePos = new Float32Array(smokeCount * 3);
  for (let s = 0; s < smokeCount; s++) {
    smokePos[s * 3] = smokeWorldOrigin.x;
    smokePos[s * 3 + 1] = smokeWorldOrigin.y;
    smokePos[s * 3 + 2] = smokeWorldOrigin.z;
    smokeSeeds[s * 3] = s / smokeCount;
    smokeSeeds[s * 3 + 1] = (rng() - 0.5) * 0.48;
    smokeSeeds[s * 3 + 2] = 20 + rng() * 14;
  }
  const smokeGeo = track(new THREE.BufferGeometry());
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  smokeGeo.setAttribute('aSmokeMeta', new THREE.BufferAttribute(smokeSeeds, 3));

  group.add(cabinGroup);

  const cabinLightWorldPos = new THREE.Vector3(0.0, 0.72, 1.35)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), cabinGroup.rotation.y)
    .add(cabinGroup.position);

  const spotTargetWorldPos = new THREE.Vector3(-0.35, -0.8, 3.0)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), cabinGroup.rotation.y)
    .add(cabinGroup.position);

  // --- Cozy Timber Trail Lanterns + Foreground Flower Ground Lanterns ---
  const trailLanterns = [];
  const trailLanternSpecs = [
    { x: -0.52, z: -0.15, h: 0.74 },
    { x: 0.62, z: -4.25, h: 0.78 },
  ];
  for (const tl of trailLanternSpecs) {
    const ty = getSnowHeight(tl.x, tl.z);
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.032, tl.h, 6)), darkWoodMat);
    post.position.set(tl.x, ty + tl.h * 0.5 - 0.04, tl.z);
    group.add(post);

    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.025, 0.025)), darkWoodMat);
    arm.position.set(tl.x + 0.06, ty + tl.h - 0.06, tl.z);
    group.add(arm);

    const glass = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.11, 0.08)), windowGlowMat);
    glass.position.set(tl.x + 0.12, ty + tl.h - 0.14, tl.z);
    group.add(glass);

    trailLanterns.push(new THREE.Vector3(tl.x + 0.12, ty + tl.h - 0.14, tl.z));
  }

  // Ground lanterns illuminating flower snow mounds
  for (const gx of [-1.85, 1.88]) {
    const gz = 1.98;
    const gy = getSnowHeight(gx, gz);
    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(0.06, 0.05, 5)), darkWoodMat);
    cap.position.set(gx, gy + 0.13, gz);
    group.add(cap);
    const glow = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.038, 0.08, 6)), windowGlowMat);
    glow.position.set(gx, gy + 0.065, gz);
    group.add(glow);
  }

  // Rustic wooden split-rail fence sections along meadow flank
  const fenceGeo = track(new THREE.BoxGeometry(1.15, 0.035, 0.035));
  const fPostGeo = track(new THREE.CylinderGeometry(0.03, 0.035, 0.44, 5));
  for (const fx of [-2.4, -1.35]) {
    const fz = -3.4;
    const fy = getSnowHeight(fx, fz);
    const fp = new THREE.Mesh(fPostGeo, darkWoodMat);
    fp.position.set(fx, fy + 0.16, fz);
    group.add(fp);
    if (fx < -1.5) {
      for (const ry of [0.14, 0.28]) {
        const rail = new THREE.Mesh(fenceGeo, darkWoodMat);
        rail.position.set(fx + 0.55, fy + ry, fz);
        rail.rotation.y = 0.08;
        group.add(rail);
      }
    }
  }

  // --- Organic Snow-Laden Evergreen Pine Trees (Drooping Layered Boughs, NO Flat Cones) ---
  const pineConfigs = [
    // Two tall hero foreground framing trees (left & right, matching 9htBNZJEE5.jpg)
    { x: -5.4, z: -3.2, h: 5.4, r: 1.85, tilt: 0.03, lights: true },
    { x: 5.3, z: -3.6, h: 5.6, r: 1.92, tilt: -0.025, lights: true },
    // Midground trees with fairy lights framing the cabin
    { x: -2.4, z: -6.8, h: 4.1, r: 1.45, tilt: 0.02, lights: true },
    { x: -0.5, z: -9.8, h: 3.9, r: 1.38, tilt: -0.02, lights: true },
    { x: 4.6, z: -8.8, h: 4.4, r: 1.55, tilt: 0.03, lights: true },
    // Rich evergreen forest receding toward mountains
    { x: -4.2, z: -9.5, h: 3.8, r: 1.34, tilt: -0.03, lights: false },
    { x: -6.8, z: -8.4, h: 4.8, r: 1.66, tilt: 0.02, lights: false },
    { x: 6.9, z: -7.5, h: 4.7, r: 1.62, tilt: -0.03, lights: false },
    { x: -5.6, z: -13.2, h: 4.2, r: 1.42, tilt: 0.02, lights: false },
    { x: -2.8, z: -14.0, h: 3.6, r: 1.24, tilt: -0.02, lights: false },
    { x: -0.4, z: -14.8, h: 3.4, r: 1.18, tilt: 0.02, lights: false },
    { x: 2.8, z: -13.6, h: 3.9, r: 1.35, tilt: -0.02, lights: false },
    { x: 5.9, z: -13.0, h: 4.3, r: 1.48, tilt: 0.02, lights: false },
    { x: -8.2, z: -11.2, h: 4.5, r: 1.52, tilt: -0.02, lights: false },
    { x: 8.1, z: -11.6, h: 4.4, r: 1.50, tilt: 0.03, lights: false },
  ];

  const trunkGeos = [];
  const boughPos = [];
  const boughNorm = [];
  const boughIdx = [];
  const snowPos = [];
  const snowNorm = [];
  const snowIdx = [];
  const treeBulbPos = [];
  const treeBulbMeta = [];

  for (let t = 0; t < pineConfigs.length; t++) {
    const pc = pineConfigs[t];
    const py = getSnowHeight(pc.x, pc.z) - 0.14;

    const trunkG = new THREE.CylinderGeometry(0.05, 0.14, pc.h * 0.72, 6);
    trunkG.translate(pc.x, py + pc.h * 0.36, pc.z);
    trunkGeos.push(trunkG);

    const tiers = isMobile ? 6 : 8;
    const baseAzOffset = rng() * Math.PI * 2;

    for (let w = 0; w < tiers; w++) {
      const frac = w / (tiers - 1);
      const whorlY = py + pc.h * (0.19 + frac * 0.72);
      const branchesInWhorl = Math.max(4, Math.round((1 - frac * 0.48) * (isMobile ? 6 : 7)));
      const branchLen = pc.r * (1.0 - frac * 0.78);
      const branchWid = branchLen * 0.56;

      for (let b = 0; b < branchesInWhorl; b++) {
        const az = baseAzOffset + w * 0.85 + (b / branchesInWhorl) * Math.PI * 2 + (rng() - 0.5) * 0.25;
        const origin = new THREE.Vector3(
          pc.x + Math.cos(az) * 0.06,
          whorlY + (rng() - 0.5) * 0.08,
          pc.z + Math.sin(az) * 0.06
        );
        appendDroopingPineBough(
          boughPos,
          boughNorm,
          boughIdx,
          snowPos,
          snowNorm,
          snowIdx,
          origin,
          az,
          branchLen * (0.86 + rng() * 0.26),
          branchWid,
          0.30 + (1 - frac) * 0.14
        );
      }
    }

    // Fairy lights spiraling gracefully through bough tips
    if (pc.lights) {
      const lightCount = t < 2 ? 22 : 14;
      for (let b = 0; b < lightCount; b++) {
        const lf = b / Math.max(1, lightCount - 1);
        const angle = lf * Math.PI * 6.8 + t * 1.4;
        const rad = pc.r * (0.88 - lf * 0.72);
        const ly = py + pc.h * (0.20 + lf * 0.70);
        treeBulbPos.push(pc.x + Math.cos(angle) * rad, ly, pc.z + Math.sin(angle) * rad);
        treeBulbMeta.push(b * 0.45 + t, t < 2 ? 7.4 : 6.0, rng());
      }
    }
  }

  const trunksGeo = track(mergeSimpleGeometries(trunkGeos));
  for (const tg of trunkGeos) tg.dispose();

  const boughsGeo = track(new THREE.BufferGeometry());
  boughsGeo.setIndex(boughIdx);
  boughsGeo.setAttribute('position', new THREE.Float32BufferAttribute(boughPos, 3));
  boughsGeo.setAttribute('normal', new THREE.Float32BufferAttribute(boughNorm, 3));
  boughsGeo.computeVertexNormals();

  const boughSnowGeo = track(new THREE.BufferGeometry());
  boughSnowGeo.setIndex(snowIdx);
  boughSnowGeo.setAttribute('position', new THREE.Float32BufferAttribute(snowPos, 3));
  boughSnowGeo.setAttribute('normal', new THREE.Float32BufferAttribute(snowNorm, 3));
  boughSnowGeo.computeVertexNormals();

  const pineNeedleMat = track(
    new THREE.MeshLambertMaterial({ color: 0x133026, side: THREE.DoubleSide })
  );

  group.add(new THREE.Mesh(trunksGeo, darkWoodMat));
  group.add(new THREE.Mesh(boughsGeo, pineNeedleMat));
  group.add(new THREE.Mesh(boughSnowGeo, roofSnowMat));

  const treeLightsGeo = track(new THREE.BufferGeometry());
  treeLightsGeo.setAttribute('position', new THREE.Float32BufferAttribute(treeBulbPos, 3));
  treeLightsGeo.setAttribute('aLightMeta', new THREE.Float32BufferAttribute(treeBulbMeta, 3));

  // Compute 6 prominent bough-tip anchor coordinates for clickable Pine Memory Ornaments
  const ornamentSpecs = [
    { treeIdx: 0, hFrac: 0.36, az: 0.52 },
    { treeIdx: 0, hFrac: 0.58, az: 0.32 },
    { treeIdx: 2, hFrac: 0.42, az: 1.25 },
    { treeIdx: 1, hFrac: 0.36, az: Math.PI - 0.52 },
    { treeIdx: 1, hFrac: 0.58, az: Math.PI - 0.30 },
    { treeIdx: 4, hFrac: 0.44, az: Math.PI - 1.12 },
  ];
  const ornamentAnchors = ornamentSpecs.map((spec, id) => {
    const pc = pineConfigs[spec.treeIdx];
    const py = getSnowHeight(pc.x, pc.z) - 0.14;
    const rad = pc.r * (1 - spec.hFrac * 0.72) * 0.92;
    const ox = pc.x + Math.cos(spec.az) * rad;
    const oy = py + pc.h * spec.hFrac - 0.14;
    const oz = pc.z + Math.sin(spec.az) * rad;
    return {
      id,
      position: new THREE.Vector3(ox, oy, oz),
      treeCenter: new THREE.Vector3(pc.x, py + pc.h * 0.45, pc.z),
    };
  });

  const cabinHitCenter = new THREE.Vector3(0, 0.78, 0.55)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), cabinGroup.rotation.y)
    .add(cabinGroup.position);

  const wishX = 0.62;
  const wishZ = 1.98;
  const wishLanternPos = new THREE.Vector3(wishX, getSnowHeight(wishX, wishZ) + 0.14, wishZ);

  return {
    group,
    cabinGroup,
    cabinLightWorldPos,
    cabinHitCenter,
    spotTargetWorldPos,
    trailLanterns,
    ornamentAnchors,
    wishLanternPos,
    windowMats: [windowGlowMat, doorGlowMat],
    eavesLightsGeo,
    treeLightsGeo,
    smokeGeo,
    disposables,
  };
}

/**
 * Generates starry night sky, gentle falling snow, warm golden Christmas bokeh,
 * and celebratory falling golden sparkles/confetti activated during the finale.
 */
export function createWinterWonderlandParticles(isMobile = false) {
  const rng = createRng(998877);
  const starCount = isMobile ? 380 : 650;
  const snowCount = isMobile ? 280 : 480;
  const bokehCount = isMobile ? 32 : 54;
  const confettiCount = isMobile ? 160 : 280;
  const total = starCount + snowCount + bokehCount + confettiCount;

  const positions = new Float32Array(total * 3);
  const particleMeta = new Float32Array(total * 4);

  let idx = 0;
  for (let i = 0; i < starCount; i++) {
    const theta = (rng() - 0.5) * Math.PI * 1.4;
    const elev = 0.08 + rng() * 1.05;
    const r = 34 + rng() * 12;
    positions[idx * 3] = Math.sin(theta) * r * Math.cos(elev * 0.6);
    positions[idx * 3 + 1] = Math.sin(elev * 0.72) * r + 1.5;
    positions[idx * 3 + 2] = -Math.cos(theta) * r * Math.cos(elev * 0.5);
    particleMeta[idx * 4] = 0;
    particleMeta[idx * 4 + 1] = 2.0 + rng() * 2.8;
    particleMeta[idx * 4 + 2] = rng();
    particleMeta[idx * 4 + 3] = 0.5 + rng();
    idx++;
  }

  for (let i = 0; i < snowCount; i++) {
    positions[idx * 3] = (rng() - 0.5) * 18;
    positions[idx * 3 + 1] = -2.0 + rng() * 10.5;
    positions[idx * 3 + 2] = -12.0 + rng() * 16.5;
    particleMeta[idx * 4] = 1;
    particleMeta[idx * 4 + 1] = 2.4 + rng() * 2.8;
    particleMeta[idx * 4 + 2] = rng();
    particleMeta[idx * 4 + 3] = 0.45 + rng() * 0.75;
    idx++;
  }

  for (let i = 0; i < bokehCount; i++) {
    positions[idx * 3] = (rng() - 0.5) * 20;
    positions[idx * 3 + 1] = 0.2 + rng() * 7.2;
    positions[idx * 3 + 2] = -8.5 - rng() * 8.0;
    particleMeta[idx * 4] = 2;
    particleMeta[idx * 4 + 1] = 14.0 + rng() * 22.0;
    particleMeta[idx * 4 + 2] = rng();
    particleMeta[idx * 4 + 3] = 0.25 + rng() * 0.45;
    idx++;
  }

  for (let i = 0; i < confettiCount; i++) {
    positions[idx * 3] = (rng() - 0.5) * 14;
    positions[idx * 3 + 1] = -2.2 + rng() * 11.0;
    positions[idx * 3 + 2] = -6.0 + rng() * 9.5;
    particleMeta[idx * 4] = 3;
    particleMeta[idx * 4 + 1] = 3.2 + rng() * 3.8;
    particleMeta[idx * 4 + 2] = rng();
    particleMeta[idx * 4 + 3] = 0.5 + rng() * 0.85;
    idx++;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aParticleMeta', new THREE.BufferAttribute(particleMeta, 4));
  return geometry;
}
