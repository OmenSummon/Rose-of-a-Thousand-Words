uniform float uTime;
uniform float uSwayBoost;
uniform float uPetalTint; // 0.0 = ice-blue kiss, 0.5 = pearl-white, 1.0 = warm-champagne rose
uniform float uReducedMotion;

varying vec3 vNormalView;
varying vec3 vViewPos;
varying float vVCoord;
varying float vEdgeGlow;
varying float vRingNorm;
varying float vOpacity;
varying float vBloom;

void main() {
  vec3 viewDir = normalize(-vViewPos);
  vec3 n = normalize(vNormalView);
  float ndotv = abs(dot(n, viewDir));
  float fresnel = pow(max(0.0001, 1.0 - ndotv), 2.0);

  vec3 moonDir = normalize(vec3(0.45, 0.78, 0.42));
  // Soft subsurface scattering wrap illumination for frosted porcelain petals
  float wrapLight = 0.52 + 0.48 * clamp((dot(n, moonDir) + 0.55) / 1.55, 0.0, 1.0);

  vec3 pearlBase = vec3(0.95, 0.97, 1.0);
  vec3 iceBlueTip = vec3(0.64, 0.88, 1.0);
  vec3 champagneTint = vec3(1.0, 0.90, 0.80);
  vec3 warmGoldCore = vec3(1.0, 0.82, 0.42);

  vec3 tintTarget = mix(iceBlueTip, champagneTint, smoothstep(0.2, 0.85, uPetalTint));
  vec3 color = mix(pearlBase * 0.90, tintTarget, 0.34 * vVCoord) * wrapLight;

  // Translucent ice-blue outer rim & porcelain Fresnel highlight
  color = mix(color, iceBlueTip, clamp(fresnel * 0.62 + vEdgeGlow * 0.32, 0.0, 0.86));

  // Pulsing warm golden core illuminating inner petal cups when bloomed
  float coreMask = (1.0 - vRingNorm * 0.62) * (1.0 - smoothstep(0.0, 0.58, vVCoord));
  float goldenPulse = uReducedMotion > 0.5 ? 0.9 : (0.85 + 0.15 * sin(uTime * 2.6 + uPetalTint * 4.0));
  color = mix(color, warmGoldCore * goldenPulse, coreMask * 0.64 * smoothstep(0.10, 0.88, vBloom));

  // Sleeping frozen bud: faint icy shimmer inviting touch/wand ignition
  float sleepWave = uReducedMotion > 0.5 ? 0.5 : (0.5 + 0.5 * sin(uTime * 2.8 + uPetalTint * 5.0));
  float frozenSheen = (1.0 - smoothstep(0.0, 0.35, vBloom)) * sleepWave * 0.32;
  color += vec3(0.45, 0.82, 1.0) * frozenSheen + vec3(1.0, 0.90, 0.65) * (uSwayBoost * 0.28);

  float alpha = (0.80 + 0.16 * fresnel) * vOpacity;
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.97));
}
