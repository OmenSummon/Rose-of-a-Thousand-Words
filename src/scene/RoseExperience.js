import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import { createTextAtlas } from './textAtlas.js';
import { createRoseGeometry } from './roseGeometry.js';
import { LANGUAGE_COUNT, SRIJITA_HEART_INDEX } from '../data/languages.js';
import roseVert from '../shaders/roseText.vert.glsl?raw';
import roseFrag from '../shaders/roseText.frag.glsl?raw';
import haloVert from '../shaders/ambientHalo.vert.glsl?raw';
import haloFrag from '../shaders/ambientHalo.frag.glsl?raw';
import sparklesVert from '../shaders/sparkles.vert.glsl?raw';
import sparklesFrag from '../shaders/sparkles.frag.glsl?raw';

// Unhook GSAP's internal ticker so ALL animation runs inside one unified requestAnimationFrame loop
gsap.ticker.remove(gsap.updateRoot);

function easeInOutCubic(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export class RoseExperience {
  constructor(
    container,
    {
      onStageChange,
      onLanguageHover,
      onFocusStart,
      onFocusArrive,
      onFocusExit,
      onTick,
      onReady,
    } = {}
  ) {
    this.container = container;
    this.onStageChange = onStageChange || (() => {});
    this.onLanguageHover = onLanguageHover || (() => {});
    this.onFocusStart = onFocusStart || (() => {});
    this.onFocusArrive = onFocusArrive || (() => {});
    this.onFocusExit = onFocusExit || (() => {});
    this.onTick = onTick || (() => {});
    this.onReady = onReady || (() => {});

    this.activeLanguageIndices = Array.from({ length: LANGUAGE_COUNT }, (_, i) => i);
    this.userInteractedCamera = false;
    this.currentStage = 0;
    this.disposed = false;
    this.paused = false;
    this.bloomTimeline = null;
    this.cameraTween = null;
    this.pulseTween = null;
    this.lastHoverCheck = 0;

    // Focus / close-up state
    this.isFocused = false;
    this.focusedInstanceIdx = -1;
    this.savedOverviewState = null;
    this.cameraTransition = null;
    this.wheelZoomVelocity = 0;
    this.baseDamping = 0.068;
    this.targetFocusMix = 0;

    // On-demand rendering & adaptive resolution state
    this.rafId = null;
    this.needsRender = true;
    this.idleWakeTimer = null;
    this.baseDpr = this._getCappedDpr();
    this.adaptiveScale = 1.0;
    this.lastAdaptiveAdjust = 0;
    this.perfAccumMs = 0;
    this.perfFrames = 0;
    this.lastFrameTimeMs = 16.67;
    this.lastFps = 60;

    // Reduced motion support
    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = Boolean(this.reducedMotionQuery.matches);

    // Gesture tracking for clean drag / pinch / tap disambiguation
    this.activePointers = new Map();
    this.gestureMoved = false;
    this.gestureMultiTouch = false;

    // Reusable math scratch objects (zero per-frame allocations)
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.invMatrix = new THREE.Matrix4();
    this.localRay = new THREE.Ray();
    this._tmpVecA = new THREE.Vector3();
    this._tmpVecB = new THREE.Vector3();
    this._tmpVecC = new THREE.Vector3();
    this._tmpVecD = new THREE.Vector3();
    this._tmpQuat = new THREE.Quaternion();
    this._slerpAxis = new THREE.Vector3();
    this._bloomCenterLocal = new THREE.Vector3(-0.08, 1.72, 0.10);

    this.animTime = 0;
    this.gsapTime = gsap.globalTimeline.time();
    this.lastFrameTime = performance.now();
    this.canvasRect = null;

    this._initRenderer();
    this._initScene();
    this._initLightingGlow();
    this._initRose();
    this._initSparkles();
    this._updateCanvasRect();
    this._bindEvents();

    this._animate = this._animate.bind(this);
    this._publishPerfStats();

    this.onReady({ totalInstances: this.totalInstances });
    this.playBloom(true);
    this.requestRender();
  }

  _getCappedDpr() {
    const raw = window.devicePixelRatio || 1;
    const isMobile = window.innerWidth < 768;
    return Math.min(raw, isMobile ? 1.5 : 1.75);
  }

  _getTargetInstanceCount() {
    const isSmallScreen = window.innerWidth < 768;
    const cores = navigator.hardwareConcurrency || 4;
    const memory = navigator.deviceMemory || 4;
    if (isSmallScreen) {
      return cores <= 4 || memory <= 4 ? 11500 : 14500;
    }
    return 22000;
  }

  _initRenderer() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.baseDpr = this._getCappedDpr();
    this.renderer.setPixelRatio(this.baseDpr);
    this.renderer.setSize(width, height);
    this.renderer.setClearColor(0x050508, 1);
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();

    const isMobile = width < 768;
    this.camera = new THREE.PerspectiveCamera(isMobile ? 46 : 40, width / height, 0.1, 60);
    this.camera.position.set(0, 1.4, isMobile ? 9.8 : 8.4);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, 0.55, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = this.baseDamping;
    this.controls.rotateSpeed = isMobile ? 0.85 : 0.78;
    this.controls.zoomSpeed = 0.82;
    this.controls.enablePan = false;
    this.controls.minDistance = 0.85;
    this.controls.maxDistance = 15.5;
    this.controls.maxPolarAngle = Math.PI * 0.85;
    this.controls.minPolarAngle = Math.PI * 0.08;
    this.controls.update();

    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    this.controls.addEventListener('start', () => {
      this.userInteractedCamera = true;
      if (this.cameraTween) {
        this.cameraTween.kill();
        this.cameraTween = null;
      }
      if (this.cameraTransition) {
        const wasReturning = this.cameraTransition.isReturning;
        this.cameraTransition = null;
        if (wasReturning) {
          this.targetFocusMix = 0;
        }
      }
      this.requestRender();
    });
  }

  _initLightingGlow() {
    const haloGeo = new THREE.PlaneGeometry(8.5, 8.5);
    this.haloMaterial = new THREE.ShaderMaterial({
      vertexShader: haloVert,
      fragmentShader: haloFrag,
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.haloMesh = new THREE.Mesh(haloGeo, this.haloMaterial);
    this.haloMesh.position.set(-0.08, 1.55, -1.2);
    this.scene.add(this.haloMesh);
  }

  _initRose() {
    const maxTexSize = this.renderer.capabilities.maxTextureSize || 4096;
    const maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy
      ? this.renderer.capabilities.getMaxAnisotropy()
      : 4;
    const atlas = createTextAtlas(maxTexSize, maxAnisotropy);
    this.atlasTexture = atlas.texture;

    const count = this._getTargetInstanceCount();
    const roseData = createRoseGeometry(count);

    this.totalInstances = roseData.totalInstances;
    this.heartMask = roseData.heartMask;
    this.targetPosArray = roseData.targetPosArray;
    this.targetNormalArray = roseData.targetNormalArray;
    this.metaArray = roseData.metaArray;
    this.langAttr = roseData.langAttr;
    this.proxyGroups = roseData.proxyGroups;

    this.roseMaterial = new THREE.ShaderMaterial({
      vertexShader: roseVert,
      fragmentShader: roseFrag,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uFilterPulse: { value: 0 },
        uHighlightLang: { value: 0 },
        uIsMobile: { value: window.innerWidth < 768 ? 1.0 : 0.0 },
        uAtlas: { value: atlas.texture },
        uAtlasCols: { value: atlas.cols },
        uAtlasRows: { value: atlas.rows },
        uFocusMix: { value: 0 },
        uFocusPos: { value: new THREE.Vector3(0, 1.5, 0) },
        uFocusInstance: { value: -1 },
        uReducedMotion: { value: this.reducedMotion ? 1.0 : 0.0 },
      },
      transparent: true,
      depthTest: true,
      depthWrite: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    this.roseMesh = new THREE.Mesh(roseData.geometry, this.roseMaterial);
    this.roseMesh.frustumCulled = false;
    this.scene.add(this.roseMesh);
  }

  _initSparkles() {
    const sparkleCount = window.innerWidth < 768 ? 90 : 140;
    const positions = new Float32Array(sparkleCount * 3);
    const scales = new Float32Array(sparkleCount);
    const phases = new Float32Array(sparkleCount);

    let s = 0;
    const step = Math.max(1, Math.floor(this.totalInstances / (sparkleCount * 3)));
    for (let i = 0; i < this.totalInstances && s < sparkleCount; i += step) {
      const partId = this.metaArray[i * 4];
      const edge = this.metaArray[i * 4 + 2];
      if (partId === 0 && edge > 0.62) {
        positions[s * 3] = this.targetPosArray[i * 3];
        positions[s * 3 + 1] = this.targetPosArray[i * 3 + 1];
        positions[s * 3 + 2] = this.targetPosArray[i * 3 + 2];
        scales[s] = 0.52 + (s % 5) * 0.2;
        phases[s] = (s / sparkleCount + (i % 13) * 0.07) % 1.0;
        s++;
      }
    }

    const sparkleGeo = new THREE.BufferGeometry();
    sparkleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    sparkleGeo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    sparkleGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.sparkleMaterial = new THREE.ShaderMaterial({
      vertexShader: sparklesVert,
      fragmentShader: sparklesFrag,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uPixelRatio: { value: this.baseDpr },
        uFocusMix: { value: 0 },
        uReducedMotion: { value: this.reducedMotion ? 1.0 : 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.sparklesMesh = new THREE.Points(sparkleGeo, this.sparkleMaterial);
    this.sparklesMesh.frustumCulled = false;
    this.scene.add(this.sparklesMesh);
  }

  _updateCanvasRect() {
    this.canvasRect = this.renderer.domElement.getBoundingClientRect();
  }

  /**
   * Requests an immediate animation frame if the loop is currently sleeping idle.
   */
  requestRender() {
    if (this.paused || this.disposed) return;
    this.needsRender = true;
    if (this.idleWakeTimer) {
      clearTimeout(this.idleWakeTimer);
      this.idleWakeTimer = null;
    }
    if (this.rafId === null) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame(this._animate);
    }
  }

  /**
   * Pauses the RoseExperience rAF loop and input listeners when switching to another chapter.
   */
  pause() {
    if (this.paused || this.disposed) return;
    this.paused = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.idleWakeTimer) {
      clearTimeout(this.idleWakeTimer);
      this.idleWakeTimer = null;
    }
    this.activePointers.clear();
    this.controls.enabled = false;
    if (this.bloomTimeline) this.bloomTimeline.pause();
    if (this.cameraTween) this.cameraTween.pause();
    if (this.pulseTween) this.pulseTween.pause();
  }

  /**
   * Resumes the RoseExperience rAF loop, controls, and renderer state when returning from another chapter.
   */
  resume() {
    if (!this.paused || this.disposed) return;
    this.paused = false;
    this.controls.enabled = true;
    this.renderer.setClearColor(0x050508, 1);
    this._handleResize();
    if (this.bloomTimeline) this.bloomTimeline.resume();
    if (this.cameraTween) this.cameraTween.resume();
    if (this.pulseTween) this.pulseTween.resume();
    this.requestRender();
  }

  /**
   * Exposes the shared WebGLRenderer and prebuilt SDF text atlas so chapters
   * never allocate a second WebGL context or duplicate GPU texture memory on mobile.
   */
  getSharedContext() {
    return {
      renderer: this.renderer,
      atlasTexture: this.atlasTexture,
      atlasCols: this.roseMaterial.uniforms.uAtlasCols.value,
      atlasRows: this.roseMaterial.uniforms.uAtlasRows.value,
    };
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    this._onResize = this._handleResize.bind(this);
    this._onPointerDown = this._handlePointerDown.bind(this);
    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerUp = this._handlePointerUp.bind(this);
    this._onPointerCancel = this._handlePointerCancel.bind(this);
    this._onWheel = this._handleWheel.bind(this);
    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onReducedMotionChange = this._handleReducedMotionChange.bind(this);

    window.addEventListener('resize', this._onResize);
    window.addEventListener('keydown', this._onKeyDown);
    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointermove', this._onPointerMove, { passive: true });
    dom.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('pointercancel', this._onPointerCancel);
    dom.addEventListener('wheel', this._onWheel, { passive: false, capture: true });

    if (this.reducedMotionQuery.addEventListener) {
      this.reducedMotionQuery.addEventListener('change', this._onReducedMotionChange);
    }
  }

  _handleReducedMotionChange(e) {
    this.reducedMotion = Boolean(e.matches);
    const val = this.reducedMotion ? 1.0 : 0.0;
    this.roseMaterial.uniforms.uReducedMotion.value = val;
    this.sparkleMaterial.uniforms.uReducedMotion.value = val;
    if (this.reducedMotion && this.bloomTimeline && this.roseMaterial.uniforms.uProgress.value < 1.0) {
      this._finishBloomImmediately();
    }
    this.requestRender();
  }

  _handleResize() {
    if (this.disposed || this.paused) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.baseDpr = this._getCappedDpr();
    const effectiveDpr = Math.max(1.0, this.baseDpr * this.adaptiveScale);
    const isMobile = width < 768;

    this.camera.aspect = width / height;
    this.camera.fov = isMobile ? 46 : 40;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(effectiveDpr);
    this.renderer.setSize(width, height);
    this._updateCanvasRect();

    this.controls.rotateSpeed = isMobile ? 0.85 : 0.78;
    this.roseMaterial.uniforms.uIsMobile.value = isMobile ? 1.0 : 0.0;
    this.sparkleMaterial.uniforms.uPixelRatio.value = effectiveDpr;
    this.requestRender();
  }

  _handleWheel(e) {
    if (this.paused) return;
    e.preventDefault();
    e.stopPropagation();

    const modeScale = e.deltaMode === 1 ? 20 : e.deltaMode === 2 ? 120 : 1;
    const normalized = clamp(e.deltaY * modeScale, -240, 240);
    this.wheelZoomVelocity = clamp(this.wheelZoomVelocity + normalized * 0.0022, -2.6, 2.6);

    this.userInteractedCamera = true;
    if (this.cameraTween) {
      this.cameraTween.kill();
      this.cameraTween = null;
    }
    if (this.cameraTransition) {
      const wasReturning = this.cameraTransition.isReturning;
      this.cameraTransition = null;
      if (wasReturning) {
        this.targetFocusMix = 0;
      }
    }
    this.requestRender();
  }

  _handleKeyDown(e) {
    if (this.paused) return;
    if (e.key === 'Escape' && this.isFocused) {
      this.resetView();
    }
  }

  _handlePointerDown(e) {
    if (this.paused) return;
    this._updateCanvasRect();
    this.activePointers.set(e.pointerId, {
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      pointerType: e.pointerType,
    });

    if (this.activePointers.size === 1) {
      this.gestureMoved = false;
      this.gestureMultiTouch = false;
    } else if (this.activePointers.size > 1) {
      this.gestureMultiTouch = true;
      this.gestureMoved = true;
    }
    this.requestRender();
  }

  _handlePointerMove(e) {
    if (this.paused) return;
    const entry = this.activePointers.get(e.pointerId);
    if (entry) {
      const dx = e.clientX - entry.startX;
      const dy = e.clientY - entry.startY;
      const threshold = entry.pointerType === 'touch' ? 10 : 6;
      if (dx * dx + dy * dy > threshold * threshold) {
        this.gestureMoved = true;
      }
      this.requestRender();
      return;
    }

    if (e.pointerType === 'touch' || this.isFocused || this.cameraTransition) return;

    const now = performance.now();
    if (now - this.lastHoverCheck < 85) return;
    this.lastHoverCheck = now;

    const picked = this._pickInstanceAtPointer(e.clientX, e.clientY, 2, false);
    if (picked) {
      this.setHighlightLanguage(picked.langIndex);
      this.onLanguageHover(picked.langIndex);
    }
  }

  _handlePointerUp(e) {
    if (this.paused) return;
    const entry = this.activePointers.get(e.pointerId);
    this.activePointers.delete(e.pointerId);

    if (!entry) return;
    const isPrimary = e.button === 0 || e.pointerType === 'touch' || e.pointerType === 'pen';
    const elapsed = performance.now() - entry.startTime;

    const isTap =
      isPrimary &&
      !this.gestureMultiTouch &&
      !this.gestureMoved &&
      this.activePointers.size === 0 &&
      elapsed < 500;

    if (!isTap) return;

    const isTouch = e.pointerType === 'touch';
    const picked = this._pickInstanceAtPointer(e.clientX, e.clientY, 1, isTouch);

    if (picked) {
      this.focusOn(picked.worldPos, picked.worldNormal, {
        instanceIdx: picked.instanceIdx,
        langIndex: picked.langIndex,
        localPos: picked.localPos,
        partId: picked.partId,
        layer: picked.layer,
      });
    } else if (this.isFocused) {
      this.resetView();
    }
  }

  _handlePointerCancel(e) {
    this.activePointers.delete(e.pointerId);
    this.gestureMoved = true;
  }

  /**
   * Proxy-sphere accelerated raycast: tests ~50 structural bounding spheres first,
   * then inspects only instances inside intersected groups.
   */
  _pickInstanceAtPointer(clientX, clientY, stride = 1, isTouch = false) {
    if (this.roseMaterial.uniforms.uProgress.value < 0.82) return null;

    const rect = this.canvasRect || this.renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.roseMesh.updateMatrixWorld();
    this.raycaster.setFromCamera(this.pointer, this.camera);
    this.invMatrix.copy(this.roseMesh.matrixWorld).invert();
    this.localRay.copy(this.raycaster.ray).applyMatrix4(this.invMatrix);

    const origin = this.localRay.origin;
    const dir = this.localRay.direction;

    let bestIdx = -1;
    let bestScore = Infinity;
    const maxDistSq = isTouch ? 0.056 : 0.036;

    for (let g = 0; g < this.proxyGroups.length; g++) {
      const group = this.proxyGroups[g];
      if (this.localRay.distanceSqToPoint(group.center) > group.radius * group.radius) {
        continue;
      }

      for (let i = group.startIdx; i < group.endIdx; i += stride) {
        const px = this.targetPosArray[i * 3];
        const py = this.targetPosArray[i * 3 + 1];
        const pz = this.targetPosArray[i * 3 + 2];

        const vx = px - origin.x;
        const vy = py - origin.y;
        const vz = pz - origin.z;
        const t = vx * dir.x + vy * dir.y + vz * dir.z;
        if (t <= 0.1) continue;

        const cx = vx - t * dir.x;
        const cy = vy - t * dir.y;
        const cz = vz - t * dir.z;
        const distSq = cx * cx + cy * cy + cz * cz;

        if (distSq < maxDistSq) {
          const score = t + distSq * 4.5;
          if (score < bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
      }
    }

    if (bestIdx === -1) return null;

    const localPos = new THREE.Vector3(
      this.targetPosArray[bestIdx * 3],
      this.targetPosArray[bestIdx * 3 + 1],
      this.targetPosArray[bestIdx * 3 + 2]
    );
    const localNormal = new THREE.Vector3(
      this.targetNormalArray[bestIdx * 3],
      this.targetNormalArray[bestIdx * 3 + 1],
      this.targetNormalArray[bestIdx * 3 + 2]
    ).normalize();

    const worldPos = localPos.clone().applyMatrix4(this.roseMesh.matrixWorld);
    const worldNormal = localNormal.clone().transformDirection(this.roseMesh.matrixWorld).normalize();

    return {
      instanceIdx: bestIdx,
      langIndex: Math.round(this.langAttr.array[bestIdx]),
      partId: this.metaArray[bestIdx * 4],
      layer: this.metaArray[bestIdx * 4 + 1],
      localPos,
      worldPos,
      worldNormal,
    };
  }

  /**
   * Computes an unobstructed close-up camera position along the surface normal
   * with safe clearance distance so petals never clip the near plane.
   */
  _computeSafeCloseUpCameraPos(worldTarget, worldNormal, { partId = 0, layer = 0.5 } = {}) {
    const isMobile = (this.container.clientWidth || window.innerWidth) < 768;

    const bloomCenterWorld = this._tmpVecA
      .copy(this._bloomCenterLocal)
      .applyMatrix4(this.roseMesh.matrixWorld);
    const outwardDir = this._tmpVecB.subVectors(worldTarget, bloomCenterWorld);
    if (outwardDir.lengthSq() < 1e-5) {
      outwardDir.set(0, 0.4, 1);
    }
    outwardDir.normalize();

    const viewDir = this._tmpVecC.copy(worldNormal).normalize();

    if (partId < 0.5 && layer < 0.48) {
      const cupWeight = 1 - THREE.MathUtils.smoothstep(layer, 0.12, 0.48);
      const liftDir = this._tmpVecD
        .set(outwardDir.x * 0.52, Math.max(0.64, viewDir.y + 0.54), outwardDir.z * 0.52)
        .normalize();
      viewDir.lerp(liftDir, cupWeight * 0.72).normalize();
    } else if (partId < 0.5) {
      viewDir.lerp(outwardDir, 0.25).normalize();
    }

    viewDir.y = Math.max(viewDir.y, -0.32);
    viewDir.normalize();

    let distance = partId < 0.5 ? (isMobile ? 1.32 : 1.14) : isMobile ? 1.42 : 1.24;

    this.roseMesh.updateMatrixWorld();
    this.invMatrix.copy(this.roseMesh.matrixWorld).invert();
    const targetLocal = worldTarget.clone().applyMatrix4(this.invMatrix);
    const dirLocal = viewDir.clone().transformDirection(this.invMatrix).normalize();

    for (let attempt = 0; attempt < 4; attempt++) {
      const camLocalX = targetLocal.x + dirLocal.x * distance;
      const camLocalY = targetLocal.y + dirLocal.y * distance;
      const camLocalZ = targetLocal.z + dirLocal.z * distance;

      let obstructed = false;
      const clearanceSq = 0.28 * 0.28;

      for (let i = 0; i < this.totalInstances; i += 10) {
        const px = this.targetPosArray[i * 3];
        const py = this.targetPosArray[i * 3 + 1];
        const pz = this.targetPosArray[i * 3 + 2];

        const dx = px - camLocalX;
        const dy = py - camLocalY;
        const dz = pz - camLocalZ;
        if (dx * dx + dy * dy + dz * dz < clearanceSq) {
          obstructed = true;
          break;
        }

        const tx = px - targetLocal.x;
        const ty = py - targetLocal.y;
        const tz = pz - targetLocal.z;
        const proj = tx * dirLocal.x + ty * dirLocal.y + tz * dirLocal.z;
        if (proj > 0.18 && proj < distance - 0.14) {
          const rx = tx - proj * dirLocal.x;
          const ry = ty - proj * dirLocal.y;
          const rz = tz - proj * dirLocal.z;
          if (rx * rx + ry * ry + rz * rz < 0.16 * 0.16) {
            obstructed = true;
            break;
          }
        }
      }

      if (!obstructed) break;
      dirLocal.y += 0.26;
      dirLocal.normalize();
      distance += 0.15;
    }

    const safeWorldDir = dirLocal.transformDirection(this.roseMesh.matrixWorld).normalize();
    return worldTarget.clone().addScaledVector(safeWorldDir, distance);
  }

  _startCameraTransition(endPos, endTarget, { duration, focusMix, isReturning = false, onArrive = null } = {}) {
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
    this.wheelZoomVelocity = 0;

    this.cameraTransition = {
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: endPos.clone(),
      endTarget: endTarget.clone(),
      startFocusMix: this.roseMaterial.uniforms.uFocusMix.value,
      endFocusMix: focusMix,
      elapsed: 0,
      duration: Math.max(0.05, duration),
      isReturning,
      arriveFired: false,
      onArrive,
    };
    this.requestRender();
  }

  /**
   * Smoothly animates the camera to a close-up of a rose spot along its surface normal.
   */
  focusOn(target, normal, options = {}) {
    if (!target || !normal) return;

    if (this.roseMaterial.uniforms.uProgress.value < 0.999) {
      this._finishBloomImmediately();
    }

    if (this.cameraTween) {
      this.cameraTween.kill();
      this.cameraTween = null;
    }

    if (!this.isFocused && !this.savedOverviewState) {
      this.savedOverviewState = {
        position: this.camera.position.clone(),
        target: this.controls.target.clone(),
      };
    }

    this.isFocused = true;
    this.userInteractedCamera = true;
    this.targetFocusMix = 1.0;

    const { instanceIdx = -1, langIndex = 0, localPos = null, partId = 0, layer = 0.5 } = options;

    this.focusedInstanceIdx = instanceIdx;
    this.roseMaterial.uniforms.uFocusInstance.value = instanceIdx;
    this.setHighlightLanguage(langIndex);

    if (localPos) {
      this.roseMaterial.uniforms.uFocusPos.value.copy(localPos);
    } else {
      this.roseMesh.updateMatrixWorld();
      this.invMatrix.copy(this.roseMesh.matrixWorld).invert();
      this.roseMaterial.uniforms.uFocusPos.value.copy(target).applyMatrix4(this.invMatrix);
    }

    const endPos = this._computeSafeCloseUpCameraPos(target, normal, { partId, layer });
    const duration = this.reducedMotion ? 0.18 : 0.98;

    this.onFocusStart(langIndex);

    this._startCameraTransition(endPos, target, {
      duration,
      focusMix: 1.0,
      isReturning: false,
      onArrive: () => this.onFocusArrive(langIndex),
    });
  }

  /**
   * Finds a well-placed visible instance of the requested language on the rose
   * and flies the camera into a close-up of it.
   */
  focusLanguage(langIndex) {
    if (this.roseMaterial.uniforms.uProgress.value < 0.999) {
      this._finishBloomImmediately();
    }

    this.roseMesh.updateMatrixWorld();
    const camDirWorld = this._tmpVecA
      .subVectors(this.camera.position, this.controls.target)
      .normalize();

    const arr = this.langAttr.array;
    let bestIdx = -1;
    let bestScore = -Infinity;

    for (let i = 0; i < this.totalInstances; i++) {
      if (Math.round(arr[i]) !== langIndex) continue;

      const partId = this.metaArray[i * 4];
      const layer = this.metaArray[i * 4 + 1];
      const edge = this.metaArray[i * 4 + 2];

      let score = partId === 0 ? 10 : 0;
      if (partId === 0) {
        score += THREE.MathUtils.smoothstep(layer, 0.22, 0.78) * 3.2;
        score += (1 - Math.abs(edge - 0.5)) * 1.2;
      }

      this._tmpVecB
        .set(
          this.targetNormalArray[i * 3],
          this.targetNormalArray[i * 3 + 1],
          this.targetNormalArray[i * 3 + 2]
        )
        .transformDirection(this.roseMesh.matrixWorld)
        .normalize();

      score += this._tmpVecB.dot(camDirWorld) * 2.8;

      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) return false;

    const localPos = new THREE.Vector3(
      this.targetPosArray[bestIdx * 3],
      this.targetPosArray[bestIdx * 3 + 1],
      this.targetPosArray[bestIdx * 3 + 2]
    );
    const localNormal = new THREE.Vector3(
      this.targetNormalArray[bestIdx * 3],
      this.targetNormalArray[bestIdx * 3 + 1],
      this.targetNormalArray[bestIdx * 3 + 2]
    ).normalize();

    const worldPos = localPos.clone().applyMatrix4(this.roseMesh.matrixWorld);
    const worldNormal = localNormal.clone().transformDirection(this.roseMesh.matrixWorld).normalize();

    this.focusOn(worldPos, worldNormal, {
      instanceIdx: bestIdx,
      langIndex,
      localPos,
      partId: this.metaArray[bestIdx * 4],
      layer: this.metaArray[bestIdx * 4 + 1],
    });
    return true;
  }

  /**
   * Smoothly animates back to the overview camera position and target saved before close-up.
   */
  resetView() {
    if (!this.isFocused && !this.cameraTransition) return;

    const isMobile = (this.container.clientWidth || window.innerWidth) < 768;
    const fallbackPos = new THREE.Vector3(
      isMobile ? 0.28 : 0.35,
      isMobile ? 2.55 : 2.38,
      isMobile ? 3.55 : 2.85
    );
    const fallbackTarget = new THREE.Vector3(-0.06, 1.62, 0.08);

    const endPos = this.savedOverviewState ? this.savedOverviewState.position : fallbackPos;
    const endTarget = this.savedOverviewState ? this.savedOverviewState.target : fallbackTarget;

    this.isFocused = false;
    this.focusedInstanceIdx = -1;
    this.roseMaterial.uniforms.uFocusInstance.value = -1;
    this.savedOverviewState = null;
    this.targetFocusMix = 0.0;

    this.onFocusExit();

    const duration = this.reducedMotion ? 0.18 : 0.90;
    this._startCameraTransition(endPos, endTarget, {
      duration,
      focusMix: 0.0,
      isReturning: true,
    });
  }

  _finishBloomImmediately() {
    if (this.bloomTimeline) {
      this.bloomTimeline.progress(1).kill();
      this.bloomTimeline = null;
    }
    this.roseMaterial.uniforms.uProgress.value = 1.0;
    this.haloMaterial.uniforms.uProgress.value = 1.0;
    this.sparkleMaterial.uniforms.uProgress.value = 1.0;
    if (this.currentStage !== 5) {
      this.currentStage = 5;
      this.onStageChange(5);
    }
    this.requestRender();
  }

  /**
   * Plays (or replays) the 5-stage rose bloom and camera choreography.
   */
  playBloom(isInitial = false) {
    if (this.bloomTimeline) this.bloomTimeline.kill();
    if (this.cameraTween) this.cameraTween.kill();

    this.cameraTransition = null;
    this.isFocused = false;
    this.focusedInstanceIdx = -1;
    this.roseMaterial.uniforms.uFocusInstance.value = -1;
    this.savedOverviewState = null;
    this.targetFocusMix = 0;
    this.roseMaterial.uniforms.uFocusMix.value = 0;
    this.sparkleMaterial.uniforms.uFocusMix.value = 0;
    this.onFocusExit();

    this.userInteractedCamera = false;
    this.currentStage = 0;
    this.roseMesh.rotation.y = 0;
    this.sparklesMesh.rotation.y = 0;

    const isMobile = (this.container.clientWidth || window.innerWidth) < 768;

    if (this.reducedMotion) {
      this.camera.position.set(isMobile ? 0.28 : 0.35, isMobile ? 2.55 : 2.38, isMobile ? 3.55 : 2.85);
      this.controls.target.set(-0.06, 1.62, 0.08);
      this.controls.update();
      this._finishBloomImmediately();
      return;
    }

    this.roseMaterial.uniforms.uProgress.value = 0;
    this.haloMaterial.uniforms.uProgress.value = 0;
    this.sparkleMaterial.uniforms.uProgress.value = 0;

    const overviewX = 0;
    const overviewY = 1.35;
    const overviewZ = isMobile ? 9.8 : 8.4;
    const overviewTargetY = 0.55;

    if (isInitial) {
      this.camera.position.set(overviewX, overviewY, overviewZ);
      this.controls.target.set(0, overviewTargetY, 0);
      this.controls.update();
    }

    const state = { progress: 0 };
    const tl = gsap.timeline({
      onUpdate: () => {
        const p = state.progress;
        this.roseMaterial.uniforms.uProgress.value = p;
        this.haloMaterial.uniforms.uProgress.value = p;
        this.sparkleMaterial.uniforms.uProgress.value = p;

        let stage = 1;
        if (p >= 0.92) stage = 5;
        else if (p >= 0.65) stage = 4;
        else if (p >= 0.38) stage = 3;
        else if (p >= 0.18) stage = 2;

        if (stage !== this.currentStage) {
          this.currentStage = stage;
          this.onStageChange(stage);
        }
      },
      onComplete: () => {
        this.bloomTimeline = null;
      },
    });

    tl.to(state, { progress: 0.18, duration: 2.2, ease: 'power1.inOut' })
      .to(state, { progress: 0.38, duration: 2.5, ease: 'sine.inOut' })
      .to(state, { progress: 0.65, duration: 3.0, ease: 'power2.inOut' })
      .to(state, { progress: 0.92, duration: 3.2, ease: 'power1.out' })
      .to(state, { progress: 1.0, duration: 1.8, ease: 'sine.out' });

    this.bloomTimeline = tl;

    const camState = {
      px: this.camera.position.x,
      py: this.camera.position.y,
      pz: this.camera.position.z,
      tx: this.controls.target.x,
      ty: this.controls.target.y,
      tz: this.controls.target.z,
    };

    const applyCamState = () => {
      if (this.userInteractedCamera) return;
      this.camera.position.set(camState.px, camState.py, camState.pz);
      this.controls.target.set(camState.tx, camState.ty, camState.tz);
    };

    const camTl = gsap.timeline({
      onComplete: () => {
        this.cameraTween = null;
      },
    });

    if (!isInitial) {
      camTl.to(camState, {
        px: overviewX,
        py: overviewY,
        pz: overviewZ,
        tx: 0,
        ty: overviewTargetY,
        tz: 0,
        duration: 1.05,
        ease: 'power2.inOut',
        onUpdate: applyCamState,
      });
    }

    camTl
      .to(camState, {
        px: isMobile ? 0.5 : 0.75,
        py: 1.75,
        pz: isMobile ? 7.6 : 6.4,
        ty: 0.75,
        duration: isInitial ? 7.5 : 6.45,
        ease: 'sine.inOut',
        onUpdate: applyCamState,
      })
      .to(camState, {
        px: isMobile ? 0.28 : 0.35,
        py: isMobile ? 2.55 : 2.38,
        pz: isMobile ? 3.55 : 2.85,
        tx: -0.06,
        ty: 1.62,
        tz: 0.08,
        duration: 4.8,
        ease: 'power2.inOut',
        onUpdate: applyCamState,
      });

    this.cameraTween = camTl;
    this.requestRender();
  }

  /**
   * Re-assigns aLangIndex across all instances using only the selected languages,
   * while preserving Srijita's innermost heart accent, and triggers a shimmer pulse wave.
   */
  setActiveLanguages(activeIndices) {
    if (!activeIndices || activeIndices.length === 0) return;
    this.activeLanguageIndices = [...activeIndices];

    const arr = this.langAttr.array;
    const len = activeIndices.length;

    let cycleCursor = 0;
    for (let i = 0; i < this.totalInstances; i++) {
      if (this.heartMask[i] === 1) {
        arr[i] = SRIJITA_HEART_INDEX;
      } else {
        arr[i] = activeIndices[cycleCursor % len];
        cycleCursor++;
      }
    }
    this.langAttr.needsUpdate = true;

    if (this.pulseTween) this.pulseTween.kill();
    const pulseState = { val: 0 };
    this.roseMaterial.uniforms.uFilterPulse.value = 0;
    this.pulseTween = gsap.to(pulseState, {
      val: 1,
      duration: this.reducedMotion ? 0.25 : 1.15,
      ease: 'power2.out',
      onUpdate: () => {
        this.roseMaterial.uniforms.uFilterPulse.value = pulseState.val;
      },
      onComplete: () => {
        this.roseMaterial.uniforms.uFilterPulse.value = 0;
        this.pulseTween = null;
      },
    });
    this.requestRender();
  }

  setHighlightLanguage(langIndex) {
    if (this.roseMaterial.uniforms.uHighlightLang.value === langIndex) return;
    this.roseMaterial.uniforms.uHighlightLang.value = langIndex;
    this.requestRender();
  }

  _updateCameraTransition(delta) {
    const tr = this.cameraTransition;
    if (!tr) return false;

    tr.elapsed += delta;
    const rawT = Math.min(1, tr.elapsed / tr.duration);
    const eased = easeInOutCubic(rawT);

    this._tmpVecA.lerpVectors(tr.startTarget, tr.endTarget, eased);

    const startOffset = this._tmpVecB.subVectors(tr.startPos, tr.startTarget);
    const endOffset = this._tmpVecC.subVectors(tr.endPos, tr.endTarget);
    const startDist = Math.max(0.01, startOffset.length());
    const endDist = Math.max(0.01, endOffset.length());
    startOffset.divideScalar(startDist);
    endOffset.divideScalar(endDist);

    const dot = clamp(startOffset.dot(endOffset), -1, 1);
    const curDir = this._tmpVecD;

    if (dot > 0.9995) {
      curDir.copy(startOffset).lerp(endOffset, eased).normalize();
    } else {
      if (dot < -0.9995) {
        this._slerpAxis.set(0, 1, 0);
      } else {
        this._slerpAxis.crossVectors(startOffset, endOffset);
      }
      if (this._slerpAxis.lengthSq() < 1e-6) {
        this._slerpAxis.set(0, 1, 0);
      }
      this._slerpAxis.normalize();
      const angle = Math.acos(dot) * eased;
      this._tmpQuat.setFromAxisAngle(this._slerpAxis, angle);
      curDir.copy(startOffset).applyQuaternion(this._tmpQuat).normalize();
    }

    const curDist = THREE.MathUtils.lerp(startDist, endDist, eased);

    this.controls.target.copy(this._tmpVecA);
    this.camera.position.copy(this._tmpVecA).addScaledVector(curDir, curDist);
    this.camera.lookAt(this.controls.target);

    const mixVal = THREE.MathUtils.lerp(tr.startFocusMix, tr.endFocusMix, eased);
    this.roseMaterial.uniforms.uFocusMix.value = mixVal;
    this.sparkleMaterial.uniforms.uFocusMix.value = mixVal;

    if (!tr.arriveFired && rawT >= 0.7) {
      tr.arriveFired = true;
      if (tr.onArrive) tr.onArrive();
    }

    if (rawT >= 1) {
      this.cameraTransition = null;
      this.controls.update(delta);
    }
    return true;
  }

  _applyWheelZoomInertia(delta) {
    if (Math.abs(this.wheelZoomVelocity) < 1e-4) {
      this.wheelZoomVelocity = 0;
      return false;
    }

    const decay = Math.exp(-12 * delta);
    const step = this.wheelZoomVelocity * (1 - decay);
    this.wheelZoomVelocity *= decay;

    this._tmpVecA.subVectors(this.camera.position, this.controls.target);
    const currentDist = this._tmpVecA.length();
    if (currentDist < 1e-4) return false;

    const nextDist = clamp(
      currentDist * Math.exp(step * 0.42),
      this.controls.minDistance,
      this.controls.maxDistance
    );
    this._tmpVecA.multiplyScalar(nextDist / currentDist);
    this.camera.position.copy(this.controls.target).add(this._tmpVecA);
    return true;
  }

  _updateAdaptiveResolution(rawDeltaMs, now) {
    this.perfAccumMs += rawDeltaMs;
    this.perfFrames++;
    if (this.perfFrames < 24) return;

    const avgMs = this.perfAccumMs / this.perfFrames;
    this.lastFrameTimeMs = avgMs;
    this.lastFps = Math.round(1000 / Math.max(1, avgMs));
    this.perfAccumMs = 0;
    this.perfFrames = 0;

    if (now - this.lastAdaptiveAdjust > 1500) {
      let nextScale = this.adaptiveScale;
      if (avgMs > 20.5 && this.adaptiveScale > 0.65) {
        // Below ~49 FPS: step down resolution cleanly
        nextScale = Math.max(0.65, this.adaptiveScale - 0.15);
      } else if (avgMs < 13.5 && this.adaptiveScale < 1.0) {
        nextScale = Math.min(1.0, this.adaptiveScale + 0.1);
      }

      if (Math.abs(nextScale - this.adaptiveScale) > 0.01) {
        this.adaptiveScale = nextScale;
        this.lastAdaptiveAdjust = now;
        const effectiveDpr = Math.max(1.0, this.baseDpr * this.adaptiveScale);
        this.renderer.setPixelRatio(effectiveDpr);
        this.sparkleMaterial.uniforms.uPixelRatio.value = effectiveDpr;
      }
    }

    this._publishPerfStats();
  }

  _publishPerfStats() {
    window.__rosePerf = this.getPerfStats();
  }

  getPerfStats() {
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      textures: this.renderer.info.memory.textures,
      geometries: this.renderer.info.memory.geometries,
      frameTimeMs: Number(this.lastFrameTimeMs.toFixed(2)),
      fps: this.lastFps,
      pixelRatio: Number(this.renderer.getPixelRatio().toFixed(2)),
      totalInstances: this.totalInstances,
      idle: this.rafId === null,
    };
  }

  _animate(now) {
    if (this.disposed || this.paused) return;

    const rawDeltaMs = Math.max(0.5, now - this.lastFrameTime);
    this.lastFrameTime = now;
    const delta = Math.min(rawDeltaMs * 0.001, 0.05);
    this.animTime += delta;
    this.gsapTime += delta;

    gsap.updateRoot(this.gsapTime);
    this.onTick(delta);

    this.roseMaterial.uniforms.uTime.value = this.animTime;
    this.haloMaterial.uniforms.uTime.value = this.animTime;
    this.sparkleMaterial.uniforms.uTime.value = this.animTime;

    const inTransition = this._updateCameraTransition(delta);
    let zooming = false;
    let controlsMoved = false;
    let mixMoving = false;

    if (!inTransition) {
      zooming = this._applyWheelZoomInertia(delta);
      this.controls.dampingFactor = 1 - Math.pow(1 - this.baseDamping, delta * 60);
      controlsMoved = this.controls.update(delta);

      const curMix = this.roseMaterial.uniforms.uFocusMix.value;
      if (Math.abs(curMix - this.targetFocusMix) > 0.002) {
        const nextMix = THREE.MathUtils.lerp(curMix, this.targetFocusMix, 1 - Math.exp(-8 * delta));
        this.roseMaterial.uniforms.uFocusMix.value = nextMix;
        this.sparkleMaterial.uniforms.uFocusMix.value = nextMix;
        mixMoving = true;
      }
    }

    const activeAnimation =
      Boolean(this.bloomTimeline) ||
      Boolean(this.cameraTween) ||
      Boolean(this.pulseTween) ||
      inTransition ||
      zooming ||
      controlsMoved ||
      mixMoving ||
      this.activePointers.size > 0;

    if (activeAnimation || this.needsRender) {
      this.needsRender = false;
      this.haloMesh.quaternion.copy(this.camera.quaternion);
      this._tmpVecA.copy(this.camera.position).normalize().multiplyScalar(-1.35);
      this.haloMesh.position.set(
        -0.08 + this._tmpVecA.x,
        1.55 + this._tmpVecA.y * 0.35,
        0.08 + this._tmpVecA.z
      );

      this.renderer.render(this.scene, this.camera);
      if (activeAnimation && rawDeltaMs < 100) {
        this._updateAdaptiveResolution(rawDeltaMs, now);
      }
    }

    if (activeAnimation) {
      this.rafId = requestAnimationFrame(this._animate);
    } else {
      // Stop re-rendering when idle; wake up automatically on interaction or next ticker cycle
      this.rafId = null;
      this._publishPerfStats();
      this._scheduleIdleTickerWake();
    }
  }

  _scheduleIdleTickerWake() {
    if (this.idleWakeTimer || this.disposed || this.isFocused || this.activeLanguageIndices.length <= 1) {
      return;
    }
    this.idleWakeTimer = setTimeout(() => {
      this.idleWakeTimer = null;
      if (this.disposed || this.rafId !== null) return;
      this.onTick(3.85);
      if (this.rafId === null) {
        this._scheduleIdleTickerWake();
      }
    }, 3800);
  }

  dispose() {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.idleWakeTimer) clearTimeout(this.idleWakeTimer);
    if (this.bloomTimeline) this.bloomTimeline.kill();
    if (this.cameraTween) this.cameraTween.kill();
    if (this.pulseTween) this.pulseTween.kill();

    const dom = this.renderer.domElement;
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKeyDown);
    dom.removeEventListener('pointerdown', this._onPointerDown);
    dom.removeEventListener('pointermove', this._onPointerMove);
    dom.removeEventListener('pointerup', this._onPointerUp);
    dom.removeEventListener('pointercancel', this._onPointerCancel);
    dom.removeEventListener('wheel', this._onWheel, { capture: true });
    if (this.reducedMotionQuery.removeEventListener) {
      this.reducedMotionQuery.removeEventListener('change', this._onReducedMotionChange);
    }

    this.controls.dispose();
    this.roseMesh.geometry.dispose();
    this.roseMaterial.dispose();
    this.haloMesh.geometry.dispose();
    this.haloMaterial.dispose();
    this.sparklesMesh.geometry.dispose();
    this.sparkleMaterial.dispose();
    this.atlasTexture.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
