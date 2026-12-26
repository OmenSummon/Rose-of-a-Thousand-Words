uniform float uWinterMix;
uniform float uTime;
uniform float uAuroraIntensity;
uniform float uReducedMotion;

varying vec3 vDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

void main() {
  vec3 dir = normalize(vDir);
  float elev = clamp(dir.y, -0.05, 1.0);

  // Deep navy/indigo night sky matching THREE.FogExp2(0x0b132b) at the horizon
  vec3 zenith = vec3(0.016, 0.032, 0.095);
  vec3 horizon = mix(vec3(0.025, 0.048, 0.135), vec3(0.0431, 0.0745, 0.1686), uWinterMix);
  vec3 color = mix(horizon, zenith, smoothstep(0.02, 0.68, elev));

  // Luminous emerald, teal & soft violet Aurora Borealis curtains in upper sky
  float az = atan(dir.x, -dir.z);
  float t = uReducedMotion > 0.5 ? 0.0 : uTime * 0.22;

  float foldA = sin(az * 4.4 + t * 0.75 + noise(vec2(az * 3.1, t * 0.35)) * 2.8);
  float foldB = cos(az * 6.8 - t * 0.55 + noise(vec2(az * 5.0 + 3.0, t * 0.28)) * 2.4);

  float bandA = exp(-pow((elev - (0.38 + 0.055 * foldA)) * 7.2, 2.0));
  float bandB = exp(-pow((elev - (0.49 + 0.045 * foldB)) * 8.8, 2.0));

  // Vertical shimmering curtain rays stretching upward
  float rays = 0.52 + 0.48 * noise(vec2(az * 18.0 - t * 0.6, elev * 3.2 + t * 0.22));
  float upperRayFade = smoothstep(0.20, 0.36, elev) * (1.0 - smoothstep(0.55, 0.85, elev));
  float azMask = smoothstep(-1.15, 0.85, az) * (1.0 - smoothstep(0.95, 1.55, az));

  vec3 emerald = vec3(0.12, 0.86, 0.56);
  vec3 teal = vec3(0.14, 0.72, 0.86);
  vec3 violet = vec3(0.56, 0.28, 0.84);

  vec3 auroraColor = mix(emerald, teal, smoothstep(0.26, 0.46, elev));
  auroraColor = mix(auroraColor, violet, smoothstep(0.45, 0.66, elev) * 0.82);

  float curtainPower = (bandA * 1.0 + bandB * 0.68) * rays * upperRayFade * (0.45 + 0.55 * azMask);
  color += auroraColor * curtainPower * (0.28 + 0.42 * uAuroraIntensity) * uWinterMix;

  // Glowing crescent moon + soft volumetric halo in upper-right sky
  vec3 moonDir = normalize(vec3(0.24, 0.44, -0.86));
  float moonCos = clamp(dot(dir, moonDir), -1.0, 1.0);
  float moonAng = acos(moonCos);

  vec3 moonRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
  vec3 moonUp = cross(moonDir, moonRight);
  vec2 moonUv = vec2(dot(dir - moonDir, moonRight), dot(dir - moonDir, moonUp));

  float outerDisc = 1.0 - smoothstep(0.029, 0.033, length(moonUv));
  float shadowDisc = 1.0 - smoothstep(0.026, 0.031, length(moonUv - vec2(0.012, 0.008)));
  float crescent = clamp(outerDisc - shadowDisc, 0.0, 1.0);

  float volumetricGlow = exp(-moonAng * 12.0) * 0.34 + exp(-moonAng * 3.6) * 0.14;
  vec3 moonTint = vec3(0.98, 0.96, 0.88);
  color += moonTint * (crescent * 1.05 + volumetricGlow) * uWinterMix;

  // Subtle horizon atmospheric mist glow
  float mistBand = exp(-pow(elev * 8.5, 2.0));
  color += vec3(0.08, 0.14, 0.30) * mistBand * 0.25 * uWinterMix;

  gl_FragColor = vec4(color, 1.0);
}
