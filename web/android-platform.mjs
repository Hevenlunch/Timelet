export const android = globalThis.ShiguangAndroid;

let finishTransfer;
let transferQueue = Promise.resolve();
if (android) globalThis.shiguangFileResult = result => finishTransfer?.(result);

function writeBytes(bytes) {
  for (let offset = 0; offset < bytes.length; offset += 24 * 1024) {
    const block = bytes.subarray(offset, offset + 24 * 1024);
    if (!android.writeFile(btoa(String.fromCharCode(...block)))) throw new Error('保存失败，请检查设备剩余空间');
  }
}

export function androidFile(name, mime, chunks, share = false, captured = false) {
  const task = transferQueue.then(() => transferFile(name, mime, chunks, share, captured));
  transferQueue = task.catch(() => {});
  return task;
}

async function transferFile(name, mime, chunks, share, captured) {
  if (finishTransfer || !android.beginFile(name, mime)) throw new Error('暂时无法创建文件，请检查设备剩余空间');
  try {
    const encoder = new TextEncoder();
    for await (const chunk of chunks) {
      if (typeof chunk === 'string') {
        writeBytes(encoder.encode(chunk));
      } else {
        const stream = chunk.stream().getReader();
        try {
          let sinceYield = 0;
          for (;;) {
            const { done, value } = await stream.read();
            if (done) break;
            writeBytes(value);
            sinceYield += value.byteLength;
            if (sinceYield >= 256 * 1024) {
              sinceYield = 0;
              await new Promise(resolve => setTimeout(resolve, 0));
            }
          }
        } finally { stream.releaseLock(); }
      }
    }
    const done = new Promise(resolve => { finishTransfer = resolve; });
    android.finishFile(share, captured);
    const result = await done;
    if (result === 'failed') throw new Error('无法完成文件操作');
    return result === 'ok';
  } finally {
    finishTransfer = null;
    android.cancelFile();
  }
}
