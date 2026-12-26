uniform float uTime;
uniform float uPixelRatio;
uniform float uWinterMix;
uniform float uFireworksMix;
uniform float uReducedMotion;

attribute vec4 aParticleMeta; // x: kind (0=star,1=snow,2=bokeh,3=confetti), y: size, z: phase, w: speed

varying float vKind;
varying float vAlpha;
varying float vPhase;

void main() {
  float kind = aParticleMeta.x;
  float size = aParticleMeta.y;
  float phase = aParticleMeta.z;
  float speed = aParticleMeta.w;

  vKind = kind;
  vPhase = phase;

  float motionMask = 1.0 - uReducedMotion;
  vec3 p = position;

  if (kind > 0.5 && kind < 1.5) {
    // Gentle falling snow across foreground & valley
    p.y = mod(p.y - uTime * speed * 0.38 * motionMask + 2.0, 10.5) - 2.0;
    p.x += sin(uTime * 0.72 + phase * 11.0) * 0.32 * motionMask;
  } else if (kind > 1.5 && kind < 2.5) {
    // Soft golden fairy-light bokeh
    p.y += sin(uTime * speed * 0.55 + phase * 12.0) * 0.24 * motionMask;
    p.x += cos(uTime * speed * 0.48 + phase * 9.0) * 0.18 * motionMask;
  } else if (kind > 2.5) {
    // Falling golden sparkles & celebration confetti activated in finale
    p.y = mod(p.y - uTime * speed * 0.68 * motionMask + 2.2, 11.0) - 2.2;
    p.x += sin(uTime * 1.45 + phase * 15.0) * 0.42 * motionMask;
  }

  vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPos;

  float twinkle = 0.55 + 0.45 * sin(uTime * (1.2 + speed) + phase * 24.0);
  if (kind < 0.5) {
    vAlpha = twinkle * 0.88;
  } else if (kind < 1.5) {
    vAlpha = twinkle * mix(0.14, 0.80, uWinterMix);
  } else if (kind < 2.5) {
    vAlpha = (0.20 + 0.22 * twinkle) * uWinterMix;
  } else {
    vAlpha = (0.55 + 0.45 * twinkle) * uFireworksMix;
  }

  gl_PointSize = size * uPixelRatio * (8.8 / max(1.8, -mvPos.z));
}
