
function canvasFor(image, max) {
  const scale = Math.min(1, max / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

async function work(blob, mode, compensation) {
  const image = await createImageBitmap(blob);
  try {
    if (mode === 'share') {
      const { canvas } = canvasFor(image, 1440);
      return await canvas.convertToBlob({ type: 'image/jpeg', quality: .9 });
    }
    const { canvas: sample, ctx: sampleCtx } = canvasFor(image, 128);
    const x = Math.floor(sample.width / 4), y = Math.floor(sample.height / 4);
    const center = sampleCtx.getImageData(x, y, Math.max(1, sample.width - 2 * x), Math.max(1, sample.height - 2 * y)).data;
    const histogram = new Uint32Array(256);
    for (let i = 0; i < center.length; i += 4) {
      histogram[Math.round(center[i] * .2126 + center[i + 1] * .7152 + center[i + 2] * .0722)]++;
    }
    let median = 0, count = histogram[0];
    while (count < center.length / 8 && median < 255) count += histogram[++median];
    const automatic = Math.min(.8, Math.max(0, (100 - median) / 100));
    const lift = Math.max(-.65, Math.min(1.45, automatic + compensation * .48));
    if (Math.abs(lift) < .08) return blob;

    const lookup = Uint8Array.from({ length: 256 }, (_, value) => {
      const channel = value / 255;
      const gain = lift >= 0 ? lift * channel * (1 - channel) ** 2 : lift * channel * (1 - channel);
      return Math.round(255 * Math.max(0, Math.min(1, channel + gain)));
    });
    const { canvas, ctx } = canvasFor(image, Infinity);
    for (let y = 0; y < canvas.height; y += 96) {
      const band = ctx.getImageData(0, y, canvas.width, Math.min(96, canvas.height - y));
      const pixels = band.data;
      for (let offset = 0; offset < pixels.length; offset += 4) {
        pixels[offset] = lookup[pixels[offset]];
        pixels[offset + 1] = lookup[pixels[offset + 1]];
        pixels[offset + 2] = lookup[pixels[offset + 2]];
      }
      ctx.putImageData(band, 0, y);
    }
    return await canvas.convertToBlob({ type: 'image/jpeg', quality: .97 });
  } finally {
    image.close();
  }
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage(await work(data.blob, data.mode, data.compensation || 0));
  } catch {
    self.postMessage(null);
  }
};

