/**
 * screenBezelDetector.js
 * Client-Edge Anti-Spoofing: Screen Bezel & Specular Reflection Detector
 * 
 * Analyzes video canvas regions immediately surrounding the face bounding box:
 * 1. Straight-Edge Detection: Detects sharp, straight rectangular borders characteristic of smartphone/tablet chassis.
 * 2. Glare & Specular Reflection: Identifies concentrated high-luminance specular hotspots typical of glass digitizer screens.
 * 
 * 100% Client-Side execution (Zero raw video/photos transmitted or stored).
 */

/**
 * Detects whether a phone/tablet screen bezel surrounds the face box
 * 
 * @param {HTMLCanvasElement|CanvasRenderingContext2D} canvasOrCtx
 * @param {{ x: number, y: number, width: number, height: number }} box - Face bounding box in canvas coordinates
 * @returns {{ bezelDetected: boolean, bezelConfidence: number, metrics: { edgeRatio: number, specularGlairs: number, borderContrast: number, maxHStreak: number, maxVStreak: number } }}
 */
export function detectScreenBezel(canvasOrCtx, box) {
  if (!canvasOrCtx || !box || box.width < 40 || box.height < 40) {
    return { bezelDetected: false, bezelConfidence: 0, metrics: { edgeRatio: 0, specularGlairs: 0, borderContrast: 0, maxHStreak: 0, maxVStreak: 0 } };
  }

  const ctx = canvasOrCtx.getContext ? canvasOrCtx.getContext('2d', { willReadFrequently: true }) : canvasOrCtx;
  if (!ctx || typeof ctx.getImageData !== 'function') {
    return { bezelDetected: false, bezelConfidence: 0, metrics: { edgeRatio: 0, specularGlairs: 0, borderContrast: 0, maxHStreak: 0, maxVStreak: 0 } };
  }

  const canvasWidth = ctx.canvas?.width || 640;
  const canvasHeight = ctx.canvas?.height || 480;

  // Outer collar region (expanded to 35% horizontally and 42% vertically to encompass phone edges)
  const marginX = Math.round(box.width * 0.35);
  const marginY = Math.round(box.height * 0.42);

  const collarX = Math.max(0, Math.round(box.x - marginX));
  const collarY = Math.max(0, Math.round(box.y - marginY));
  const collarW = Math.min(canvasWidth - collarX, Math.round(box.width + marginX * 2));
  const collarH = Math.min(canvasHeight - collarY, Math.round(box.height + marginY * 2));

  if (collarW < 30 || collarH < 30) {
    return { bezelDetected: false, bezelConfidence: 0, metrics: { edgeRatio: 0, specularGlairs: 0, borderContrast: 0, maxHStreak: 0, maxVStreak: 0 } };
  }

  let imgData;
  try {
    imgData = ctx.getImageData(collarX, collarY, collarW, collarH);
  } catch (e) {
    return { bezelDetected: false, bezelConfidence: 0, metrics: { edgeRatio: 0, specularGlairs: 0, borderContrast: 0, maxHStreak: 0, maxVStreak: 0 } };
  }

  const data = imgData.data;
  const w = collarW;
  const h = collarH;

  // Face bounding box coordinates relative to the collar crop
  const innerFaceX1 = Math.round(box.x - collarX);
  const innerFaceY1 = Math.round(box.y - collarY);
  const innerFaceX2 = Math.round(innerFaceX1 + box.width);
  const innerFaceY2 = Math.round(innerFaceY1 + box.height);

  let highContrastEdgeCount = 0;
  let maxHorizontalStreak = 0;
  let maxVerticalStreak = 0;
  let specularHotspots = 0;
  let totalCollarSamples = 0;
  let borderLuminanceSum = 0;

  // 1. Scan horizontal rows in the collar area outside the central face
  const step = 2; // Step 2 pixels for real-time 60 FPS performance
  for (let y = 1; y < h - 1; y += step) {
    const isYInFace = y >= innerFaceY1 && y <= innerFaceY2;
    let horizontalStreak = 0;

    for (let x = 1; x < w - 1; x += step) {
      const isXInFace = x >= innerFaceX1 && x <= innerFaceX2;

      // Only inspect the perimeter collar surrounding the face where the phone frame lives
      if (isYInFace && isXInFace) {
        horizontalStreak = 0;
        continue;
      }

      totalCollarSamples++;
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = (r * 299 + g * 587 + b * 114) / 1000;
      borderLuminanceSum += lum;

      // Specular glare detection on glass digitizer
      if (lum > 240 && r > 235 && g > 235 && b > 235) {
        specularHotspots++;
      }

      // Horizontal edge gradient (Sobel Y: top vs bottom neighbor)
      const topIdx = ((y - 1) * w + x) * 4;
      const botIdx = ((y + 1) * w + x) * 4;
      const lumTop = (data[topIdx] * 299 + data[topIdx + 1] * 587 + data[topIdx + 2] * 114) / 1000;
      const lumBot = (data[botIdx] * 299 + data[botIdx + 1] * 587 + data[botIdx + 2] * 114) / 1000;
      const gradY = Math.abs(lumTop - lumBot);

      // Vertical edge gradient (Sobel X: left vs right neighbor)
      const leftIdx = (y * w + (x - 1)) * 4;
      const rightIdx = (y * w + (x + 1)) * 4;
      const lumLeft = (data[leftIdx] * 299 + data[leftIdx + 1] * 587 + data[leftIdx + 2] * 114) / 1000;
      const lumRight = (data[rightIdx] * 299 + data[rightIdx + 1] * 587 + data[rightIdx + 2] * 114) / 1000;
      const gradX = Math.abs(lumLeft - lumRight);

      if (gradY > 32 || gradX > 32) {
        highContrastEdgeCount++;
        horizontalStreak++;
        if (horizontalStreak > maxHorizontalStreak) {
          maxHorizontalStreak = horizontalStreak;
        }
      } else {
        horizontalStreak = 0;
      }
    }
  }

  // 2. Scan vertical columns in the collar to detect portrait smartphone side bezels
  for (let x = 1; x < w - 1; x += step) {
    const isXInFace = x >= innerFaceX1 && x <= innerFaceX2;
    let verticalStreak = 0;

    for (let y = 1; y < h - 1; y += step) {
      const isYInFace = y >= innerFaceY1 && y <= innerFaceY2;
      if (isXInFace && isYInFace) {
        verticalStreak = 0;
        continue;
      }

      const leftIdx = (y * w + (x - 1)) * 4;
      const rightIdx = (y * w + (x + 1)) * 4;
      const lumLeft = (data[leftIdx] * 299 + data[leftIdx + 1] * 587 + data[leftIdx + 2] * 114) / 1000;
      const lumRight = (data[rightIdx] * 299 + data[rightIdx + 1] * 587 + data[rightIdx + 2] * 114) / 1000;
      const gradX = Math.abs(lumLeft - lumRight);

      const topIdx = ((y - 1) * w + x) * 4;
      const botIdx = ((y + 1) * w + x) * 4;
      const lumTop = (data[topIdx] * 299 + data[topIdx + 1] * 587 + data[topIdx + 2] * 114) / 1000;
      const lumBot = (data[botIdx] * 299 + data[botIdx + 1] * 587 + data[botIdx + 2] * 114) / 1000;
      const gradY = Math.abs(lumTop - lumBot);

      if (gradX > 32 || gradY > 32) {
        verticalStreak++;
        if (verticalStreak > maxVerticalStreak) {
          maxVerticalStreak = verticalStreak;
        }
      } else {
        verticalStreak = 0;
      }
    }
  }

  const borderEdgeRatio = totalCollarSamples > 0 ? (highContrastEdgeCount / totalCollarSamples) : 0;
  const avgBorderLum = totalCollarSamples > 0 ? (borderLuminanceSum / totalCollarSamples) : 128;
  const specularRatio = totalCollarSamples > 0 ? (specularHotspots / totalCollarSamples) : 0;

  // Continuous straight border: phone edge must span substantial portion (> 28% of collar dimension)
  const hasContinuousHorizontalBezel = maxHorizontalStreak > (w / step * 0.28);
  const hasContinuousVerticalBezel = maxVerticalStreak > (h / step * 0.28);
  const hasDualAxisChassis = hasContinuousHorizontalBezel && hasContinuousVerticalBezel;
  const hasSingleLongEdge = maxHorizontalStreak > (w / step * 0.45) || maxVerticalStreak > (h / step * 0.45);

  // Confidence scoring:
  // Legitimate phone chassis presents dual-axis rectangular edges (both vertical & horizontal)
  // Background furniture (doors, bookshelves, walls) only presents a single vertical or horizontal line
  let bezelConfidence = 0.0;
  if (hasDualAxisChassis) {
    bezelConfidence += 0.65; // Rectangular phone screen chassis corner
  } else if (hasSingleLongEdge && borderEdgeRatio > 0.14) {
    bezelConfidence += 0.35; // Single prominent line with high border contrast
  }

  if (borderEdgeRatio > 0.12) bezelConfidence += 0.20;
  if (specularRatio > 0.02 || specularHotspots >= 6) bezelConfidence += 0.20;

  bezelConfidence = Math.min(1.0, Math.max(0.0, bezelConfidence));

  // Flag as detected screen bezel if confidence >= 0.55
  const bezelDetected = bezelConfidence >= 0.55;

  return {
    bezelDetected,
    bezelConfidence: Math.round(bezelConfidence * 100) / 100,
    metrics: {
      edgeRatio: Math.round(borderEdgeRatio * 1000) / 1000,
      specularGlairs: specularHotspots,
      borderContrast: Math.round(avgBorderLum),
      maxHStreak: maxHorizontalStreak,
      maxVStreak: maxVerticalStreak,
    }
  };
}
