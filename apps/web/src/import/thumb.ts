/** Small preview of a picture for the question library: ≤ 320 px, about 10 KB. */
import { fitWithin } from "@harre/core/media.js";

export async function makeThumb(src: Blob): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(src);
    const { w, h } = fitWithin(bmp.width, bmp.height, 320);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    c.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    return await new Promise((r) => c.toBlob(r, "image/webp", 0.72));
  } catch {
    return null;
  }
}
