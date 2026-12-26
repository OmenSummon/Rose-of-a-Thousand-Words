uniform float uFogDensity;
uniform vec3 uFogColor;
uniform vec3 uFireworkPos;
uniform vec3 uFireworkColor;
uniform float uFireworkPower;

varying float vHeightNorm;
varying float vDepthLayer;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec3 n = normalize(vNormalWorld);
  vec3 moonDir = normalize(vec3(0.45, 0.68, 0.48));
  float light = max(0.08, dot(n, moonDir));

  vec3 shadowRock = mix(vec3(0.055, 0.095, 0.21), vec3(0.045, 0.08, 0.19), vDepthLayer);
  vec3 alpineSnow = mix(vec3(0.62, 0.76, 0.96), vec3(0.44, 0.58, 0.82), vDepthLayer);

  // Alpine snow gathers on gentler sunlit ridges & upper slopes while steep ridges show dark navy granite
  float snowMask = smoothstep(0.28, 0.74, vHeightNorm * 0.68 + light * 0.52);
  vec3 color = mix(shadowRock, alpineSnow, snowMask) * (0.48 + 0.58 * light);

  // Real-time colored firework glow reflecting off snowy mountain faces
  if (uFireworkPower > 0.005) {
    vec3 fwDir = normalize(uFireworkPos - vWorldPos);
    float fwHit = 0.25 + 0.75 * max(0.0, dot(n, fwDir));
    color += uFireworkColor * fwHit * uFireworkPower * (0.25 + 0.45 * snowMask) * 0.48;
  }

  // Blend distant peaks naturally into deep navy/indigo fog
  float camDist = length(vWorldPos - cameraPosition);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
  color = mix(color, uFogColor, clamp(fogFactor * 0.88, 0.0, 0.94));

  gl_FragColor = vec4(color, 1.0);
}
