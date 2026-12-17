uniform float uTime;
uniform float uProgress;
uniform float uFilterPulse;
uniform float uHighlightLang;
uniform float uIsMobile;
uniform float uFocusMix;
uniform vec3 uFocusPos;
uniform float uFocusInstance;
uniform float uReducedMotion;

attribute vec3 aStartPos;
attribute vec3 aBudPos;
attribute vec3 aTargetPos;
attribute vec3 aNormal;
attribute vec4 aTangent;   // xyz: local surface tangent, w: close-up LOD keep (0 or 1)
attribute vec4 aMeta;      // x: partId (0 petal, 1 stem, 2 leaf), y: layer, z: edge, w: size
attribute vec4 aRandom;    // x: delay, y: tilt, z: sparkleSeed, w: shimmer
attribute float aInstanceId;
attribute float aLangIndex;

varying vec2 vUv;
varying float vLangIndex;
varying float vPartId;
varying float vLayer;
varying float vEdge;
varying float vGlow;
varying float vAlpha;
varying float vDepth;
varying float vHighlight;
varying float vFocusBoost;
varying float vFocusDim;
varying float vIsFocusedWord;

const float PI = 3.14159265359;

float easeOutCubic(float t) {
  float f = clamp(t, 0.0, 1.0) - 1.0;
  return f * f * f + 1.0;
}

float easeInOutCubic(float t) {
  t = clamp(t, 0.0, 1.0);
  float inv = -2.0 * t + 2.0;
  return t < 0.5 ? 4.0 * t * t * t : 1.0 - (inv * inv * inv) * 0.5;
}

float easeOutBack(float t) {
  float f = clamp(t, 0.0, 1.0) - 1.0;
  float c1 = 1.70158;
  float c3 = c1 + 1.0;
  return 1.0 + c3 * (f * f * f) + c1 * (f * f);
}

vec3 rotateY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

