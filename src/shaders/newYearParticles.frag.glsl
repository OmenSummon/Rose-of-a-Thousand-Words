varying float vKind;
varying float vAlpha;
varying float vPhase;

void main() {
  if (vAlpha < 0.01) discard;
  vec2 d = gl_PointCoord - vec2(0.5);
  float dist = length(d) * 2.0;
  if (dist > 1.0) discard;

  vec3 color;
  float falloff;

  if (vKind < 0.5) {
    falloff = pow(max(0.0001, 1.0 - dist), 2.2);
    color = mix(vec3(0.80, 0.90, 1.0), vec3(1.0, 0.94, 0.80), vPhase);
  } else if (vKind < 1.5) {
    falloff = pow(max(0.0001, 1.0 - dist), 1.6);
    color = vec3(0.92, 0.96, 1.0);
  } else if (vKind < 2.5) {
    falloff = smoothstep(1.0, 0.22, dist) * 0.72 + 0.28 * smoothstep(0.92, 0.70, dist);
    color = mix(vec3(1.0, 0.74, 0.30), vec3(1.0, 0.91, 0.58), vPhase);
  } else {
    // Finale falling golden sparkles & rose-champagne confetti
    falloff = pow(max(0.0001, 1.0 - dist), 1.65);
    color = mix(vec3(1.0, 0.82, 0.36), vec3(1.0, 0.94, 0.76), fract(vPhase * 5.3));
  }

  gl_FragColor = vec4(color, falloff * vAlpha);
}
