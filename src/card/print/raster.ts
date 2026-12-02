export type RasterShape = "rounded" | "circle";

function roundRect(ctx: CanvasRenderingContext2D, size: number, radius: number) {
  const r = Math.min(radius, size / 2);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(size, 0, size, size, r);
  ctx.arcTo(size, size, 0, size, r);
  ctx.arcTo(0, size, 0, 0, r);
  ctx.arcTo(0, 0, size, 0, r);
  ctx.closePath();
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
  const ready = new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Зураг ачаалагдсангүй"));
  });
  img.src = src;
  await ready;
  return img;
}

/** Логог картын харьцаагаар (35.2×34.5) PNG болгоно. */ 
export async function rasterizeBox(src: string, widthPx: number, heightPx: number): Promise<Uint8Array | null> {
  try {
    const img = await loadImage(src);
    const canvas = document.createElement("canvas");
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, widthPx, heightPx);
    const iw = img.naturalWidth || widthPx;
    const ih = img.naturalHeight || heightPx;
    const scale = Math.min(widthPx / iw, heightPx / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, (widthPx - dw) / 2, (heightPx - dh) / 2, dw, dh);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}

/** Лого, зургийг өндөр нягтаршилтай PNG болгоно. Текст PDF дээр вектор хэвээр. */
export async function rasterizeImage(src: string, sizePx: number, shape: RasterShape): Promise<Uint8Array | null> {
  try {
    const img = await loadImage(src);
    const canvas = document.createElement("canvas");
    canvas.width = sizePx;
    canvas.height = sizePx;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, sizePx, sizePx);
    if (shape === "circle") {
      ctx.beginPath();
      ctx.arc(sizePx / 2, sizePx / 2, sizePx / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
    } else {
      roundRect(ctx, sizePx, sizePx * 0.12);
      ctx.clip();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, sizePx, sizePx);
    }
    const iw = img.naturalWidth || sizePx;
    const ih = img.naturalHeight || sizePx;
    const scale = Math.min(sizePx / iw, sizePx / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, (sizePx - dw) / 2, (sizePx - dh) / 2, dw, dh);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}
