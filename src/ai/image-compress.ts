export const MAX_RECEIPT_SIDE_PX = 1280;
export const RECEIPT_JPEG_QUALITY = 0.78;
export const MAX_RECEIPT_BASE64_CHARS = 900_000;

export interface CompressedReceipt {
  base64: string;
  previewDataUrl: string;
  width: number;
  height: number;
  bytes: number;
}

export function fitReceiptDimensions(
  width: number,
  height: number,
  maxSide = MAX_RECEIPT_SIDE_PX,
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: maxSide, height: maxSide };
  }
  const longest = Math.max(width, height);
  if (longest <= maxSide) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Foto tidak bisa dibaca. Pilih gambar JPEG/PNG/WebP yang valid.'));
    };
    img.src = url;
  });
}

/**
 * Mengompres foto struk ke JPEG maks 1280px melalui canvas sehingga metadata EXIF otomatis terbuang.
 * Foto tidak pernah disimpan permanen di client maupun server.
 */
export async function compressReceiptImage(file: File): Promise<CompressedReceipt> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Berkas harus berupa gambar (foto struk).');
  }
  const img = await loadImage(file);
  const { width, height } = fitReceiptDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Perangkat belum mendukung kompresi gambar.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = RECEIPT_JPEG_QUALITY;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);

  if (base64.length > MAX_RECEIPT_BASE64_CHARS) {
    quality = 0.62;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  }
  if (base64.length > MAX_RECEIPT_BASE64_CHARS) {
    throw new Error('Ukuran foto terlalu besar. Coba ambil ulang dengan resolusi lebih kecil.');
  }

  const bytes = Math.floor((base64.length * 3) / 4);
  return {
    base64,
    previewDataUrl: dataUrl,
    width,
    height,
    bytes,
  };
}
