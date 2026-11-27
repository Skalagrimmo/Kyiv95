import * as THREE from 'three';
import {
  BIOME_CONFIGS,
  TileKind,
  type EnemySpawn,
  type PropPlacement,
  type SectorMapData,
} from './procGenMirror';
import type { RetroTextureSet } from './textureFactory';
import { TILE_SIZE, WALL_HEIGHT } from './worldConstants';

export { TILE_SIZE, WALL_HEIGHT } from './worldConstants';

export interface BuiltSectorScene {
  rootGroup: THREE.Group;
  animatedProps: THREE.Object3D[];
  enemyMeshes: Array<{ group: THREE.Group; spawn: EnemySpawn; baseY: number; phase: number }>;
  healthStations: THREE.Vector3[];
  exitPosition: THREE.Vector3;
  dispose: () => void;
}

function createContactShadow(radius = 0.85): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.02;
  return m;
}

function buildElevatorGroup(isExit: boolean, tex: RetroTextureSet): THREE.Group {
  const group = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    map: tex.hazardStripeMap,
    roughness: 0.55,
    metalness: 0.65,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x4b535e,
    roughness: 0.35,
    metalness: 0.85,
  });
  const grateMat = new THREE.MeshStandardMaterial({
    map: tex.floorMap,
    roughness: 0.48,
    metalness: 0.72,
  });

  // Base platform
  const base = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.14, TILE_SIZE * 0.96), grateMat);
  base.position.y = 0.07;
  group.add(base);

  // 4 corner hazard pillars + hydraulic pistons
  const offset = TILE_SIZE * 0.42;
  const corners = [
    [-offset, -offset],
    [offset, -offset],
    [-offset, offset],
    [offset, offset],
  ];
  for (const [cx, cz] of corners) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.16), frameMat);
    pillar.position.set(cx, 1.35, cz);
    group.add(pillar);

    const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8, 8), steelMat);
    piston.position.set(cx * 0.88, 2.55, cz * 0.88);
    group.add(piston);
  }

  // Top frame beams
  const beamGeo = new THREE.BoxGeometry(TILE_SIZE * 0.92, 0.14, 0.14);
  const beamN = new THREE.Mesh(beamGeo, steelMat);
  beamN.position.set(0, 2.72, -offset);
  const beamS = new THREE.Mesh(beamGeo, steelMat);
  beamS.position.set(0, 2.72, offset);
  group.add(beamN, beamS);

  // Glowing floor beacon panel
  const beaconMat = new THREE.MeshStandardMaterial({
    color: isExit ? 0x22c55e : 0xf59e0b,
    emissive: isExit ? 0x16a34a : 0xd97706,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.3,
  });
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.12), beaconMat);
  beacon.position.set(0, 2.25, -offset + 0.06);
  group.add(beacon);

  return group;
}

function buildHealthStation(tex: RetroTextureSet): THREE.Group {
  const group = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x3b4249,
    roughness: 0.52,
    metalness: 0.72,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    map: tex.healthStationMap,
    emissiveMap: tex.healthStationMap,
    emissive: new THREE.Color(0x86efac),
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.2,
  });
  const stimMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0x16a34a,
    emissiveIntensity: 0.35,
    roughness: 0.4,
    metalness: 0.2,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.48), housingMat);
  body.position.y = 0.75;
  group.add(body);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), screenMat);
  screen.position.set(0, 1.05, 0.25);
  group.add(screen);

  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.06, 0.32), housingMat);
  shelf.position.set(0, 0.46, 0.24);
  group.add(shelf);

  const stimKit = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.22), stimMat);
  stimKit.position.set(0, 0.59, 0.26);
  group.add(stimKit);

  group.add(createContactShadow(0.65));
  return group;
}

function buildServerTerminal(tex: RetroTextureSet, isRack: boolean): THREE.Group {
  const group = new THREE.Group();
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x2a2f36,
    roughness: 0.48,
    metalness: 0.78,
  });
  const crtMat = new THREE.MeshStandardMaterial({
    map: tex.serverScreenMap,
    emissiveMap: tex.serverScreenMap,
    emissive: new THREE.Color(0xf59e0b),
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.15,
  });

  const height = isRack ? 2.2 : 1.35;
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.92, height, 0.65), chassisMat);
  cabinet.position.y = height / 2;
  group.add(cabinet);

  const crt = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.52), crtMat);
  crt.position.set(0, isRack ? 1.45 : 0.98, 0.34);
  group.add(crt);

  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.38), chassisMat);
  desk.position.set(0, 0.62, 0.36);
  group.add(desk);

  group.add(createContactShadow(0.6));
  return group;
}

