let worker;
let serial = 0;
const pending = new Map();

function reset(error) {
  worker?.terminate();
  worker = undefined;
  for (const job of pending.values()) {
    clearTimeout(job.timer);
    job.reject(error);
  }
  pending.clear();
}

export function releaseRecognition() {
  if (worker) reset(new DOMException('已离开识别页', 'AbortError'));
}

function engine() {
  if (worker) return worker;
  worker = new Worker(new URL('./recognition-worker.js', import.meta.url));
  worker.onmessage = ({ data }) => {
    const job = pending.get(data.id);
    if (!job) return;
    pending.delete(data.id);
    clearTimeout(job.timer);
    if (data.error) job.reject(new Error(data.error));
    else job.resolve(data.candidates);
  };
  worker.onerror = () => reset(new Error('本地识别暂未加载，请先手动收录'));
  return worker;
}

export async function recognize(photo) {
  const blob = photo.blob || await (await fetch(photo.src)).blob();
  return new Promise((resolve, reject) => {
    const impl = engine();
    const id = ++serial;
    const timer = setTimeout(() => reset(new Error('本地模型响应超时，请先手动收录')), 35000);
    pending.set(id, { resolve, reject, timer });
    impl.postMessage({ id, blob: photo.thumb || blob });
  });
}

