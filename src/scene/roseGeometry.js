import * as THREE from 'three';
import { LANGUAGE_COUNT, SRIJITA_HEART_INDEX } from '../data/languages.js';

const GOLDEN_ANGLE = 2.399963229728653; // pi * (3 - sqrt(5))

/**
 * Deterministic PRNG (Mulberry32) so the rose silhouette is consistent and reproducible.
 */
function createRng(seed = 20260417) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Smooth S-curved stem spine from t=0 (base) to t=1 (receptacle).
 */
export function getStemPoint(t, target = new THREE.Vector3()) {
  const x = 0.22 * Math.sin(t * Math.PI * 1.15) - 0.08 * t;
  const y = -3.3 + 4.45 * t;
  const z = 0.14 * Math.sin(t * Math.PI * 0.85 - 0.4);
  return target.set(x, y, z);
}

function getStemTangent(t) {
  const eps = 0.002;
  const p0 = getStemPoint(Math.max(0, t - eps));
  const p1 = getStemPoint(Math.min(1, t + eps));
  return p1.sub(p0).normalize();
}

/**
 * Rotates a vector around X by angleRad (tilts rose bloom gently toward viewer).
 */
function tiltAroundX(v, angleRad) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const y = v.y * c - v.z * s;
  const z = v.y * s + v.z * c;
  v.y = y;
  v.z = z;
}

/**
 * Evaluates a point on an open petal surface in local rose coordinates.
 */
function evalOpenPetalPoint(u, v, layer, petalIndex, bloomOrigin, bloomTilt, out) {
  const theta0 = petalIndex * GOLDEN_ANGLE;
  const halfSpan = (0.4 + 0.25 * layer) * Math.sin(Math.PI * Math.pow(v, 0.64));
  const phi = theta0 + u * halfSpan;

  const petalHeight = (1.58 - 0.32 * layer) * Math.pow(v, 0.82);
  const radialBase = 0.045 + 0.44 * Math.pow(layer, 1.04);
  const flareAngle = 0.12 + 1.2 * Math.pow(layer, 1.32);
  const reflex = smoothstep(0.56, 1.0, v) * Math.pow(layer, 1.1) * 0.56;
  const cupDepth = (1.0 - u * u) * (0.1 + 0.18 * layer) * Math.sin(Math.PI * v);
  const ruffle = 0.042 * layer * Math.sin(u * 4.2 + petalIndex * 1.7) * smoothstep(0.4, 1.0, v);

  const rOpen =
    radialBase +
    Math.sin(flareAngle) * petalHeight * (0.34 + 0.66 * v) +
    reflex * 0.68 +
    cupDepth * 0.32 +
    ruffle;
  const yOpen =
    Math.cos(flareAngle * 0.72) * petalHeight - reflex * 0.48 + 0.04 * (1.0 - layer);
  const phiOpen = phi + 0.26 * v * (1.0 - layer * 0.68);

  out.set(rOpen * Math.cos(phiOpen), yOpen, rOpen * Math.sin(phiOpen));
  tiltAroundX(out, bloomTilt);
  out.add(bloomOrigin);
  return phiOpen;
}

/**
 * Computes a bounding sphere for instances [startIdx, endIdx).
 */
function buildGroupProxy(targetPos, startIdx, endIdx) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

  for (let i = startIdx; i < endIdx; i++) {
    const x = targetPos[i * 3];
    const y = targetPos[i * 3 + 1];
    const z = targetPos[i * 3 + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  let maxDistSq = 0;

  for (let i = startIdx; i < endIdx; i++) {
    const dx = targetPos[i * 3] - cx;
    const dy = targetPos[i * 3 + 1] - cy;
    const dz = targetPos[i * 3 + 2] - cz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > maxDistSq) maxDistSq = d2;
  }

  return {
    startIdx,
    endIdx,
    center: new THREE.Vector3(cx, cy, cz),
    radius: Math.sqrt(maxDistSq) + 0.14,
  };
}

/**
 * Builds the procedural rose InstancedBufferGeometry with stratified petal spacing,
 * surface normals/tangents, LOD ranks, and fast proxy bounding spheres for raycasting.
 */
