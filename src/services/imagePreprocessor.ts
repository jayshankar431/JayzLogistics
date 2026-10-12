/**
 * Computer Vision Image Preprocessing Pipeline for Barcode, QR, and OCR Decoding
 * Optimized for mobile web browsers, canvas manipulation, and low-memory execution.
 */

/**
 * Creates an in-memory offscreen HTMLCanvasElement
 */
export function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/**
 * Converts image/canvas pixels to grayscale with ITU-R BT.601 luma coefficients
 * and normalizes contrast stretching between min and max dynamic range percentiles.
 */
export function grayscaleAndContrastStretch(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const len = data.length;

  // 1. Calculate luminance and compute histogram
  const histogram = new Int32Array(256);
  const grayBuffer = new Uint8Array(len / 4);

  let p = 0;
  for (let i = 0; i < len; i += 4) {
    // 0.299 * R + 0.587 * G + 0.114 * B
    const gray = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    grayBuffer[p] = gray;
    histogram[gray]++;
    p++;
  }

  // 2. Compute 2nd and 98th percentile for robust contrast clipping (avoids noise saturation)
  const totalPixels = len / 4;
  const lowThresholdCount = Math.round(totalPixels * 0.02);
  const highThresholdCount = Math.round(totalPixels * 0.98);

  let accumulated = 0;
  let minGray = 0;
  let maxGray = 255;

  for (let i = 0; i < 256; i++) {
    accumulated += histogram[i];
    if (minGray === 0 && accumulated >= lowThresholdCount) {
      minGray = i;
    }
    if (accumulated >= highThresholdCount) {
      maxGray = i;
      break;
    }
  }

  const range = Math.max(1, maxGray - minGray);
  const scale = 255 / range;

  // 3. Apply stretched grayscale
  p = 0;
  for (let i = 0; i < len; i += 4) {
    const raw = grayBuffer[p++];
    let stretched = Math.round((raw - minGray) * scale);
    if (stretched < 0) stretched = 0;
    else if (stretched > 255) stretched = 255;

    data[i] = stretched;
    data[i + 1] = stretched;
    data[i + 2] = stretched;
    // Keep alpha intact
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * High-performance windowed adaptive thresholding (binarization).
 * Essential for thermal courier labels with uneven print density, shadows, and plastic flyer glare.
 */
export function adaptiveThreshold(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  windowSize = 25,
  cOffset = 7
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // 1. Build grayscale array
  const gray = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    gray[j] = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
  }

  // 2. Build Integral Image (Summed-Area Table) in O(N)
  const integral = new Float64Array((width + 1) * (height + 1));
  const intW = width + 1;

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const yOffset = (y + 1) * intW;
    const prevYOffset = y * intW;
    const grayYOffset = y * width;

    for (let x = 0; x < width; x++) {
      rowSum += gray[grayYOffset + x];
      integral[yOffset + (x + 1)] = integral[prevYOffset + (x + 1)] + rowSum;
    }
  }

  // 3. Binarize by comparing pixel to local neighborhood mean minus constant C
  const halfWin = Math.floor(windowSize / 2);

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - halfWin);
    const y1 = Math.min(height, y + halfWin + 1);
    const grayRowOffset = y * width;
    const dataRowOffset = y * width * 4;

    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - halfWin);
      const x1 = Math.min(width, x + halfWin + 1);
      const count = (x1 - x0) * (y1 - y0);

      // Sum from integral image: D - B - C + A
      const sum =
        integral[y1 * intW + x1] -
        integral[y0 * intW + x1] -
        integral[y1 * intW + x0] +
        integral[y0 * intW + x0];

      const threshold = (sum / count) - cOffset;
      const val = gray[grayRowOffset + x] < threshold ? 0 : 255;

      const idx = dataRowOffset + x * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * 3x3 Sharpening filter to recover crisp bar edges from motion-blurred or soft camera frames
 */
export function sharpenKernel(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);

  // Kernel: [0, -1, 0, -1, 5, -1, 0, -1, 0]
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;

      for (let c = 0; c < 3; c++) {
        const top = ((y - 1) * width + x) * 4 + c;
        const bottom = ((y + 1) * width + x) * 4 + c;
        const left = (y * width + (x - 1)) * 4 + c;
        const right = (y * width + (x - 1)) * 4 + c;
        const center = idx + c;

        const val =
          5 * src[center] - src[top] - src[bottom] - src[left] - src[right];
        out[idx + c] = Math.min(255, Math.max(0, val));
      }
    }
  }

  imgData.data.set(out);
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Rotates an input canvas by 90, 180, or 270 degrees.
 * Barcode decoders in 1D scan along horizontal lines; a vertical barcode on a parcel
 * cannot be decoded without 90-degree rotation.
 */
export function rotateCanvas(
  sourceCanvas: HTMLCanvasElement,
  degrees: 90 | 180 | 270
): HTMLCanvasElement {
  const isPerpendicular = degrees === 90 || degrees === 270;
  const targetW = isPerpendicular ? sourceCanvas.height : sourceCanvas.width;
  const targetH = isPerpendicular ? sourceCanvas.width : sourceCanvas.height;

  const target = createOffscreenCanvas(targetW, targetH);
  const ctx = target.getContext('2d');
  if (!ctx) return sourceCanvas;

  ctx.save();
  ctx.translate(targetW / 2, targetH / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
  ctx.restore();

  return target;
}

/**
 * Crops a specified bounding rectangle from a source canvas or image
 */
export function cropRegion(
  source: CanvasImageSource,
  x: number,
  y: number,
  width: number,
  height: number
): HTMLCanvasElement {
  const cropCanvas = createOffscreenCanvas(width, height);
  const ctx = cropCanvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, x, y, width, height, 0, 0, width, height);
  }
  return cropCanvas;
}

/**
 * Bilinear upscale to normalize low-resolution cropped regions for OCR (target min ~300 DPI text)
 */
export function upscaleBilinear(
  sourceCanvas: HTMLCanvasElement,
  scaleFactor: number
): HTMLCanvasElement {
  if (scaleFactor <= 1) return sourceCanvas;

  const targetW = Math.round(sourceCanvas.width * scaleFactor);
  const targetH = Math.round(sourceCanvas.height * scaleFactor);

  const target = createOffscreenCanvas(targetW, targetH);
  const ctx = target.getContext('2d');
  if (!ctx) return sourceCanvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, targetW, targetH);

  return target;
}

/**
 * Inverts canvas colors (white-on-black <-> black-on-white)
 */
export function invertColors(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const len = data.length;

  for (let i = 0; i < len; i += 4) {
    data[i] = 255 - data[i];
    data[i + 1] = 255 - data[i + 1];
    data[i + 2] = 255 - data[i + 2];
  }

  ctx.putImageData(imgData, 0, 0);
}
