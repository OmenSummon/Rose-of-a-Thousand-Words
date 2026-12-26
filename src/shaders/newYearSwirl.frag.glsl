varying float vAlpha;
varying float vPhase;

void main() {
  if (vAlpha < 0.01) discard;
  vec2 d = gl_PointCoord - vec2(0.5);
  float dist = length(d) * 2.0;
  if (dist > 1.0) discard;

  float glow = pow(max(0.0001, 1.0 - dist), 2.1);
  vec3 gold = mix(vec3(1.0, 0.78, 0.36), vec3(1.0, 0.94, 0.74), vPhase);
  gl_FragColor = vec4(gold, glow * vAlpha);
}