export function createRoseGeometry(totalInstances = 13500) {
  const rng = createRng(11722000);

  const petalCount = Math.round(totalInstances * 0.805);
  const stemCount = Math.round(totalInstances * 0.10);
  const leafCount = totalInstances - petalCount - stemCount;

  const startPos = new Float32Array(totalInstances * 3);
  const budPos = new Float32Array(totalInstances * 3);
  const targetPos = new Float32Array(totalInstances * 3);
  const targetNormals = new Float32Array(totalInstances * 3);
  const targetTangents = new Float32Array(totalInstances * 4); // xyz = local tangent, w = close-up LOD keep (0 or 1)
  const meta = new Float32Array(totalInstances * 4); // partId, layer, edge, size
  const randoms = new Float32Array(totalInstances * 4); // delay, tilt, sparkleSeed, shimmer
  const instanceIds = new Float32Array(totalInstances);
  const langIndices = new Float32Array(totalInstances);
  const heartMask = new Uint8Array(totalInstances);

  const proxyGroups = [];

  const bloomOrigin = getStemPoint(1.0);
  const bloomTilt = 0.13;
  const tempVec = new THREE.Vector3();
  const tangentU = new THREE.Vector3();
  const tangentV = new THREE.Vector3();
  const sampleU1 = new THREE.Vector3();
  const sampleU2 = new THREE.Vector3();
  const sampleV1 = new THREE.Vector3();
  const sampleV2 = new THREE.Vector3();
  const outwardRef = new THREE.Vector3();
  const normalVec = new THREE.Vector3();

  let idx = 0;

  const writeConstellationStart = (i, partId) => {
    const r = 2.4 + Math.pow(rng(), 0.75) * 4.4;
    const theta = rng() * Math.PI * 2;
    const phi = Math.acos(2 * rng() - 1);
    const flatten = partId === 1 ? 0.85 : 0.78;
    startPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    startPos[i * 3 + 1] = r * Math.cos(phi) * flatten + 0.15;
    startPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    randoms[i * 4] = rng();
    randoms[i * 4 + 1] = (rng() - 0.5) * 0.24;
    randoms[i * 4 + 2] = rng();
    randoms[i * 4 + 3] = rng();

    instanceIds[i] = i;
    langIndices[i] = i % LANGUAGE_COUNT;
  };

  // ============================================================================
  // 1. PETALS (partId = 0) with stratified grid sampling to avoid text clumping
  // ============================================================================
  const numPetals = 42;
  const petalWeights = [];
  let weightSum = 0;
  for (let p = 0; p < numPetals; p++) {
    const l = p / (numPetals - 1);
    const w = 0.52 + 0.95 * Math.pow(l, 0.85);
    petalWeights.push(w);
    weightSum += w;
  }

  let allocatedPetals = 0;
  for (let p = 0; p < numPetals; p++) {
    const layer = p / (numPetals - 1);
    const count =
      p === numPetals - 1
        ? petalCount - allocatedPetals
        : Math.round((petalWeights[p] / weightSum) * petalCount);
    allocatedPetals += count;

    const petalStartIdx = idx;
    const theta0 = p * GOLDEN_ANGLE;
    const isHeartCore = layer < 0.085;

    // Stratified 2D grid over (u, v) for even, non-clumping word distribution
    const rows = Math.max(8, Math.round(Math.sqrt(count * 1.4)));
    const cols = Math.max(4, Math.ceil(count / rows));

    for (let j = 0; j < count; j++) {
      const col = j % cols;
      const row = Math.floor(j / cols);

      const jitterU = (rng() - 0.5) * 0.55;
      const jitterV = (rng() - 0.5) * 0.55;
      const normU = (col + 0.5 + jitterU) / cols;
      const normV = Math.min(0.995, Math.max(0.04, (row + 0.5 + jitterV) / rows));

      const rawU = normU * 2 - 1;
      const u = Math.sign(rawU) * Math.pow(Math.abs(rawU), 0.86);
      const v = Math.pow(normV, 0.8);

      const halfSpan = (0.4 + 0.25 * layer) * Math.sin(Math.PI * Math.pow(v, 0.64));
      const phi = theta0 + u * halfSpan;

      // --- Closed Bud Position (Stage 3) ---
      const budEnvelope = Math.sin(Math.PI * 0.58 * v);
      const rBud =
        (0.055 + 0.48 * Math.pow(layer, 0.88)) *
        (0.28 + 0.74 * budEnvelope) *
        (1.0 - 0.22 * Math.pow(v, 2.2));
      const hBud = 1.56 * Math.pow(v, 0.85) * (0.72 + 0.28 * layer) - 0.08;
      const phiBud = phi + 0.48 * v * (1.0 - layer * 0.45);

      tempVec.set(rBud * Math.cos(phiBud), hBud, rBud * Math.sin(phiBud));
      tiltAroundX(tempVec, bloomTilt);
      tempVec.add(bloomOrigin);

      budPos[idx * 3] = tempVec.x;
      budPos[idx * 3 + 1] = tempVec.y;
      budPos[idx * 3 + 2] = tempVec.z;

      // --- Open Blooming Position (Stage 4 -> 5) ---
      const phiOpen = evalOpenPetalPoint(u, v, layer, p, bloomOrigin, bloomTilt, tempVec);

      // Compute local surface normal & horizontal tangent
      const epsU = 0.015;
      const epsV = 0.015;
      const uMin = Math.max(-1, u - epsU);
      const uMax = Math.min(1, u + epsU);
      const vMin = Math.max(0.01, v - epsV);
      const vMax = Math.min(1, v + epsV);
      evalOpenPetalPoint(uMin, v, layer, p, bloomOrigin, bloomTilt, sampleU1);
      evalOpenPetalPoint(uMax, v, layer, p, bloomOrigin, bloomTilt, sampleU2);
      evalOpenPetalPoint(u, vMin, layer, p, bloomOrigin, bloomTilt, sampleV1);
      evalOpenPetalPoint(u, vMax, layer, p, bloomOrigin, bloomTilt, sampleV2);
      tangentU.subVectors(sampleU2, sampleU1);
      tangentV.subVectors(sampleV2, sampleV1);
      normalVec.crossVectors(tangentV, tangentU);

      outwardRef.set(Math.cos(phiOpen), 0.28 * (1.0 - layer), Math.sin(phiOpen));
      tiltAroundX(outwardRef, bloomTilt);
      if (normalVec.lengthSq() < 1e-8) {
        normalVec.copy(outwardRef);
      } else if (normalVec.dot(outwardRef) < 0) {
        normalVec.negate();
      }
      normalVec.normalize();

      if (tangentU.lengthSq() < 1e-8) {
        tangentU.set(-Math.sin(phiOpen), 0, Math.cos(phiOpen));
      }
      tangentU.normalize();

      // Tiny deterministic normal separation prevents co-planar z-fighting on the same petal
      const normalBias = (((j * 3 + p) % 5) - 2) * 0.0022;
      tempVec.addScaledVector(normalVec, normalBias);

      targetPos[idx * 3] = tempVec.x;
      targetPos[idx * 3 + 1] = tempVec.y;
      targetPos[idx * 3 + 2] = tempVec.z;

      targetNormals[idx * 3] = normalVec.x;
      targetNormals[idx * 3 + 1] = normalVec.y;
      targetNormals[idx * 3 + 2] = normalVec.z;

      // Close-up LOD keep flag: sparse stratified grid so neighbors never overlap
      const lodStep = totalInstances >= 18000 ? 4 : 3;
      const lodKeep = col % lodStep === 1 && row % lodStep === 1 ? 1.0 : 0.0;
      targetTangents[idx * 4] = tangentU.x;
      targetTangents[idx * 4 + 1] = tangentU.y;
      targetTangents[idx * 4 + 2] = tangentU.z;
      targetTangents[idx * 4 + 3] = lodKeep;

      const edgeFactor = Math.max(smoothstep(0.62, 1.0, v), smoothstep(0.68, 1.0, Math.abs(u)));
      const baseSize = 0.042 + 0.019 * layer + 0.008 * edgeFactor + rng() * 0.009;

      meta[idx * 4] = 0.0;
      meta[idx * 4 + 1] = layer;
      meta[idx * 4 + 2] = edgeFactor;
      meta[idx * 4 + 3] = baseSize;

      writeConstellationStart(idx, 0);

      if (isHeartCore && j % 6 === 0) {
        langIndices[idx] = SRIJITA_HEART_INDEX;
        heartMask[idx] = 1;
        meta[idx * 4 + 3] *= 1.12;
      }

      idx++;
    }

    proxyGroups.push(buildGroupProxy(targetPos, petalStartIdx, idx));
  }

  // ============================================================================
  // 2. STEM + RECEPTACLE (partId = 1)
  // ============================================================================
  const stemBase = getStemPoint(0);
  const upVec = new THREE.Vector3(0, 1, 0);
  const sideA = new THREE.Vector3();
  const sideB = new THREE.Vector3();
  const stemStartIdx = idx;

  for (let i = 0; i < stemCount; i++) {
    const t = Math.pow(rng(), 0.94);
    const spine = getStemPoint(t);
    const tangent = getStemTangent(t);

    sideA.crossVectors(tangent, new THREE.Vector3(0, 0, 1));
    if (sideA.lengthSq() < 0.001) sideA.set(1, 0, 0);
    sideA.normalize();
    sideB.crossVectors(tangent, sideA).normalize();

    const angle = rng() * Math.PI * 2;
    const calixFlare = smoothstep(0.86, 1.0, t) * 0.19;
    const radius = 0.088 - 0.018 * t + calixFlare + (rng() - 0.5) * 0.014;

    tempVec
      .copy(spine)
      .addScaledVector(sideA, Math.cos(angle) * radius)
      .addScaledVector(sideB, Math.sin(angle) * radius);

    budPos[idx * 3] = stemBase.x + (rng() - 0.5) * 0.05;
    budPos[idx * 3 + 1] = stemBase.y;
    budPos[idx * 3 + 2] = stemBase.z + (rng() - 0.5) * 0.05;

    targetPos[idx * 3] = tempVec.x;
    targetPos[idx * 3 + 1] = tempVec.y;
    targetPos[idx * 3 + 2] = tempVec.z;

    normalVec
      .set(0, 0, 0)
      .addScaledVector(sideA, Math.cos(angle))
      .addScaledVector(sideB, Math.sin(angle))
      .normalize();
    targetNormals[idx * 3] = normalVec.x;
    targetNormals[idx * 3 + 1] = normalVec.y;
    targetNormals[idx * 3 + 2] = normalVec.z;

    tangentU
      .set(0, 0, 0)
      .addScaledVector(sideA, -Math.sin(angle))
      .addScaledVector(sideB, Math.cos(angle))
      .normalize();
    targetTangents[idx * 4] = tangentU.x;
    targetTangents[idx * 4 + 1] = tangentU.y;
    targetTangents[idx * 4 + 2] = tangentU.z;
    targetTangents[idx * 4 + 3] = i % 6 === 0 ? 1.0 : 0.0;

    meta[idx * 4] = 1.0;
    meta[idx * 4 + 1] = t;
    meta[idx * 4 + 2] = smoothstep(0.88, 1.0, t);
    meta[idx * 4 + 3] = 0.044 + rng() * 0.012;

    writeConstellationStart(idx, 1);
    idx++;
  }

  // Split stem into 4 bounding proxy chunks for tight ray intersection
  const stemQuarter = Math.floor(stemCount / 4);
  for (let q = 0; q < 4; q++) {
    const s0 = stemStartIdx + q * stemQuarter;
    const s1 = q === 3 ? idx : s0 + stemQuarter;
    proxyGroups.push(buildGroupProxy(targetPos, s0, s1));
  }

  // ============================================================================
  // 3. LEAVES + CALYX SEPALS (partId = 2)
  // ============================================================================
  const leafConfigs = [
    { stemT: 0.34, azimuth: 0.55, length: 1.32, width: 0.56, pitch: 0.35 },
    { stemT: 0.55, azimuth: 2.95, length: 1.18, width: 0.5, pitch: 0.42 },
    { stemT: 0.72, azimuth: -1.35, length: 1.02, width: 0.44, pitch: 0.48 },
  ];

  const sepalCount = Math.round(leafCount * 0.16);
  const mainLeafPoints = leafCount - sepalCount;
  const perBranch = Math.floor(mainLeafPoints / leafConfigs.length);

  for (let b = 0; b < leafConfigs.length; b++) {
    const branchStartIdx = idx;
    const cfg = leafConfigs[b];
    const count = b === leafConfigs.length - 1 ? mainLeafPoints - perBranch * b : perBranch;
    const attach = getStemPoint(cfg.stemT);

    const dir = new THREE.Vector3(
      Math.cos(cfg.azimuth),
      Math.sin(cfg.pitch),
      Math.sin(cfg.azimuth)
    ).normalize();
    const right = new THREE.Vector3().crossVectors(dir, upVec).normalize();
    const leafUp = new THREE.Vector3().crossVectors(right, dir).normalize();

    for (let j = 0; j < count; j++) {
      const roleRoll = rng();
      let leafletDir = dir;
      let leafletRight = right;
      let leafletLength = cfg.length;
      let leafletWidth = cfg.width;
      let offsetAlongPetiole = 0.22;

      if (roleRoll > 0.58) {
        const sideSign = roleRoll > 0.79 ? 1 : -1;
        leafletDir = dir
          .clone()
          .multiplyScalar(0.58)
          .addScaledVector(right, sideSign * 0.82)
          .normalize();
        leafletRight = new THREE.Vector3().crossVectors(leafletDir, upVec).normalize();
        leafletLength = cfg.length * 0.62;
        leafletWidth = cfg.width * 0.56;
        offsetAlongPetiole = 0.26;
      }

      const rawS = rng();
      const s = Math.pow(rawS, 0.82);
      const rawW = rng() * 2 - 1;
      const w = Math.sign(rawW) * Math.pow(Math.abs(rawW), 0.75);

      const serration = 1.0 + 0.055 * Math.sin(s * Math.PI * 10.0);
      const envelope = Math.sin(Math.PI * Math.pow(s, 0.65)) * (1.0 - 0.18 * s) * serration;
      const lateral = w * leafletWidth * 0.5 * envelope;
      const along = offsetAlongPetiole + s * leafletLength;
      const droop = -0.26 * Math.pow(s, 1.85) * leafletLength;
      const midribFold = Math.abs(w) * 0.085 * envelope;

      tempVec
        .copy(attach)
        .addScaledVector(dir, offsetAlongPetiole * 0.4)
        .addScaledVector(leafletDir, along - offsetAlongPetiole * 0.4)
        .addScaledVector(leafletRight, lateral)
        .addScaledVector(leafUp, midribFold + droop);

      budPos[idx * 3] = attach.x;
      budPos[idx * 3 + 1] = attach.y;
      budPos[idx * 3 + 2] = attach.z;

      targetPos[idx * 3] = tempVec.x;
      targetPos[idx * 3 + 1] = tempVec.y;
      targetPos[idx * 3 + 2] = tempVec.z;

      normalVec.crossVectors(leafletRight, leafletDir).normalize();
      if (normalVec.y < 0) normalVec.negate();
      normalVec.addScaledVector(leafletDir, 0.22).normalize();
      targetNormals[idx * 3] = normalVec.x;
      targetNormals[idx * 3 + 1] = normalVec.y;
      targetNormals[idx * 3 + 2] = normalVec.z;

      targetTangents[idx * 4] = leafletRight.x;
      targetTangents[idx * 4 + 1] = leafletRight.y;
      targetTangents[idx * 4 + 2] = leafletRight.z;
      targetTangents[idx * 4 + 3] = j % 7 === 0 ? 1.0 : 0.0;

      const edge = Math.max(smoothstep(0.65, 1.0, s), smoothstep(0.68, 1.0, Math.abs(w)));
      meta[idx * 4] = 2.0;
      meta[idx * 4 + 1] = s;
      meta[idx * 4 + 2] = edge;
      meta[idx * 4 + 3] = 0.044 + 0.014 * (1.0 - s * 0.3) + rng() * 0.01;

      writeConstellationStart(idx, 2);
      idx++;
    }

    proxyGroups.push(buildGroupProxy(targetPos, branchStartIdx, idx));
  }

  // 5 Calyx Sepals cupping beneath the outer petals
  const sepalStartIdx = idx;
  const sepalOrigin = getStemPoint(0.97);
  for (let i = 0; i < sepalCount; i++) {
    const sepalIdx = i % 5;
    const baseAngle = (sepalIdx / 5) * Math.PI * 2 + 0.35;
    const s = Math.pow(rng(), 0.8);
    const w = rng() * 2 - 1;
    const widthEnv = Math.sin(Math.PI * Math.pow(s, 0.58)) * (1.0 - 0.35 * s);
    const r = 0.16 + s * 0.68;
    const y = -0.05 + 0.14 * Math.sin(s * Math.PI * 0.7) - 0.24 * Math.pow(s, 1.7);
    const angle = baseAngle + w * 0.22 * widthEnv;

    tempVec.set(r * Math.cos(angle), y, r * Math.sin(angle));
    tiltAroundX(tempVec, bloomTilt);
    tempVec.add(sepalOrigin);

    budPos[idx * 3] = sepalOrigin.x;
    budPos[idx * 3 + 1] = sepalOrigin.y;
    budPos[idx * 3 + 2] = sepalOrigin.z;

    targetPos[idx * 3] = tempVec.x;
    targetPos[idx * 3 + 1] = tempVec.y;
    targetPos[idx * 3 + 2] = tempVec.z;

    normalVec.set(Math.cos(angle), 0.35, Math.sin(angle));
    tiltAroundX(normalVec, bloomTilt);
    normalVec.normalize();
    targetNormals[idx * 3] = normalVec.x;
    targetNormals[idx * 3 + 1] = normalVec.y;
    targetNormals[idx * 3 + 2] = normalVec.z;

    tangentU.set(-Math.sin(angle), 0, Math.cos(angle));
    tiltAroundX(tangentU, bloomTilt);
    tangentU.normalize();
    targetTangents[idx * 4] = tangentU.x;
    targetTangents[idx * 4 + 1] = tangentU.y;
    targetTangents[idx * 4 + 2] = tangentU.z;
    targetTangents[idx * 4 + 3] = i % 7 === 0 ? 1.0 : 0.0;

    meta[idx * 4] = 2.0;
    meta[idx * 4 + 1] = s;
    meta[idx * 4 + 2] = s;
    meta[idx * 4 + 3] = 0.044 + rng() * 0.01;

    writeConstellationStart(idx, 2);
    idx++;
  }
  proxyGroups.push(buildGroupProxy(targetPos, sepalStartIdx, idx));

  // Assemble InstancedBufferGeometry
  const basePlane = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = basePlane.index;
  geometry.attributes.position = basePlane.attributes.position;
  geometry.attributes.uv = basePlane.attributes.uv;
  geometry.instanceCount = totalInstances;

  geometry.setAttribute('aStartPos', new THREE.InstancedBufferAttribute(startPos, 3));
  geometry.setAttribute('aBudPos', new THREE.InstancedBufferAttribute(budPos, 3));
  geometry.setAttribute('aTargetPos', new THREE.InstancedBufferAttribute(targetPos, 3));
  geometry.setAttribute('aNormal', new THREE.InstancedBufferAttribute(targetNormals, 3));
  geometry.setAttribute('aTangent', new THREE.InstancedBufferAttribute(targetTangents, 4));
  geometry.setAttribute('aMeta', new THREE.InstancedBufferAttribute(meta, 4));
  geometry.setAttribute('aRandom', new THREE.InstancedBufferAttribute(randoms, 4));
  geometry.setAttribute('aInstanceId', new THREE.InstancedBufferAttribute(instanceIds, 1));

  const langAttr = new THREE.InstancedBufferAttribute(langIndices, 1);
  langAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aLangIndex', langAttr);

  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 12);

  return {
    geometry,
    totalInstances,
    heartMask,
    targetPosArray: targetPos,
    targetNormalArray: targetNormals,
    metaArray: meta,
    langAttr,
    proxyGroups,
    bloomOrigin,
  };
}
