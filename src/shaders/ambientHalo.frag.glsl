uniform float uProgress;
uniform float uTime;

varying vec2 vUv;

void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float dist = length(centered);

  float pulse = 0.92 + 0.08 * sin(uTime * 1.1);
  float bloomBoost = mix(0.45, 1.0, smoothstep(0.35, 0.85, uProgress));
  float radial = exp(-dist * dist * 2.6) * pulse * bloomBoost;

  vec3 roseGlow = mix(vec3(0.45, 0.03, 0.11), vec3(0.85, 0.12, 0.25), smoothstep(0.9, 0.0, dist));
  float alpha = radial * 0.38;

  if (alpha < 0.004) discard;
  gl_FragColor = vec4(roseGlow, alpha);
}
