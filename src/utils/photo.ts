export const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
export const MAX_INPUT_PHOTO_BYTES = 20 * 1024 * 1024;
export const MAX_STORED_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTO_DIMENSION = 1600;

/** Resize and re-encode a browser-selected photo, removing source metadata. */
export async function compressPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_PHOTO_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable in this browser.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    let compressed: Blob | null = null;
    for (const quality of [0.86, 0.78, 0.7, 0.62, 0.54]) {
      compressed = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (compressed && compressed.size <= MAX_STORED_PHOTO_BYTES) break;
    }
    if (!compressed || compressed.size > MAX_STORED_PHOTO_BYTES) {
      throw new Error("This photo could not be compressed below 5 MB. Please choose a smaller image.");
    }

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read the compressed photo."));
      reader.onerror = () => reject(new Error("Could not read the compressed photo."));
      reader.readAsDataURL(compressed);
    });
  } finally {
    bitmap.close();
  }
}
