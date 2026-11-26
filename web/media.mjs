import { dateInput, dayText, known, photoUrl } from './data.mjs';
import { android } from './android-platform.mjs';
import { placeName } from './places.mjs';

let exifPromise;
function exifRuntime() {
  exifPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./vendor/exifr.min.js', import.meta.url);
    script.onload = () => resolve(globalThis.exifr);
    script.onerror = reject;
    document.head.append(script);
  }).catch(() => null);
  return exifPromise;
}

function canvasBlob(canvas, mime = 'image/jpeg', quality = .88) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法处理这张照片')), mime, quality));
}

function fitWidth(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height));
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
}

function drawSmall(image, max) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = fitWidth(image.width, image.height, max);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function qualityScore(image) {
  const canvas = drawSmall(image, 144);
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
  const light = new Float32Array(width * height);
  let clipping = 0;
  for (let i = 0; i < light.length; i++) {
    const index = i * 4;
    const y = data[index] * .2126 + data[index + 1] * .7152 + data[index + 2] * .0722;
    light[i] = y;
    if (y < 13 || y > 248) clipping++;
  }
  let edges = 0;
  let samples = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const laplace = light[i - 1] + light[i + 1] + light[i - width] + light[i + width] - 4 * light[i];
      edges += laplace * laplace;
      samples++;
    }
  }
  return Math.log1p(edges / Math.max(samples, 1)) - 2.4 * clipping / light.length;
}

const imageMimes = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp', gif: 'gif', avif: 'avif', heic: 'heic', heif: 'heif', bmp: 'bmp', tif: 'tiff', tiff: 'tiff', ico: 'x-icon' };
export async function preparePhoto(file, source = 'album') {
  if (file.size > 48 * 1024 * 1024) throw new Error('单张照片超过 48 MB');
  const allowed = Object.values(imageMimes).map(value => 'image/' + value);
  const extension = file.name?.split('.').at(-1)?.toLowerCase();
  const type = allowed.includes(file.type) ? file.type : (imageMimes[extension] && 'image/' + imageMimes[extension]);
  if (!type) throw new Error('请选择 JPG、PNG、WebP 等浏览器支持的照片');
  const blob = file.type === type ? file : file.slice(0, file.size, type);
  let image;
  try {
    image = await createImageBitmap(blob);
  } catch {
    throw new Error('当前浏览器无法读取这张照片，可以试试 JPG 或 PNG');
  }
  let thumb;
  let score;
  try {
    thumb = await canvasBlob(drawSmall(image, 720), 'image/jpeg', .88);
    score = qualityScore(image);
  } finally {
    image.close();
  }
  const exif = await exifRuntime();
  const meta = await exif?.parse(blob, { tiff: true, exif: true, gps: true }).catch(() => null);
  const taken = meta?.DateTimeOriginal instanceof Date && Number.isFinite(+meta.DateTimeOriginal) ? meta.DateTimeOriginal : null;
  const gps = Number.isFinite(meta?.latitude) && Number.isFinite(meta?.longitude) ? meta : await exif?.gps(blob).catch(() => null);
  const location = Number.isFinite(gps?.latitude) && Number.isFinite(gps?.longitude) ? { lat: gps.latitude, lon: gps.longitude } : null;
  const placeLabel = location ? await placeName(location) : '';
  return { blob, thumb, source, score, taken: (taken || new Date()).toISOString(), placeLabel,
    timeSource: source === 'camera' ? '相机' : taken ? '原图拍摄时间' : '导入时间 · 可修改', location };
}

export function processPhoto(blob, mode, compensation = 0) {
  return new Promise(resolve => {
    let worker;
    let timer;
    function finish(result) {
      clearTimeout(timer);
      worker?.terminate();
      resolve(result);
    }
    try {
      worker = new Worker(new URL('./photo-worker.js', import.meta.url));
      worker.onmessage = ({ data }) => finish(data);
      worker.onerror = () => finish(null);
      timer = setTimeout(() => finish(null), 3500);
      worker.postMessage({ blob, mode, compensation });
    } catch {
      finish(null);
    }
  });
}

export async function tuneCamera(track) {
  const caps = track?.getCapabilities?.();
  if (!caps) return;
  const auto = ['focusMode', 'exposureMode', 'whiteBalanceMode'].filter(name => caps[name]?.includes('continuous'));
  const modes = Object.fromEntries(auto.map(name => [name, 'continuous']));
  if (Object.keys(modes).length) await track.applyConstraints({ advanced: [modes] }).catch(() => {});
}

export function zoomRange(track) {
  const range = track?.getCapabilities?.().zoom;
  if (!Number.isFinite(range?.min) || !Number.isFinite(range?.max) || range.min >= range.max) return null;
  return { min: range.min, max: range.max, step: range.step > 0 ? range.step : .1,
    value: track.getSettings().zoom ?? range.min, applies: false, target: null };
}

