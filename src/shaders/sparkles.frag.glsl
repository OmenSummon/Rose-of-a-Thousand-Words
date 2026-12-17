varying float vAlpha;
varying float vTint;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float dist = length(d) * 2.0;
  if (dist > 1.0) discard;

  float glow = pow(max(0.0001, 1.0 - dist), 2.4);
  vec3 warmRose = mix(vec3(1.0, 0.45, 0.58), vec3(1.0, 0.85, 0.88), vTint);
  gl_FragColor = vec4(warmRose, glow * vAlpha);
}
