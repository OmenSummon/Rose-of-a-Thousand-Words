uniform float uTime;
uniform float uBloom;
uniform float uFlowerOpacity;
uniform float uPixelRatio;
uniform float uReducedMotion;

attribute vec3 aFlowerCenter;
attribute vec3 aStamenMeta; // x: phase, y: scale, z: warmth

varying float vAlpha;
varying float vWarmth;

void main() {
  if (uFlowerOpacity < 0.01) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }

  float phase = aStamenMeta.x;
  float scale = aStamenMeta.y;
  vWarmth = aStamenMeta.z;

  float motionMask = 1.0 - uReducedMotion;
  vec3 rel = position - aFlowerCenter;
  vec3 pos = aFlowerCenter + rel * mix(0.45, 1.05, uBloom);
  pos.y += sin(uTime * 1.6 + phase) * 0.012 * motionMask;

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPos;

  float pulse = 0.72 + 0.28 * sin(uTime * 2.2 + phase * 3.0);
  vAlpha = pulse * uFlowerOpacity * smoothstep(0.08, 0.65, uBloom);

  gl_PointSize = scale * uPixelRatio * (45.0 / max(1.5, -mvPos.z));
}
