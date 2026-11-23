import * as THREE from 'three';
import type { SectorBiome } from './procGenMirror';

export interface RetroTextureSet {
  wallMap: THREE.Texture;
  floorMap: THREE.Texture;
  corridorMap: THREE.Texture;
  ceilingMap: THREE.Texture;
  toxicMap: THREE.Texture;
  hazardStripeMap: THREE.Texture;
  healthStationMap: THREE.Texture;
  serverScreenMap: THREE.Texture;
  corpSecDoorMap: THREE.Texture;
  kyivNeonMap: THREE.Texture;
  dispose: () => void;
}

function configureRetroTexture(tex: THREE.Texture, maxAniso: number, repeatX = 1, repeatY = 1): THREE.Texture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function buildConcreteWallTexture(biome: SectorBiome, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const base =
    biome === 'SEWER_PIPES'
      ? '#3d4540'
      : biome === 'TOXIC_REACTOR'
        ? '#3e4437'
        : biome === 'CORPSEC_HUB'
          ? '#42474e'
          : '#2f3442';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 128);

  // Concrete panel seams & pixel grime
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const n = ((x * 73856093) ^ (y * 19349663)) & 31;
      if (n < 7) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(x, y, 4, 4);
      } else if (n > 26) {
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x, y, 4, 4);
      }
    }
  }

  ctx.strokeStyle = '#1b1f24';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 128);
  ctx.stroke();

  // Hazard trim at wall base
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? '#d99b18' : '#181a1d';
    ctx.fillRect(x, 114, 16, 14);
  }

  // Rust streaks
  ctx.fillStyle = 'rgba(130, 62, 28, 0.35)';
  ctx.fillRect(28, 12, 6, 48);
  ctx.fillRect(92, 6, 4, 34);

  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

function buildMetalGrateFloor(biome: SectorBiome, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = biome === 'SKYBRIDGE_ROOF' ? '#232833' : '#262b30';
  ctx.fillRect(0, 0, 128, 128);

  // Grating cross-hatch
  ctx.fillStyle = '#14171a';
  for (let y = 8; y < 120; y += 12) {
    for (let x = 8; x < 120; x += 12) {
      ctx.fillRect(x, y, 8, 8);
    }
  }
  ctx.strokeStyle = '#474f59';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 124, 124);
  ctx.fillStyle = '#6b4228';
  ctx.fillRect(10, 10, 18, 6);
  ctx.fillRect(94, 104, 22, 8);

  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

function buildCorridorFloor(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#33363b';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) {
    for (let x = 0; x < 128; x += 32) {
      ctx.strokeStyle = '#1d2024';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, 30, 30);
    }
  }
  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

function buildToxicVatTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#2b6e19';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#5bd92b';
  for (let i = 0; i < 18; i++) {
    const bx = (i * 37) % 112;
    const by = (i * 53) % 112;
    ctx.fillRect(bx, by, 10, 10);
  }
  ctx.fillStyle = '#9dff66';
  ctx.fillRect(24, 24, 12, 12);
  ctx.fillRect(84, 72, 14, 14);
  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

function buildHazardTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = '#181a1d';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#e6a817';
  for (let i = -64; i < 128; i += 24) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 12, 0);
    ctx.lineTo(i - 20, 64);
    ctx.lineTo(i - 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

function buildHealthStationScreen(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#121a1d';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#3c4952';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.fillStyle = '#ef4444';
  ctx.font = 'bold 13px monospace';
  ctx.fillText('HEALTH STATION', 10, 24);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(54, 38, 20, 52);
  ctx.fillRect(38, 54, 52, 20);
  ctx.fillStyle = '#86efac';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('USE: [E] READY', 14, 110);
  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

function buildServerScreen(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#1a1106';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#784812';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('DANGER //', 14, 30);
  ctx.fillText('HIGH VOLTAGE', 14, 50);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText('SERVER_7 // ERR', 14, 78);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(14, 96, 98, 10);
  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

function buildCorpSecDoor(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#333840';
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? '#d99b18' : '#181a1d';
    ctx.fillRect(x, 0, 16, 10);
    ctx.fillRect(x, 118, 16, 10);
  }
  ctx.strokeStyle = '#9ca3af';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 56, 22, 0.4, Math.PI * 2 - 0.4);
  ctx.stroke();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('CorpSec', 30, 98);
  ctx.fillStyle = '#181a1d';
  ctx.fillRect(62, 10, 4, 108);
  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

function buildKyivNeonTexture(maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = '#141720';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#ff3b3b';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('КИЇВ', 20, 44);
  ctx.font = 'bold 24px monospace';
  ctx.fillStyle = '#f87171';
  ctx.fillText('ІНДУСТРІЯ', 20, 78);
  return configureRetroTexture(new THREE.CanvasTexture(c), maxAniso) as THREE.CanvasTexture;
}

/**
 * Generates biome-matched retro pixel textures and asynchronously upgrades wall/floor maps
 * by slicing the uploaded Neo-Kyiv pixel-art texture atlas once loaded.
 */
export function createRetroTextureSet(biome: SectorBiome, renderer: THREE.WebGLRenderer): RetroTextureSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const wallMap = buildConcreteWallTexture(biome, maxAniso);
  const floorMap = buildMetalGrateFloor(biome, maxAniso);
  const corridorMap = buildCorridorFloor(maxAniso);
  const ceilingMap = buildCorridorFloor(maxAniso);
  const toxicMap = buildToxicVatTexture(maxAniso);
  const hazardStripeMap = buildHazardTexture(maxAniso);
  const healthStationMap = buildHealthStationScreen(maxAniso);
  const serverScreenMap = buildServerScreen(maxAniso);
  const corpSecDoorMap = buildCorpSecDoor(maxAniso);
  const kyivNeonMap = buildKyivNeonTexture(maxAniso);

  // Enhance walls/floors from uploaded Neo-Kyiv pixel atlas without risking 404 or blank frames
  const atlasImg = new Image();
  atlasImg.crossOrigin = 'anonymous';
  atlasImg.onload = () => {
    const patchTile = (
      target: THREE.CanvasTexture,
      sxNorm: number,
      syNorm: number,
      swNorm: number,
      shNorm: number,
    ) => {
      const canvas = target.image as HTMLCanvasElement;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        atlasImg,
        atlasImg.width * sxNorm,
        atlasImg.height * syNorm,
        atlasImg.width * swNorm,
        atlasImg.height * shNorm,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      target.needsUpdate = true;
    };

    if (biome === 'SEWER_PIPES') {
      patchTile(wallMap, 0.01, 0.14, 0.08, 0.14);
      patchTile(floorMap, 0.09, 0.29, 0.08, 0.14);
    } else if (biome === 'TOXIC_REACTOR') {
      patchTile(wallMap, 0.25, 0.01, 0.08, 0.13);
      patchTile(floorMap, 0.17, 0.29, 0.08, 0.14);
    } else if (biome === 'CORPSEC_HUB') {
      patchTile(wallMap, 0.17, 0.01, 0.08, 0.13);
      patchTile(floorMap, 0.25, 0.29, 0.08, 0.14);
    } else {
      patchTile(wallMap, 0.09, 0.01, 0.08, 0.13);
      patchTile(floorMap, 0.33, 0.29, 0.08, 0.14);
    }
  };
  atlasImg.src = '/assets/aistudio/Gemini_Generated_Image_h6ltkuh6ltkuh6lt_bbf891be.jpg';

  const allTextures: THREE.Texture[] = [
    wallMap,
    floorMap,
    corridorMap,
    ceilingMap,
    toxicMap,
    hazardStripeMap,
    healthStationMap,
    serverScreenMap,
    corpSecDoorMap,
    kyivNeonMap,
  ];

  return {
    wallMap,
    floorMap,
    corridorMap,
    ceilingMap,
    toxicMap,
    hazardStripeMap,
    healthStationMap,
    serverScreenMap,
    corpSecDoorMap,
    kyivNeonMap,
    dispose: () => {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
