uniform float uTime;
uniform float uAssemble;
uniform float uPixelRatio;
uniform float uOpacity;
uniform float uReducedMotion;

attribute vec3 aStartPos;
attribute vec3 aSwirlMeta; // x: delay, y: size, z: phase

varying float vAlpha;
varying float vPhase;

vec3 rotateY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
}

void main() {
  float delay = aSwirlMeta.x;
  float size = aSwirlMeta.y;
  vPhase = aSwirlMeta.z;

  float t = clamp((uAssemble - delay * 0.25) / 0.75, 0.0, 1.0);
  float invT = 1.0 - t;
  float eased = 1.0 - invT * invT * invT;
  float swirl = pow(max(0.0001, 1.0 - eased), 1.6) * (3.4 + delay * 2.0);
  vec3 swirled = rotateY(aStartPos, swirl);
  vec3 pos = mix(swirled, position, eased);

  if (uReducedMotion < 0.5) {
    pos.z += sin(uTime * 1.4 + vPhase * 12.0) * 0.06 * (1.0 - eased);
  }

  vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mvPos;

  // Dissolves gracefully once the full-resolution portrait locks in
  float fadeOut = 1.0 - smoothstep(0.68, 1.0, uAssemble);
  float twinkle = 0.6 + 0.4 * sin(uTime * 3.0 + vPhase * 20.0);
  vAlpha = twinkle * fadeOut * uOpacity * smoothstep(0.0, 0.12, uAssemble);

  gl_PointSize = size * uPixelRatio * (8.5 / max(1.5, -mvPos.z));
}