export async function captureFrame(video, allowVideo = true) {
  if (!video?.videoWidth || !video.videoHeight) throw new Error('相机还在准备，请稍后拍摄');
  const track = video.srcObject?.getVideoTracks()[0];
  if (track && typeof ImageCapture === 'function') {
    let timeout;
    try {
      const capture = new ImageCapture(track);
      const photo = await Promise.race([capture.takePhoto(), new Promise(resolve => { timeout = setTimeout(resolve, 1400); })]);
      if (photo?.size) return photo;
    } catch { /* Still capture is optional in browsers and WebViews. */ }
    finally { clearTimeout(timeout); }
  }
  if (!allowVideo) return null;
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  try { return await canvasBlob(canvas, 'image/jpeg', .98); }
  finally { canvas.width = 1; canvas.height = 1; }
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function coordinates() {
  if (!navigator.geolocation || !isSecureContext) return Promise.reject(new Error('当前地址不支持定位，请手动填写地点'));
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      resolve({ lat: coords.latitude, lon: coords.longitude });
    }, error => reject(new Error(error.code === 1 ? '位置权限未授权，可以手动填写' : '暂时无法定位，可以稍后再试')), { enableHighAccuracy: false, timeout: 7500, maximumAge: 120000 });
  });
}

const weatherName = wmo => {
  if (wmo === 0) return '晴';
  if (wmo < 4) return wmo === 3 ? '阴' : '多云';
  if (wmo < 50) return '雾';
  if (wmo < 70 || [80, 81, 82].includes(wmo)) return '雨';
  if (wmo < 80 || wmo < 90) return '雪';
  return '雷雨';
};

function localWeatherURL(kind, remote, query = '') {
  return android?.weatherRelay?.() ? `/weather-api/${kind}${query ? '?' + query : ''}` : remote;
}

async function weatherJSON(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (response.ok) return await response.json();
  } catch {
    // A failed provider can be followed by another request.
  } finally {
    clearTimeout(timer);
  }
}

let stationCatalog;
async function chinaObservation(coords, date) {
  if (coords.lat < 17 || coords.lat > 54 || coords.lon < 73 || coords.lon > 135) return;
  const now = Date.now();
  if (!stationCatalog || now - stationCatalog.time > 86400000) {
    const time = now;
    const request = weatherJSON(localWeatherURL('china-map', 'https://weather.cma.cn/api/map/weather/1'));
    stationCatalog = { time, request };
    void request.then(result => {
      if (!result?.data?.city && stationCatalog?.request === request) stationCatalog = undefined;
    });
  }
  const listing = await stationCatalog.request;
  let nearest;
  let best = .7 ** 2;
  const longitudeScale = Math.cos(coords.lat * Math.PI / 180);
  for (const station of listing?.data?.city || []) {
    if (station[2] !== '中国' || !/^[A-Z0-9]{5,8}$/.test(station[0])) continue;
    const distance = (station[4] - coords.lat) ** 2 + ((station[5] - coords.lon) * longitudeScale) ** 2;
    if (distance < best) { best = distance; nearest = station; }
  }
  if (!nearest) return;
  const id = nearest[0];
  const data = (await weatherJSON(localWeatherURL('china-now', `https://weather.cma.cn/api/now/${id}`, `station=${id}`)))?.data;
  const temperature = data?.now?.temperature;
  const stamp = data?.lastUpdate?.replaceAll('/', '-').replace(' ', 'T');
  const observed = Date.parse(stamp ? stamp + ':00+08:00' : '');
  if (!Number.isFinite(temperature) || temperature < -90 || temperature > 60 ||
      !Number.isFinite(observed) || Math.abs(observed - date) > 2 * 3600000 || observed > now + 20 * 60000) return;
  return { summary: `${Math.round(temperature)}°C`, source: `中国气象局 · ${nearest[1]}站实况` };
}

