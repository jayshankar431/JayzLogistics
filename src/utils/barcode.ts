import JsBarcode from 'jsbarcode';

export interface BarcodeRenderOptions {
  format?: 'CODE128' | 'CODE39' | 'EAN13';
  width?: number;
  height?: number;
  displayValue?: boolean;
  fontSize?: number;
  margin?: number;
  background?: string;
  lineColor?: string;
}

/**
 * Render barcode onto an HTML Canvas element
 */
export function renderBarcodeToCanvas(
  canvas: HTMLCanvasElement,
  value: string,
  options: BarcodeRenderOptions = {}
): boolean {
  if (!canvas || !value) return false;

  const {
    format = 'CODE128',
    width = 2,
    height = 80,
    displayValue = true,
    fontSize = 16,
    margin = 10,
    background = '#FFFFFF',
    lineColor = '#000000'
  } = options;

  try {
    JsBarcode(canvas, value.trim().toUpperCase(), {
      format,
      width,
      height,
      displayValue,
      fontSize,
      font: 'monospace',
      textMargin: 6,
      margin,
      background,
      lineColor,
      valid: (valid) => {
        if (!valid) {
          console.warn('Invalid barcode value for format', format, value);
        }
      }
    });
    return true;
  } catch (err) {
    console.error('Failed to render barcode to canvas:', err);
    return false;
  }
}

/**
 * Render barcode onto an SVG element
 */
export function renderBarcodeToSvg(
  svg: SVGSVGElement,
  value: string,
  options: BarcodeRenderOptions = {}
): boolean {
  if (!svg || !value) return false;

  const {
    format = 'CODE128',
    width = 2,
    height = 80,
    displayValue = true,
    fontSize = 16,
    margin = 10,
    background = '#FFFFFF',
    lineColor = '#000000'
  } = options;

  try {
    JsBarcode(svg, value.trim().toUpperCase(), {
      format,
      width,
      height,
      displayValue,
      fontSize,
      font: 'monospace',
      textMargin: 6,
      margin,
      background,
      lineColor
    });
    return true;
  } catch (err) {
    console.error('Failed to render barcode to SVG:', err);
    return false;
  }
}

/**
 * Export barcode canvas as high-resolution PNG blob
 */
export async function getBarcodeBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob);
    }, 'image/png');
  });
}

/**
 * Trigger download of the barcode as PNG file
 */
export function downloadBarcodePng(canvas: HTMLCanvasElement, filename: string): void {
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = `${filename}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Trigger download of SVG element as vector file
 */
export function downloadBarcodeSvg(svg: SVGSVGElement, filename: string): void {
  if (!svg) return;
  const serializer = new XMLSerializer();
  let source = serializer.serializeToString(svg);
  if (!source.match(/^<svg[^>]+xmlns="http\:\/\/www\.w3\.org\/2000\/svg"/)) {
    source = source.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = `${filename}.svg`;
  link.href = url;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Share barcode using Web Share API or fallback to clipboard
 */
export async function shareBarcode(
  canvas: HTMLCanvasElement,
  trackingId: string
): Promise<{ shared: boolean; method: 'web-share' | 'clipboard' }> {
  const title = `Parcel Barcode: ${trackingId}`;
  const text = `Flipkart / Ekart Tracking ID: ${trackingId}`;

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      const blob = await getBarcodeBlob(canvas);
      if (blob && navigator.canShare && navigator.canShare({ files: [new File([blob], `${trackingId}.png`, { type: 'image/png' })] })) {
        const file = new File([blob], `${trackingId}.png`, { type: 'image/png' });
        await navigator.share({
          title,
          text,
          files: [file]
        });
        return { shared: true, method: 'web-share' };
      }

      // Share text only if file share isn't supported
      await navigator.share({
        title,
        text,
        url: window.location.href
      });
      return { shared: true, method: 'web-share' };
    } catch (e: any) {
      if (e.name === 'AbortError') {
        return { shared: false, method: 'web-share' };
      }
    }
  }

  // Fallback: Copy to clipboard
  try {
    await navigator.clipboard.writeText(trackingId);
    return { shared: true, method: 'clipboard' };
  } catch (err) {
    return { shared: false, method: 'clipboard' };
  }
}