void main() {
  vUv = uv;
  vLangIndex = aLangIndex;

  float partId = aMeta.x;
  float layer = aMeta.y;
  float edge = aMeta.z;
  float baseSize = aMeta.w;

  vPartId = partId;
  vLayer = layer;
  vEdge = edge;

  float rndDelay = aRandom.x;
  float tilt = aRandom.y;
  float sparkleSeed = aRandom.z;
  float shimmer = aRandom.w;

  // Stage 1: Gentle constellation vortex orbit around center
  float vortexDecay = 1.0 - smoothstep(0.18, 0.55, uProgress);
  float orbitSpeed = 0.28 + 0.16 * rndDelay;
  float orbitAngle = uTime * orbitSpeed * vortexDecay + rndDelay * 0.6 * vortexDecay;
  vec3 constellationPos = rotateY(aStartPos, orbitAngle);
  constellationPos.y += sin(uTime * 1.1 + rndDelay * 6.2831) * 0.16 * vortexDecay;

  vec3 pos = constellationPos;
  float lockGlow = 0.0;
  float alpha = 1.0;
  float sizeScale = mix(1.38, 1.0, smoothstep(0.18, 0.62, uProgress));

  if (partId > 0.5 && partId < 1.5) {
    float gatherT = easeInOutCubic((uProgress - (0.15 + rndDelay * 0.04)) / 0.08);
    float growStart = 0.20 + layer * 0.09;
    float growT = easeOutCubic((uProgress - growStart) / 0.08);

    vec3 gathered = mix(constellationPos, aBudPos + vec3(0.0, layer * 0.15, 0.0), gatherT);
    pos = mix(gathered, aTargetPos, growT);

    float waveDelta = (uProgress - (growStart + 0.04)) * 24.0;
    lockGlow = exp(-(waveDelta * waveDelta)) * 0.7;
  } else if (partId > 1.5) {
    float attachT = easeInOutCubic((uProgress - (0.20 + rndDelay * 0.04)) / 0.08);
    float unfurlStart = 0.27 + layer * 0.06;
    float unfurlT = easeOutCubic((uProgress - unfurlStart) / 0.09);

    vec3 atNode = mix(constellationPos, aBudPos, attachT);
    vec3 archOffset = vec3(0.0, sin(unfurlT * PI) * 0.08, 0.0);
    pos = mix(atNode, aTargetPos, unfurlT) + archOffset;

    float waveDelta = (uProgress - (unfurlStart + 0.045)) * 22.0;
    lockGlow = exp(-(waveDelta * waveDelta)) * 0.65;
  } else {
    float budStart = 0.37 + layer * 0.08 + rndDelay * 0.03;
    float budT = easeInOutCubic((uProgress - budStart) / 0.19);

    vec3 bloomPivot = vec3(-0.08, 1.35, 0.09);
    float spiralSpin = pow(max(0.0001, 1.0 - budT), 1.55) * (2.8 + layer * 1.6);
    vec3 swirledStart = bloomPivot + rotateY(constellationPos - bloomPivot, spiralSpin);
    vec3 budMid = mix(swirledStart, aBudPos, budT);

    float openStart = 0.65 + layer * 0.14;
    float openT = easeOutBack((uProgress - openStart) / 0.13);
    float clampedOpen = mix(easeOutCubic((uProgress - openStart) / 0.13), openT, 0.35);

    vec3 petalArch = vec3(0.0, sin(clamp((uProgress - openStart) / 0.13, 0.0, 1.0) * PI) * 0.075 * layer, 0.0);
    pos = mix(budMid, aTargetPos, clampedOpen) + petalArch;

    float budWarmth = smoothstep(0.45, 0.62, uProgress) * (1.0 - smoothstep(0.68, 0.85, uProgress)) * (1.0 - layer * 0.7);
    float lockDelta = ((uProgress - openStart) / 0.13 - 0.82) * 4.5;
    float lockWave = exp(-(lockDelta * lockDelta));
    lockGlow = budWarmth * 0.8 + lockWave * 0.9;
  }

  float motionMask = 1.0 - uReducedMotion;
  float idleFactor = smoothstep(0.88, 0.98, uProgress) * motionMask;

  // Live language filter pulse wave
  float pulseWave = 0.0;
  if (uFilterPulse > 0.001 && uFilterPulse < 0.999) {
    float waveFront = uFilterPulse * 1.35 - 0.15;
    float pulseDelta = (layer - waveFront) * 5.2;
    pulseWave = exp(-(pulseDelta * pulseDelta)) * sin(uFilterPulse * PI) * mix(1.0, 0.35, uReducedMotion);
    sizeScale *= (1.0 + 0.20 * pulseWave);
    lockGlow += pulseWave * 1.1;
  }

  // Highlight active phrase or Srijita's heart phrase (117)
  float isHeart = step(116.5, aLangIndex);
  float isHighlighted = 1.0 - step(0.5, abs(aLangIndex - uHighlightLang));
  vHighlight = max(isHeart, isHighlighted * 0.75);
  sizeScale *= (1.0 + isHeart * 0.12 + isHighlighted * 0.08);

  // Close-up LOD, exclusion zone, and exact tapped-word highlight
  float isFocusedWord = 1.0 - step(0.5, abs(aInstanceId - uFocusInstance));
  vIsFocusedWord = isFocusedWord;

  float focusDist = distance(aTargetPos, uFocusPos);
  float lodKeep = aTangent.w;

  if (uFocusMix > 0.02) {
    // Immediate exclusion zone around focused word so neighbors never stack on top of it
    float exclusion = smoothstep(0.08, 0.20, focusDist);
    // Keep all spaced LOD neighbors nearby, fade out crowded duplicates smoothly
    float lodAlpha = mix(exclusion * 0.08, 1.0, lodKeep);
    // Keep exact focused word at 100%
    float closeMask = max(isFocusedWord, lodAlpha);
    alpha *= mix(1.0, closeMask, uFocusMix);

    // Gentle scale boost on focused word so it reads clearly in the center
    sizeScale *= (1.0 + isFocusedWord * 0.24 * uFocusMix);
    // Slightly shrink non-focused background words to eliminate crowding
    sizeScale *= mix(1.0, mix(0.84, 1.0, isFocusedWord), uFocusMix);
  }

  float spotFocus = 1.0 - smoothstep(0.01, 0.16, focusDist);
  float areaFocus = 1.0 - smoothstep(0.10, 0.55, focusDist);
  vFocusBoost = max(isFocusedWord, spotFocus * 0.45) * uFocusMix;
  vFocusDim = mix(1.0, mix(0.26, 0.68, areaFocus), uFocusMix);
  vFocusDim = mix(vFocusDim, 1.0, isFocusedWord * uFocusMix);

  float twinkle = 0.5 + 0.5 * sin(uTime * (1.6 + shimmer * 1.4) + rndDelay * 20.0);
  vGlow = lockGlow + twinkle * 0.10 * idleFactor + pulseWave * 0.35 + vFocusBoost * 0.35;
  vAlpha = alpha * smoothstep(0.0, 0.06, uProgress + 0.02);

  // Transform center & surface basis into view space
  vec4 mvCenter = modelViewMatrix * vec4(pos, 1.0);
  vDepth = -mvCenter.z;

  vec3 viewNormalRaw = normalize((modelViewMatrix * vec4(aNormal, 0.0)).xyz);

  // Cull off-screen, behind-near-plane, zero-alpha, or back-facing LOD instances before rasterization
  vec4 centerClip = projectionMatrix * mvCenter;
  bool outOfFrustum =
    mvCenter.z > -0.08 ||
    abs(centerClip.x) > centerClip.w * 1.32 ||
    abs(centerClip.y) > centerClip.w * 1.32;
  bool backCulledInCloseUp = (uFocusMix > 0.25 && isFocusedWord < 0.5 && viewNormalRaw.z < -0.22);

  if (outOfFrustum || backCulledInCloseUp || vAlpha < 0.03) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  // Nudge focused word slightly toward camera along surface normal to prevent petal clipping/z-fighting
  vec3 viewNormal = viewNormalRaw.z < 0.0 ? -viewNormalRaw : viewNormalRaw;
  if (isFocusedWord > 0.5 && uFocusMix > 0.01) {
    mvCenter.xyz += viewNormal * (0.022 * uFocusMix);
  }

  // Build upright surface-tangent basis in view space for close-up alignment
  vec3 viewTan = (modelViewMatrix * vec4(aTangent.xyz, 0.0)).xyz;
  viewTan -= viewNormal * dot(viewTan, viewNormal);
  if (dot(viewTan, viewTan) < 0.0001) {
    viewTan = vec3(1.0, 0.0, 0.0);
  } else {
    viewTan = normalize(viewTan);
  }
  vec3 viewUp = normalize(cross(viewNormal, viewTan));
  // Keep text upright and reading left-to-right
  if (viewUp.y < 0.0) {
    viewUp = -viewUp;
    viewTan = -viewTan;
  }
  if (viewTan.x < 0.0) {
    viewTan = -viewTan;
    viewUp = cross(viewNormal, viewTan);
    if (viewUp.y < 0.0) viewUp = -viewUp;
  }

  float mobileScale = mix(1.0, 1.12, uIsMobile);
  float finalSize = baseSize * sizeScale * mobileScale;

  // Scale FIRST, then rotate in 2D to prevent parallelogram shear on tilted quads
  vec2 quadExtent = vec2(finalSize * 3.85, finalSize);
  vec2 scaledQuad = position.xy * quadExtent;

  float tiltAngle = tilt * (1.0 - 0.5 * idleFactor) * (1.0 - isFocusedWord * uFocusMix);
  float c = cos(tiltAngle);
  float s = sin(tiltAngle);
  vec2 localOffset = vec2(
    scaledQuad.x * c - scaledQuad.y * s,
    scaledQuad.x * s + scaledQuad.y * c
  );

  // Blend smoothly from camera-facing billboard (overview) to petal-surface tangent plane (close-up)
  float alignWeight = uFocusMix * smoothstep(0.18, 0.65, viewNormal.z) * max(isFocusedWord, areaFocus);
  vec3 billboardOffset = vec3(localOffset, 0.0);
  vec3 surfaceOffset = viewTan * localOffset.x + viewUp * localOffset.y;
  mvCenter.xyz += mix(billboardOffset, surfaceOffset, alignWeight);

  gl_Position = projectionMatrix * mvCenter;
}
