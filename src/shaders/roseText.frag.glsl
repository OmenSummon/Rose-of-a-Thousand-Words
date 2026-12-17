uniform sampler2D uAtlas;
uniform float uAtlasCols;
uniform float uAtlasRows;
uniform float uTime;
uniform float uFocusMix;

varying vec2 vUv;
varying float vLangIndex;
varying float vPartId;
varying float vLayer;
varying float vEdge;
varying float vGlow;
varying float vAlpha;
varying float vDepth;
varying float vHighlight;
varying float vFocusBoost;
varying float vFocusDim;
varying float vIsFocusedWord;

void main() {
  float index = floor(vLangIndex + 0.5);
  float col = mod(index, uAtlasCols);
  float row = floor(index / uAtlasCols);

  // Slight inset prevents bleeding from neighboring atlas cells
  vec2 cellUv = vec2(
    mix(0.02, 0.98, vUv.x),
    mix(0.04, 0.96, 1.0 - vUv.y)
  );

  vec2 atlasUv = (vec2(col, row) + cellUv) / vec2(uAtlasCols, uAtlasRows);
  vec4 texel = texture2D(uAtlas, atlasUv);

  // High-precision SDF edge at close-up zoom; mipmapped coverage at overview distance
  float sdf = texel.r;
  float fw = max(fwidth(sdf), 0.012);
  float sdfAlpha = smoothstep(0.49 - fw * 0.85, 0.49 + fw * 0.85, sdf);
  float useSdf = clamp(max(uFocusMix, 1.0 - smoothstep(0.04, 0.14, fw)), 0.0, 1.0);
  float glyphAlpha = mix(texel.a, sdfAlpha, useSdf);

  // Subtle crisp SDF halo strictly on the focused word (zero smear)
  float haloAlpha = smoothstep(0.32, 0.49, sdf) * vIsFocusedWord * uFocusMix * 0.28;
  float combinedAlpha = max(glyphAlpha, haloAlpha);
  float textAlpha = combinedAlpha * vAlpha;

  if (textAlpha < 0.08) {
    discard;
  }

  vec3 color;

  if (vPartId < 0.5) {
    vec3 deepCore = vec3(0.32, 0.015, 0.08);
    vec3 richCrimson = vec3(0.84, 0.07, 0.21);
    vec3 velvetRim = vec3(1.0, 0.38, 0.50);

    color = mix(deepCore, richCrimson, smoothstep(0.05, 0.65, vLayer));
    float rimAmount = smoothstep(0.55, 1.0, vEdge) * (0.28 + 0.72 * vLayer);
    color = mix(color, velvetRim, rimAmount * 0.72);

    if (vHighlight > 0.1) {
      vec3 srijitaGold = vec3(1.0, 0.86, 0.90);
      color = mix(color, srijitaGold, vHighlight * 0.62);
    }
  } else if (vPartId < 1.5) {
    vec3 deepEmerald = vec3(0.05, 0.27, 0.15);
    vec3 midEmerald = vec3(0.14, 0.50, 0.27);
    color = mix(deepEmerald, midEmerald, smoothstep(0.0, 0.95, vLayer));
  } else {
    vec3 forestGreen = vec3(0.08, 0.36, 0.19);
    vec3 leafGreen = vec3(0.24, 0.68, 0.36);
    color = mix(forestGreen, leafGreen, smoothstep(0.1, 1.0, vLayer) * 0.65 + vEdge * 0.35);
  }

  // Softly brighten focused word core & rim without washing out glyph strokes
  color += color * (vGlow * 0.52 + vHighlight * 0.20);
  color = mix(color, vec3(1.0, 0.95, 0.96), clamp(vIsFocusedWord * uFocusMix * 0.72, 0.0, 0.78));

  float depthShade = smoothstep(13.5, 2.2, vDepth);
  color *= mix(0.62, 1.12, depthShade);
  color *= vFocusDim;

  float focusAlphaScale = mix(1.0, mix(0.55, 1.0, max(vIsFocusedWord, vFocusBoost)), uFocusMix);
  gl_FragColor = vec4(color, clamp(textAlpha * 1.12 * focusAlphaScale, 0.0, 1.0));
}