function buildAmmoCrate(): THREE.Group {
  const group = new THREE.Group();
  const oliveMat = new THREE.MeshStandardMaterial({
    color: 0x4c5938,
    roughness: 0.68,
    metalness: 0.3,
  });
  const claspMat = new THREE.MeshStandardMaterial({
    color: 0xd99b18,
    roughness: 0.35,
    metalness: 0.75,
  });

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.58), oliveMat);
  box.position.y = 0.26;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.09, 0.62), oliveMat);
  lid.position.y = 0.54;
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), claspMat);
  clasp.position.set(0, 0.48, 0.31);
  group.add(box, lid, clasp, createContactShadow(0.6));
  return group;
}

function buildCorpSecDoor(tex: RetroTextureSet, lockColor: string): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x262a30,
    roughness: 0.42,
    metalness: 0.85,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    map: tex.corpSecDoorMap,
    roughness: 0.55,
    metalness: 0.55,
  });
  const lockHex =
    lockColor === 'BLUE' ? 0x3b82f6 : lockColor === 'YELLOW' ? 0xf59e0b : 0xef4444;
  const ledMat = new THREE.MeshStandardMaterial({
    color: lockHex,
    emissive: lockHex,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.2,
  });

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE * 0.92, WALL_HEIGHT * 0.88, 0.28), doorMat);
  leaf.position.y = WALL_HEIGHT * 0.44;
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(TILE_SIZE, 0.36, 0.42), frameMat);
  lintel.position.y = WALL_HEIGHT - 0.18;
  const keyLed = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.36), ledMat);
  keyLed.position.set(TILE_SIZE * 0.38, 1.35, 0);

  group.add(leaf, lintel, keyLed);
  return group;
}

function buildEnemyModel(archetype: EnemySpawn['archetypeId']): THREE.Group {
  const group = new THREE.Group();

  if (archetype === 'sewer_rat') {
    const furMat = new THREE.MeshStandardMaterial({ color: 0x5c534d, roughness: 0.88, metalness: 0.05 });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.85), furMat);
    torso.position.y = 0.24;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.28, 0.38), furMat);
    head.position.set(0, 0.32, 0.52);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.6), furMat);
    tail.position.set(0, 0.16, -0.65);
    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.06), eyeMat);
    eyeL.position.set(-0.1, 0.38, 0.7);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.1;
    group.add(torso, head, tail, eyeL, eyeR, createContactShadow(0.55));
    return group;
  }

  if (archetype === 'toxic_worker') {
    const suitMat = new THREE.MeshStandardMaterial({ color: 0x2d4a66, roughness: 0.78, metalness: 0.1 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.35, metalness: 0.2 });
    const acidMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x6e4730, roughness: 0.5, metalness: 0.7 });

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.75, 0.38), suitMat);
    legs.position.y = 0.38;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.78, 0.44), suitMat);
    torso.position.y = 1.12;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), suitMat);
    head.position.y = 1.68;
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.46), hatMat);
    helmet.position.y = 1.9;
    const clawArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.28), rustMat);
    clawArm.position.set(0.48, 1.0, 0.18);
    const acidTank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.65, 8), acidMat);
    acidTank.position.set(0, 1.18, -0.32);

    group.add(legs, torso, head, helmet, clawArm, acidTank, createContactShadow(0.7));
    return group;
  }

  if (archetype === 'corpsec_trooper') {
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.38, metalness: 0.75 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.4, metalness: 0.85 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });

    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.8, 0.38), armorMat);
    legs.position.y = 0.4;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.48), armorMat);
    chest.position.y = 1.15;
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), armorMat);
    helmet.position.y = 1.72;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.08), visorMat);
    visor.position.set(0, 1.74, 0.22);
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.85), gunMat);
    rifle.position.set(0.32, 1.12, 0.45);

    group.add(legs, chest, helmet, visor, rifle, createContactShadow(0.72));
    return group;
  }

  // heavy_mech (composite 8-part armored juggernaut)
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x4e555e, roughness: 0.32, metalness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55, metalness: 0.4 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: 1.8,
    roughness: 0.1,
  });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.92, 0.58), hullMat);
  legs.position.y = 0.46;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.96, 0.72), hullMat);
  torso.position.y = 1.38;
  const pauldronL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.62), trimMat);
  pauldronL.position.set(-0.74, 1.68, 0);
  const pauldronR = pauldronL.clone();
  pauldronR.position.x = 0.74;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.52), hullMat);
  head.position.y = 2.04;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), eyeMat);
  visor.position.set(0, 2.05, 0.26);
  const minigun = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.95, 8), hullMat);
  minigun.rotation.x = Math.PI / 2;
  minigun.position.set(0.78, 1.24, 0.46);

  group.add(legs, torso, pauldronL, pauldronR, head, visor, minigun, createContactShadow(1.05));
  return group;
}

