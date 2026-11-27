import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Heart,
  RefreshCw,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BIOME_CONFIGS,
  isWalkableTile,
  TileKind,
  type SectorMapData,
} from '../engine/procGenMirror';
import { createRetroTextureSet, type RetroTextureSet } from '../engine/textureFactory';
import {
  buildSectorGeometry,
  buildWeaponViewmodel,
  type BuiltSectorScene,
} from '../engine/sectorBuilder';
import { TILE_SIZE } from '../engine/worldConstants';
import {
  advanceFloor,
  consumeAmmoForShot,
  createInitialGameState,
  healPlayerAtStation,
  setActiveWeaponForSlot,
  setNearbyPrompt,
  startNewRun,
  WEAPON_SPECS,
  type GameState,
  type WeaponSlot,
} from '../engine/gameState';
import { retroAudio } from '../engine/retroAudio';

type ViewMode = 'walkthrough' | 'orbit';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

export const RetroSectorViewport: React.FC = () => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const minimapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const promptRef = useRef<HTMLDivElement | null>(null);

  const gameRef = useRef<GameState | null>(null);
  if (!gameRef.current) {
    gameRef.current = createInitialGameState(790195, 3);
  }
  const state = gameRef.current;

  const [seedInput, setSeedInput] = useState<string>('790195');
  const [viewMode, setViewMode] = useState<ViewMode>('walkthrough');
  const [crtEnabled, setCrtEnabled] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [controlsOpen, setControlsOpen] = useState<boolean>(true);
  const [webglLost, setWebglLost] = useState<boolean>(false);
  // Render trigger only; the HUD always reads gameRef.current.
  const [uiVersion, setUiVersion] = useState<number>(0);
  void uiVersion;

  // Mutable engine refs so React UI updates never tear down the WebGLRenderer
  const engineRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    dirLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    muzzleLight: THREE.PointLight;
    weaponRoot: THREE.Group;
    weaponModel: THREE.Group | null;
    builtSector: BuiltSectorScene | null;
    texSet: RetroTextureSet | null;
    isSoftwareGl: boolean;
    sectorData: SectorMapData;
    viewMode: ViewMode;
    weapon: WeaponSlot;
    playerPos: THREE.Vector3;
    orbitAzimuth: number;
    orbitPolar: number;
    orbitRadius: number;
    orbitTarget: THREE.Vector3;
    recoil: number;
    bobPhase: number;
    muzzleFlashTimer: number;
    keys: Record<string, boolean>;
    dragging: boolean;
    lastPointerX: number;
    lastPointerY: number;
    raycaster: THREE.Raycaster;
  } | null>(null);

  const selectWeapon = useCallback((slot: WeaponSlot) => {
    const game = gameRef.current;
    if (!game) return;
    setActiveWeaponForSlot(game, slot);

    const eng = engineRef.current;
    if (eng) {
      eng.weapon = slot;
      if (eng.weaponModel) {
        eng.weaponRoot.remove(eng.weaponModel);
      }
      const nextModel = buildWeaponViewmodel(slot);
      eng.weaponRoot.add(nextModel);
      eng.weaponModel = nextModel;
    }

    setUiVersion((v) => v + 1);
  }, []);

  const drawMinimap = useCallback((mapData: SectorMapData, px: number, pz: number, yaw: number) => {
    const canvas = minimapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#090c0e';
    ctx.fillRect(0, 0, w, h);

    const cellW = w / mapData.width;
    const cellH = h / mapData.height;

    for (let y = 0; y < mapData.height; y++) {
      for (let x = 0; x < mapData.width; x++) {
        const t = mapData.tiles[y * mapData.width + x] as TileKind;
        if (t === TileKind.VOID) continue;
        if (t === TileKind.WALL) ctx.fillStyle = '#334155';
        else if (t === TileKind.TOXIC_POOL) ctx.fillStyle = '#22c55e';
        else if (t === TileKind.ELEVATOR_ENTRY) ctx.fillStyle = '#f59e0b';
        else if (t === TileKind.ELEVATOR_EXIT) ctx.fillStyle = '#10b981';
        else if (t === TileKind.DOOR) ctx.fillStyle = '#ef4444';
        else ctx.fillStyle = '#1e293b';
        ctx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));
      }
    }

    // Health stations
    ctx.fillStyle = '#4ade80';
    for (const p of mapData.props) {
      if (p.propType === 'health_station') {
        ctx.fillRect(p.tile.x * cellW, p.tile.y * cellH, Math.max(2, cellW), Math.max(2, cellH));
      }
    }

    // Player marker + heading vector
    const tx = (px / TILE_SIZE) * cellW;
    const ty = (pz / TILE_SIZE) * cellH;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(tx, ty, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - Math.sin(yaw) * 8, ty - Math.cos(yaw) * 8);
    ctx.stroke();
  }, []);

  const rebuildSceneSector = useCallback(() => {
    const eng = engineRef.current;
    const game = gameRef.current;
    if (!eng || !game) return;
    const nextSector = game.map;

    if (eng.builtSector) {
      eng.scene.remove(eng.builtSector.rootGroup);
      eng.builtSector.dispose();
      eng.builtSector = null;
    }
    if (eng.texSet) {
      eng.texSet.dispose();
      eng.texSet = null;
    }

    const biomeCfg = BIOME_CONFIGS[nextSector.floorNumber];
    eng.scene.background = new THREE.Color(biomeCfg.skyHex);
    eng.scene.fog = new THREE.FogExp2(biomeCfg.fogHex, biomeCfg.fogDensity);
    eng.dirLight.color.setHex(biomeCfg.keyLightHex);
    eng.hemiLight.color.setHex(biomeCfg.hemiSkyHex);
    eng.hemiLight.groundColor.setHex(biomeCfg.hemiGroundHex);

    const texSet = createRetroTextureSet(nextSector.biome, eng.renderer);
    const built = buildSectorGeometry(nextSector, texSet, eng.isSoftwareGl);
    eng.scene.add(built.rootGroup);

    eng.texSet = texSet;
    eng.builtSector = built;
    eng.sectorData = nextSector;

    eng.playerPos.set(game.player.pos.x, game.player.pos.y, game.player.pos.z);
    eng.orbitTarget.set(
      (nextSector.width * TILE_SIZE) / 2,
      0,
      (nextSector.height * TILE_SIZE) / 2,
    );
    drawMinimap(nextSector, game.player.pos.x, game.player.pos.z, game.player.yaw);
  }, [drawMinimap]);

  // Initialize Three.js WebGLRenderer & game loop once
  useEffect(() => {
    const mount = canvasMountRef.current;
    const game = gameRef.current;
    if (!mount || !game) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(mount.clientWidth || 1280, mount.clientHeight || 720);
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      72,
      (mount.clientWidth || 1280) / (mount.clientHeight || 720),
      0.1,
      180,
    );
    scene.add(camera);

    const hemiLight = new THREE.HemisphereLight(0x546a82, 0x15181f, 0.85);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xf0d6b2, 1.45);
    dirLight.position.set(28, 42, 22);
    dirLight.castShadow = !isSoftwareGl;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.bias = -0.0005;
    dirLight.shadow.normalBias = 0.02;
    scene.add(dirLight);

    const muzzleLight = new THREE.PointLight(0xffaa33, 0, 8);
    camera.add(muzzleLight);
    muzzleLight.position.set(0.25, -0.15, -0.9);

    const weaponRoot = new THREE.Group();
    camera.add(weaponRoot);
    const initialWeapon = buildWeaponViewmodel(game.player.activeWeapon);
    weaponRoot.add(initialWeapon);

    engineRef.current = {
      scene,
      camera,
      renderer,
      dirLight,
      hemiLight,
      muzzleLight,
      weaponRoot,
      weaponModel: initialWeapon,
      builtSector: null,
      texSet: null,
      isSoftwareGl,
      sectorData: game.map,
      viewMode: 'walkthrough',
      weapon: game.player.activeWeapon,
      playerPos: new THREE.Vector3(game.player.pos.x, game.player.pos.y, game.player.pos.z),
      orbitAzimuth: Math.PI / 4,
      orbitPolar: 0.78,
      orbitRadius: 68,
      orbitTarget: new THREE.Vector3(
        (game.map.width * TILE_SIZE) / 2,
        0,
        (game.map.height * TILE_SIZE) / 2,
      ),
      recoil: 0,
      bobPhase: 0,
      muzzleFlashTimer: 0,
      keys: {},
      dragging: false,
      lastPointerX: 0,
      lastPointerY: 0,
      raycaster: new THREE.Raycaster(),
    };

    rebuildSceneSector();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const canStandAt = (wx: number, wz: number): boolean => {
      const current = gameRef.current;
      if (!current) return false;
      const radius = 0.45;
      const checks = [
        [wx - radius, wz - radius],
        [wx + radius, wz - radius],
        [wx - radius, wz + radius],
        [wx + radius, wz + radius],
      ];
      for (const [cx, cz] of checks) {
        const tx = Math.round(cx / TILE_SIZE);
        const ty = Math.round(cz / TILE_SIZE);
        if (tx < 0 || ty < 0 || tx >= current.map.width || ty >= current.map.height) {
          return false;
        }
        const t = current.map.tiles[ty * current.map.width + tx] as TileKind;
        if (!isWalkableTile(t)) return false;
      }
      return true;
    };

    const fireWeapon = () => {
      const eng = engineRef.current;
      const current = gameRef.current;
      if (!eng || !current || eng.viewMode !== 'walkthrough') return;
      eng.recoil = 1.0;
      eng.muzzleFlashTimer = 0.08;
      eng.muzzleLight.color.setHex(eng.weapon === 'rg95' ? 0x38bdf8 : 0xffaa33);
      eng.muzzleLight.intensity = 4.5;
      retroAudio.playWeaponFire(eng.weapon);

      consumeAmmoForShot(current);
      setUiVersion((v) => v + 1);

      // Raycast hit flash against enemies
      if (eng.builtSector) {
        _rayOrigin.copy(eng.camera.position);
        eng.camera.getWorldDirection(_rayDir);
        eng.raycaster.set(_rayOrigin, _rayDir);
        const targets = eng.builtSector.enemyMeshes.map((e) => e.group);
        const hits = eng.raycaster.intersectObjects(targets, true);
        if (hits.length > 0) {
          let obj: THREE.Object3D | null = hits[0].object;
          while (obj && !targets.includes(obj as THREE.Group)) {
            obj = obj.parent;
          }
          if (obj) {
            obj.scale.set(1.15, 0.88, 1.15);
            window.setTimeout(() => {
              obj?.scale.set(1, 1, 1);
            }, 90);
          }
        }
      }
    };

    const interactNearby = () => {
      const eng = engineRef.current;
      const current = gameRef.current;
      if (!eng || !current || !eng.builtSector) return;
      for (const hsPos of eng.builtSector.healthStations) {
        if (eng.playerPos.distanceTo(hsPos) < 3.6) {
          healPlayerAtStation(current);
          setUiVersion((v) => v + 1);
          retroAudio.playHealthStation();
          return;
        }
      }
      if (eng.playerPos.distanceTo(eng.builtSector.exitPosition) < 3.6) {
        advanceFloor(current);
        rebuildSceneSector();
        setUiVersion((v) => v + 1);
        retroAudio.playElevatorTransition();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const eng = engineRef.current;
      if (!eng) return;
      eng.keys[e.code] = true;
      if (e.code === 'Space') {
        e.preventDefault();
        fireWeapon();
      } else if (e.code === 'KeyE') {
        interactNearby();
      } else if (e.code === 'Digit2') {
        selectWeapon('shotgun');
      } else if (e.code === 'Digit3') {
        selectWeapon('m16');
      } else if (e.code === 'Digit4') {
        selectWeapon('rg95');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (eng) eng.keys[e.code] = false;
    };

    const onBlur = () => {
      const eng = engineRef.current;
      if (eng) eng.keys = {};
    };

    const onPointerDown = (e: PointerEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.dragging = true;
      eng.lastPointerX = e.clientX;
      eng.lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const eng = engineRef.current;
      if (!eng || !eng.dragging) return;
      const dx = e.clientX - eng.lastPointerX;
      const dy = e.clientY - eng.lastPointerY;
      eng.lastPointerX = e.clientX;
      eng.lastPointerY = e.clientY;

      if (eng.viewMode === 'walkthrough') {
        const current = gameRef.current;
        if (!current) return;
        current.player.yaw -= dx * 0.0042;
        current.player.pitch = THREE.MathUtils.clamp(current.player.pitch - dy * 0.0032, -0.75, 0.75);
      } else {
        eng.orbitAzimuth -= dx * 0.006;
        eng.orbitPolar = THREE.MathUtils.clamp(eng.orbitPolar - dy * 0.005, 0.25, 1.38);
      }
    };

    const onPointerUp = () => {
      const eng = engineRef.current;
      if (eng) eng.dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      const eng = engineRef.current;
      if (!eng || eng.viewMode !== 'orbit') return;
      e.preventDefault();
      eng.orbitRadius = THREE.MathUtils.clamp(eng.orbitRadius + e.deltaY * 0.05, 22, 130);
    };

    const onResize = () => {
      const eng = engineRef.current;
      if (!eng || !mount) return;
      const w = mount.clientWidth || 1280;
      const h = mount.clientHeight || 720;
      eng.camera.aspect = w / h;
      eng.camera.updateProjectionMatrix();
      eng.renderer.setSize(w, h);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('resize', onResize);
    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let minimapTick = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const eng = engineRef.current;
      const current = gameRef.current;
      if (!eng || !current) return;

      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      eng.playerPos.set(current.player.pos.x, current.player.pos.y, current.player.pos.z);

      if (eng.viewMode === 'walkthrough') {
        eng.weaponRoot.visible = true;
        if (eng.keys['KeyQ'] || eng.keys['ArrowLeft']) current.player.yaw += 2.1 * dt;
        if (eng.keys['KeyR'] || eng.keys['ArrowRight']) current.player.yaw -= 2.1 * dt;

        _forward.set(-Math.sin(current.player.yaw), 0, -Math.cos(current.player.yaw));
        _right.set(Math.cos(current.player.yaw), 0, -Math.sin(current.player.yaw));

        let moveZ = 0;
        let moveX = 0;
        if (eng.keys['KeyW'] || eng.keys['ArrowUp']) moveZ += 1;
        if (eng.keys['KeyS'] || eng.keys['ArrowDown']) moveZ -= 1;
        if (eng.keys['KeyD']) moveX += 1;
        if (eng.keys['KeyA']) moveX -= 1;

        const speed = 7.2 * dt;
        const moving = moveX !== 0 || moveZ !== 0;
        if (moving) {
          const nx = current.player.pos.x + (_forward.x * moveZ + _right.x * moveX) * speed;
          const nz = current.player.pos.z + (_forward.z * moveZ + _right.z * moveX) * speed;
          if (canStandAt(nx, current.player.pos.z)) current.player.pos.x = nx;
          if (canStandAt(current.player.pos.x, nz)) current.player.pos.z = nz;
          eng.bobPhase += dt * 9.5;
        }
        eng.playerPos.set(current.player.pos.x, current.player.pos.y, current.player.pos.z);

        const bobY = moving ? Math.sin(eng.bobPhase) * 0.045 : 0;
        eng.camera.position.x = THREE.MathUtils.damp(eng.camera.position.x, current.player.pos.x, 16, dt);
        eng.camera.position.y = THREE.MathUtils.damp(eng.camera.position.y, 1.65 + bobY, 16, dt);
        eng.camera.position.z = THREE.MathUtils.damp(eng.camera.position.z, current.player.pos.z, 16, dt);

        eng.camera.rotation.order = 'YXZ';
        eng.camera.rotation.y = current.player.yaw;
        eng.camera.rotation.x = current.player.pitch;
        eng.camera.rotation.z = 0;

        if (eng.weaponModel) {
          eng.recoil = THREE.MathUtils.damp(eng.recoil, 0, 14, dt);
          eng.weaponModel.position.z = -0.42 + eng.recoil * 0.12;
          eng.weaponModel.position.y = -0.26 + Math.abs(Math.sin(eng.bobPhase)) * 0.015;
          eng.weaponModel.rotation.x = eng.recoil * 0.18;
        }
      } else {
        eng.weaponRoot.visible = false;
        const ox =
          eng.orbitTarget.x +
          eng.orbitRadius * Math.sin(eng.orbitPolar) * Math.sin(eng.orbitAzimuth);
        const oy = eng.orbitTarget.y + eng.orbitRadius * Math.cos(eng.orbitPolar);
        const oz =
          eng.orbitTarget.z +
          eng.orbitRadius * Math.sin(eng.orbitPolar) * Math.cos(eng.orbitAzimuth);
        eng.camera.position.x = THREE.MathUtils.damp(eng.camera.position.x, ox, 9, dt);
        eng.camera.position.y = THREE.MathUtils.damp(eng.camera.position.y, oy, 9, dt);
        eng.camera.position.z = THREE.MathUtils.damp(eng.camera.position.z, oz, 9, dt);
        eng.camera.lookAt(eng.orbitTarget);
      }

      if (eng.muzzleFlashTimer > 0) {
        eng.muzzleFlashTimer -= dt;
        if (eng.muzzleFlashTimer <= 0) eng.muzzleLight.intensity = 0;
      }

      if (eng.builtSector) {
        for (const em of eng.builtSector.enemyMeshes) {
          em.group.position.y = em.baseY + Math.sin(elapsed * 2.2 + em.phase) * 0.04;
          em.group.rotation.y += dt * 0.35;
        }
      }

      minimapTick += dt;
      if (minimapTick > 0.12) {
        minimapTick = 0;
        drawMinimap(current.map, current.player.pos.x, current.player.pos.z, current.player.yaw);
        let hint: string | null = null;
        if (eng.builtSector && eng.viewMode === 'walkthrough') {
          for (const hsPos of eng.builtSector.healthStations) {
            if (eng.playerPos.distanceTo(hsPos) < 3.6) {
              hint = 'HEALTH STATION READY · PRESS [E] TO HEAL (+25 HP)';
              break;
            }
          }
          if (!hint && eng.playerPos.distanceTo(eng.builtSector.exitPosition) < 3.6) {
            hint = 'FREIGHT ELEVATOR · PRESS [E] TO ADVANCE FLOOR';
          }
        }
        setNearbyPrompt(current, hint);
        const displayedPrompt = current.ui.nearbyPrompt;
        const promptEl = promptRef.current;
        if (promptEl) {
          const text = displayedPrompt ?? '';
          if (promptEl.textContent !== text) promptEl.textContent = text;
          promptEl.classList.toggle('hidden', !displayedPrompt || eng.viewMode !== 'walkthrough');
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      const eng = engineRef.current;
      if (eng?.builtSector) eng.builtSector.dispose();
      if (eng?.texSet) eng.texSet.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      engineRef.current = null;
    };
  }, [drawMinimap, rebuildSceneSector, selectWeapon]);

  // Sync camera mode
  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.viewMode = viewMode;
    }
  }, [viewMode]);

  // Sync mute
  useEffect(() => {
    retroAudio.setMuted(muted);
  }, [muted]);

  const handleApplySeed = (e: React.FormEvent) => {
    e.preventDefault();
    const game = gameRef.current;
    if (!game) return;
    const parsed = parseInt(seedInput.replace(/[^0-9]/g, ''), 10);
    const clean = Number.isFinite(parsed) && parsed > 0 ? parsed : 790195;
    setSeedInput(String(clean));
    startNewRun(game, clean, game.run.floor);
    selectWeapon(game.player.activeWeapon);
    rebuildSceneSector();
    retroAudio.playSectorGenerated();
  };

  const handleRandomSeed = () => {
    const game = gameRef.current;
    if (!game) return;
    const next = Math.floor(100000 + Math.random() * 899999);
    setSeedInput(String(next));
    startNewRun(game, next, game.run.floor);
    selectWeapon(game.player.activeWeapon);
    rebuildSceneSector();
    retroAudio.playSectorGenerated();
  };

  const handleFloorChange = (f: number) => {
    const game = gameRef.current;
    if (!game) return;
    advanceFloor(game, f);
    rebuildSceneSector();
    setUiVersion((v) => v + 1);
    retroAudio.playElevatorTransition();
  };

  const biome = BIOME_CONFIGS[state.run.floor];

  return (
    <div className="relative w-full h-[calc(100vh-57px)] min-h-[620px] bg-[#0B0E12] overflow-hidden select-none">
      {/* Isolated Three.js Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {webglLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0E1114] text-sm text-amber-400">
          WebGL context interrupted. Restoring sector renderer...
        </div>
      )}

      {/* Optional CRT Scanlines & Vignette */}
      {crtEnabled && (
        <div className="pointer-events-none absolute inset-0 z-10 crt-scanlines crt-vignette" />
      )}

      {/* Crosshair in Walkthrough mode */}
      {viewMode === 'walkthrough' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <svg width="22" height="22" viewBox="0 0 22 22" className="opacity-80">
            <line x1="11" y1="3" x2="11" y2="8" stroke="#F59E0B" strokeWidth="1.5" />
            <line x1="11" y1="14" x2="11" y2="19" stroke="#F59E0B" strokeWidth="1.5" />
            <line x1="3" y1="11" x2="8" y2="11" stroke="#F59E0B" strokeWidth="1.5" />
            <line x1="14" y1="11" x2="19" y2="11" stroke="#F59E0B" strokeWidth="1.5" />
          </svg>
        </div>
      )}

      {/* Top-Left Compact Sector Control Strip */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex items-start justify-between gap-3">
        <div className="pointer-events-auto bg-[#161A1F]/95 border border-white/10 rounded-lg px-3.5 py-2.5 max-w-xl">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                <span className="text-amber-400 font-semibold">{biome.floorCode}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{biome.title}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setControlsOpen((v) => !v)}
              className="flex items-center gap-1 text-xs text-slate-300 hover:text-white px-2 py-1 rounded bg-white/5 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
            >
              {controlsOpen ? (
                <>
                  <span>Hide</span>
                  <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <span>Controls</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>

          {controlsOpen && (
            <div className="mt-2.5 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-2">
              <form onSubmit={handleApplySeed} className="flex items-center gap-1.5">
                <label htmlFor="sector-seed" className="text-xs text-slate-400">
                  Seed
                </label>
                <input
                  id="sector-seed"
                  type="text"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  className="w-24 px-2 py-1 text-xs font-mono-tabular bg-[#0E1114] border border-white/15 rounded text-slate-100 focus:outline-none focus:border-amber-500"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 text-xs font-medium bg-amber-500 text-black rounded hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                >
                  Generate
                </button>
                <button
                  type="button"
                  onClick={handleRandomSeed}
                  title="Randomize Seed"
                  className="p-1.5 text-slate-300 bg-white/5 hover:bg-white/10 rounded transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="h-4 w-px bg-white/10 mx-0.5" />

              {/* Freight Elevator Floors */}
              <div className="flex items-center gap-1 bg-[#0E1114] p-0.5 rounded border border-white/10">
                {[1, 2, 3, 4].map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => handleFloorChange(f)}
                    className={`px-2 py-1 text-xs font-mono-tabular rounded transition-colors whitespace-nowrap shrink-0 ${
                      state.run.floor === f
                        ? 'bg-amber-500 text-black font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    FLR 0{f}
                  </button>
                ))}
              </div>

              {/* Camera Mode */}
              <div className="flex items-center gap-1 bg-[#0E1114] p-0.5 rounded border border-white/10">
                <button
                  type="button"
                  onClick={() => setViewMode('walkthrough')}
                  className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'walkthrough'
                      ? 'bg-slate-700 text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Walkthrough
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('orbit')}
                  className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 ${
                    viewMode === 'orbit'
                      ? 'bg-slate-700 text-white font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Cutaway Orbit
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCrtEnabled((v) => !v)}
                className={`px-2 py-1 text-xs rounded border transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  crtEnabled
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>CRT</span>
              </button>

              <button
                type="button"
                onClick={() => setMuted((v) => !v)}
                aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
                className="p-1.5 rounded border border-white/10 bg-white/5 text-slate-300 hover:text-white transition-colors"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>

        {/* Sector Telemetry Readout (Unboxed quiet metrics) */}
        <div className="pointer-events-none hidden lg:flex items-center gap-3 bg-[#161A1F]/90 border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono-tabular">
          <span>Rooms {state.map.rooms.length}</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>Enemies {state.map.enemySpawns.length}</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className={state.map.connectivityOk ? 'text-emerald-400' : 'text-red-400'}>
            BFS {state.map.connectivityOk ? 'Connected' : 'Broken'}
          </span>
        </div>
      </div>

      {/* Interaction Prompt */}
      <div
        ref={promptRef}
        className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 z-20 bg-[#161A1F]/95 border border-amber-500/60 px-4 py-1.5 rounded text-xs font-mono-tabular text-amber-300 hidden"
      />

      {/* Control Hint Line */}
      <div className="pointer-events-none absolute bottom-[86px] right-4 z-20 hidden md:block text-[11px] font-mono-tabular text-slate-400 bg-[#0E1114]/85 px-2.5 py-1 rounded border border-white/10">
        {viewMode === 'walkthrough'
          ? 'WASD Move · Drag Look · Space Fire · E Interact · 2-4 Arms'
          : 'Drag Orbit · Scroll Zoom · Click Floor to Switch Tier'}
      </div>

      {/* Classic Neo-Kyiv Retro Segmented Bottom HUD Bar */}
      <div className="pointer-events-auto absolute bottom-0 inset-x-0 z-20 bg-[#23272E] border-t-2 border-[#464D58] px-3 py-1.5">
        <div className="max-w-6xl mx-auto grid grid-cols-12 items-center gap-2">
          {/* AMMO */}
          <div className="col-span-3 sm:col-span-2 bg-[#14171B] border border-[#3B424C] px-2.5 py-1 rounded-sm flex items-center justify-between">
            <div>
              <div className="text-[10px] font-mono-tabular text-slate-400 tracking-wider">AMMO</div>
              <div className="text-xl font-bold font-mono-tabular text-red-500 leading-none">
                {state.player.ammoByWeapon[state.player.activeWeapon]}
                <span className="text-xs text-amber-400 ml-1">
                  /{WEAPON_SPECS[state.player.activeWeapon].maxAmmo}
                </span>
              </div>
            </div>
            <span className="hidden md:inline text-[11px] font-mono-tabular text-slate-300">
              {WEAPON_SPECS[state.player.activeWeapon].name}
            </span>
          </div>

          {/* HEALTH */}
          <div className="col-span-3 sm:col-span-2 bg-[#14171B] border border-[#3B424C] px-2.5 py-1 rounded-sm flex items-center gap-2">
            <Heart className="w-4 h-4 text-red-500 shrink-0" />
            <div>
              <div className="text-[10px] font-mono-tabular text-slate-400 tracking-wider">HEALTH</div>
              <div className="text-xl font-bold font-mono-tabular text-red-500 leading-none">
                {state.player.health}%
              </div>
            </div>
          </div>

          {/* ARMS SELECTOR (2, 3, 4) */}
          <div className="col-span-6 sm:col-span-3 bg-[#14171B] border border-[#3B424C] px-2 py-1 rounded-sm flex items-center justify-between gap-1">
            <span className="text-[10px] font-mono-tabular text-slate-400 mr-1">ARMS</span>
            <div className="flex items-center gap-1">
              {(['shotgun', 'm16', 'rg95'] as WeaponSlot[]).map((slot) => {
                const active = state.player.activeWeapon === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => selectWeapon(slot)}
                    className={`px-2 py-1 text-xs font-mono-tabular font-bold border rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-amber-500 text-black border-amber-300'
                        : 'bg-[#1E232A] text-slate-300 border-[#3B424C] hover:text-white'
                    }`}
                  >
                    {WEAPON_SPECS[slot].key} {WEAPON_SPECS[slot].name.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ARMOR */}
          <div className="hidden sm:flex col-span-2 bg-[#14171B] border border-[#3B424C] px-2.5 py-1 rounded-sm items-center gap-2">
            <Shield className="w-4 h-4 text-sky-400 shrink-0" />
            <div>
              <div className="text-[10px] font-mono-tabular text-slate-400 tracking-wider">ARMOR</div>
              <div className="text-xl font-bold font-mono-tabular text-red-500 leading-none">
                {state.player.armor}%
              </div>
            </div>
          </div>

          {/* KEYCARDS & MINIMAP */}
          <div className="hidden sm:flex col-span-3 bg-[#14171B] border border-[#3B424C] px-2 py-1 rounded-sm items-center justify-between gap-2">
            <div className="space-y-1">
              <div className="text-[10px] font-mono-tabular text-slate-400">
                {biome.floorCode} · KEYS
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  title="Blue Keycard"
                  className={`w-2.5 h-3.5 border ${
                    state.run.floor >= 2
                      ? 'bg-blue-500 border-blue-300'
                      : 'bg-slate-800 border-slate-600'
                  }`}
                />
                <span
                  title="Yellow Keycard"
                  className={`w-2.5 h-3.5 border ${
                    state.run.floor >= 3
                      ? 'bg-amber-400 border-amber-200'
                      : 'bg-slate-800 border-slate-600'
                  }`}
                />
                <span
                  title="Red Keycard"
                  className={`w-2.5 h-3.5 border ${
                    state.run.floor >= 4
                      ? 'bg-red-500 border-red-300'
                      : 'bg-slate-800 border-slate-600'
                  }`}
                />
              </div>
            </div>
            <canvas
              ref={minimapCanvasRef}
              width={96}
              height={52}
              className="border border-[#3B424C] rounded-sm shrink-0"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
