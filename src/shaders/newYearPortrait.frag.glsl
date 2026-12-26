uniform sampler2D uPortraitTex;
uniform sampler2D uTextTileTex;
uniform vec2 uTileRepeat;
uniform float uTime;
uniform float uAssemble;
uniform float uPortraitOpacity;
uniform float uPortraitDim;
uniform float uReducedMotion;

varying vec2 vUv;

void main() {
  // Portrait fades in smoothly as golden swirl converges
  float reveal = smoothstep(0.28, 0.94, uAssemble);
  float masterAlpha = reveal * uPortraitOpacity;
  if (masterAlpha < 0.01) discard;

  vec4 photo = texture2D(uPortraitTex, vUv);

  // Smooth oval outer edge vignette (leaves face completely bright and clear)
  vec2 centered = vUv * 2.0 - 1.0;
  float oval = length(vec2(centered.x * 1.04, (centered.y + 0.02) * 0.88));
  float vignette = 1.0 - smoothstep(0.76, 1.04, oval);
  float finalAlpha = masterAlpha * vignette * photo.a;
  if (finalAlpha < 0.01) discard;

  // Lift exposure & midtones so face, eyes, smile, and hair are bright & unmistakable
  float luma = dot(photo.rgb, vec3(0.299, 0.587, 0.114));
  float boosted = clamp(pow(max(luma, 0.001), 0.55) * 1.65, 0.0, 1.38);

  // Warm gold-tinted base photo (~0.35 visibility) underneath the woven text
  vec3 warmTint = photo.rgb * vec3(1.16, 0.96, 0.68);
  vec3 basePhotoLayer = mix(photo.rgb, warmTint, 0.55) * (boosted / max(luma, 0.04)) * 0.35;
  basePhotoLayer = clamp(basePhotoLayer, 0.0, 0.85);

  // Dense multi-language "I love you" tile texture
  vec4 tile = texture2D(uTextTileTex, vUv * uTileRepeat);
  float textMask = tile.a;

  // Subtle golden silk shimmer wave across portrait
  float motionMask = 1.0 - uReducedMotion;
  float silkWave = 0.5 + 0.5 * sin(uTime * 1.35 - vUv.x * 4.2 + vUv.y * 3.1);
  float shimmer = silkWave * 0.18 * motionMask;

  // Bright, crisp glowing golden-champagne text masked by photo brightness & natural warmth
  vec3 champagneGold = vec3(1.0, 0.89, 0.56);
  vec3 textNaturalWarmth = mix(champagneGold, clamp(photo.rgb * 1.45, 0.0, 1.0), 0.30);
  vec3 textColor = textNaturalWarmth * (0.42 + 0.72 * boosted + shimmer);

  // Composite bright golden text (~1.0 visibility) over warm gold-tinted photo base (~0.35)
  vec3 composed = basePhotoLayer + textColor * textMask * (0.58 + 0.42 * boosted);

  // Softly dim in Scene 2 behind centered Christmas apology modal
  composed *= mix(1.0, 0.46, uPortraitDim);

  gl_FragColor = vec4(composed, clamp(finalAlpha, 0.0, 1.0));
}
