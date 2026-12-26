import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import {
  loadPortraitTexture,
  createDenseTextTileTexture,
  createPortraitSwirlGeometry,
  createSnowTerrainGeometry,
  createMountainRidgesGeometry,
  createGroundedWinterFlowers,
  createCabinAndPines,
  createWinterWonderlandParticles,
} from './newYearGeometry.js';
import portraitVert from '../shaders/newYearPortrait.vert.glsl?raw';
import portraitFrag from '../shaders/newYearPortrait.frag.glsl?raw';
import swirlVert from '../shaders/newYearSwirl.vert.glsl?raw';
import swirlFrag from '../shaders/newYearSwirl.frag.glsl?raw';
import crystalVert from '../shaders/newYearCrystal.vert.glsl?raw';
import crystalFrag from '../shaders/newYearCrystal.frag.glsl?raw';
import stamenVert from '../shaders/newYearStamen.vert.glsl?raw';
import stamenFrag from '../shaders/newYearStamen.frag.glsl?raw';
import terrainVert from '../shaders/newYearTerrain.vert.glsl?raw';
import terrainFrag from '../shaders/newYearTerrain.frag.glsl?raw';
import skyVert from '../shaders/newYearSky.vert.glsl?raw';
import skyFrag from '../shaders/newYearSky.frag.glsl?raw';
import mountainsVert from '../shaders/newYearMountains.vert.glsl?raw';
import mountainsFrag from '../shaders/newYearMountains.frag.glsl?raw';
import particlesVert from '../shaders/newYearParticles.vert.glsl?raw';
import particlesFrag from '../shaders/newYearParticles.frag.glsl?raw';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

const FOG_COLOR = 0x0b132b;
const FOG_DENSITY = 0.025;

const FAIRY_LIGHTS_VERT = `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBrightness;
  uniform float uReducedMotion;
  attribute vec3 aLightMeta;
  varying float vPhase;
  varying float vColorSeed;
  varying float vBright;
  void main() {
    vPhase = aLightMeta.x;
    vColorSeed = aLightMeta.z;
    vBright = uBrightness;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float twinkle = uReducedMotion > 0.5 ? 0.9 : (0.52 + 0.48 * sin(uTime * 3.1 + vPhase * 5.0));
    gl_PointSize = aLightMeta.y * uPixelRatio * twinkle * (0.45 + 0.72 * uBrightness) * (15.0 / max(2.0, -mvPos.z));
  }
`;

const FAIRY_LIGHTS_FRAG = `
  varying float vPhase;
  varying float vColorSeed;
  varying float vBright;
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float dist = length(d) * 2.0;
    if (dist > 1.0) discard;
    float glow = pow(max(0.0001, 1.0 - dist), 1.8);
    vec3 warmGold = vec3(1.0, 0.85, 0.44);
    vec3 amberCoral = vec3(1.0, 0.58, 0.34);
    vec3 col = mix(warmGold, amberCoral, step(0.76, vColorSeed));
    gl_FragColor = vec4(col, clamp(glow * (0.35 + 0.72 * vBright), 0.0, 1.0));
  }
`;

const SMOKE_VERT = `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uReducedMotion;
  attribute vec3 aSmokeMeta;
  varying float vAlpha;
  void main() {
    float phase = aSmokeMeta.x;
    float driftSeed = aSmokeMeta.y;
    float size = aSmokeMeta.z;
    float cycle = fract((uTime * (uReducedMotion > 0.5 ? 0.0 : 0.13)) + phase);
    vec3 pos = position;
    pos.y += cycle * 2.25;
    pos.x += sin(uTime * 0.85 + phase * 8.0) * 0.16 * cycle + driftSeed * cycle * 0.65;
    pos.z += cos(uTime * 0.7 + phase * 6.0) * 0.10 * cycle;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    vAlpha = sin(cycle * 3.14159265) * 0.24;
    gl_PointSize = size * mix(0.65, 1.85, cycle) * uPixelRatio * (11.0 / max(2.0, -mvPos.z));
  }
`;

const SMOKE_FRAG = `
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float dist = length(d) * 2.0;
    if (dist > 1.0) discard;
    float soft = smoothstep(1.0, 0.15, dist);
    gl_FragColor = vec4(0.78, 0.85, 0.96, soft * vAlpha);
  }
`;

const BURST_VERT = `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute vec3 aBurstVel;
  attribute vec3 aBurstMeta; // x: spawnTime, y: size, z: phase/kind
  varying float vAlpha;
  varying float vPhase;
  void main() {
    float spawnTime = aBurstMeta.x;
    float age = uTime - spawnTime;
    vPhase = aBurstMeta.z;
    if (spawnTime < 0.0 || age < 0.0 || age > 1.85) {
      vAlpha = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float t = age / 1.85;
    // Swirling fireflies + ascending embers
    float swirl = sin(age * 4.5 + vPhase * 12.0) * 0.18 * age;
    vec3 pos = position + aBurstVel * age + vec3(swirl, 0.42 * age * age, cos(age * 3.8 + vPhase * 9.0) * 0.16 * age);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    vAlpha = sin(t * 3.14159265) * (1.0 - t * 0.25);
    gl_PointSize = aBurstMeta.y * uPixelRatio * (11.5 / max(1.5, -mvPos.z));
  }
`;