export function buildWeaponViewmodel(weapon: 'shotgun' | 'm16' | 'rg95'): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x3b4149, roughness: 0.35, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x181b1f, roughness: 0.65, metalness: 0.5 });

  if (weapon === 'shotgun') {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e24, roughness: 0.75, metalness: 0.08 });
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.78, 8), metalMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.04, 0.02, -0.35);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.04;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.45), woodMat);
    stock.position.set(0, -0.05, 0.08);
    group.add(barrelL, barrelR, stock);
  } else if (weapon === 'm16') {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.52), darkMat);
    const carryHandle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.26), metalMat);
    carryHandle.position.set(0, 0.11, -0.02);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.55, 8), metalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.45);
    group.add(receiver, carryHandle, barrel);
  } else {
    // RG-95 High-Voltage Railgun
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xff6b1a,
      emissive: 0xea580c,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.4,
    });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.78), metalMat);
    const coilTop = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.62), railMat);
    coilTop.position.set(0, 0.11, -0.14);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.2), darkMat);
    mag.position.set(0, -0.14, -0.08);
    group.add(hull, coilTop, mag);
  }

  group.position.set(0.28, -0.26, -0.42);
  return group;
}

export function buildSectorGeometry(
  sector: SectorMapData,
  tex: RetroTextureSet,
  isSoftwareGl: boolean,
): BuiltSectorScene {
  const rootGroup = new THREE.Group();
  const animatedProps: THREE.Object3D[] = [];
  const enemyMeshes: BuiltSectorScene['enemyMeshes'] = [];
  const healthStations: THREE.Vector3[] = [];
  const disposables: Array<{ dispose: () => void }> = [];

  const biomeCfg = BIOME_CONFIGS[sector.floorNumber];

  // Collect tile coordinates for InstancedMesh batching
  const wallCoords: Array<[number, number]> = [];
  const floorCoords: Array<[number, number]> = [];
  const corridorCoords: Array<[number, number]> = [];
  const toxicCoords: Array<[number, number]> = [];

  for (let y = 0; y < sector.height; y++) {
    for (let x = 0; x < sector.width; x++) {
      const tile = sector.tiles[y * sector.width + x] as TileKind;
      if (tile === TileKind.WALL) {
        wallCoords.push([x, y]);
      } else if (tile === TileKind.FLOOR || tile === TileKind.CATWALK) {
        floorCoords.push([x, y]);
      } else if (
        tile === TileKind.CORRIDOR ||
        tile === TileKind.DOOR ||
        tile === TileKind.ELEVATOR_ENTRY ||
        tile === TileKind.ELEVATOR_EXIT
      ) {
        corridorCoords.push([x, y]);
      } else if (tile === TileKind.TOXIC_POOL) {
        toxicCoords.push([x, y]);
      }
    }
  }

  const dummy = new THREE.Object3D();

  // Instanced Walls
  if (wallCoords.length > 0) {
    const wallGeo = new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT, TILE_SIZE);
    const wallMat = new THREE.MeshStandardMaterial({
      map: tex.wallMap,
      roughness: 0.82,
      metalness: 0.14,
    });
    const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallCoords.length);
    wallInst.castShadow = !isSoftwareGl;
    wallInst.receiveShadow = !isSoftwareGl;
    wallCoords.forEach(([tx, ty], i) => {
      dummy.position.set(tx * TILE_SIZE, WALL_HEIGHT / 2, ty * TILE_SIZE);
      dummy.updateMatrix();
      wallInst.setMatrixAt(i, dummy.matrix);
    });
    wallInst.computeBoundingSphere();
    rootGroup.add(wallInst);
    disposables.push(wallGeo, wallMat);
  }

  // Instanced Room Floors
  const tilePlaneGeo = new THREE.BoxGeometry(TILE_SIZE, 0.18, TILE_SIZE);
  disposables.push(tilePlaneGeo);

  if (floorCoords.length > 0) {
    const floorMat = new THREE.MeshStandardMaterial({
      map: tex.floorMap,
      roughness: 0.56,
      metalness: 0.45,
    });
    const floorInst = new THREE.InstancedMesh(tilePlaneGeo, floorMat, floorCoords.length);
    floorInst.receiveShadow = !isSoftwareGl;
    floorCoords.forEach(([tx, ty], i) => {
      dummy.position.set(tx * TILE_SIZE, -0.09, ty * TILE_SIZE);
      dummy.updateMatrix();
      floorInst.setMatrixAt(i, dummy.matrix);
    });
    floorInst.computeBoundingSphere();
    rootGroup.add(floorInst);
    disposables.push(floorMat);
  }

  // Instanced Corridor Floors
  if (corridorCoords.length > 0) {
    const corrMat = new THREE.MeshStandardMaterial({
      map: tex.corridorMap,
      roughness: 0.68,
      metalness: 0.25,
    });
    const corrInst = new THREE.InstancedMesh(tilePlaneGeo, corrMat, corridorCoords.length);
    corrInst.receiveShadow = !isSoftwareGl;
    corridorCoords.forEach(([tx, ty], i) => {
      dummy.position.set(tx * TILE_SIZE, -0.09, ty * TILE_SIZE);
      dummy.updateMatrix();
      corrInst.setMatrixAt(i, dummy.matrix);
    });
    corrInst.computeBoundingSphere();
    rootGroup.add(corrInst);
    disposables.push(corrMat);
  }

  // Instanced Toxic Vat Pools
  if (toxicCoords.length > 0) {
    const toxMat = new THREE.MeshStandardMaterial({
      map: tex.toxicMap,
      emissiveMap: tex.toxicMap,
      emissive: new THREE.Color(0x4ade80),
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.1,
    });
    const toxInst = new THREE.InstancedMesh(tilePlaneGeo, toxMat, toxicCoords.length);
    toxicCoords.forEach(([tx, ty], i) => {
      dummy.position.set(tx * TILE_SIZE, -0.14, ty * TILE_SIZE);
      dummy.updateMatrix();
      toxInst.setMatrixAt(i, dummy.matrix);
    });
    toxInst.computeBoundingSphere();
    rootGroup.add(toxInst);
    disposables.push(toxMat);
  }

  // Indoor ceiling slabs for Floors 1-3 (Floor 4 is open-air Neo-Kyiv rooftop!)
  if (sector.floorNumber < 4) {
    const ceilCoords = [...floorCoords, ...corridorCoords, ...toxicCoords];
    if (ceilCoords.length > 0) {
      const ceilMat = new THREE.MeshStandardMaterial({
        map: tex.ceilingMap,
        color: 0x6f7680,
        roughness: 0.85,
        metalness: 0.2,
      });
      const ceilInst = new THREE.InstancedMesh(tilePlaneGeo, ceilMat, ceilCoords.length);
      ceilCoords.forEach(([tx, ty], i) => {
        dummy.position.set(tx * TILE_SIZE, WALL_HEIGHT + 0.09, ty * TILE_SIZE);
        dummy.updateMatrix();
        ceilInst.setMatrixAt(i, dummy.matrix);
      });
      ceilInst.computeBoundingSphere();
      rootGroup.add(ceilInst);
      disposables.push(ceilMat);
    }
  } else {
    // FLR 04 Brutalist Neo-Kyiv skyline backdrop towers with КИЇВ / ІНДУСТРІЯ neon signs
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x1a1e29, roughness: 0.88, metalness: 0.15 });
    const signMat = new THREE.MeshStandardMaterial({
      map: tex.kyivNeonMap,
      emissiveMap: tex.kyivNeonMap,
      emissive: new THREE.Color(0xff3b3b),
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    disposables.push(towerMat, signMat);

    const towerPositions: Array<[number, number, number, number]> = [
      [-18, -14, 14, 28],
      [62, -16, 16, 34],
      [126, 22, 14, 30],
      [-14, 88, 16, 26],
      [115, 118, 18, 36],
    ];
    for (const [tx, tz, w, h] of towerPositions) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), towerMat);
      tower.position.set(tx, h / 2 - 8, tz);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 4.2), signMat);
      sign.position.set(tx, h - 10, tz + w / 2 + 0.2);
      rootGroup.add(tower, sign);
    }
  }

  // Entry & Exit Freight Elevators
  const entryElev = buildElevatorGroup(false, tex);
  entryElev.position.set(sector.entrySpawn.x * TILE_SIZE, 0, sector.entrySpawn.y * TILE_SIZE);
  rootGroup.add(entryElev);

  const exitPos = new THREE.Vector3(
    sector.exitElevator.x * TILE_SIZE,
    0,
    sector.exitElevator.y * TILE_SIZE,
  );
  const exitElev = buildElevatorGroup(true, tex);
  exitElev.position.copy(exitPos);
  rootGroup.add(exitElev);

  // Doors
  for (const door of sector.doors) {
    const doorMesh = buildCorpSecDoor(tex, door.lockColor);
    doorMesh.position.set(door.tile.x * TILE_SIZE, 0, door.tile.y * TILE_SIZE);
    doorMesh.rotation.y = Math.PI / 2;
    rootGroup.add(doorMesh);
  }

  // Interactive Props (Health Stations, Terminals, Server Racks, Ammo Crates)
  for (const prop of sector.props) {
    const px = prop.tile.x * TILE_SIZE;
    const pz = prop.tile.y * TILE_SIZE;
    if (prop.propType === 'health_station') {
      const hs = buildHealthStation(tex);
      hs.position.set(px, 0, pz);
      rootGroup.add(hs);
      healthStations.push(new THREE.Vector3(px, 0, pz));

      const light = new THREE.PointLight(0x22c55e, 1.4, 7.5);
      light.position.set(px, 1.7, pz);
      rootGroup.add(light);
    } else if (prop.propType === 'terminal' || prop.propType === 'server_rack') {
      const term = buildServerTerminal(tex, prop.propType === 'server_rack');
      term.position.set(px, 0, pz);
      rootGroup.add(term);

      const light = new THREE.PointLight(0xf59e0b, 1.2, 6.5);
      light.position.set(px, 1.8, pz);
      rootGroup.add(light);
    } else if (prop.propType === 'ammo_crate') {
      const crate = buildAmmoCrate();
      crate.position.set(px, 0, pz);
      rootGroup.add(crate);
    }
  }

  // Ambient overhead lights in major rooms (capped for GPU/Software-WebGL smoothness)
  sector.rooms.slice(0, 6).forEach((room, idx) => {
    const light = new THREE.PointLight(
      idx === sector.rooms.length - 1 ? 0x22c55e : biomeCfg.keyLightHex,
      1.35,
      14,
    );
    light.position.set(room.center.x * TILE_SIZE, WALL_HEIGHT - 0.5, room.center.y * TILE_SIZE);
    rootGroup.add(light);
  });

  // Composite Enemy Actors
  sector.enemySpawns.forEach((spawn, idx) => {
    const model = buildEnemyModel(spawn.archetypeId);
    model.position.set(spawn.tile.x * TILE_SIZE, 0, spawn.tile.y * TILE_SIZE);
    model.rotation.y = (idx * 1.37) % (Math.PI * 2);
    rootGroup.add(model);
    enemyMeshes.push({ group: model, spawn, baseY: 0, phase: idx * 0.9 });
    animatedProps.push(model);
  });

  return {
    rootGroup,
    animatedProps,
    enemyMeshes,
    healthStations,
    exitPosition: exitPos,
    dispose: () => {
      rootGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      disposables.forEach((d) => d.dispose());
    },
  };
}
