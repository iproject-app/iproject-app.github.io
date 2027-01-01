export const MAX_IMAGE_SIDE = 2000;
/** Small enough already, and re-encoding would only lose detail. */
const KEEP_BELOW_BYTES = 1_500_000;
const READABLE = ['image/jpeg', 'image/png', 'image/webp'];

/** The size that fits `max` on the long side without enlarging. */
export function fitWithin(width: number, height: number, max = MAX_IMAGE_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Reduce a large photo to a JPEG the server accepts. PDFs, small images and
 *  anything the browser cannot decode are returned as they are. */
export async function shrinkImage(file: File): Promise<Blob> {
  const readable = READABLE.includes(file.type);
  if (file.type === 'application/pdf' || (readable && file.size <= KEEP_BELOW_BYTES)) {
    return file;
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;
    // A transparent screenshot would otherwise turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.88),
    );
    return blob ?? file;
  } finally {
    bitmap.close();
  }
}
