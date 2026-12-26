uniform float uTime;
uniform float uBloom;
uniform float uFlowerOpacity;
uniform float uSwayBoost;
uniform float uReducedMotion;

attribute vec3 aFlowerCenter;
attribute vec3 aHingeAxis;
attribute vec4 aBloomParams; // x: ringNorm, y: closedAngle, z: openAngle, w: phase
attribute vec4 aPetalCoord;  // x: u, y: v, z: edgeGlow, w: ringNorm

varying vec3 vNormalView;
varying vec3 vViewPos;
varying float vVCoord;
varying float vEdgeGlow;
varying float vRingNorm;
varying float vOpacity;
varying float vBloom;

float easeOutBack(float t) {
  float x = clamp(t, 0.0, 1.0) - 1.0;
  return 1.0 + 2.1 * x * x * x + 1.1 * x * x;
}

vec3 rotateAroundAxis(vec3 v, vec3 axis, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}

void main() {
  float ringNorm = aBloomParams.x;
  float closedAng = aBloomParams.y;
  float openAng = aBloomParams.z;
  float phase = aBloomParams.w;

  vVCoord = aPetalCoord.y;
  vEdgeGlow = aPetalCoord.z;
  vRingNorm = ringNorm;
  vOpacity = uFlowerOpacity;
  vBloom = uBloom;

  if (uFlowerOpacity < 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  float motionMask = 1.0 - uReducedMotion;

  // Dramatic staggered layer-by-layer unfurling: outer petals flare first, inner cup unfolds gracefully
  float openStart = (1.0 - ringNorm) * 0.34;
  float localT = (uBloom - openStart) / max(0.01, 1.0 - openStart);
  float ringBloom = uReducedMotion > 0.5 ? clamp(localT, 0.0, 1.0) : easeOutBack(localT);
  float targetAngle = mix(closedAng, openAng, ringBloom);

  // Subtle living petal breeze + burst impulse
  float swayAmp = (0.032 * clamp(ringBloom, 0.0, 1.0) + 0.06 * uSwayBoost) * motionMask;
  float sway = sin(uTime * (1.35 + uSwayBoost * 2.8) + phase + vVCoord * 1.8) * swayAmp * vVCoord;
  float angle = targetAngle + sway;

  vec3 rel = position - aFlowerCenter;
  vec3 finalPos = aFlowerCenter + rotateAroundAxis(rel, aHingeAxis, angle);
  vec3 rotatedNormal = rotateAroundAxis(normal, aHingeAxis, angle);

  vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
  vViewPos = mvPos.xyz;
  vNormalView = normalize(normalMatrix * rotatedNormal);

  gl_Position = projectionMatrix * mvPos;
}
