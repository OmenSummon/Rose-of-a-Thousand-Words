uniform float uTime;
uniform vec3 uCabinLightPos;
uniform float uCabinGlow;
uniform vec3 uTrailLanternA;
uniform vec3 uTrailLanternB;
uniform vec3 uWaveOrigin;
uniform float uWaveAge;
uniform vec3 uFireworkPos;
uniform vec3 uFireworkColor;
uniform float uFireworkPower;
uniform float uFogDensity;
uniform vec3 uFogColor;
uniform float uReducedMotion;

varying vec3 vWorldPos;
varying vec3 vNormalWorld;

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash22(i).x;
  float b = hash22(i + vec2(1.0, 0.0)).x;
  float c = hash22(i + vec2(0.0, 1.0)).x;
  float d = hash22(i + vec2(1.0, 1.0)).x;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float getPathCenterX(float z) {
  float cabinBlend = smoothstep(-1.5, -7.8, z);
  return -0.35 * sin(z * 0.30 + 0.4) + 1.45 * cabinBlend;
}

void main() {
  vec3 n = normalize(vNormalWorld);
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  vec3 moonDir = normalize(vec3(0.32, 0.72, -0.45));
  float diff = max(0.0, dot(n, moonDir));

  // Smooth wind-swept snowdrifts
  float drift = valueNoise(vWorldPos.xz * 1.1) * 0.6 + valueNoise(vWorldPos.xz * 2.8) * 0.4;
  float shade = clamp(diff * 0.85 + (drift - 0.5) * 0.16, 0.0, 1.0);

  // Cool moonlit blue ambient (#1a2b4c base shadow tone) contrasted with silver-blue crests
  vec3 shadowBlue = vec3(0.102, 0.169, 0.298);
  vec3 moonlitSnow = vec3(0.74, 0.84, 0.98);
  vec3 color = mix(shadowBlue, moonlitSnow, smoothstep(0.06, 0.88, shade));

  // Subtle foot-trodden winding snow path sheen & soft bank edge contrast
  float pathX = getPathCenterX(vWorldPos.z);
  float distToPath = abs(vWorldPos.x - pathX + (valueNoise(vWorldPos.xz * 2.2) - 0.5) * 0.22);
  float pathMask = (1.0 - smoothstep(0.28, 0.76, distToPath)) * smoothstep(4.5, -7.4, vWorldPos.z) * (1.0 - smoothstep(-7.4, -9.0, vWorldPos.z));
  color = mix(color, color * vec3(0.76, 0.84, 0.98), pathMask * 0.45);

  // Warm golden pools from cabin porch, windows & winding trail lanterns
  float cabinDist = distance(vWorldPos.xz, uCabinLightPos.xz);
  float cabinPool = exp(-cabinDist * cabinDist * 0.13) * (0.55 + 0.65 * uCabinGlow);
  color += vec3(1.0, 0.62, 0.22) * cabinPool * 0.58;

  float distLA = distance(vWorldPos.xz, uTrailLanternA.xz);
  float distLB = distance(vWorldPos.xz, uTrailLanternB.xz);
  float lanternPool = (exp(-distLA * distLA * 0.58) + exp(-distLB * distLB * 0.58)) * (0.52 + 0.48 * uCabinGlow);
  color += vec3(1.0, 0.68, 0.28) * lanternPool * 0.46;

  // Expanding golden wave of light spreading across snow when a flower ignites
  if (uWaveAge >= 0.0 && uWaveAge < 2.2) {
    float waveRad = uWaveAge * 5.2;
    float dWave = distance(vWorldPos.xz, uWaveOrigin.xz);
    float ring = exp(-pow((dWave - waveRad) * 1.85, 2.0));
    float fade = (1.0 - smoothstep(0.8, 2.2, uWaveAge)) * smoothstep(0.0, 0.12, uWaveAge);
    color += vec3(1.0, 0.78, 0.34) * ring * fade * 0.72;
  }

  // Real-time colored light from aerial Fireworks illuminating the snowdrifts
  if (uFireworkPower > 0.005) {
    vec3 fwDir = normalize(uFireworkPos - vWorldPos);
    float fwDiff = 0.35 + 0.65 * max(0.0, dot(n, fwDir));
    color += uFireworkColor * fwDiff * uFireworkPower * 0.34;
  }

  // Camera-responsive diamond snow glitter (specular micro-facet glints as camera moves)
  vec2 sparkleUv = vWorldPos.xz * 8.5;
  vec2 cell = floor(sparkleUv);
  vec2 fracUv = fract(sparkleUv);
  vec2 rnd = hash22(cell);
  vec2 starPos = 0.22 + 0.56 * rnd;
  float d = length(fracUv - starPos);
  vec3 glitterNormal = normalize(n + vec3(rnd.x - 0.5, 0.4, rnd.y - 0.5) * 0.85);
  vec3 halfVec = normalize(moonDir + viewDir);
  float camGlint = pow(max(0.0, dot(glitterNormal, halfVec)), 18.0);
  float isSparkle = step(0.80, rnd.x);
  float twinkle = uReducedMotion > 0.5 ? 0.8 : (0.55 + 0.45 * sin(uTime * 3.1 + rnd.y * 41.0));
  float glint = isSparkle * smoothstep(0.11, 0.0, d) * twinkle * (0.28 + 1.65 * camGlint);
  color += mix(vec3(0.88, 0.96, 1.0), vec3(1.0, 0.92, 0.72), step(0.92, rnd.y)) * glint * 0.68;

  // Exponential FogExp2(0x0b132b, 0.025)
  float camDist = length(vWorldPos - cameraPosition);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(color, 1.0);
}