export async function weatherAt(coords, time) {
  const date = new Date(time);
  const now = Date.now();
  if (!Number.isFinite(+date) || +date > now + 15 * 60000) throw new Error('请先填写有效的拍摄时间');
  if (!Number.isFinite(coords?.lat) || !Number.isFinite(coords?.lon)) throw new Error('这条记录缺少可查询的拍摄位置');
  const historical = now - date > 6 * 86400000;
  const recent = now - date < 2 * 3600000;
  const day = date.toISOString().slice(0, 10);
  const params = new URLSearchParams({
    latitude: coords.lat.toFixed(2), longitude: coords.lon.toFixed(2),
    hourly: 'temperature_2m,weather_code', timeformat: 'unixtime', timezone: 'GMT',
    start_date: day, end_date: day
  });
  if (recent) params.set('current', 'temperature_2m,weather_code');

  async function modelWeather(kind) {
    const host = kind === 'archive' ? 'archive-api.open-meteo.com' : 'api.open-meteo.com';
    const result = await weatherJSON(localWeatherURL(kind, `https://${host}/v1/${kind}?${params}`, params));
    const hour = Math.floor(+date / 3600000) * 3600;
    const index = result?.hourly?.time?.indexOf(hour) ?? -1;
    const current = recent && Number.isFinite(result?.current?.time) &&
      Math.abs(result.current.time * 1000 - date) < 2 * 3600000;
    const temp = current ? result.current.temperature_2m : result?.hourly?.temperature_2m?.[index];
    const code = current ? result.current.weather_code : result?.hourly?.weather_code?.[index];
    if (!Number.isFinite(temp) || !Number.isFinite(code)) return;
    const source = kind === 'cma' ? 'Open-Meteo · 中国气象局模型' : current ? 'Open-Meteo · 近况' : 'Open-Meteo · 时段估算';
    return { summary: `${weatherName(code)} ${Math.round(temp)}°C`, source };
  }

  const primary = await modelWeather(historical ? 'archive' : 'forecast');
  if (primary) return primary;
  if (!historical) {
    const attempts = [modelWeather('cma')];
    if (recent) attempts.push(chinaObservation(coords, date));
    try {
      return await Promise.any(attempts.map(async attempt => {
        const result = await attempt;
        if (result) return result;
        throw new Error('暂无数据');
      }));
    } catch { /* Every fallback failed. */ }
  }
  throw new Error('天气服务暂未返回该时段的数据，可稍后重试或手动填写');
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法读取照片'));
    img.src = url;
  });
}

function cover(ctx, img, x, y, width, height) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const ratio = Math.max(width / w, height / h);
  ctx.drawImage(img, (w - width / ratio) / 2, (h - height / ratio) / 2, width / ratio, height / ratio, x, y, width, height);
}

function textLines(ctx, string, width) {
  const lines = [];
  for (const paragraph of string.split('\n')) {
    let line = '';
    for (const char of paragraph) {
      if (line && ctx.measureText(line + char).width > width) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
    lines.push(line);
  }
  return lines;
}

export async function createShareCard(record, { theme, note, location }) {
  const image = await loadImage(photoUrl(record.photos[0]));
  const subtitle = note ? record.note || known[record.name]?.blurb || '' : '';
  const place = location ? record.location || '' : '';
  if (theme === 'fresh') return postcard(image, record, subtitle, place);
  if (theme === 'journal') return diaryPage(image, record, subtitle, place);
  const leaf = await loadImage('assets/sprig.webp');
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  const ctx = canvas.getContext('2d');
  const font = '"PingFang SC", "Microsoft YaHei", sans-serif';
  const serif = '"Songti SC", "SimSun", serif';
  ctx.font = `bold 62px ${serif}`;
  const titles = textLines(ctx, record.name || '待命名照片', 930);
  ctx.font = `34px ${font}`;
  const notes = subtitle ? textLines(ctx, subtitle, 925) : [];
  const places = location && record.location ? textLines(ctx, record.location, 925) : [];
  canvas.height = 1065 + titles.length * 72 + notes.length * 47 + (notes.length ? 32 : 0) + places.length * 44;
  ctx.fillStyle = '#f9f3e8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(32, 32, 1016, 820, 32);
  ctx.clip();
  cover(ctx, image, 32, 32, 1016, 820);
  ctx.restore();
  ctx.globalAlpha = .83;
  ctx.drawImage(leaf, 756, canvas.height - 235, 310, 235);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#26351f';
  ctx.textBaseline = 'top';
  ctx.font = `bold 62px ${serif}`;
  let y = 894;
  for (const line of titles) {
    ctx.fillText(line, 55, y);
    y += 72;
  }
  ctx.fillStyle = '#544d3f';
  ctx.font = `34px ${font}`;
  ctx.fillText(dayText(record.taken), 55, y + 8);
  y += 53;
  for (const line of places) {
    ctx.fillText(line, 55, y);
    y += 44;
  }
  if (notes.length) {
    ctx.fillStyle = '#c7bda995';
    ctx.fillRect(55, y + 7, 925, 2);
    y += 31;
  }
  ctx.fillStyle = '#544d3f';
  for (const line of notes) {
    ctx.fillText(line, 55, y);
    y += 47;
  }
  ctx.fillStyle = '#4e683a';
  ctx.font = `bold 39px ${serif}`;
  ctx.fillText('拾光', 55, canvas.height - 79);
  return canvasBlob(canvas, 'image/png');
}


function drawLines(ctx, lines, x, start, lineHeight) {
  for (const [index, line] of lines.entries()) ctx.fillText(line, x, start + index * lineHeight);
  return start + lines.length * lineHeight;
}

const cardFont = '"PingFang SC", "Microsoft YaHei", sans-serif';
const journalFont = '"Songti SC", "Noto Serif CJK SC", "SimSun", serif';

function postcard(image, record, note, place) {
  const canvas = document.createElement('canvas');
  canvas.width = 1350;
  const ctx = canvas.getContext('2d');
  ctx.font = `bold 65px ${cardFont}`;
  const title = textLines(ctx, record.name || '待命名照片', 488);
  ctx.font = `37px ${cardFont}`;
  const labels = place ? textLines(ctx, place, 488) : [];
  const notes = note ? textLines(ctx, note, 488) : [];
  canvas.height = Math.max(760, 297 + title.length * 78 + labels.length * 51 + notes.length * 58);
  ctx.fillStyle = '#fafbf5';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  cover(ctx, image, 24, 24, 755, canvas.height - 48);
  ctx.textBaseline = 'top';
  ctx.font = '600 32px Consolas, monospace';
  ctx.strokeStyle = '#82a694';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 5]);
  ctx.beginPath();
  ctx.roundRect(824, 77, 237, 54, 27);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#426a58';
  ctx.fillText(dateInput(record.taken).slice(0, 10).replaceAll('-', '.'), 846, 89);
  ctx.fillStyle = '#18352a';
  ctx.font = `bold 65px ${cardFont}`;
  let y = drawLines(ctx, title, 824, 166, 78) + 16;
  ctx.font = `37px ${cardFont}`;
  ctx.fillStyle = '#476554';
  y = drawLines(ctx, labels, 824, y, 51);
  if (notes.length) {
    ctx.fillStyle = '#b5c8ba';
    ctx.fillRect(824, y + 15, 488, 2);
    ctx.fillStyle = '#28483a';
    drawLines(ctx, notes, 824, y + 45, 58);
  }
  ctx.fillStyle = '#315d4a';
  ctx.font = `bold 36px ${cardFont}`;
  ctx.fillText('拾光', 824, canvas.height - 78);
  return canvasBlob(canvas, 'image/png');
}

