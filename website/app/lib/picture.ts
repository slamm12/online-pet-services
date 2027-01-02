/** Makes a picture smaller in the browser, so it loads fast on a phone. A picture with very much detail is saved a little less sharp, to stay under about 500 KB. */
export async function shrink(file: File, longest: number): Promise<Blob | null> {
  const picture = await createImageBitmap(file).catch(() => null);
  if (!picture) return null;
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const draw = canvas.getContext("2d")!;
  draw.fillStyle = "#fff";
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
  let blob: Blob | null = null;
  for (const quality of [0.8, 0.7, 0.6, 0.5]) {
    blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (!blob || blob.size <= 500_000) break;
  }
  return blob;
}
