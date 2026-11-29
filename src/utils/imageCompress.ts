export async function compressImageFileToDataUrl(
  file: File,
  maxDim = 640,
  maxChars = 110_000
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.onload = () => {
      const src = String(reader.result || '');
      if (!src.startsWith('data:image/')) {
        reject(new Error('الملف المختار ليس صورة صالحة.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('تعذر معالجة الصورة المختارة.'));
      img.onload = () => {
        const dims = [maxDim, Math.round(maxDim * 0.75), 360, 260];
        const qualities = [0.82, 0.68, 0.54, 0.4];
        let best = src;

        for (const dim of dims) {
          const scale = Math.min(1, dim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(best);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);

          for (const q of qualities) {
            const webp = canvas.toDataURL('image/webp', q);
            if (webp.length < best.length) best = webp;
            if (webp.length <= maxChars) {
              resolve(webp);
              return;
            }
            const jpeg = canvas.toDataURL('image/jpeg', q);
            if (jpeg.length < best.length) best = jpeg;
            if (jpeg.length <= maxChars) {
              resolve(jpeg);
              return;
            }
          }
        }
        resolve(best.slice(0, maxChars));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
