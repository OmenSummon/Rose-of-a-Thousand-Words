import * as THREE from 'three';
import { LANGUAGES, SRIJITA_HEART_INDEX, SRIJITA_HEART_PHRASE } from '../data/languages.js';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 16; // 128 cells (0..116 = 117 languages, 117 = Srijita heart phrase)

const MULTI_SCRIPT_FONT_STACK = [
  '"Noto Sans"',
  '"Noto Sans Bengali"',
  '"Noto Sans Devanagari"',
  '"Noto Sans Arabic"',
  '"Noto Sans Hebrew"',
  '"Noto Sans JP"',
  '"Noto Sans KR"',
  '"Noto Sans SC"',
  '"Noto Sans TC"',
  '"Noto Sans Thai"',
  '"Noto Sans Tamil"',
  '"Noto Sans Telugu"',
  '"Noto Sans Kannada"',
  '"Noto Sans Malayalam"',
  '"Noto Sans Gujarati"',
  '"Noto Sans Gurmukhi"',
  '"Noto Sans Oriya"',
  '"Noto Sans Sinhala"',
  '"Noto Sans Ethiopic"',
  '"Noto Sans Georgian"',
  '"Noto Sans Armenian"',
  '"Noto Sans Myanmar"',
  '"Noto Sans Khmer"',
  '"Noto Sans Lao"',
  '"Nirmala UI"',
  '"Segoe UI"',
  '"Microsoft YaHei"',
  '"Malgun Gothic"',
  '"Yu Gothic"',
  '"Leelawadee UI"',
  '"Ebrima"',
  '"Nyala"',
  '"Gadugi"',
  'system-ui',
  'sans-serif',
].join(', ');

const SRIJITA_FONT_STACK = [
  '"Cormorant Garamond"',
  '"Playfair Display"',
  '"Georgia"',
  '"Times New Roman"',
  MULTI_SCRIPT_FONT_STACK,
].join(', ');

const INF = 1e12;

/**
 * 1D squared Euclidean distance transform (Felzenszwalb & Huttenlocher).
 */
