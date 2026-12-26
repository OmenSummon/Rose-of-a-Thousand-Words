varying float vAlpha;
varying float vWarmth;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float dist = length(d) * 2.0;
  if (dist > 1.0) discard;

  float glow = pow(max(0.0001, 1.0 - dist), 2.1);
  vec3 color = mix(vec3(0.92, 0.98, 1.0), vec3(1.0, 0.85, 0.48), vWarmth);
  gl_FragColor = vec4(color, glow * vAlpha);
}