function diaryPage(image, record, note, place) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  const ctx = canvas.getContext('2d');
  ctx.font = `bold 58px ${journalFont}`;
  const title = textLines(ctx, record.name || '待命名照片', 930);
  ctx.font = `39px ${journalFont}`;
  const notes = note ? textLines(ctx, note, 930) : [];
  const places = place ? textLines(ctx, place, 930) : [];
  canvas.height = 1000 + title.length * 72 + places.length * 54 + notes.length * 60 + (notes.length ? 20 : 0);
  ctx.fillStyle = '#f7f0e2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#c9b99e';
  ctx.fillRect(55, 209, 970, 2);
  ctx.textBaseline = 'top';
  const date = new Date(record.taken);
  ctx.fillStyle = '#563f2c';
  ctx.font = 'bold italic 118px Georgia, serif';
  ctx.fillText(String(date.getDate()).padStart(2, '0'), 58, 62);
  ctx.font = `39px ${journalFont}`;
  ctx.fillText(`${date.getFullYear()} 年 ${date.getMonth() + 1} 月`, 234, 84);
  ctx.fillText(new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(date), 234, 135);

  ctx.save();
  ctx.translate(540, 541);
  ctx.rotate(-Math.PI / 180);
  ctx.translate(-540, -541);
  ctx.fillStyle = '#fffcf5';
  ctx.fillRect(55, 243, 970, 596);
  cover(ctx, image, 72, 260, 936, 527);
  ctx.translate(173, 222);
  ctx.rotate(-7 * Math.PI / 180);
  ctx.fillStyle = '#dbc69baa';
  ctx.fillRect(0, 0, 209, 42);
  ctx.restore();
  ctx.font = `bold 58px ${journalFont}`;
  ctx.fillStyle = '#3d3026';
  let y = drawLines(ctx, title, 63, 871, 72) + 6;
  ctx.font = `39px ${journalFont}`;
  ctx.fillStyle = '#6f5742';
  y = drawLines(ctx, places, 63, y, 54);
  if (notes.length) {
    y += 17;
    ctx.fillStyle = '#daceb7';
    for (let i = 0; i < notes.length; i++) ctx.fillRect(63, y + 48 + i * 60, 952, 2);
    ctx.fillStyle = '#514232';
    drawLines(ctx, notes, 63, y, 60);
  }
  ctx.fillStyle = '#6a4f39';
  ctx.font = `bold 34px ${journalFont}`;
  ctx.fillText('拾光', 63, canvas.height - 69);
  return canvasBlob(canvas, 'image/png');
}

