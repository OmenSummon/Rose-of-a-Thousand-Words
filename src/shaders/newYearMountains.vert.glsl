attribute vec2 aRidgeMeta;

varying float vHeightNorm;
varying float vDepthLayer;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vHeightNorm = aRidgeMeta.x;
  vDepthLayer = aRidgeMeta.y;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