function edt1d(grid, offset, stride, length, f, v, z) {
  for (let i = 0; i < length; i++) {
    f[i] = grid[offset + i * stride];
  }

  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;

  for (let q = 1; q < length; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (k > 0 && s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }

  k = 0;
  for (let q = 0; q < length; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    grid[offset + q * stride] = dx * dx + f[v[k]];
  }
}

/**
 * 2D Euclidean distance transform over a tight sub-rectangle (w x h).
 */
function edt2d(data, width, height, f, v, z) {
  for (let x = 0; x < width; x++) {
    edt1d(data, x, width, height, f, v, z);
  }
  for (let y = 0; y < height; y++) {
    edt1d(data, y * width, 1, width, f, v, z);
  }
}

/**
 * Fits a phrase cleanly inside a cell with generous margin for the SDF spread.
 */
function fitPhraseFont(ctx, phrase, maxWidth, maxHeight, fontFamily, weight = 600, italic = false) {
  let fontSize = Math.floor(maxHeight * 0.56);
  const minSize = Math.max(12, Math.floor(maxHeight * 0.18));
  const prefix = italic ? 'italic ' : '';

  while (fontSize > minSize) {
    ctx.font = `${prefix}${weight} ${fontSize}px ${fontFamily}`;
    const metrics = ctx.measureText(phrase);
    const measuredHeight =
      (metrics.actualBoundingBoxAscent || fontSize * 0.8) +
      (metrics.actualBoundingBoxDescent || fontSize * 0.25);

    if (metrics.width <= maxWidth && measuredHeight <= maxHeight) {
      break;
    }
    fontSize -= 2;
  }

  ctx.font = `${prefix}${weight} ${fontSize}px ${fontFamily}`;
}

let cachedAtlasBuffer = null;

/**
 * Builds a single shared RGBA DataTexture atlas containing all 117 "I love you" phrases
 * plus Srijita's heart phrase (index 117):
 *   - RGB channels: Signed Distance Field (0.5 = glyph edge) for razor-sharp close-up zoom
 *   - Alpha channel: Crisp mipmapped coverage for smooth flicker-free overview rendering
 */
export function createTextAtlas(maxTextureSize = 4096, maxAnisotropy = 4) {
  const useHighRes = maxTextureSize >= 4096;
  const atlasWidth = useHighRes ? 4096 : 2048;
  const atlasHeight = useHighRes ? 2048 : 1024;

  const cellWidth = atlasWidth / ATLAS_COLS;   // 512 or 256
  const cellHeight = atlasHeight / ATLAS_ROWS; // 128 or 64

  if (
    cachedAtlasBuffer &&
    cachedAtlasBuffer.atlasWidth === atlasWidth &&
    cachedAtlasBuffer.atlasHeight === atlasHeight
  ) {
    const texture = new THREE.DataTexture(
      cachedAtlasBuffer.atlasData,
      atlasWidth,
      atlasHeight,
      THREE.RGBAFormat
    );
    texture.colorSpace = THREE.NoColorSpace;
    texture.premultiplyAlpha = false;
    texture.flipY = false;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = Math.min(8, maxAnisotropy || 4);
    texture.needsUpdate = true;

    return {
      texture,
      cols: ATLAS_COLS,
      rows: ATLAS_ROWS,
      cellAspect: cellWidth / cellHeight,
    };
  }

  const sdfSpread = useHighRes ? 10 : 6;
  const pad = sdfSpread + 2;

  // Reusable scratch canvas for crisp text rasterization (zero shadowBlur smear)
  const cellCanvas = document.createElement('canvas');
  cellCanvas.width = cellWidth;
  cellCanvas.height = cellHeight;
  const ctx = cellCanvas.getContext('2d', { alpha: true, willReadFrequently: true });
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Reusable EDT scratch buffers
  const maxDim = Math.max(cellWidth, cellHeight);
  const f = new Float64Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float64Array(maxDim + 1);
  const gridOuter = new Float64Array(cellWidth * cellHeight);
  const gridInner = new Float64Array(cellWidth * cellHeight);

  const atlasData = new Uint8Array(atlasWidth * atlasHeight * 4);

  const renderCellToAtlas = (index, phrase, isAccent = false) => {
    const col = index % ATLAS_COLS;
    const row = Math.floor(index / ATLAS_COLS);
    const dstOriginX = col * cellWidth;
    const dstOriginY = row * cellHeight;

    ctx.clearRect(0, 0, cellWidth, cellHeight);
    if (isAccent) {
      fitPhraseFont(ctx, phrase, cellWidth * 0.84, cellHeight * 0.66, SRIJITA_FONT_STACK, 700, true);
    } else {
      fitPhraseFont(ctx, phrase, cellWidth * 0.84, cellHeight * 0.64, MULTI_SCRIPT_FONT_STACK, 600, false);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(phrase, cellWidth * 0.5, cellHeight * 0.5);

    const imgData = ctx.getImageData(0, 0, cellWidth, cellHeight).data;

    // Find tight glyph bounding box so EDT only scans active pixels
    let minX = cellWidth;
    let minY = cellHeight;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < cellHeight; y++) {
      const rowOff = y * cellWidth;
      for (let x = 0; x < cellWidth; x++) {
        if (imgData[(rowOff + x) * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX) return;

    const bx0 = Math.max(0, minX - pad);
    const by0 = Math.max(0, minY - pad);
    const bx1 = Math.min(cellWidth - 1, maxX + pad);
    const by1 = Math.min(cellHeight - 1, maxY + pad);
    const bw = bx1 - bx0 + 1;
    const bh = by1 - by0 + 1;

    for (let y = 0; y < bh; y++) {
      const srcY = by0 + y;
      for (let x = 0; x < bw; x++) {
        const srcX = bx0 + x;
        const a = imgData[(srcY * cellWidth + srcX) * 4 + 3] / 255;
        const idx = y * bw + x;

        if (a >= 0.996) {
          gridOuter[idx] = 0;
          gridInner[idx] = INF;
        } else if (a <= 0.004) {
          gridOuter[idx] = INF;
          gridInner[idx] = 0;
        } else {
          const dOut = Math.max(0, 0.5 - a);
          const dIn = Math.max(0, a - 0.5);
          gridOuter[idx] = dOut * dOut;
          gridInner[idx] = dIn * dIn;
        }
      }
    }

    edt2d(gridOuter, bw, bh, f, v, z);
    edt2d(gridInner, bw, bh, f, v, z);

    for (let y = 0; y < bh; y++) {
      const dstY = dstOriginY + by0 + y;
      for (let x = 0; x < bw; x++) {
        const dstX = dstOriginX + bx0 + x;
        const idx = y * bw + x;
        const sd = Math.sqrt(gridOuter[idx]) - Math.sqrt(gridInner[idx]);
        const sdfNorm = Math.max(0, Math.min(1, 0.5 - sd / sdfSpread));
        const sdfByte = Math.round(sdfNorm * 255);
        const alphaByte = imgData[((by0 + y) * cellWidth + (bx0 + x)) * 4 + 3];

        const outIdx = (dstY * atlasWidth + dstX) * 4;
        atlasData[outIdx] = sdfByte;
        atlasData[outIdx + 1] = sdfByte;
        atlasData[outIdx + 2] = sdfByte;
        atlasData[outIdx + 3] = alphaByte;
      }
    }
  };

  for (let i = 0; i < LANGUAGES.length; i++) {
    renderCellToAtlas(i, LANGUAGES[i].phrase, false);
  }
  renderCellToAtlas(SRIJITA_HEART_INDEX, SRIJITA_HEART_PHRASE, true);

  cachedAtlasBuffer = {
    atlasData,
    atlasWidth,
    atlasHeight,
  };

  const texture = new THREE.DataTexture(atlasData, atlasWidth, atlasHeight, THREE.RGBAFormat);
  texture.colorSpace = THREE.NoColorSpace;
  texture.premultiplyAlpha = false;
  texture.flipY = false;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.min(8, maxAnisotropy || 4);
  texture.needsUpdate = true;

  return {
    texture,
    cols: ATLAS_COLS,
    rows: ATLAS_ROWS,
    cellAspect: cellWidth / cellHeight,
  };
}
