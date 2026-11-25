/**
 * passiveTextureAnalysis.js
 * Client-Edge Anti-Spoofing: High-Frequency Texture & Moiré Analysis
 * 
 * Inspects localized facial pixel gradients to differentiate:
 * - Natural Human Skin: Soft diffuse scattering, organic micro-texture, gradual gradient falloffs.
 * - Digital Screens: Periodic high-frequency pixel array grids (Moiré interference) and color gamut clipping.
 * - Paper Prints: Halftone print dots, flat specular response, and uniform high-frequency absorption.
 * 
 * 100% Client-Side execution (Zero raw video/photos transmitted or stored).
 */

/**
 * Analyzes facial texture for screen Moiré patterns and synthetic uniformity
 * 
 * @param {HTMLCanvasElement|CanvasRenderingContext2D} canvasOrCtx
 * @param {{ x: number, y: number, width: number, height: number }} faceBox
 * @returns {{ textureScore: number, spoofRisk: 'LOW' | 'SUSPECTED_SCREEN' | 'SUSPECTED_PRINT', moireIndex: number, laplacianVar: number }}
 */
export function analyzeFaceTexture(canvasOrCtx, faceBox) {
  if (!canvasOrCtx || !faceBox || faceBox.width < 40 || faceBox.height < 40) {
    return { textureScore: 50, spoofRisk: 'LOW', moireIndex: 0, laplacianVar: 0 };
  }

  const ctx = canvasOrCtx.getContext ? canvasOrCtx.getContext('2d', { willReadFrequently: true }) : canvasOrCtx;
  if (!ctx || typeof ctx.getImageData !== 'function') {
    return { textureScore: 50, spoofRisk: 'LOW', moireIndex: 0, laplacianVar: 0 };
  }

  // Focus on the central 60% of the face (forehead, nose, cheeks) to avoid background hair/edges
  const cropW = Math.round(faceBox.width * 0.60);
  const cropH = Math.round(faceBox.height * 0.60);
  const cropX = Math.round(faceBox.x + faceBox.width * 0.20);
  const cropY = Math.round(faceBox.y + faceBox.height * 0.20);

  if (cropW < 20 || cropH < 20) {
    return { textureScore: 50, spoofRisk: 'LOW', moireIndex: 0, laplacianVar: 0 };
  }

  let imgData;
  try {
    imgData = ctx.getImageData(cropX, cropY, cropW, cropH);
  } catch (e) {
    return { textureScore: 50, spoofRisk: 'LOW', moireIndex: 0, laplacianVar: 0 };
  }

  const data = imgData.data;
  const w = cropW;
  const h = cropH;

  // 1. Compute Laplacian variance over central facial region
  let sumLap = 0;
  let sumLapSq = 0;
  let count = 0;

  // 2. High-Frequency Moiré Grid Step Detection (Pixel grid periodicity)
  let periodicHighFreqPeaks = 0;
  let prevRowGradient = 0;

  // Step by 2 pixels to keep 60 FPS real-time performance
  const step = 2;

  for (let y = 1; y < h - 1; y += step) {
    let rowFreqChanges = 0;

    for (let x = 1; x < w - 1; x += step) {
      const idx = (y * w + x) * 4;
      const lumCenter = (data[idx] * 299 + data[idx + 1] * 587 + data[idx + 2] * 114) / 1000;

      const top = ((y - 1) * w + x) * 4;
      const bot = ((y + 1) * w + x) * 4;
      const left = (y * w + (x - 1)) * 4;
      const right = (y * w + (x + 1)) * 4;

      const lumTop = (data[top] * 299 + data[top + 1] * 587 + data[top + 2] * 114) / 1000;
      const lumBot = (data[bot] * 299 + data[bot + 1] * 587 + data[bot + 2] * 114) / 1000;
      const lumLeft = (data[left] * 299 + data[left + 1] * 587 + data[left + 2] * 114) / 1000;
      const lumRight = (data[right] * 299 + data[right + 1] * 587 + data[right + 2] * 114) / 1000;

      // 4-neighbor discrete Laplacian: L = 4*Center - Top - Bot - Left - Right
      const lap = 4 * lumCenter - lumTop - lumBot - lumLeft - lumRight;
      sumLap += lap;
      sumLapSq += lap * lap;
      count++;

      // Alternating high-frequency spikes (Moiré interference stripes across scanlines)
      if (Math.abs(lumCenter - lumLeft) > 16 && Math.abs(lumCenter - lumRight) > 16) {
        rowFreqChanges++;
      }
    }

    if (rowFreqChanges > (w / step) * 0.35) {
      periodicHighFreqPeaks++;
    }
  }

  const meanLap = count > 0 ? (sumLap / count) : 0;
  const laplacianVariance = count > 0 ? ((sumLapSq / count) - (meanLap * meanLap)) : 0;
  const moireIndex = count > 0 ? (periodicHighFreqPeaks / (h / step)) : 0;

  // Determine risk classification:
  // - Moiré index (> 0.28) or moderate Moiré with high-frequency noise strongly indicates a phone/monitor pixel grid.
  // - Extremely low Laplacian (< 5.5) under adequate resolution indicates a matte print or heavily blurred 2D photo.
  let spoofRisk = 'LOW';
  let textureScore = 85; // Baseline high trust

  if (moireIndex >= 0.28 || (moireIndex >= 0.20 && laplacianVariance > 25)) {
    spoofRisk = 'SUSPECTED_SCREEN';
    textureScore = Math.max(10, Math.round(35 - moireIndex * 30));
  } else if (laplacianVariance < 5.5 && faceBox.width > 90) {
    spoofRisk = 'SUSPECTED_PRINT';
    textureScore = Math.max(15, Math.round(40 - (6 - laplacianVariance) * 5));
  } else if (moireIndex > 0.18) {
    textureScore = Math.round(70 - (moireIndex - 0.18) * 100);
  }

  return {
    textureScore: Math.min(100, Math.max(0, textureScore)),
    spoofRisk,
    moireIndex: Math.round(moireIndex * 1000) / 1000,
    laplacianVar: Math.round(laplacianVariance * 10) / 10,
  };
}