const BURST_FRAG = `
  varying float vAlpha;
  varying float vPhase;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 d = gl_PointCoord - vec2(0.5);
    float dist = length(d) * 2.0;
    if (dist > 1.0) discard;
    float glow = pow(max(0.0001, 1.0 - dist), 1.85);
    vec3 gold = vec3(1.0, 0.80, 0.34);
    vec3 iceGlow = vec3(0.74, 0.94, 1.0);
    vec3 warmSpark = vec3(1.0, 0.95, 0.78);
    vec3 col = mix(gold, warmSpark, clamp(vPhase, 0.0, 1.0));
    col = mix(col, iceGlow, step(0.84, vPhase) * 0.55);
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

const WAND_VERT = `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute vec3 aWandVel;
  attribute vec3 aWandMeta; // x: spawnTime, y: size, z: phase
  varying float vAlpha;
  varying float vPhase;
  void main() {
    float spawnTime = aWandMeta.x;
    float age = uTime - spawnTime;
    vPhase = aWandMeta.z;
    if (spawnTime < 0.0 || age < 0.0 || age > 0.75) {
      vAlpha = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float t = age / 0.75;
    vec3 pos = position + aWandVel * age + vec3(0.0, -0.35 * age * age, 0.0);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    vAlpha = (1.0 - t) * smoothstep(0.0, 0.08, t);
    gl_PointSize = aWandMeta.y * (1.0 - t * 0.45) * uPixelRatio * (11.0 / max(1.4, -mvPos.z));
  }
`;

const WAND_FRAG = `
  varying float vAlpha;
  varying float vPhase;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 d = gl_PointCoord - vec2(0.5);
    float dist = length(d) * 2.0;
    if (dist > 1.0) discard;
    float glow = pow(max(0.0001, 1.0 - dist), 1.8);
    vec3 col = mix(vec3(1.0, 0.80, 0.34), vec3(1.0, 0.96, 0.86), vPhase);
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

const FIREWORK_VERT = `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute vec3 aFwVel;
  attribute vec4 aFwMeta; // x: spawnTime, y: duration, z: size, w: gravityDrag
  attribute vec3 aFwColor;
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    float spawnTime = aFwMeta.x;
    float dur = aFwMeta.y;
    float age = uTime - spawnTime;
    vColor = aFwColor;
    if (spawnTime < 0.0 || age < 0.0 || age > dur) {
      vAlpha = 0.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    float t = age / dur;
    float drag = aFwMeta.w;
    // Decelerating air-drag shell trajectory + graceful downward cascade
    float moveFactor = (1.0 - exp(-drag * age)) / max(0.01, drag);
    vec3 pos = position + aFwVel * moveFactor + vec3(0.0, -0.78 * age * age * 0.55, 0.0);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float fadeOut = 1.0 - smoothstep(0.55, 1.0, t);
    float crackle = 0.72 + 0.28 * sin(uTime * 18.0 + position.x * 12.0 + position.y * 9.0);
    vAlpha = smoothstep(0.0, 0.05, t) * fadeOut * crackle;
    gl_PointSize = aFwMeta.z * mix(1.25, 0.55, t) * uPixelRatio * (19.0 / max(4.0, -mvPos.z));
  }
`;

const FIREWORK_FRAG = `
  varying float vAlpha;
  varying vec3 vColor;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 d = gl_PointCoord - vec2(0.5);
    float dist = length(d) * 2.0;
    if (dist > 1.0) discard;
    float core = pow(max(0.0001, 1.0 - dist), 1.65);
    float halo = exp(-dist * 3.2) * 0.45;
    vec3 col = mix(vColor, vec3(1.0, 0.98, 0.92), core * 0.48);
    gl_FragColor = vec4(col, (core + halo) * vAlpha);
  }
`;

export class NewYearExperience {
  constructor(
    container,
    {
      sharedContext = null,
      onPortraitReady,
      onFlowerProgress,
      onFinaleComplete,
      onOrnamentSelect,
      onCabinSelect,
      onWishLanternSelect,
      onLanternReleased,
    } = {}
  ) {
    this.container = container;
    this.onPortraitReady = onPortraitReady || (() => {});
    this.onFlowerProgress = onFlowerProgress || (() => {});
    this.onFinaleComplete = onFinaleComplete || (() => {});
    this.onOrnamentSelect = onOrnamentSelect || (() => {});
    this.onCabinSelect = onCabinSelect || (() => {});
    this.onWishLanternSelect = onWishLanternSelect || (() => {});
    this.onLanternReleased = onLanternReleased || (() => {});

    this.disposed = false;
    this.rafId = null;
    this.admireTimer = null;
    this.fallbackTimer = null;
    this.cascadeTimers = [];
    this.swoopTimeline = null;

    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = Boolean(this.reducedMotionQuery.matches);

    this.ownsRenderer = !(sharedContext && sharedContext.renderer);
    this.renderer = sharedContext?.renderer || null;

    this.portraitTexture = null;
    this.textTileTexture = null;
    this.portraitMesh = null;
    this.swirlMesh = null;

    this.flowerNodes = [];
    this.ornamentNodes = [];
    this.skyLanterns = [];
    this.skyLanternCursor = 0;
    this.releasedLanternCount = 0;
    this.openedOrnamentsCount = 0;
    this.bloomedCount = 0;
    this.finaleTriggered = false;
    this.savedFocusCamera = null;
    this._skyPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 16.5);
    this._skyHit = new THREE.Vector3();

    this.wheelZoomVelocity = 0;
    this.baseDamping = 0.065;
    this._tmpVec = new THREE.Vector3();
    this._wandPlane = new THREE.Plane(new THREE.Vector3(0, 0.85, 0.52).normalize(), 0.55);
    this._wandHit = new THREE.Vector3();
    this._lastWandPos = new THREE.Vector3();
    this._wandHasPos = false;
    this.wandHeadPos = new THREE.Vector3(0, -10, 0);

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.activePointers = new Map();
    this.pointerDownPos = { x: 0, y: 0 };
    this.didDrag = false;

    this.sceneStage = 0; // 0: entry sky, 1: portrait, 2: apology dim, 3: winter wonderland
    this.assembleState = { active: false, value: 0, fired: false };
    this.portraitOpacity = { value: 1.0, target: 1.0 };
    this.portraitDim = { value: 0.0, target: 0.0 };
    this.winterMix = { value: 0.0, target: 0.0 };
    this.fireworksMix = { value: 0.0, target: 0.0 };
    this.cabinGlow = { value: 0.0, target: 0.0 };
    this.auroraIntensity = { value: 0.45, target: 0.45 };

    // Snow expanding golden wave state
    this.waveOrigin = new THREE.Vector3(0, -1, 0);
    this.waveAge = 10.0;

    // Fireworks scheduler state
    this.nextSalvoTime = 0;
    this.fwLightPower = 0;
    this.fwLightPos = new THREE.Vector3(0, 5.5, -18);
    this.fwLightColor = new THREE.Color(0xffd278);

    this.animTime = 0;
    this.lastFrameTime = performance.now();
    this.canvasRect = null;

    this._initRenderer();
    this._initScene();
    this._initSkyBackdrop();
    this._initParticles();
    this._initWinterWonderland();
    this._initMemoryOrnaments();
    this._initCabinBeacon();
    this._initSkyLanternSystem();
    this._initBloomBursts();
    this._initMagicWandTrail();
    this._initFireworksSystem();
    this._updateCanvasRect();
    this._bindEvents();

    this._animate = this._animate.bind(this);
    this.rafId = requestAnimationFrame(this._animate);

    this._initPortraitAsync();
  }

  _getCappedDpr() {
    const raw = window.devicePixelRatio || 1;
    const isMobile = window.innerWidth < 768;
    return Math.min(raw, isMobile ? 1.5 : 1.75);
  }

  _updateCanvasRect() {
    this.canvasRect = this.renderer.domElement.getBoundingClientRect();
  }

  _initRenderer() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = this._getCappedDpr();

    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
      this.container.appendChild(this.renderer.domElement);
    }

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x030714, 1);
  }

  _initScene() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const isMobile = width < 768;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(isMobile ? 48 : 42, width / height, 0.1, 120);
    this.camera.position.set(0, 0.12, isMobile ? 6.2 : 5.1);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.06, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = this.baseDamping;
    this.controls.rotateSpeed = isMobile ? 0.8 : 0.72;
    this.controls.zoomSpeed = 0.8;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.6;
    this.controls.maxDistance = 11.5;
    this.controls.minPolarAngle = Math.PI * 0.2;
    this.controls.maxPolarAngle = Math.PI * 0.78;
    this.controls.minAzimuthAngle = -Math.PI * 0.4;
    this.controls.maxAzimuthAngle = Math.PI * 0.4;
    this.controls.update();

    // Cool moonlit blue ambient (#1a2b4c shadow bounce) contrasted with moonlight & warm cabin lights
    this.ambientLight = new THREE.AmbientLight(0x1a2b4c, 0.75);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0x88b4e8, 0x1a2b4c, 0.92);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xdceaff, 1.05);
    this.moonLight.position.set(5.5, 9.5, 4.5);
    this.scene.add(this.moonLight);

    this.cabinPointLight = new THREE.PointLight(0xffaa4c, 1.9, 13.0, 1.35);
    this.scene.add(this.cabinPointLight);

    this.cabinSpotLight = new THREE.SpotLight(0xffba66, 2.2, 16.0, Math.PI * 0.34, 0.65, 1.2);
    this.scene.add(this.cabinSpotLight);
    this.scene.add(this.cabinSpotLight.target);

    this.trailLanternLight = new THREE.PointLight(0xffb454, 1.0, 6.5, 1.6);
    this.scene.add(this.trailLanternLight);

    this.wandLight = new THREE.PointLight(0xffd27d, 0.0, 3.2, 1.8);
    this.scene.add(this.wandLight);

    // Real-time colored flash light reflecting aerial fireworks onto trees, snow & cabin
    this.fireworkFlashLight = new THREE.PointLight(0xffd278, 0.0, 46.0, 1.0);
    this.scene.add(this.fireworkFlashLight);
  }

  _initSkyBackdrop() {
    // Full sky dome so GSAP swoops & orbits never hit plane edges
    const skyGeo = new THREE.SphereGeometry(62, 32, 20);
    this.skyMaterial = new THREE.ShaderMaterial({
      vertexShader: skyVert,
      fragmentShader: skyFrag,
      uniforms: {
        uWinterMix: { value: 0 },
        uTime: { value: 0 },
        uAuroraIntensity: { value: 0.45 },
        uReducedMotion: { value: this.reducedMotion ? 1.0 : 0.0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.skyMesh.renderOrder = -10;
    this.skyMesh.frustumCulled = false;
    this.scene.add(this.skyMesh);
  }

  _initParticles() {
    const isMobile = window.innerWidth < 768;
    const geo = createWinterWonderlandParticles(isMobile);

    this.particlesMaterial = new THREE.ShaderMaterial({
      vertexShader: particlesVert,
      fragmentShader: particlesFrag,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this._getCappedDpr() },
        uWinterMix: { value: 0 },
        uFireworksMix: { value: 0 },
        uReducedMotion: { value: this.reducedMotion ? 1.0 : 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    this.particlesMesh = new THREE.Points(geo, this.particlesMaterial);
    this.particlesMesh.frustumCulled = false;
    this.scene.add(this.particlesMesh);
  }

  _initWinterWonderland() {
    const isMobile = window.innerWidth < 768;
    const dpr = this._getCappedDpr();
    const rm = this.reducedMotion ? 1.0 : 0.0;
    const fogColorVec = new THREE.Color(FOG_COLOR);

    this.winterGroup = new THREE.Group();
    this.winterGroup.visible = false;
    this.scene.add(this.winterGroup);

    // 1. Snow-capped Horizon Mountains with dynamic firework reflections & navy fog
    const mtnGeo = createMountainRidgesGeometry();
    this.mountainsMaterial = new THREE.ShaderMaterial({
      vertexShader: mountainsVert,
      fragmentShader: mountainsFrag,
      uniforms: {
        uFogDensity: { value: FOG_DENSITY },
        uFogColor: { value: fogColorVec },
        uFireworkPos: { value: this.fwLightPos },
        uFireworkColor: { value: this.fwLightColor },
        uFireworkPower: { value: 0 },
      },
    });
    this.mountainsMesh = new THREE.Mesh(mtnGeo, this.mountainsMaterial);
    this.winterGroup.add(this.mountainsMesh);

    // 2. Cozy Log Cabin, Organic Drooping Snow-Laden Pines, Trail Lanterns & Fence
    this.cabinData = createCabinAndPines(isMobile);
    this.winterGroup.add(this.cabinData.group);

    this.cabinPointLight.position.copy(this.cabinData.cabinLightWorldPos);
    this.cabinSpotLight.position.copy(this.cabinData.cabinLightWorldPos).add(new THREE.Vector3(0, 0.5, 0.2));
    this.cabinSpotLight.target.position.copy(this.cabinData.spotTargetWorldPos);

    const lanternA = this.cabinData.trailLanterns[0] || new THREE.Vector3(-0.4, -0.6, -0.15);
    const lanternB = this.cabinData.trailLanterns[1] || new THREE.Vector3(0.7, -0.3, -4.25);
    this.trailLanternLight.position.copy(lanternA);

    this.fairyLightMaterial = new THREE.ShaderMaterial({
      vertexShader: FAIRY_LIGHTS_VERT,
      fragmentShader: FAIRY_LIGHTS_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uBrightness: { value: 0.35 },
        uReducedMotion: { value: rm },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.eavesLightsMesh = new THREE.Points(this.cabinData.eavesLightsGeo, this.fairyLightMaterial);
    this.cabinData.cabinGroup.add(this.eavesLightsMesh);

    this.treeLightsMesh = new THREE.Points(this.cabinData.treeLightsGeo, this.fairyLightMaterial);
    this.winterGroup.add(this.treeLightsMesh);

    this.smokeMaterial = new THREE.ShaderMaterial({
      vertexShader: SMOKE_VERT,
      fragmentShader: SMOKE_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uReducedMotion: { value: rm },
      },
      transparent: true,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.Points(this.cabinData.smokeGeo, this.smokeMaterial);
    this.winterGroup.add(this.smokeMesh);

    // 3. Undulating Snowdrifts, Winding Snow Path & Glitter Sparkle Shader
    const terrainGeo = createSnowTerrainGeometry();
    this.terrainMaterial = new THREE.ShaderMaterial({
      vertexShader: terrainVert,
      fragmentShader: terrainFrag,
      uniforms: {
        uTime: { value: 0 },
        uCabinLightPos: { value: this.cabinData.cabinLightWorldPos.clone() },
        uCabinGlow: { value: 0 },
        uTrailLanternA: { value: lanternA.clone() },
        uTrailLanternB: { value: lanternB.clone() },
        uWaveOrigin: { value: this.waveOrigin },
        uWaveAge: { value: 10.0 },
        uFireworkPos: { value: this.fwLightPos },
        uFireworkColor: { value: this.fwLightColor },
        uFireworkPower: { value: 0 },
        uFogDensity: { value: FOG_DENSITY },
        uFogColor: { value: fogColorVec },
        uReducedMotion: { value: rm },
      },
    });
    this.terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMaterial);
    this.winterGroup.add(this.terrainMesh);

    // 4. 7 Individual Frost Roses with Layered Ruffled Petals & Arching Stems
    const { stemsLeavesGeometry, flowers } = createGroundedWinterFlowers(isMobile);

    this.stemsLeavesMaterial = new THREE.MeshLambertMaterial({
      color: 0x3b6e60,
      emissive: 0x102824,
      side: THREE.DoubleSide,
    });
    this.stemsLeavesMesh = new THREE.Mesh(stemsLeavesGeometry, this.stemsLeavesMaterial);
    this.winterGroup.add(this.stemsLeavesMesh);

    this.flowerNodes = flowers.map((f) => {
      const petalMat = new THREE.ShaderMaterial({
        vertexShader: crystalVert,
        fragmentShader: crystalFrag,
        uniforms: {
          uTime: { value: 0 },
          uBloom: { value: 0 },
          uFlowerOpacity: { value: 1.0 },
          uSwayBoost: { value: 0 },
          uPetalTint: { value: f.tint },
          uReducedMotion: { value: rm },
        },
        transparent: true,
        depthWrite: true,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
      });

      const petalMesh = new THREE.Mesh(f.petalsGeometry, petalMat);
      petalMesh.frustumCulled = false;
      this.winterGroup.add(petalMesh);

      const stamenMat = new THREE.ShaderMaterial({
        vertexShader: stamenVert,
        fragmentShader: stamenFrag,
        uniforms: {
          uTime: { value: 0 },
          uBloom: { value: 0 },
          uFlowerOpacity: { value: 1.0 },
          uPixelRatio: { value: dpr },
          uReducedMotion: { value: rm },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const stamenMesh = new THREE.Points(f.stamenGeometry, stamenMat);
      stamenMesh.frustumCulled = false;
      this.winterGroup.add(stamenMesh);

      return {
        id: f.id,
        headPos: f.headPos,
        hitRadius: f.hitRadius,
        petalMesh,
        petalMat,
        stamenMesh,
        stamenMat,
        bloomed: false,
        bloomValue: 0,
        bloomTarget: 0,
        swayBoost: 0,
      };
    });
  }

  _initBloomBursts() {
    this.burstCount = 320;
    this.burstCursor = 0;

    const positions = new Float32Array(this.burstCount * 3);
    const velocities = new Float32Array(this.burstCount * 3);
    const metas = new Float32Array(this.burstCount * 3);
    for (let i = 0; i < this.burstCount; i++) {
      metas[i * 3] = -10;
    }

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const velAttr = new THREE.BufferAttribute(velocities, 3);
    const metaAttr = new THREE.BufferAttribute(metas, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    velAttr.setUsage(THREE.DynamicDrawUsage);
    metaAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('position', posAttr);
    geo.setAttribute('aBurstVel', velAttr);
    geo.setAttribute('aBurstMeta', metaAttr);

    this.burstPosAttr = posAttr;
    this.burstVelAttr = velAttr;
    this.burstMetaAttr = metaAttr;

    this.burstMaterial = new THREE.ShaderMaterial({
      vertexShader: BURST_VERT,
      fragmentShader: BURST_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this._getCappedDpr() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.burstMesh = new THREE.Points(geo, this.burstMaterial);
    this.burstMesh.frustumCulled = false;
    this.winterGroup.add(this.burstMesh);
  }

  _initMemoryOrnaments() {
    const anchors = this.cabinData?.ornamentAnchors || [];
    this.ornamentSphereGeo = new THREE.SphereGeometry(0.115, 16, 12);
    this.ornamentCapGeo = new THREE.CylinderGeometry(0.024, 0.032, 0.055, 8);
    this.ornamentHaloGeo = new THREE.SphereGeometry(0.20, 12, 10);
    this.ornamentCapMat = new THREE.MeshLambertMaterial({ color: 0xd9a441 });

    this.ornamentNodes = anchors.map((anchor, idx) => {
      const baubleMat = new THREE.MeshStandardMaterial({
        color: 0xffb347,
        emissive: 0xff8c1a,
        emissiveIntensity: 1.05,
        roughness: 0.22,
        metalness: 0.55,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });

      const group = new THREE.Group();
      group.position.copy(anchor.position);

      const bauble = new THREE.Mesh(this.ornamentSphereGeo, baubleMat);
      const cap = new THREE.Mesh(this.ornamentCapGeo, this.ornamentCapMat);
      cap.position.y = 0.12;
      const halo = new THREE.Mesh(this.ornamentHaloGeo, haloMat);

      group.add(bauble, cap, halo);
      this.winterGroup.add(group);

      return {
        id: idx,
        position: anchor.position.clone(),
        treeCenter: anchor.treeCenter.clone(),
        hitRadius: 0.44,
        opened: false,
        group,
        baubleMat,
        haloMat,
        halo,
        phase: idx * 1.15,
      };
    });
  }

  _initCabinBeacon() {
    this.cabinHitCenter = this.cabinData.cabinHitCenter.clone();
    this.cabinHitRadius = 1.65;

    this.cabinBeaconRingGeo = new THREE.RingGeometry(0.22, 0.32, 24);
    this.cabinBeaconRingMat = new THREE.MeshBasicMaterial({
      color: 0xffcf70,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.cabinBeaconRing = new THREE.Mesh(this.cabinBeaconRingGeo, this.cabinBeaconRingMat);
    this.cabinBeaconRing.position.set(
      this.cabinHitCenter.x,
      this.cabinHitCenter.y + 1.48,
      this.cabinHitCenter.z + 0.25
    );
    this.winterGroup.add(this.cabinBeaconRing);

    this.cabinBeaconCoreGeo = new THREE.SphereGeometry(0.075, 10, 8);
    this.cabinBeaconCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffe49e,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.cabinBeaconCore = new THREE.Mesh(this.cabinBeaconCoreGeo, this.cabinBeaconCoreMat);
    this.cabinBeaconCore.position.copy(this.cabinBeaconRing.position);
    this.winterGroup.add(this.cabinBeaconCore);
  }

  _initSkyLanternSystem() {
    this.lanternShadeGeo = new THREE.CylinderGeometry(0.16, 0.105, 0.32, 12, 1, true);
    this.lanternFlameGeo = new THREE.SphereGeometry(0.055, 8, 8);
    this.lanternGlowGeo = new THREE.SphereGeometry(0.28, 10, 8);
    this.lanternPadGeo = new THREE.BoxGeometry(0.28, 0.04, 0.28);
    this.lanternPadMat = new THREE.MeshLambertMaterial({ color: 0x3b2214 });

    // Resting clickable wish lantern beside the foreground snow trail
    const restPos = this.cabinData.wishLanternPos;
    this.wishLanternHitCenter = restPos.clone();
    this.wishLanternHitRadius = 0.46;

    this.restingLanternGroup = new THREE.Group();
    this.restingLanternGroup.position.copy(restPos);

    this.restingLanternShadeMat = new THREE.MeshBasicMaterial({
      color: 0xffa947,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    this.restingLanternFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.restingLanternGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const pad = new THREE.Mesh(this.lanternPadGeo, this.lanternPadMat);
    pad.position.y = -0.14;
    const shade = new THREE.Mesh(this.lanternShadeGeo, this.restingLanternShadeMat);
    shade.scale.setScalar(0.86);
    const flame = new THREE.Mesh(this.lanternFlameGeo, this.restingLanternFlameMat);
    flame.position.y = -0.04;
    const glow = new THREE.Mesh(this.lanternGlowGeo, this.restingLanternGlowMat);

    this.restingLanternGroup.add(pad, shade, flame, glow);
    this.winterGroup.add(this.restingLanternGroup);

    // Pooled 12 rising & star-drifting 3D sky lanterns
    const poolSize = 12;
    this.skyLanternShadeMat = new THREE.MeshBasicMaterial({
      color: 0xffb654,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      fog: false,
    });
    this.skyLanternFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfff7d6,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.skyLanternGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffa838,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    for (let i = 0; i < poolSize; i++) {
      const lg = new THREE.Group();
      lg.visible = false;
      const lShade = new THREE.Mesh(this.lanternShadeGeo, this.skyLanternShadeMat);
      const lFlame = new THREE.Mesh(this.lanternFlameGeo, this.skyLanternFlameMat);
      lFlame.position.y = -0.06;
      const lGlow = new THREE.Mesh(this.lanternGlowGeo, this.skyLanternGlowMat);
      lg.add(lShade, lFlame, lGlow);
      this.winterGroup.add(lg);

      this.skyLanterns.push({
        group: lg,
        active: false,
        baseX: 0,
        baseZ: 0,
        targetAlt: 6.5,
        targetZ: -14.0,
        phase: i * 1.3,
        age: 0,
      });
    }
  }

  _spawnBloomBurst(origin, count = 42) {
    const pos = this.burstPosAttr.array;
    const vel = this.burstVelAttr.array;
    const meta = this.burstMetaAttr.array;
    const now = this.animTime;

    for (let i = 0; i < count; i++) {
      const idx = this.burstCursor;
      this.burstCursor = (this.burstCursor + 1) % this.burstCount;

      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.55;
      const spd = 0.24 + Math.random() * 0.56;
      pos[idx * 3] = origin.x + (Math.random() - 0.5) * 0.1;
      pos[idx * 3 + 1] = origin.y + 0.04;
      pos[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.1;

      vel[idx * 3] = Math.cos(ang) * spd;
      vel[idx * 3 + 1] = 0.48 + Math.random() * 0.72;
      vel[idx * 3 + 2] = Math.sin(ang) * spd;

      meta[idx * 3] = now + Math.random() * 0.07;
      meta[idx * 3 + 1] = 2.8 + Math.random() * 3.2;
      meta[idx * 3 + 2] = Math.random();
    }

    this.burstPosAttr.needsUpdate = true;
    this.burstVelAttr.needsUpdate = true;
    this.burstMetaAttr.needsUpdate = true;
  }

  _initMagicWandTrail() {
    this.wandCount = 240;
    this.wandCursor = 0;

    const positions = new Float32Array(this.wandCount * 3);
    const velocities = new Float32Array(this.wandCount * 3);
    const metas = new Float32Array(this.wandCount * 3);
    for (let i = 0; i < this.wandCount; i++) {
      metas[i * 3] = -10;
    }

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const velAttr = new THREE.BufferAttribute(velocities, 3);
    const metaAttr = new THREE.BufferAttribute(metas, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    velAttr.setUsage(THREE.DynamicDrawUsage);
    metaAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('position', posAttr);
    geo.setAttribute('aWandVel', velAttr);
    geo.setAttribute('aWandMeta', metaAttr);

    this.wandPosAttr = posAttr;
    this.wandVelAttr = velAttr;
    this.wandMetaAttr = metaAttr;

    this.wandMaterial = new THREE.ShaderMaterial({
      vertexShader: WAND_VERT,
      fragmentShader: WAND_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this._getCappedDpr() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.wandMesh = new THREE.Points(geo, this.wandMaterial);
    this.wandMesh.frustumCulled = false;
    this.winterGroup.add(this.wandMesh);
  }

  _spawnWandSparks(worldPos, count = 4) {
    if (this.reducedMotion) return;
    const pos = this.wandPosAttr.array;
    const vel = this.wandVelAttr.array;
    const meta = this.wandMetaAttr.array;
    const now = this.animTime;

    for (let i = 0; i < count; i++) {
      const idx = this.wandCursor;
      this.wandCursor = (this.wandCursor + 1) % this.wandCount;

      pos[idx * 3] = worldPos.x + (Math.random() - 0.5) * 0.05;
      pos[idx * 3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.05;
      pos[idx * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.05;

      const ang = Math.random() * Math.PI * 2;
      const spd = 0.08 + Math.random() * 0.28;
      vel[idx * 3] = Math.cos(ang) * spd;
      vel[idx * 3 + 1] = 0.14 + Math.random() * 0.34;
      vel[idx * 3 + 2] = Math.sin(ang) * spd;

      meta[idx * 3] = now;
      meta[idx * 3 + 1] = 2.0 + Math.random() * 2.6;
      meta[idx * 3 + 2] = Math.random();
    }

    this.wandPosAttr.needsUpdate = true;
    this.wandVelAttr.needsUpdate = true;
    this.wandMetaAttr.needsUpdate = true;
  }

  _initFireworksSystem() {
    const isMobile = window.innerWidth < 768;
    this.fwPoolSize = isMobile ? 960 : 1600;
    this.fwCursor = 0;

    const positions = new Float32Array(this.fwPoolSize * 3);
    const vels = new Float32Array(this.fwPoolSize * 3);
    const metas = new Float32Array(this.fwPoolSize * 4);
    const colors = new Float32Array(this.fwPoolSize * 3);
    for (let i = 0; i < this.fwPoolSize; i++) {
      metas[i * 4] = -20;
    }

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    const velAttr = new THREE.BufferAttribute(vels, 3);
    const metaAttr = new THREE.BufferAttribute(metas, 4);
    const colAttr = new THREE.BufferAttribute(colors, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    velAttr.setUsage(THREE.DynamicDrawUsage);
    metaAttr.setUsage(THREE.DynamicDrawUsage);
    colAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute('position', posAttr);
    geo.setAttribute('aFwVel', velAttr);
    geo.setAttribute('aFwMeta', metaAttr);
    geo.setAttribute('aFwColor', colAttr);

    this.fwPosAttr = posAttr;
    this.fwVelAttr = velAttr;
    this.fwMetaAttr = metaAttr;
    this.fwColAttr = colAttr;

    this.fireworksMaterial = new THREE.ShaderMaterial({
      vertexShader: FIREWORK_VERT,
      fragmentShader: FIREWORK_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this._getCappedDpr() },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    this.fireworksMesh = new THREE.Points(geo, this.fireworksMaterial);
    this.fireworksMesh.frustumCulled = false;
    this.winterGroup.add(this.fireworksMesh);
  }

  _launchFireworkBurst({ center = null, forcedType = null } = {}) {
    const pos = this.fwPosAttr.array;
    const vel = this.fwVelAttr.array;
    const meta = this.fwMetaAttr.array;
    const col = this.fwColAttr.array;
    const now = this.animTime;

    // Sky theater positioned primarily upper-left & upper-center above mountain horizon like 9htBNZJEE5.jpg
    const cx = center ? center.x : -9.5 + Math.random() * 12.5;
    const cy = center ? center.y : 3.4 + Math.random() * 4.8;
    const cz = center ? center.z : -15.5 - Math.random() * 5.5;

    const palettes = [
      [1.0, 0.80, 0.34], // Warm Gold
      [1.0, 0.44, 0.72], // Rose Magenta
      [0.42, 0.90, 1.0], // Luminous Cyan
      [1.0, 0.62, 0.24], // Festive Amber
      [0.98, 0.88, 0.74], // Champagne Pearl
    ];
    const baseCol = palettes[Math.floor(Math.random() * palettes.length)];
    const secCol = palettes[Math.floor(Math.random() * palettes.length)];

    // 5 volumetric patterns: 0=Peony, 1=Willow Cascade, 2=Ring Burst, 3=Crackling Gold Palm, 4=Romantic Heart
    const type = forcedType !== null ? forcedType : Math.floor(Math.random() * 4);
    const count = type === 2 ? 96 : type === 4 ? 116 : 128;

    const ringTiltX = (Math.random() - 0.5) * 0.9;
    const ringTiltY = (Math.random() - 0.5) * 0.9;
    const tmpDir = new THREE.Vector3();
    const ringEuler = new THREE.Euler(ringTiltX, ringTiltY, 0);

    for (let i = 0; i < count; i++) {
      const idx = this.fwCursor;
      this.fwCursor = (this.fwCursor + 1) % this.fwPoolSize;

      pos[idx * 3] = cx;
      pos[idx * 3 + 1] = cy;
      pos[idx * 3 + 2] = cz;

      let speed = 2.6 + Math.random() * 2.2;
      let dur = 2.1 + Math.random() * 0.9;
      let size = 3.0 + Math.random() * 2.6;
      let drag = 1.65;

      if (type === 0) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        tmpDir.set(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta)
        );
      } else if (type === 1) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        tmpDir.set(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi) * 0.8 + 0.25,
          Math.sin(phi) * Math.sin(theta)
        );
        speed = 2.0 + Math.random() * 2.4;
        dur = 2.8 + Math.random() * 0.9;
        drag = 1.35;
      } else if (type === 2) {
        const ang = (i / count) * Math.PI * 2;
        tmpDir.set(Math.cos(ang), Math.sin(ang), (Math.random() - 0.5) * 0.1).applyEuler(ringEuler);
        speed = 3.6 + (Math.random() - 0.5) * 0.35;
        drag = 1.85;
      } else if (type === 4) {
        // Romantic 3D heart-shaped burst
        const t = (i / count) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const radialFill = i % 4 === 0 ? 0.55 + Math.random() * 0.3 : 1.0;
        tmpDir.set(hx / 16, hy / 16, (Math.random() - 0.5) * 0.16);
        speed = 3.45 * radialFill;
        size = 3.3 + Math.random() * 2.5;
        dur = 2.45 + Math.random() * 0.6;
        drag = 1.65;
      } else {
        const arm = i % 10;
        const baseTheta = (arm / 10) * Math.PI * 2;
        const basePhi = 0.55 + (arm % 3) * 0.38;
        tmpDir.set(
          Math.sin(basePhi) * Math.cos(baseTheta) + (Math.random() - 0.5) * 0.16,
          Math.cos(basePhi) + (Math.random() - 0.5) * 0.16,
          Math.sin(basePhi) * Math.sin(baseTheta) + (Math.random() - 0.5) * 0.16
        ).normalize();
        speed = 2.2 + ((i % 13) / 13) * 2.8;
        size = 3.4 + Math.random() * 2.8;
        dur = 2.4 + Math.random() * 0.8;
        drag = 1.45;
      }

      vel[idx * 3] = tmpDir.x * speed;
      vel[idx * 3 + 1] = tmpDir.y * speed;
      vel[idx * 3 + 2] = tmpDir.z * speed;

      meta[idx * 4] = now;
      meta[idx * 4 + 1] = dur;
      meta[idx * 4 + 2] = size;
      meta[idx * 4 + 3] = drag;

      const useSec = i % 3 === 0;
      const c =
        type === 4
          ? i % 3 === 0
            ? palettes[0]
            : palettes[1]
          : type === 3
            ? palettes[0]
            : useSec
              ? secCol
              : baseCol;
      col[idx * 3] = c[0];
      col[idx * 3 + 1] = c[1];
      col[idx * 3 + 2] = c[2];
    }

    this.fwPosAttr.needsUpdate = true;
    this.fwVelAttr.needsUpdate = true;
    this.fwMetaAttr.needsUpdate = true;
    this.fwColAttr.needsUpdate = true;

    const flashColor = type === 4 ? palettes[1] : baseCol;
    this.fwLightPos.set(cx, cy, cz + 4.0);
    this.fwLightColor.setRGB(flashColor[0], flashColor[1], flashColor[2]);
    this.fwLightPower = 1.0;
    this.fireworkFlashLight.position.copy(this.fwLightPos);
    this.fireworkFlashLight.color.copy(this.fwLightColor);
  }

  _launchRocketStreak(targetPos) {
    // Emit fast rising golden rocket tail from behind the mountains to targetPos, then burst!
    const pos = this.fwPosAttr.array;
    const vel = this.fwVelAttr.array;
    const meta = this.fwMetaAttr.array;
    const col = this.fwColAttr.array;
    const now = this.animTime;
    const startX = targetPos.x * 0.85;
    const startY = -0.35;
    const startZ = targetPos.z - 1.2;
    const steps = 18;
    const flightDur = 0.36;

    for (let s = 0; s < steps; s++) {
      const f = s / (steps - 1);
      const idx = this.fwCursor;
      this.fwCursor = (this.fwCursor + 1) % this.fwPoolSize;
      pos[idx * 3] = THREE.MathUtils.lerp(startX, targetPos.x, f);
      pos[idx * 3 + 1] = THREE.MathUtils.lerp(startY, targetPos.y, f);
      pos[idx * 3 + 2] = THREE.MathUtils.lerp(startZ, targetPos.z, f);
      vel[idx * 3] = (Math.random() - 0.5) * 0.35;
      vel[idx * 3 + 1] = 0.55;
      vel[idx * 3 + 2] = (Math.random() - 0.5) * 0.25;
      meta[idx * 4] = now + f * flightDur * 0.85;
      meta[idx * 4 + 1] = 0.55;
      meta[idx * 4 + 2] = 3.2;
      meta[idx * 4 + 3] = 2.0;
      col[idx * 3] = 1.0;
      col[idx * 3 + 1] = 0.88;
      col[idx * 3 + 2] = 0.56;
    }

    this.fwPosAttr.needsUpdate = true;
    this.fwVelAttr.needsUpdate = true;
    this.fwMetaAttr.needsUpdate = true;
    this.fwColAttr.needsUpdate = true;

    const types = [1, 2, 4]; // golden willow, cyan ring, or romantic heart
    const chosenType = types[Math.floor(Math.random() * types.length)];
    const t = setTimeout(() => {
      if (!this.disposed) {
        this._launchFireworkBurst({ center: targetPos, forcedType: chosenType });
      }
    }, Math.round(flightDur * 1000));
    this.cascadeTimers.push(t);
  }

  async _initPortraitAsync() {
    try {
      const { portraitTexture, worldW, worldH } = await loadPortraitTexture();
      if (this.disposed) {
        portraitTexture.dispose();
        return;
      }

      const isMobile = window.innerWidth < 768;
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy
        ? this.renderer.capabilities.getMaxAnisotropy()
        : 4;

      this.portraitTexture = portraitTexture;
      this.portraitTexture.anisotropy = Math.min(8, maxAniso);

      this.textTileTexture = createDenseTextTileTexture();
      this.textTileTexture.anisotropy = Math.min(8, maxAniso);

      const planeGeo = new THREE.PlaneGeometry(worldW, worldH);
      this.portraitMaterial = new THREE.ShaderMaterial({
        vertexShader: portraitVert,
        fragmentShader: portraitFrag,
        uniforms: {
          uPortraitTex: { value: this.portraitTexture },
          uTextTileTex: { value: this.textTileTexture },
          uTileRepeat: { value: new THREE.Vector2(isMobile ? 5.5 : 7.0, isMobile ? 7.2 : 9.0) },
          uTime: { value: 0 },
          uAssemble: { value: this.assembleState.value },
          uPortraitOpacity: { value: this.portraitOpacity.value },
          uPortraitDim: { value: this.portraitDim.value },
          uReducedMotion: { value: this.reducedMotion ? 1.0 : 0.0 },
        },
        transparent: true,
        depthWrite: false,
        fog: false,
      });

      this.portraitMesh = new THREE.Mesh(planeGeo, this.portraitMaterial);
      this.portraitMesh.position.set(0, 0.1, 0);
      this.portraitMesh.visible = this.sceneStage < 3;
      this.scene.add(this.portraitMesh);

      const swirlGeo = createPortraitSwirlGeometry(worldW, worldH, isMobile);
      this.swirlMaterial = new THREE.ShaderMaterial({
        vertexShader: swirlVert,
        fragmentShader: swirlFrag,
        uniforms: {
          uTime: { value: 0 },
          uAssemble: { value: this.assembleState.value },
          uPixelRatio: { value: this._getCappedDpr() },
          uOpacity: { value: this.portraitOpacity.value },
          uReducedMotion: { value: this.reducedMotion ? 1.0 : 0.0 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });

      this.swirlMesh = new THREE.Points(swirlGeo, this.swirlMaterial);
      this.swirlMesh.position.set(0, 0.1, 0);
      this.swirlMesh.visible = this.sceneStage < 3;
      this.swirlMesh.frustumCulled = false;
      this.scene.add(this.swirlMesh);
    } catch (err) {
      console.error('[NewYearExperience] Portrait initialization failed:', err);
    }
  }

  _bindEvents() {
    const dom = this.renderer.domElement;
    this._onResize = this._handleResize.bind(this);
    this._onWheel = this._handleWheel.bind(this);
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onPointerCancel = this._handlePointerCancel.bind(this);
    this._onPointerLeave = this._handlePointerLeave.bind(this);
    this._onControlsStart = this._cancelSwoop.bind(this);
    this._onReducedMotionChange = this._handleReducedMotionChange.bind(this);

    window.addEventListener('resize', this._onResize);
    dom.addEventListener('wheel', this._onWheel, { passive: false, capture: true });
    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointermove', this._onPointerMove, { passive: true });
    dom.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('pointercancel', this._onPointerCancel);
    dom.addEventListener('pointerleave', this._onPointerLeave);
    this.controls.addEventListener('start', this._onControlsStart);
    if (this.reducedMotionQuery.addEventListener) {
      this.reducedMotionQuery.addEventListener('change', this._onReducedMotionChange);
    }
  }

  _cancelSwoop() {
    if (this.swoopTimeline) {
      this.swoopTimeline.kill();
      this.swoopTimeline = null;
    }
  }

  _updateMagicWandAtPointer(clientX, clientY, emitBurst = true) {
    if (this.sceneStage !== 3) return;
    const rect = this.canvasRect || this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hit = this.raycaster.ray.intersectPlane(this._wandPlane, this._wandHit);
    if (!hit) {
      // Fallback: place wand 3.2 units ahead along ray so sky sweeps still sparkle
      this._wandHit.copy(this.camera.position).addScaledVector(this.raycaster.ray.direction, 3.2);
    }

    this.wandHeadPos.copy(this._wandHit);
    this.wandLight.position.set(this.wandHeadPos.x, this.wandHeadPos.y + 0.18, this.wandHeadPos.z);
    this.wandLight.intensity = 0.85;

    if (emitBurst) {
      const movedDist = this._wandHasPos ? this._lastWandPos.distanceTo(this.wandHeadPos) : 1.0;
      if (movedDist > 0.03) {
        this._spawnWandSparks(this.wandHeadPos, movedDist > 0.25 ? 6 : 3);
        this._lastWandPos.copy(this.wandHeadPos);
        this._wandHasPos = true;
      }
    }
  }

  _handlePointerDown(e) {
    this._updateCanvasRect();
    this.activePointers.set(e.pointerId, {
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      pointerType: e.pointerType,
    });

    if (this.activePointers.size === 1) {
      this.pointerDownPos.x = e.clientX;
      this.pointerDownPos.y = e.clientY;
      this.didDrag = false;
    } else if (this.activePointers.size > 1) {
      // Multi-touch pinch/zoom must never register as a flower tap
      this.didDrag = true;
    }

    if (this.sceneStage === 3) {
      this._updateMagicWandAtPointer(e.clientX, e.clientY, true);
    }
  }

  _handlePointerMove(e) {
    if (this.sceneStage === 3) {
      // Sparkler cursor trail follows movement without ever blooming flowers
      this._updateMagicWandAtPointer(e.clientX, e.clientY, true);
    }

    if (!this.activePointers.has(e.pointerId)) return;
    if (this.activePointers.size > 1) {
      this.didDrag = true;
      return;
    }

    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    const dist = Math.hypot(dx, dy);
    const threshold = e.pointerType === 'mouse' ? 6 : 10;
    if (dist > threshold) {
      this.didDrag = true;
    }
  }

  _handlePointerUp(e) {
    const entry = this.activePointers.get(e.pointerId);
    const wasMultiTouch = this.activePointers.size > 1;
    this.activePointers.delete(e.pointerId);

    const isSingleTap =
      Boolean(entry) &&
      !wasMultiTouch &&
      this.activePointers.size === 0 &&
      !this.didDrag &&
      (e.pointerType !== 'mouse' || e.button === 0);

    if (this.activePointers.size === 0) {
      this.didDrag = false;
    }

    if (!isSingleTap || this.sceneStage !== 3) return;

    const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';

    // 1. Priority: Foreground Winter Buds
    const hitFlower = this._pickFlowerBud(e.clientX, e.clientY, isTouch);
    if (hitFlower) {
      this._bloomNode(hitFlower, true);
      return;
    }

    // 2. Resting Wish Lantern along the snow trail
    if (this._pickPointTarget(e.clientX, e.clientY, this.wishLanternHitCenter, this.wishLanternHitRadius, isTouch)) {
      this.onWishLanternSelect();
      return;
    }

    // 3. Glowing Memory Ornaments on Pine Trees
    const hitOrnament = this._pickMemoryOrnament(e.clientX, e.clientY, isTouch);
    if (hitOrnament) {
      this._selectOrnament(hitOrnament);
      return;
    }

    // 4. Clickable Cozy Timber Cabin
    if (this._pickPointTarget(e.clientX, e.clientY, this.cabinHitCenter, this.cabinHitRadius, isTouch)) {
      this._selectCabin();
      return;
    }

    // 5. Post-Finale "Tap the Sky" Fireworks Sandbox
    if (this.finaleTriggered) {
      this._launchTargetedSkyFirework(e.clientX, e.clientY);
    }
  }

  _pickPointTarget(clientX, clientY, targetPos, radius, isTouch = false) {
    const rect = this.canvasRect || this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const r = radius * (isTouch ? 1.32 : 1.08);
    return this.raycaster.ray.distanceSqToPoint(targetPos) <= r * r;
  }

  _pickMemoryOrnament(clientX, clientY, isTouch = false) {
    const rect = this.canvasRect || this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    let best = null;
    let bestDist = Infinity;
    const scale = isTouch ? 1.35 : 1.1;
    for (let i = 0; i < this.ornamentNodes.length; i++) {
      const node = this.ornamentNodes[i];
      const r = node.hitRadius * scale;
      if (this.raycaster.ray.distanceSqToPoint(node.position) <= r * r) {
        const d = this.camera.position.distanceTo(node.position);
        if (d < bestDist) {
          bestDist = d;
          best = node;
        }
      }
    }
    return best;
  }

  _glideCameraTo(camPos, targetPos, duration = 1.15) {
    this._cancelSwoop();
    if (!this.savedFocusCamera) {
      this.savedFocusCamera = {
        pos: this.camera.position.clone(),
        target: this.controls.target.clone(),
      };
    }

    if (this.reducedMotion) {
      this.camera.position.copy(camPos);
      this.controls.target.copy(targetPos);
      this.controls.update();
      return;
    }

    this.swoopTimeline = gsap.timeline();
    this.swoopTimeline
      .to(this.camera.position, {
        x: camPos.x,
        y: camPos.y,
        z: camPos.z,
        duration,
        ease: 'power2.inOut',
      }, 0)
      .to(this.controls.target, {
        x: targetPos.x,
        y: targetPos.y,
        z: targetPos.z,
        duration,
        ease: 'power2.inOut',
      }, 0);
  }

  returnFromFocus() {
    if (!this.savedFocusCamera) return;
    const dest = this.savedFocusCamera;
    this.savedFocusCamera = null;
    this._cancelSwoop();

    if (this.reducedMotion) {
      this.camera.position.copy(dest.pos);
      this.controls.target.copy(dest.target);
      this.controls.update();
      return;
    }

    this.swoopTimeline = gsap.timeline();
    this.swoopTimeline
      .to(this.camera.position, {
        x: dest.pos.x,
        y: dest.pos.y,
        z: dest.pos.z,
        duration: 1.05,
        ease: 'power2.out',
      }, 0)
      .to(this.controls.target, {
        x: dest.target.x,
        y: dest.target.y,
        z: dest.target.z,
        duration: 1.05,
        ease: 'power2.out',
      }, 0);
  }

  _selectOrnament(node) {
    if (!node.opened) {
      node.opened = true;
      this.openedOrnamentsCount++;
      // Shift opened ornament glow from amber to radiant champagne-white
      node.baubleMat.color.setHex(0xfff4dd);
      node.baubleMat.emissive.setHex(0xffe6b8);
      node.baubleMat.emissiveIntensity = 1.25;
      node.haloMat.color.setHex(0xfff6e3);
    }

    this._spawnBloomBurst(node.position, 26);

    // Gently glide camera slightly closer toward the tree & ornament
    const dirToCam = this._tmpVec.subVectors(this.camera.position, node.position).normalize();
    const camDest = new THREE.Vector3()
      .copy(node.position)
      .addScaledVector(dirToCam, 3.35)
      .add(new THREE.Vector3(0, 0.15, 0));
    camDest.y = Math.max(-0.2, camDest.y);
    this._glideCameraTo(camDest, node.position, 1.05);

    this.onOrnamentSelect(node.id, this.openedOrnamentsCount, this.ornamentNodes.length);
  }

  _selectCabin() {
    // Glide down the winding snowy trail toward the warm cabin porch
    const porchTarget = new THREE.Vector3(
      this.cabinHitCenter.x,
      this.cabinHitCenter.y + 0.1,
      this.cabinHitCenter.z
    );
    const camDest = new THREE.Vector3(
      this.cabinHitCenter.x - 1.15,
      this.cabinHitCenter.y + 0.18,
      this.cabinHitCenter.z + 3.25
    );
    this._glideCameraTo(camDest, porchTarget, 1.25);
    this.onCabinSelect();
  }

  releaseWishLantern() {
    const slot = this.skyLanterns[this.skyLanternCursor];
    this.skyLanternCursor = (this.skyLanternCursor + 1) % this.skyLanterns.length;

    slot.active = true;
    slot.age = 0;
    slot.baseX = (Math.random() - 0.5) * 2.2;
    slot.baseZ = 1.45 - Math.random() * 0.6;
    slot.targetAlt = 4.6 + Math.random() * 4.4;
    slot.targetZ = -10.5 - Math.random() * 7.5;
    slot.group.position.set(slot.baseX, -0.85, slot.baseZ);
    slot.group.visible = true;

    this.releasedLanternCount++;
    this._spawnBloomBurst(slot.group.position, 28);

    // Gently frame the ascending lantern & aurora night sky
    const isMobile = (this.container.clientWidth || window.innerWidth) < 768;
    const skyViewCam = new THREE.Vector3(0.0, 0.25, isMobile ? 6.4 : 5.5);
    const skyViewTarget = new THREE.Vector3(slot.baseX * 0.35, 1.65, -7.5);
    this._glideCameraTo(skyViewCam, skyViewTarget, 1.4);

    this.onLanternReleased(this.releasedLanternCount);
  }

  _launchTargetedSkyFirework(clientX, clientY) {
    const rect = this.canvasRect || this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Only ignite sky taps pointing into the night sky above mountain ground
    if (this.raycaster.ray.direction.y <= -0.02) return;

    const hit = this.raycaster.ray.intersectPlane(this._skyPlane, this._skyHit);
    if (!hit) return;

    const targetPos = new THREE.Vector3(
      clamp(this._skyHit.x, -12.5, 12.5),
      clamp(this._skyHit.y, 1.6, 10.5),
      -16.5
    );
    this._launchRocketStreak(targetPos);
  }

  _resetPointerState() {
    this.activePointers.clear();
    this.didDrag = false;
    this._wandHasPos = false;
  }

  _handlePointerCancel(e) {
    this.activePointers.delete(e.pointerId);
    this.didDrag = true;
    if (this.activePointers.size === 0) {
      this._resetPointerState();
    }
  }

  _handlePointerLeave() {
    this._resetPointerState();
  }

  _pickFlowerBud(clientX, clientY, isTouch = false) {
    const rect = this.canvasRect || this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    let bestNode = null;
    let bestDist = Infinity;
    const radiusScale = isTouch ? 1.32 : 1.08;

    for (let i = 0; i < this.flowerNodes.length; i++) {
      const node = this.flowerNodes[i];
      const r = node.hitRadius * radiusScale;
      if (this.raycaster.ray.distanceSqToPoint(node.headPos) <= r * r) {
        const camDist = this.camera.position.distanceTo(node.headPos);
        if (camDist < bestDist) {
          bestDist = camDist;
          bestNode = node;
        }
      }
    }
    return bestNode;
  }

  _bloomNode(node, isUserTap = true) {
    if (!node.bloomed) {
      node.bloomed = true;
      node.bloomTarget = 1.0;
      node.swayBoost = 0.85;
      this.bloomedCount++;

      // Explosive golden ember & firefly burst + expanding golden snow wave
      this._spawnBloomBurst(node.headPos, 42);
      this.waveOrigin.copy(node.headPos);
      this.waveAge = 0.0;

      const progress = this.bloomedCount / Math.max(1, this.flowerNodes.length);
      this.cabinGlow.target = progress;
      this.auroraIntensity.target = 0.45 + progress * 0.9;
      this.onFlowerProgress(this.bloomedCount, this.flowerNodes.length, this.bloomedCount - 1);

      if (this.bloomedCount >= this.flowerNodes.length) {
        this._triggerCelebrationFinale();
      }
    } else if (isUserTap) {
      node.swayBoost = 1.0;
      this._spawnBloomBurst(node.headPos, 16);
    }
  }

  _triggerCelebrationFinale() {
    if (this.finaleTriggered) return;
    this.finaleTriggered = true;

    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }

    let delay = 0;
    for (const node of this.flowerNodes) {
      if (!node.bloomed) {
        const t = setTimeout(() => {
          if (!this.disposed) this._bloomNode(node, false);
        }, delay);
        this.cascadeTimers.push(t);
        delay += 220;
      }
    }

    this.fireworksMix.target = 1.0;
    this.cabinGlow.target = 1.0;
    this.auroraIntensity.target = 1.45;
    if (this.reducedMotion) {
      this.fireworksMix.value = 1.0;
    }

    // Launch initial overlapping celebratory salvos immediately
    this._launchFireworkBurst();
    const salvo2 = setTimeout(() => !this.disposed && this._launchFireworkBurst(), 240);
    const salvo3 = setTimeout(() => !this.disposed && this._launchFireworkBurst(), 520);
    this.cascadeTimers.push(salvo2, salvo3);
    this.nextSalvoTime = this.animTime + 0.95;

    // Dramatic GSAP camera swoop across blooming flower garden toward cabin, peaks & fireworks
    if (!this.reducedMotion) {
      this._cancelSwoop();
      const isMobile = (this.container.clientWidth || window.innerWidth) < 768;
      this.swoopTimeline = gsap.timeline();
      this.swoopTimeline
        .to(
          this.camera.position,
          {
            x: isMobile ? -0.45 : -0.65,
            y: isMobile ? 0.35 : 0.28,
            z: isMobile ? 6.6 : 5.75,
            duration: 2.3,
            ease: 'power2.inOut',
          },
          0
        )
        .to(
          this.controls.target,
          {
            x: -0.35,
            y: 0.48,
            z: -5.4,
            duration: 3.4,
            ease: 'power2.inOut',
          },
          0
        )
        .to(
          this.camera.position,
          {
            x: isMobile ? 0.35 : 0.48,
            y: isMobile ? 0.16 : 0.10,
            z: isMobile ? 6.25 : 5.45,
            duration: 2.6,
            ease: 'power2.out',
          },
          2.2
        );
    }

    this.onFinaleComplete();
  }

  _handleReducedMotionChange(e) {
    this.reducedMotion = Boolean(e.matches);
    const val = this.reducedMotion ? 1.0 : 0.0;
    this.skyMaterial.uniforms.uReducedMotion.value = val;
    this.particlesMaterial.uniforms.uReducedMotion.value = val;
    this.terrainMaterial.uniforms.uReducedMotion.value = val;
    this.fairyLightMaterial.uniforms.uReducedMotion.value = val;
    this.smokeMaterial.uniforms.uReducedMotion.value = val;
    for (const n of this.flowerNodes) {
      n.petalMat.uniforms.uReducedMotion.value = val;
      n.stamenMat.uniforms.uReducedMotion.value = val;
    }
    if (this.portraitMaterial) this.portraitMaterial.uniforms.uReducedMotion.value = val;
    if (this.swirlMaterial) this.swirlMaterial.uniforms.uReducedMotion.value = val;
  }

  _handleResize() {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = this._getCappedDpr();
    const isMobile = width < 768;

    this.camera.aspect = width / height;
    this.camera.fov = isMobile ? 48 : 42;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this._updateCanvasRect();

    this.particlesMaterial.uniforms.uPixelRatio.value = dpr;
    this.fairyLightMaterial.uniforms.uPixelRatio.value = dpr;
    this.smokeMaterial.uniforms.uPixelRatio.value = dpr;
    this.burstMaterial.uniforms.uPixelRatio.value = dpr;
    this.wandMaterial.uniforms.uPixelRatio.value = dpr;
    this.fireworksMaterial.uniforms.uPixelRatio.value = dpr;
    for (const n of this.flowerNodes) {
      n.stamenMat.uniforms.uPixelRatio.value = dpr;
    }
    if (this.swirlMaterial) this.swirlMaterial.uniforms.uPixelRatio.value = dpr;
    if (this.portraitMaterial) {
      this.portraitMaterial.uniforms.uTileRepeat.value.set(isMobile ? 5.5 : 7.0, isMobile ? 7.2 : 9.0);
    }
  }

  _handleWheel(e) {
    e.preventDefault();
    e.stopPropagation();
    const modeScale = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? 120 : 1;
    const normalized = clamp(e.deltaY * modeScale, -240, 240);
    this.wheelZoomVelocity = clamp(this.wheelZoomVelocity + normalized * 0.0022, -2.4, 2.4);
  }

  startScene1Portrait() {
    this.sceneStage = 1;
    this.assembleState.active = true;
    this.assembleState.fired = false;
    this.portraitOpacity.target = 1.0;
    this.portraitDim.target = 0.0;

    if (this.reducedMotion) {
      this.assembleState.value = 1.0;
      this.assembleState.fired = true;
      this.onPortraitReady();
    }
  }

  enterScene2Apology() {
    this.sceneStage = 2;
    this.portraitDim.target = 1.0;
  }

  enterScene3Wonderland() {
    this.sceneStage = 3;
    this.portraitOpacity.target = 0.0;
    this.winterMix.target = 1.0;
    this.winterGroup.visible = true;

    this.renderer.setClearColor(FOG_COLOR, 1);
    this.scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);

    const isMobile = (this.container.clientWidth || window.innerWidth) < 768;
    this.camera.position.set(isMobile ? 0.05 : 0.08, isMobile ? 0.02 : -0.1, isMobile ? 6.15 : 5.25);
    this.controls.target.set(0.15, -0.42, -2.8);
    this.controls.minDistance = 2.1;
    this.controls.maxDistance = 10.8;
    this.controls.minPolarAngle = 0.32;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.minAzimuthAngle = -Math.PI * 0.32;
    this.controls.maxAzimuthAngle = Math.PI * 0.32;
    this.controls.update();

    this.onFlowerProgress(0, this.flowerNodes.length, -1);

    if (this.reducedMotion) {
      this.portraitOpacity.value = 0.0;
      if (this.portraitMesh) this.portraitMesh.visible = false;
      if (this.swirlMesh) this.swirlMesh.visible = false;
      this.winterMix.value = 1.0;
    }

    // Gentle fallback trigger after 35s if she doesn't find every last bud
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = setTimeout(() => {
      this.fallbackTimer = null;
      if (!this.disposed && !this.finaleTriggered) {
        this._triggerCelebrationFinale();
      }
    }, 35000);
  }

  _applyWheelZoomInertia(delta) {
    if (Math.abs(this.wheelZoomVelocity) < 1e-4) {
      this.wheelZoomVelocity = 0;
      return;
    }
    const decay = Math.exp(-12 * delta);
    const step = this.wheelZoomVelocity * (1 - decay);
    this.wheelZoomVelocity *= decay;

    this._tmpVec.subVectors(this.camera.position, this.controls.target);
    const currentDist = this._tmpVec.length();
    if (currentDist < 1e-4) return;

    const nextDist = clamp(
      currentDist * Math.exp(step * 0.42),
      this.controls.minDistance,
      this.controls.maxDistance
    );
    this._tmpVec.multiplyScalar(nextDist / currentDist);
    this.camera.position.copy(this.controls.target).add(this._tmpVec);
  }

  _animate(now) {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this._animate);

    const rawDelta = (now - this.lastFrameTime) * 0.001;
    this.lastFrameTime = now;
    const delta = clamp(rawDelta, 0.0001, 0.05);
    this.animTime += delta;

    if (this.portraitMesh && this.assembleState.active && this.assembleState.value < 1.0) {
      const rate = this.reducedMotion ? 5.0 : 1 / 2.6;
      this.assembleState.value = Math.min(1.0, this.assembleState.value + delta * rate);
      if (this.assembleState.value >= 1.0 && !this.assembleState.fired) {
        this.assembleState.fired = true;
        this.admireTimer = setTimeout(() => {
          this.admireTimer = null;
          if (!this.disposed && this.sceneStage === 1) {
            this.onPortraitReady();
          }
        }, this.reducedMotion ? 0 : 950);
      }
    }

    const fastEase = 1 - Math.exp(-(this.reducedMotion ? 18 : 3.8) * delta);
    const bloomEase = 1 - Math.exp(-(this.reducedMotion ? 18 : 2.15) * delta);

    this.portraitOpacity.value = THREE.MathUtils.lerp(
      this.portraitOpacity.value,
      this.portraitOpacity.target,
      fastEase
    );
    this.portraitDim.value = THREE.MathUtils.lerp(
      this.portraitDim.value,
      this.portraitDim.target,
      fastEase
    );
    this.winterMix.value = THREE.MathUtils.lerp(
      this.winterMix.value,
      this.winterMix.target,
      fastEase * 0.78
    );
    this.fireworksMix.value = THREE.MathUtils.lerp(
      this.fireworksMix.value,
      this.fireworksMix.target,
      fastEase * 0.65
    );
    this.cabinGlow.value = THREE.MathUtils.lerp(
      this.cabinGlow.value,
      this.cabinGlow.target,
      fastEase * 0.6
    );
    this.auroraIntensity.value = THREE.MathUtils.lerp(
      this.auroraIntensity.value,
      this.auroraIntensity.target,
      fastEase * 0.5
    );

    if (this.sceneStage === 3 && this.portraitOpacity.value < 0.015) {
      if (this.portraitMesh) this.portraitMesh.visible = false;
      if (this.swirlMesh) this.swirlMesh.visible = false;
    }

    this.skyMaterial.uniforms.uTime.value = this.animTime;
    this.skyMaterial.uniforms.uWinterMix.value = this.winterMix.value;
    this.skyMaterial.uniforms.uAuroraIntensity.value = this.auroraIntensity.value;

    this.particlesMaterial.uniforms.uTime.value = this.animTime;
    this.particlesMaterial.uniforms.uWinterMix.value = this.winterMix.value;
    this.particlesMaterial.uniforms.uFireworksMix.value = this.fireworksMix.value;

    if (this.winterGroup.visible) {
      this.cabinPointLight.intensity = 1.9 + this.cabinGlow.value * 2.2;
      this.cabinSpotLight.intensity = 2.0 + this.cabinGlow.value * 2.0;
      this.trailLanternLight.intensity = 0.9 + this.cabinGlow.value * 1.1;
      this.hemiLight.intensity = 0.92 + this.cabinGlow.value * 0.3;

      this.wandLight.intensity *= Math.exp(-3.5 * delta);

      // Advance golden snow wave
      this.waveAge += delta;

      // Continuous celebratory fireworks salvos + real-time colored flash lighting
      if (this.finaleTriggered && this.animTime >= this.nextSalvoTime) {
        this._launchFireworkBurst();
        this.nextSalvoTime = this.animTime + 0.65 + Math.random() * 0.55;
      }
      this.fwLightPower *= Math.exp(-2.6 * delta);
      this.fireworkFlashLight.intensity = this.fwLightPower * 6.5;

      this.terrainMaterial.uniforms.uTime.value = this.animTime;
      this.terrainMaterial.uniforms.uCabinGlow.value = this.cabinGlow.value;
      this.terrainMaterial.uniforms.uWaveAge.value = this.waveAge;
      this.terrainMaterial.uniforms.uFireworkPower.value = this.fwLightPower;

      this.mountainsMaterial.uniforms.uFireworkPower.value = this.fwLightPower;

      this.fairyLightMaterial.uniforms.uTime.value = this.animTime;
      this.fairyLightMaterial.uniforms.uBrightness.value = 0.32 + 0.68 * this.cabinGlow.value;
      this.smokeMaterial.uniforms.uTime.value = this.animTime;
      this.burstMaterial.uniforms.uTime.value = this.animTime;
      this.wandMaterial.uniforms.uTime.value = this.animTime;
      this.fireworksMaterial.uniforms.uTime.value = this.animTime;

      const swayDecay = Math.exp(-3.2 * delta);
      for (let i = 0; i < this.flowerNodes.length; i++) {
        const node = this.flowerNodes[i];
        node.bloomValue = THREE.MathUtils.lerp(node.bloomValue, node.bloomTarget, bloomEase);
        node.swayBoost *= swayDecay;

        node.petalMat.uniforms.uTime.value = this.animTime;
        node.petalMat.uniforms.uBloom.value = node.bloomValue;
        node.petalMat.uniforms.uSwayBoost.value = node.swayBoost;

        node.stamenMat.uniforms.uTime.value = this.animTime;
        node.stamenMat.uniforms.uBloom.value = node.bloomValue;
      }

      // Pulse pine Memory Ornaments & Cabin Porch Beacon Halo
      for (let i = 0; i < this.ornamentNodes.length; i++) {
        const orn = this.ornamentNodes[i];
        const pulse = this.reducedMotion
          ? 1.0
          : 0.78 + 0.24 * Math.sin(this.animTime * 2.5 + orn.phase);
        orn.haloMat.opacity = (orn.opened ? 0.24 : 0.42) * pulse;
        orn.halo.scale.setScalar(orn.opened ? 0.92 : 0.95 + 0.14 * pulse);
      }

      const beaconPulse = this.reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(this.animTime * 2.4);
      this.cabinBeaconRingMat.opacity = 0.24 + 0.28 * beaconPulse;
      this.cabinBeaconRing.scale.setScalar(0.9 + 0.22 * beaconPulse);
      this.cabinBeaconRing.lookAt(this.camera.position);
      this.cabinBeaconCoreMat.opacity = 0.45 + 0.38 * beaconPulse;

      // Animate rising & star-drifting 3D sky wish lanterns
      for (let i = 0; i < this.skyLanterns.length; i++) {
        const sl = this.skyLanterns[i];
        if (!sl.active) continue;
        sl.age += delta;
        const motionScale = this.reducedMotion ? 0.0 : 1.0;
        const targetY = sl.targetAlt + Math.sin(this.animTime * 0.55 + sl.phase) * 0.28 * motionScale;
        const riseRate = this.reducedMotion ? 1.0 : 1.0 - Math.exp(-0.24 * delta);
        sl.group.position.y = THREE.MathUtils.lerp(sl.group.position.y, targetY, riseRate);
        sl.group.position.z = THREE.MathUtils.lerp(sl.group.position.z, sl.targetZ, riseRate * 0.85);
        sl.group.position.x =
          sl.baseX + Math.sin(this.animTime * 0.42 + sl.phase) * 0.65 * motionScale;
        sl.group.rotation.z = Math.sin(this.animTime * 0.9 + sl.phase) * 0.08 * motionScale;
      }

      const lanternFlicker = this.reducedMotion ? 1.0 : 0.85 + 0.15 * Math.sin(this.animTime * 7.2);
      this.restingLanternGlowMat.opacity = 0.28 * lanternFlicker;
    }

    if (this.portraitMaterial) {
      this.portraitMaterial.uniforms.uTime.value = this.animTime;
      this.portraitMaterial.uniforms.uAssemble.value = this.assembleState.value;
      this.portraitMaterial.uniforms.uPortraitOpacity.value = this.portraitOpacity.value;
      this.portraitMaterial.uniforms.uPortraitDim.value = this.portraitDim.value;
    }
    if (this.swirlMaterial) {
      this.swirlMaterial.uniforms.uTime.value = this.animTime;
      this.swirlMaterial.uniforms.uAssemble.value = this.assembleState.value;
      this.swirlMaterial.uniforms.uOpacity.value = this.portraitOpacity.value;
    }

    this._applyWheelZoomInertia(delta);
    this.controls.dampingFactor = 1 - Math.pow(1 - this.baseDamping, delta * 60);
    this.controls.update(delta);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this._cancelSwoop();
    if (this.admireTimer) clearTimeout(this.admireTimer);
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    for (const t of this.cascadeTimers) clearTimeout(t);
    this.cascadeTimers = [];

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this._onResize);
    dom.removeEventListener('wheel', this._onWheel, { capture: true });
    dom.removeEventListener('pointerdown', this._onPointerDown);
    dom.removeEventListener('pointermove', this._onPointerMove);
    dom.removeEventListener('pointerup', this._onPointerUp);
    dom.removeEventListener('pointercancel', this._onPointerCancel);
    dom.removeEventListener('pointerleave', this._onPointerLeave);
    this.controls.removeEventListener('start', this._onControlsStart);
    if (this.reducedMotionQuery.removeEventListener) {
      this.reducedMotionQuery.removeEventListener('change', this._onReducedMotionChange);
    }

    this.controls.dispose();

    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.particlesMesh.geometry.dispose();
    this.particlesMaterial.dispose();

    this.mountainsMesh.geometry.dispose();
    this.mountainsMaterial.dispose();
    this.terrainMesh.geometry.dispose();
    this.terrainMaterial.dispose();
    this.stemsLeavesMesh.geometry.dispose();
    this.stemsLeavesMaterial.dispose();

    for (const node of this.flowerNodes) {
      node.petalMesh.geometry.dispose();
      node.petalMat.dispose();
      node.stamenMesh.geometry.dispose();
      node.stamenMat.dispose();
    }

    this.burstMesh.geometry.dispose();
    this.burstMaterial.dispose();
    this.wandMesh.geometry.dispose();
    this.wandMaterial.dispose();
    this.fireworksMesh.geometry.dispose();
    this.fireworksMaterial.dispose();

    this.ornamentSphereGeo?.dispose();
    this.ornamentCapGeo?.dispose();
    this.ornamentHaloGeo?.dispose();
    this.ornamentCapMat?.dispose();
    for (const orn of this.ornamentNodes) {
      orn.baubleMat?.dispose();
      orn.haloMat?.dispose();
    }
    this.cabinBeaconRingGeo?.dispose();
    this.cabinBeaconRingMat?.dispose();
    this.cabinBeaconCoreGeo?.dispose();
    this.cabinBeaconCoreMat?.dispose();
    this.lanternShadeGeo?.dispose();
    this.lanternFlameGeo?.dispose();
    this.lanternGlowGeo?.dispose();
    this.lanternPadGeo?.dispose();
    this.lanternPadMat?.dispose();
    this.restingLanternShadeMat?.dispose();
    this.restingLanternFlameMat?.dispose();
    this.restingLanternGlowMat?.dispose();
    this.skyLanternShadeMat?.dispose();
    this.skyLanternFlameMat?.dispose();
    this.skyLanternGlowMat?.dispose();
    this.fairyLightMaterial?.dispose();
    this.smokeMaterial?.dispose();
    this.ambientLight?.dispose?.();
    this.hemiLight?.dispose?.();
    this.moonLight?.dispose?.();
    this.cabinPointLight?.dispose?.();
    this.cabinSpotLight?.dispose?.();
    this.trailLanternLight?.dispose?.();
    this.wandLight?.dispose?.();
    this.fireworkFlashLight?.dispose?.();

    if (this.cabinData?.disposables) {
      for (const d of this.cabinData.disposables) d.dispose();
    }

    if (this.portraitMesh) {
      this.portraitMesh.geometry.dispose();
      this.portraitMaterial.dispose();
    }
    if (this.swirlMesh) {
      this.swirlMesh.geometry.dispose();
      this.swirlMaterial.dispose();
    }
    if (this.portraitTexture) this.portraitTexture.dispose();
    if (this.textTileTexture) this.textTileTexture.dispose();

    if (this.ownsRenderer && this.renderer) {
      this.renderer.dispose();
      if (dom.parentNode === this.container) {
        this.container.removeChild(dom);
      }
    }
  }
}
