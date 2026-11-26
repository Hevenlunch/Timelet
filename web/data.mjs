export const categories = [
  ['flowers', '花草', 'flower', 'flower'], ['trees', '树木', 'tree', 'tree'],
  ['pets', '猫狗', 'paw', 'cat'], ['birds', '鸟虫', 'bird', 'bird'],
  ['scenery', '风景', 'mountain', 'mountain'], ['other', '其他', 'tiles', 'tiles']
].map(([id, label, icon, illustration]) => ({ id, label, icon, illustration }));

export function categoryOf(id) {
  return categories.find(item => item.id === id) ?? categories.at(-1);
}

export const settingsDefault = { demo: true, recognition: true, reminders: 'off', reminderAt: 0, places: [] };

export function dateInput(value) {
  const date = new Date(value);
  if (Number.isNaN(+date)) return '';
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

const dayFormat = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
const clockFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const dayText = time => dayFormat.format(new Date(time));
export const clockText = time => clockFormat.format(new Date(time));
export const dateText = time => `${dayText(time)} ${clockText(time)}`;

export function byDate(a, b) {
  return Date.parse(b.taken) - Date.parse(a.taken);
}

const searchIndex = new WeakMap();

function searchable(record) {
  if (!searchIndex.has(record)) {
    const date = dateInput(record.taken).slice(0, 10);
    const text = [record.name, record.location, record.note, categoryOf(record.category).label, dayText(record.taken), date].join(" ").toLowerCase();
    searchIndex.set(record, { date, text });
  }
  return searchIndex.get(record);
}

export function filterRecords(records, { query = '', category = '', date = '', location = '' } = {}) {
  const terms = String(query).toLowerCase().trim().split(/\s+/).filter(Boolean);
  return records.filter(record => {
    const index = date || terms.length ? searchable(record) : null;
    return (!category || record.category === category) &&
      (!date || index.date.startsWith(date)) &&
      (!location || (record.location || '').includes(location)) &&
      terms.every(term => index.text.includes(term));
  }).sort(byDate);
}

export function memoryRecords(records, now = new Date()) {
  return records.filter(record => {
    const date = new Date(record.taken);
    return date.getFullYear() < now.getFullYear() &&
      date.getDate() === now.getDate() && date.getMonth() === now.getMonth();
  }).sort(byDate);
}

export function speciesGroups(records) {
  const groups = new Map();
  for (const record of [...records].sort(byDate)) {
    if (!record.name) continue;
    const key = record.petId || record.name.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, { key, sample: record, count: 0 });
    groups.get(key).count++;
  }
  return [...groups.values()];
}

