uniform float uTime;
uniform float uProgress;
uniform float uPixelRatio;
uniform float uFocusMix;
uniform float uReducedMotion;

attribute float aScale;
attribute float aPhase;

varying float vAlpha;
varying float vTint;

void main() {
  float motionMask = 1.0 - uReducedMotion;
  float idleFactor = smoothstep(0.65, 0.96, uProgress) * motionMask;
  float cycle = fract(uTime * 0.085 + aPhase);

  vec3 p = position;
  p.y += cycle * 2.1 * idleFactor;
  p.x += sin(uTime * 0.9 + aPhase * 12.0) * 0.24 * cycle;
  p.z += cos(uTime * 0.8 + aPhase * 9.0) * 0.24 * cycle;

  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float lifeAlpha = sin(cycle * 3.14159265);
  float twinkle = 0.55 + 0.45 * sin(uTime * 3.2 + aPhase * 25.0);
  vAlpha = lifeAlpha * twinkle * idleFactor * 0.72 * mix(1.0, 0.25, uFocusMix);
  vTint = aPhase;

  gl_PointSize = aScale * uPixelRatio * (180.0 / max(1.5, -mvPosition.z));
}