const DB = 'shiguang-v1';
let connection;
function database() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      for (const name of ['records', 'pets', 'settings']) request.result.createObjectStore(name, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

async function read(store) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function change(stores, operation) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(stores, 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error('存储操作中断'));
    try {
      operation(transaction);
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export function saveRecord(record, newPet) {
  return change(['records', 'pets'], transaction => {
    if (newPet) transaction.objectStore('pets').put(newPet);
    transaction.objectStore('records').put(record);
  });
}

export const savePet = pet => change(['pets'], tx => tx.objectStore('pets').put(pet));
export const deleteRecord = id => change(['records'], tx => tx.objectStore('records').delete(id));
export const saveSettings = settings => change(['settings'], tx => tx.objectStore('settings').put({ ...settings, id: 'preferences' }));

export function deletePet(id) {
  return change(['records', 'pets'], tx => {
    tx.objectStore('pets').delete(id);
    const cursor = tx.objectStore('records').openCursor();
    cursor.onsuccess = () => {
      const item = cursor.result;
      if (!item) return;
      if (item.value.petId === id) item.update({ ...item.value, petId: '' });
      item.continue();
    };
  });
}

export async function loadData() {
  const [records, pets, settings] = await Promise.all(['records', 'pets', 'settings'].map(read));
  return { records, pets, settings: { ...settingsDefault, ...settings[0] } };
}

export const known = {
  '山茶花': { tag: '植物 · 山茶科', family: '山茶科', season: '冬季至早春',
    blurb: '花瓣层层舒展，花期可持续数月。', fact: '山茶花在天气仍冷的时候也能开花，冬末和早春的庭院里很容易留意到它。' },
  '银杏树': { tag: '植物 · 银杏科', family: '银杏科', season: '秋季观叶',
    blurb: '一扇一扇的金色叶子，是秋天的来信。', fact: '银杏扇形叶片上的叶脉从叶柄出发，喜欢成对地分叉。' },
  '麻雀': { tag: '鸟类 · 雀科', family: '雀科',
    blurb: '它喜欢在人住的地方活动，常在草地和树篱间找吃的。', fact: '树麻雀脸颊上有一块深色斑，常是观察它时容易认出的特征。' },
  '月季': { tag: '植物 · 蔷薇科', family: '蔷薇科', season: '春至秋',
    blurb: '月季的花色丰富，许多栽培品种一季里会反复开花。' },
  '绣球': { tag: '植物 · 绣球科', family: '绣球科', season: '初夏',
    blurb: '团团小花聚成花球，部分绣球会随土壤条件呈现蓝色或粉色。' },
  '三色堇': { tag: '植物 · 堇菜科', family: '堇菜科',
    blurb: '花瓣上常有对比明显的色块，像画着一张小脸。' }
};

export function examples(now = new Date()) {
  const at = (offset, hours, minutes) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hours, minutes).toISOString();
  const prior = new Date(now);
  prior.setFullYear(prior.getFullYear() - 1);
  prior.setHours(10, 2, 0, 0);
  const sample = (id, name, category, filename, taken, location, weather, note = '', petId = '') =>
    ({ id: `demo-${id}`, name, category, photos: [{ src: `assets/${filename}.webp` }], taken,
      timeSource: '示例拍摄时间', location, weather, note, petId, example: true });
  return {
    pet: { id: 'demo-cat', name: '奶盖', kind: '猫', note: '小区门口常见的橘猫，喜欢在花坛边晒太阳。', example: true },
    records: [
      sample('camellia', '山茶花', 'flowers', 'camellia', at(0, 10, 2), '小区花园', '晴 12°C'),
      sample('cat-1', '小区门口橘猫', 'pets', 'cat', at(-1, 15, 27), '小区门口', '晴 11°C', '', 'demo-cat'),
      sample('ginkgo', '银杏树', 'trees', 'ginkgo', at(-3, 9, 16), '滨河公园', '多云 9°C'),
      sample('bird', '麻雀', 'birds', 'sparrow', at(-4, 14, 5), '公园长椅旁', '晴 10°C'),
      sample('sky', '傍晚的云', 'scenery', 'sky', at(-5, 17, 37), '滨河公园', ''),
      sample('rose', '月季', 'flowers', 'rose', at(-8, 9, 41), '城市绿道', ''),
      sample('hydrangea', '绣球', 'flowers', 'hydrangea', at(-11, 15, 18), '植物园', ''),
      sample('pansy', '三色堇', 'flowers', 'pansy', at(-13, 12, 5), '小区花园', ''),
      sample('cat-2', '小区门口橘猫', 'pets', 'cat-square', at(-18, 14, 5), '小区花坛', '', '', 'demo-cat'),
      sample('memory', '山茶花', 'flowers', 'memory', prior.toISOString(), '小区花园', '晴 12°C',
        '去年的今天，在小区花园里遇见了这朵开得正好的山茶花。冬日的阳光很暖，花瓣柔软而明亮。'),
    ]
  };
}

const photoPattern = /^data:image\/(jpeg|png|webp|gif|avif|heic|heif|bmp|tiff|x-icon);base64,([\w+/]+={0,2})$/;

function expect(value) {
  if (!value) throw new Error('备份内容缺失或损坏，恢复未开始');
}

function limited(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function identifier(value) {
  expect(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(value) && !value.startsWith('demo-'));
  return value;
}

export function normalizeBackup(data) {
  expect(data?.format === 'shiguang' && data.version === 1 && Array.isArray(data.records) && Array.isArray(data.pets));
  expect(data.records.length <= 50000 && data.pets.length <= 50000);
  const petIds = new Set();
  const pets = data.pets.map(item => {
    const id = identifier(item?.id);
    expect(!petIds.has(id) && limited(item.name, 60));
    petIds.add(id);
    return { id, name: limited(item.name, 60), kind: item.kind === '狗' ? '狗' : '猫', note: limited(item.note, 200) };
  });
  const recordIds = new Set();
  const records = data.records.map(item => normalizeRecord(item, recordIds));
  expect(records.every(record => !record.petId || petIds.has(record.petId)));
  const places = Array.isArray(data.places) ? [...new Set(data.places.map(place => limited(place, 100)).filter(Boolean))].slice(0, 1000) : [];
  return { records, pets, places };
}

function normalizeRecord(item, recordIds) {
  const id = identifier(item?.id);
  expect(recordIds.size < 50000 && !recordIds.has(id) && typeof item.taken === 'string' && Number.isFinite(Date.parse(item.taken)));
  recordIds.add(id);
  const petId = item.petId ? identifier(item.petId) : '';
  expect(categories.some(category => category.id === item.category));
    expect(Array.isArray(item.photos) && item.photos.length > 0 && item.photos.length <= 12);
    const photos = item.photos.map(photo => {
      expect(typeof photo?.src === 'string' && photo.src.length < 72_000_000 && photoPattern.test(photo.src));
      const thumb = typeof photo.thumb === 'string' && photo.thumb.length < 2_000_000 && photoPattern.test(photo.thumb) ? photo.thumb : '';
      const taken = typeof photo.taken === 'string' && Number.isFinite(Date.parse(photo.taken)) ? new Date(photo.taken).toISOString() : '';
      return { src: photo.src, thumb, taken, source: photo.source === 'camera' ? 'camera' : 'album' };
    });
    const coords = item.coords;
    const hasCoords = coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon) &&
      Math.abs(coords.lat) <= 90 && Math.abs(coords.lon) <= 180;
    return {
      id, taken: new Date(item.taken).toISOString(), photos, category: item.category, petId,
      name: limited(item.name, 80), location: limited(item.location, 100), coords: hasCoords ? { lat: coords.lat, lon: coords.lon } : null,
      note: limited(item.note, 200), weather: limited(item.weather, 80), weatherSource: limited(item.weatherSource, 80),
      timeSource: limited(item.timeSource, 40), identification: limited(item.identification, 80)
    };
}

function asDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function* backupChunks(records, pets, places) {
  yield JSON.stringify({ format: 'shiguang', version: 1, exported: new Date().toISOString(), pets, places }).slice(0, -1) + ',"records":[';
  for (const [i, record] of records.entries()) {
    if (i) yield ',';
    yield JSON.stringify({ ...record, photos: undefined }).slice(0, -1) + ',"photos":[';
    for (const [j, photo] of record.photos.entries()) {
      if (j) yield ',';
      yield JSON.stringify({
        src: await asDataUrl(photo.blob), thumb: photo.thumb ? await asDataUrl(photo.thumb) : '',
        source: photo.source, taken: photo.taken
      });
    }
    yield ']}';
  }
  yield ']}';
}

async function decodePhoto(photo) {
  const blob = await (await fetch(photo.src)).blob();
  const bitmap = await createImageBitmap(blob);
  bitmap.close();
  let thumb;
  if (photo.thumb) {
    thumb = await (await fetch(photo.thumb)).blob();
    const small = await createImageBitmap(thumb);
    small.close();
  }
  return { blob, thumb, taken: photo.taken, source: photo.source };
}

export async function restoreBackupFile(file, settings, progress) {
  const { JSONParser, TokenType } = await import('./vendor/streamparser/index.js');
  const parser = new JSONParser({ paths: ['$.format', '$.version', '$.pets', '$.places', '$.records.*'],
    keepStack: false, stringBufferSize: 64 * 1024 });
  const rootKeys = new Set();
  const metadata = Object.create(null);
  const recordIds = new Set();
  const records = [];
  let queue = [];
  let depth = 0;
  let field = '';
  let keyNext = false;
  let valueNext = false;
  parser.onToken = ({ token, value }) => {
    if (depth === 0) expect(token === TokenType.LEFT_BRACE);
    if (depth === 1) {
      if (keyNext && token === TokenType.STRING) {
        field = value;
        expect(!rootKeys.has(field));
        rootKeys.add(field);
        keyNext = false;
      } else if (valueNext) {
        if (field === 'records') expect(token === TokenType.LEFT_BRACKET);
        valueNext = false;
      } else if (token === TokenType.COLON) valueNext = true;
      else if (token === TokenType.COMMA) keyNext = true;
    }
    if (token === TokenType.LEFT_BRACE || token === TokenType.LEFT_BRACKET) depth++;
    if (token === TokenType.RIGHT_BRACE || token === TokenType.RIGHT_BRACKET) depth--;
    if (depth === 1 && token === TokenType.LEFT_BRACE) keyNext = true;
  };
  parser.onValue = ({ value, key, parent }) => {
    if (Array.isArray(parent)) queue.push(value);
    else metadata[key] = value;
  };
  const reader = file.stream().getReader();
  try {
    let bytes = 0;
    let lastUpdate = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      parser.write(chunk.value);
      bytes += chunk.value.byteLength;
      for (const raw of queue) {
        const record = normalizeRecord(raw, recordIds);
        const photos = [];
        for (const photo of record.photos) photos.push(await decodePhoto(photo));
        records.push({ ...record, photos });
      }
      queue = [];
      if (performance.now() - lastUpdate > 400) {
        lastUpdate = performance.now();
        progress?.(Math.floor(100 * bytes / file.size));
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    if (!parser.isEnded) parser.end();
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  expect(rootKeys.has('records'));
  const backup = normalizeBackup({ ...metadata, records: [] });
  const petIds = new Set(backup.pets.map(pet => pet.id));
  expect(records.every(record => !record.petId || petIds.has(record.petId)));
  backup.records = records;
  await change(['records', 'pets', 'settings'], transaction => {
    const missingOnly = (store, item) => {
      const request = store.get(item.id);
      request.onsuccess = () => {
        if (!request.result) store.add(item);
      };
    };
    const records = transaction.objectStore('records');
    const pets = transaction.objectStore('pets');
    for (const pet of backup.pets) missingOnly(pets, pet);
    for (const record of backup.records) missingOnly(records, record);
    transaction.objectStore('settings').put({ ...settings, places: [...new Set([...settings.places, ...backup.places])], id: 'preferences' });
  });
}

const urls = new WeakMap();
export function photoUrl(photo, small = false) {
  if (!photo) return '';
  if (photo.src) return photo.src;
  const blob = (small && photo.thumb) || photo.blob;
  if (!blob) return '';
  if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob));
  return urls.get(blob);
}

export function releasePhotos(photos) {
  for (const photo of photos) {
    for (const blob of [photo.blob, photo.thumb]) {
      if (!blob || !urls.has(blob)) continue;
      URL.revokeObjectURL(urls.get(blob));
      urls.delete(blob);
    }
  }
}

