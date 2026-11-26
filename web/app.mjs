import {
  byDate, dateInput, examples, loadData, saveRecord, deleteRecord, savePet, deletePet, saveSettings, settingsDefault,
  photoUrl, releasePhotos, restoreBackupFile, backupChunks, memoryRecords, speciesGroups
} from './data.mjs';
import { pageView, tabs, esc, command, titleOf } from './views.mjs';
import { captureView, selectionView, recognitionView, editView, shareView } from './flow-views.mjs';
import { calendarView } from './calendar.mjs';
import { preparePhoto, captureFrame, processPhoto, coordinates, weatherAt, createShareCard, downloadBlob, tuneCamera, zoomRange } from './media.mjs';
import { recognize, releaseRecognition } from './recognize.mjs';
import { android, androidFile } from './android-platform.mjs';
import { createPickers, setupStretch } from './ui-controls.mjs';
import { placeName, isCoordinateLabel } from './places.mjs';

const page = document.querySelector('#page');
const pickers = createPickers();
const resetStretch = setupStretch(page, document.querySelector('.page-motion'));
const nav = document.querySelector('#navigation');
const dialog = document.querySelector('#dialog');
const album = document.querySelector('#album-input');
const cameraInput = document.querySelector('#camera-input');
const restoreInput = document.querySelector('#restore-input');
const notice = document.querySelector('#toast');
const samples = examples();
const tabPages = new Map([
  ['home', 'home'], ['timeline', 'home'], ['search', 'home'], ['calendar', 'home'], ['guide', 'guide'], ['category', 'guide'],
  ['species', 'guide'], ['pet', 'memories'], ['memories', 'memories'], ['month', 'memories'], ['places', 'memories'],
  ['place', 'memories'], ['shares', 'memories'], ['profile', 'profile']
]);
const pages = new Set([...tabPages.keys(), 'detail', 'memory', 'capture', 'select', 'identify', 'editor', 'edit', 'share',
  'pets', 'backup', 'recognition', 'permissions', 'privacy', 'reminders']);
const flow = new Set(['capture', 'select', 'identify', 'editor']);
const secondaryTabs = new Map([['detail','home'],['memory','memories'],['edit','home'],['share','home'],['pets','memories'],['backup','profile'],
  ['recognition','profile'],['permissions','profile'],['privacy','profile'],['reminders','profile'],['appearance','profile']]);
pages.add('appearance');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
function applyAppearance(preference) {
  const dark = preference === 'dark' || (preference !== 'light' && (android?.isDarkMode?.() ?? systemTheme.matches));
  android?.appearance?.(dark);
  document.documentElement.dataset.appearance = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#141918' : '#fafbf9';
}
systemTheme.addEventListener('change', () => applyAppearance(state.settings.appearance));
const freshCamera = (thumb = null) => ({
  stream: null, ready: false, pending: false, busy: false, burst: false, error: '', facing: 'environment',
  photos: [], thumb, torch: false, denied: false, token: 0, zoom: null, mirrored: false, exposure: 0, hardwareExposure: 0, exposureTask: null
});
const freshCard = () => ({ theme: 'simple', location: false, note: true });
const state = {
  route: { page: 'home', id: '' }, depth: 0, personal: [], petsOwn: [], records: [], pets: [],
  settings: { ...settingsDefault }, hero: 0, draft: null, editing: null, saving: false, pending: '',
  filters: { query: '', category: '', location: '', date: '' }, guideQuery: '', guideSort: '', guideList: false,
  camera: freshCamera(), petForCapture: '', card: freshCard(), cardBusy: false, lastShare: null,
  month: dateInput(new Date()).slice(0, 7), calendarMonth: dateInput(new Date()).slice(0, 7), calendarDay: '', listLimit: 32, permissions: {}, ioBusy: false
};
let toastTimer;
let petForm;
let locationEdit = 0;
let weatherEdit = 0;
let modeChange = 0;
let changingHistory = false;
let pendingTab = '';
let editingBaseline = '';
let resumeCamera = false;
let systemCameraPending = false;
const cachedTabs = new Map();
let renderedRecords;
const fastTabs = new Set(['home', 'guide']);
const editSnapshot = draft => JSON.stringify({ ...draft, photos: undefined });
const tabRoots = new Set(['home', 'guide', 'memories', 'profile']);
const routePositions = new Map();
const uid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
const get = id => state.records.find(record => record.id === id);
const getDraft = () => state.route.page === 'edit' ? state.editing : state.draft;
const label = (permission, fallback) => ({ granted: '已授权', denied: '已拒绝 · 可在网站设置中更改', prompt: '使用时请求' })[permission] || fallback;

function toast(content, duration = 3300) {
  clearTimeout(toastTimer);
  notice.textContent = content;
  toastTimer = setTimeout(() => { notice.textContent = ''; }, duration);
}

function rebuild() {
  cachedTabs.clear();
  state.personal.sort(byDate);
  state.records = [...state.personal, ...(state.settings.demo ? samples.records : [])].sort(byDate);
  state.pets = [...state.petsOwn, ...(state.settings.demo ? [samples.pet] : [])];
  const grouped = new Map();
  for (const record of state.records) {
    if (!grouped.has(record.category)) grouped.set(record.category, []);
    grouped.get(record.category).push(record);
  }
  state.guideSummary = {
    featured: speciesGroups(state.records).filter(group => !group.sample.petId).slice(0, 3).map(group => group.sample),
    counts: new Map(Array.from(grouped, ([category, records]) => [category, speciesGroups(records).length]))
  };
}

function paint({ reset = false, focus = true } = {}) {
  const route = state.route;
  const active = document.activeElement;
  const floating = !reset && focus && active?.matches('input[type=search]') && page.contains(active);
  const field = floating ? active.dataset.field : '';
  const pressed = !reset && focus && page.contains(active) && active.matches(':focus-visible') ? active.dataset.action : '';
  const scroll = reset ? 0 : page.scrollTop;
  const cached = reset && state.hero === 0 && cachedTabs.get(route.page);
  if (cached) {
    cachedTabs.delete(route.page);
    page.replaceChildren(cached);
  } else if (route.page === 'capture') page.innerHTML = captureView(state);
  else if (route.page === 'select') page.innerHTML = selectionView(state);
  else if (route.page === 'identify') page.innerHTML = recognitionView(state);
  else if (route.page === 'editor' || route.page === 'edit') page.innerHTML = editView(state, getDraft());
  else if (route.page === 'share') page.innerHTML = shareView(state, get(route.id));
  else if (route.page === 'calendar') page.innerHTML = calendarView(state);
  else page.innerHTML = pageView(state);
  if (!cached) pickers.mount(page);
  renderedRecords = state.records;
  const directTab = tabPages.get(route.page);
  const activeTab = directTab || secondaryTabs.get(route.page);
  page.className = `scroll-page route-${route.page}${directTab ? ' has-tabs' : ''}`;
  nav.hidden = !activeTab;
  nav.toggleAttribute('data-subpage', !!activeTab && !directTab);
  if (!nav.firstElementChild && activeTab) nav.innerHTML = tabs(activeTab);
  if (activeTab !== nav.dataset.active) {
    for (const button of nav.querySelectorAll('.navigation-group .tab')) {
      const selected = button.dataset.page === activeTab;
      button.classList.toggle('active', selected);
      if (selected) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    nav.dataset.active = activeTab || '';
  }
  if (state.camera.stream && route.page === 'capture') {
    const video = page.querySelector('video');
    video.srcObject = state.camera.stream;
    video.play().catch(() => {});
  }
  if (field) {
    const input = page.querySelector(`[data-field="${field}"]`);
    if (input) {
      input.focus({ preventScroll: true });
      // Search inputs do not expose selection ranges. Keep the node during input updates instead.
    }
  } else if (pressed) {
    page.querySelector(`button[data-action="${CSS.escape(pressed)}"][data-value="${CSS.escape(active.dataset.value || '')}"]`)?.focus({ preventScroll: true });
  }
  page.scrollTop = scroll;
}

function fromHash() {
  const [slug, id] = location.hash.slice(1).split('/');
  if (!pages.has(slug)) return { page: 'home', id: '' };
  try { return { page: slug, id: decodeURIComponent(id || '') }; }
  catch { return { page: 'home', id: '' }; }
}

function stopCamera() {
  const camera = state.camera;
  camera.token++;
  camera.stream?.getTracks().forEach(track => track.stop());
  camera.stream = null;
  camera.ready = false;
  camera.pending = false;
  camera.torch = false;
}

function leaveFlow() {
  if (state.draft) {
    const used = new Set(state.personal.flatMap(record => record.photos));
    releasePhotos(state.draft.photos.filter(photo => !used.has(photo)));
  }
  releasePhotos(state.camera.photos);
  state.draft = null;
  state.camera.photos = [];
  state.petForCapture = '';
}

function activate(route, previous, pop = false, saved = null) {
  resetStretch();
  if (route.page !== previous.page && !state.hero && fastTabs.has(previous.page) &&
      renderedRecords === state.records && !page.querySelector('.record-card[data-revealed]')) {
    const contents = document.createDocumentFragment();
    contents.append(...page.childNodes);
    cachedTabs.set(previous.page, contents);
  }
  if (previous.page === 'identify' && route.page !== 'identify') releaseRecognition();
  resumeCamera = false;
  systemCameraPending = false;
  if (previous.page === 'capture' && route.page !== 'capture') stopCamera();
  if (flow.has(previous.page) && !flow.has(route.page)) leaveFlow();
  if (route.page !== 'edit') state.editing = null;
  if (route.page !== 'editor' && route.page !== 'edit') state.pending = '';
  state.route = route;
  state.hero = 0;
  modeChange++;
  if (route.page === 'search' && previous.page !== 'search') state.filters = { query: '', category: route.id, location: '', date: '' };
  if (route.page === 'category' && previous.id !== route.id) {
    state.guideQuery = '';
    state.guideSort = '';
  }
  if (route.page === 'share' && previous.page !== 'share') state.card = state.lastShare?.id === route.id ? { ...state.lastShare.card } : freshCard();
  if (route.page === 'edit' && previous.page !== 'edit') {
    const record = get(route.id);
    state.editing = record && !record.example ? draftFor(record.photos, 0, record) : null;
    editingBaseline = editSnapshot(state.editing);
  }
  if (saved) {
    const { scroll, route: savedRoute, ...view } = saved;
    Object.assign(state, view);
  }
  paint({ reset: true });
  animateRoute(route, previous, pop);
  if (route.page === 'capture' && (!pop || android)) void openCamera();
  if (route.page === 'permissions') void updatePermissions();
}

function rememberPosition() {
  const { listLimit, filters, guideQuery, guideSort, hero, calendarMonth, calendarDay, month } = state;
  routePositions.set(state.depth, { route: state.route, scroll: page.scrollTop, listLimit, filters: { ...filters }, guideQuery, guideSort, hero, calendarMonth, calendarDay, month });
}

function go(screen, id = '', replace = false) {
  if (!pages.has(screen)) return;
  if (state.route.page === screen && state.route.id === id) {
    page.scrollTop = 0;
    return;
  }
  pickers.close();
  if (dialog.open) dialog.close();
  const previous = state.route;
  rememberPosition();
  state.listLimit = 32;
  if (!replace) state.depth++;
  const suffix = screen === 'home' ? location.pathname + location.search : '#' + screen + (id ? '/' + encodeURIComponent(id) : '');
  history[replace ? 'replaceState' : 'pushState']({ shiguang: state.depth }, '', suffix);
  activate({ page: screen, id }, previous);
}

function confirmLeave(proceed) {
  if (state.route.page === 'edit' && editingBaseline !== editSnapshot(state.editing)) {
    leaveAction = proceed;
    return modal('放弃未保存的修改？', buttons('放弃修改', 'leave-draft', '', 'danger'));
  }
  if (flow.has(state.route.page) && (state.draft || state.camera.photos.length)) {
    leaveAction = proceed;
    return modal('放弃这次收录？', '<p>这次尚未保存的记录将丢失。</p>' + buttons('放弃收录', 'leave-draft', '', 'danger'));
  }
  proceed();
}

let leaveAction;
function previousPage() {
  if (state.depth > 0) {
    changingHistory = true;
    history.back();
  } else if (state.route.page !== 'home') go('home', '', true);
}

function back(system = false) {
  if (pickers.close()) return;
  if (dialog.open) return dialog.close();
  if (state.saving || changingHistory) return;
  if (android && state.route.page === 'capture' && (state.camera.busy || state.ioBusy)) return toast('正在处理照片…');
  if (openRow?.isConnected) return reveal(openRow, false);
  if (state.route.page === 'editor' && state.draft) return go('identify', '', true);
  if (state.route.page === 'identify' && state.draft?.photos.length > 1) return go('select', '', true);
  if (android && system && !state.depth && state.route.page === 'home') return android.background();
  if (android) confirmLeave(previousPage);
  else previousPage();
}

function selectAndroidTab(tab) {
  if (changingHistory || state.saving) return;
  if (!state.depth) return confirmLeave(() => go(tab, '', true));
  confirmLeave(() => {
    pendingTab = tab;
    changingHistory = true;
    history.go(-state.depth);
  });
}

if (android) {
  window.shiguangBack = () => back(true);
  window.shiguangSystemTheme = () => applyAppearance(state.settings.appearance);
  window.shiguangCameraCancelled = () => {
    if (!systemCameraPending) return;
    systemCameraPending = false;
    if (state.route.page === 'capture') void openCamera();
  };
  window.shiguangVisibility = visible => {
    if (!visible && state.route.page === 'capture' && state.camera.stream) {
      resumeCamera = true;
      stopCamera();
      paint();
    }
    if (visible && !systemCameraPending && state.route.page === 'capture' && (resumeCamera ||
        (state.camera.denied && android.permission('camera')))) {
      resumeCamera = false;
      void openCamera();
    }
    if (visible && state.route.page === 'permissions') void updatePermissions();
  };
}

window.addEventListener('popstate', () => {
  pickers.close();
  if (dialog.open) dialog.close();
  rememberPosition();
  state.depth = history.state?.shiguang ?? 0;
  changingHistory = false;
  if (pendingTab) {
    const tab = pendingTab;
    pendingTab = '';
    const prior = fromHash();
    if (tab === state.route.page && prior.page !== tab) {
      history.replaceState({ shiguang: 0 }, '', '#' + tab);
      activate({ page: tab, id: '' }, state.route);
    } else if (tab === state.route.page) {
      page.scrollTop = 0;
    } else go(tab, '', true);
    return;
  }
  const saved = routePositions.get(state.depth);
  state.listLimit = 32;
  const route = fromHash();
  if (flow.has(route.page) && route.page !== 'capture' && !state.draft) return go('home', '', true);
  activate(route, state.route, true, saved);
  page.scrollTop = saved?.scroll || 0;
});
window.addEventListener('pagehide', stopCamera);
window.addEventListener('pageshow', event => {
  if (event.persisted && state.route.page === 'capture') void openCamera();
});

function startCapture(petId = '') {
  if (state.route.page === 'capture') return;
  state.camera = freshCamera(state.personal[0]?.photos[0]);
  state.petForCapture = petId;
  go('capture');
}

async function openCamera() {
  stopCamera();
  const camera = state.camera;
  if (!navigator.mediaDevices?.getUserMedia || !isSecureContext) {
    camera.error = '点快门打开系统相机，或从相册导入';
    return paint();
  }
  const token = camera.token;
  camera.pending = true;
  camera.error = '';
  camera.denied = false;
  paint();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: camera.facing }, width: { ideal: 2560 }, height: { ideal: 1920 }, frameRate: { ideal: 30 } }, audio: false
    });
    if (token !== camera.token || state.route.page !== 'capture') {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const track = stream.getVideoTracks()[0];
    const tuning = tuneCamera(track);
    await Promise.race([tuning, new Promise(resolve => setTimeout(resolve, 400))]);
    if (token !== camera.token || state.route.page !== 'capture') {
      stream.getTracks().forEach(item => item.stop());
      return;
    }
    camera.stream = stream;
    camera.zoom = zoomRange(track);
    camera.exposure = camera.hardwareExposure = track.getSettings().exposureCompensation || 0;
    camera.mirrored = (track.getSettings().facingMode || camera.facing) === 'user';
    camera.ready = true;
  } catch (error) {
    if (token !== camera.token) return;
    camera.denied = error.name === 'NotAllowedError';
    camera.error = camera.denied
      ? (android ? '相机未授权，点快门打开权限设置，或从相册导入' : '浏览器相机未授权，可使用系统相机或相册')
      : '无法开启取景，点快门试试系统相机';
  } finally {
    if (token === camera.token) {
      camera.pending = false;
      if (state.route.page === 'capture') paint();
    }
  }
}

async function shutter() {
  const camera = state.camera;
  if (camera.pending || state.ioBusy) return;
  if (camera.photos.length >= 12) return toast('这一组最多可选 12 张照片');
  if (!camera.ready) {
    if (android && !android.permission('camera')) return android.openSettings();
    openSystemCamera();
    return;
  }
  if (camera.busy) return;
  camera.busy = true;
  page.querySelector('[data-action=shutter]').disabled = true;
  const video = page.querySelector('video');
  video.parentElement.classList.add('capture-feedback');
  haptic();
  try {
    if (camera.exposureTask) await Promise.race([camera.exposureTask, new Promise(resolve => setTimeout(resolve, 180))]);
    const original = await captureFrame(video);
    if (state.route.page !== 'capture' || state.camera !== camera) return;
    const adjusted = await processPhoto(original, 'capture', camera.exposure - camera.hardwareExposure);
    const photo = await preparePhoto(adjusted || original, 'camera');
    if (state.route.page !== 'capture' || state.camera !== camera) return;
    acceptCaptured(photo);
    if (android) saveCapturedToGallery(photo.blob);
  } catch (error) {
    toast(error.message);
  } finally {
    camera.busy = false;
    video.parentElement?.classList.remove('capture-feedback');
    if (state.route.page === 'capture' && camera.stream) refreshCameraControls();
  }
}

function saveCapturedToGallery(original) {
  const mime = original.type || 'image/jpeg';
  const extension = mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1];
  const taken = dateInput(new Date()).replace(/[-:]/g, '').replace('T', '-');
  void androidFile(`拾光-${taken}-${Date.now() % 100000}.${extension}`, mime, [original], false, true)
    .then(saved => { if (!saved) toast('照片未写入系统相册，仍可在拾光中收录'); })
    .catch(() => toast('系统相册写入失败，仍可在拾光中收录'));
}

function acceptCaptured(photo) {
  const camera = state.camera;
  camera.thumb = photo;
  if (camera.burst) {
    if (camera.photos.length >= 12) return toast('这一组最多可选 12 张照片');
    camera.photos.push(photo);
    toast(`已拍 ${camera.photos.length} 张`);
  } else beginPhotos([photo]);
}

async function flash() {
  const camera = state.camera;
  const track = camera.stream?.getVideoTracks()[0];
  if (!track?.getCapabilities?.().torch) return toast('当前相机未提供补光灯控制');
  try {
    await track.applyConstraints({ advanced: [{ torch: !camera.torch }] });
    camera.torch = !camera.torch;
    page.querySelector('[data-action=flash]')?.classList.toggle('green', camera.torch);
  } catch { toast('当前相机无法切换补光灯'); }
}

function draftFor(photos, selected, original) {
  const main = photos[selected];
  return {
    photos, selected, recommended: selected, keep: true, editId: original?.id || '',
    name: original?.name || '', category: original?.category || (state.petForCapture ? 'pets' : 'other'),
    location: original?.location || main.placeLabel || '', coords: original?.coords || main.location || null,
    takenLocal: dateInput(original?.taken || main.taken), timeSource: original?.timeSource || main.timeSource || '',
    weather: original?.weather || '', weatherSource: original?.weatherSource || '', note: original?.note || '',
    petId: original?.petId || state.petForCapture, newPet: null,
    identification: original?.identification || '待识别', result: { status: 'off', candidates: [], message: '' }
  };
}

function beginPhotos(photos) {
  if (!photos.length) return;
  const pick = photos.reduce((best, photo, i) => (photo.score > photos[best].score ? i : best), 0);
  if (state.draft) releasePhotos(state.draft.photos);
  state.draft = draftFor(photos, pick);
  const replace = flow.has(state.route.page);
  go(photos.length > 1 ? 'select' : 'identify', '', replace);
  if (photos.length === 1 && state.settings.recognition) {
    const draft = state.draft;
    requestAnimationFrame(() => setTimeout(() => {
      if (state.draft === draft && state.route.page === 'identify' && draft.result.status === 'off') void identify();
    }, 0));
  }
}

async function importPhotos(files, source) {
  if (!files.length || state.ioBusy) return;
  state.ioBusy = true;
  const expected = modeChange;
  const photos = [];
  let failures = 0;
  let reason;
  if (files.length > 12) toast('每次最多导入 12 张');
  else toast('正在读取照片…');
  for (const file of files.slice(0, 12)) {
    try {
      const original = android && source === 'camera' ?
        new File([await file.arrayBuffer()], file.name, { type: file.type }) : file;
      photos.push(await preparePhoto(original, source));
    }
    catch (error) { failures++; reason = error.message; }
  }
  state.ioBusy = false;
  if (expected !== modeChange) { releasePhotos(photos); return; }
  if (!failures) toast('');
  if (android && source === 'camera') for (const photo of photos) saveCapturedToGallery(photo.blob);
  if (source === 'camera' && photos.length && state.route.page === 'capture') {
    acceptCaptured(photos[0]);
    if (state.route.page === 'capture') refreshCameraControls();
  } else if (photos.length) beginPhotos(photos);
  if (failures) toast(photos.length ? `有 ${failures} 张照片无法读取` : reason);
}

async function identify() {
  const draft = state.draft;
  if (!draft || draft.result.status === 'loading') return;
  const selected = draft.selected;
  const loading = { status: 'loading', candidates: [], message: '' };
  draft.result = loading;
  paint();
  let result;
  try {
    const candidates = await recognize(draft.photos[selected]);
    result = { status: candidates.length ? 'ready' : 'unknown', candidates, message: '' };
  } catch (error) {
    if (error.name === 'AbortError') {
      if (draft.result === loading) draft.result = { status: 'off', candidates: [], message: '' };
      return;
    }
    console.warn('识别运行失败', error.message);
    result = { status: 'unknown', candidates: [], message: '暂时无法识别，可以先手动收录。' };
  }
  if (draft === state.draft && draft.selected === selected && draft.result === loading) {
    draft.result = result;
    if (state.route.page === 'identify') paint();
  }
}

function pickCandidate(index) {
  const draft = state.draft;
  if (!draft) return;
  const choice = index === undefined ? null : draft.result.candidates[index];
  if (choice) {
    if (!choice.categoryOnly) draft.name = choice.name.slice(0, 80);
    draft.category = choice.category;
    if (choice.category !== 'pets') draft.petId = '';
    draft.identification = !choice.categoryOnly ? '本地模型候选 · 已选用' : draft.identification;
  }
  go('editor', '', true);
}

function valuesForRecord(draft, photoOnly) {
  const taken = new Date(draft.takenLocal);
  if (!Number.isFinite(+taken)) throw new Error('请填写有效的拍摄时间');
  const sorted = [draft.photos[draft.selected], ...draft.photos.filter((_, i) => draft.keep && i !== draft.selected)]
    .map(photo => ({ blob: photo.blob, thumb: photo.thumb, source: photo.source, taken: photo.taken }));
  return {
    id: draft.editId || uid(), name: photoOnly ? '' : draft.name.trim(), photos: sorted, category: photoOnly ? 'other' : draft.category,
    taken: taken.toISOString(), timeSource: draft.timeSource, location: photoOnly ? '' : draft.location.trim(),
    coords: photoOnly ? null : draft.coords, weather: photoOnly ? '' : draft.weather.trim(), weatherSource: photoOnly ? '' : draft.weatherSource,
    note: photoOnly ? '' : draft.note.trim(), petId: !photoOnly && draft.category === 'pets' ? draft.petId : '',
    identification: !photoOnly && draft.name.trim() ? draft.identification : '待识别'
  };
}

async function commitRecord(photoOnly = false) {
  const draft = getDraft();
  if (!draft || state.saving) return;
  let record;
  try { record = valuesForRecord(draft, photoOnly); }
  catch (error) { return toast(error.message); }
  const recordPage = state.route.page;
  const newPet = record.petId && draft.newPet?.id === record.petId ? draft.newPet : null;
  state.saving = true;
  paint();
  try {
    await saveRecord(record, newPet);
    state.personal = [...state.personal.filter(item => item.id !== record.id), record];
    if (newPet) state.petsOwn.push(newPet);
    rebuild();
    if (state.route.page === recordPage) {
      const previous = routePositions.get(state.depth - 1)?.route;
      if (android && previous?.page === 'detail' && previous.id === record.id) previousPage();
      else go('detail', record.id, true);
    } else paint();
    toast(draft.editId ? '更改已保存' : '已保存到拾光');
  } catch (error) {
    toast(error.name === 'QuotaExceededError'
      ? '存储空间不足，请释放空间后重试'
      : (android ? '未能保存记录，请重新打开拾光后重试' : '未能保存，请检查网站存储设置'));
  } finally {
    state.saving = false;
    if (state.route.page === recordPage) paint();
  }
}


function modal(title, content, type = '') {
  dialog.className = type;
  dialog.style.removeProperty('--sheet-offset');
  const handle = type === 'sheet' ? '<button class="sheet-handle" type="button" data-action="toggle-sheet" aria-label="展开操作面板" aria-expanded="false"></button>' : '';
  dialog.innerHTML = type === 'lightbox' ? content : `${handle}<section class="dialog-body"><h2 id="dialog-title" tabindex="-1" autofocus>${esc(title)}</h2>${content}</section>`;
  dialog.setAttribute('aria-label', title);
  pickers.mount(dialog);
  if (!dialog.open) dialog.showModal();
}

function buttons(ok, action, value = '', variant = 'primary') {
  return `<div class="actions">${command('取消', '', 'close-dialog', '', 'outline')}${command(ok, '', action, value, variant)}</div>`;
}

function menuForRecord(id) {
  const record = get(id);
  if (!record) return;
  const controls = [
    command('制作分享卡', 'share', 'open-share', id, 'ghost'),
    command('查看大图', 'expand', 'view-photo', id, 'ghost'),
    ...(record.example ? [] : [
      command('编辑记录', 'edit', 'open-edit', id, 'ghost'),
      command('识别这张照片', 'scan', 'recheck-record', id, 'ghost'),
      command(android && record.photos[0]?.source === 'camera' ? '保存拾光副本' : '保存原照片', 'download', 'download-photo', id, 'ghost'),
      command('移除记录', 'trash', 'confirm-delete', id, 'danger')
    ])
  ];
  modal(titleOf(record), `<div class="dialog-menu">${controls.join('')}</div>${command('关闭', '', 'close-dialog', '', 'outline full')}`, 'sheet');
}

function lightbox(value) {
  const source = document.activeElement?.querySelector('img')?.getBoundingClientRect();
  const [id, number] = value.split(':');
  const record = get(id);
  const index = Number(number) || 0;
  if (!record || !record.photos[index]) return;
  modal(titleOf(record), `<div class="viewer-track" tabindex="0" role="region" aria-label="照片浏览">${record.photos.map((photo, i) =>
    `<img class="lightbox-img" ${i === index ? '' : 'loading="lazy"'} src="${esc(photoUrl(photo))}" alt="${esc(titleOf(record))}${record.photos.length > 1 ? ` · 第 ${i + 1} 张` : ''}">`).join('')}</div>
    <div class="actions">
      ${record.photos.length > 1 ? command('上一张', 'left', 'view-step', '-1', 'ghost', index === 0) : ''}
      ${record.photos.length > 1 ? `<output class="viewer-counter">${index + 1} / ${record.photos.length}</output>` : ''}
      ${record.photos.length > 1 ? command('下一张', 'right', 'view-step', '1', 'ghost', index === record.photos.length - 1) : ''}
      ${command('关闭', 'close', 'close-dialog', '', 'ghost')}
    </div>`, 'lightbox');
  const track = dialog.querySelector('.viewer-track');
  track.scrollLeft = track.clientWidth * index;
  const image = track.children[index];
  if (!reducedMotion.matches && source?.width && image.animate) {
    const target = image.getBoundingClientRect();
    if (target.width && target.height) {
      const scale = Math.min(1, Math.max(.24, source.width / target.width));
      image.animate([
        { transform: `translate(${source.x + (source.width - target.width) / 2 - target.x}px, ${source.y + (source.height - target.height) / 2 - target.y}px) scale(${scale})`, opacity: .52 },
        { transform: 'none', opacity: 1 }
      ], { duration: 250, easing: 'cubic-bezier(.2,.8,.22,1)' });
    }
  }
  track.addEventListener('scroll', () => {
    const position = viewerIndex(track);
    const limit = track.childElementCount;
    const counter = dialog.querySelector('.viewer-counter');
    if (!counter) return;
    const label = `${position + 1} / ${limit}`;
    if (counter.value === label) return;
    counter.value = label;
    dialog.querySelector('[data-value="-1"]').disabled = position === 0;
    dialog.querySelector('[data-value="1"]').disabled = position === limit - 1;
  }, { passive: true });
  track.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    shiftViewer(event.key === 'ArrowLeft' ? -1 : 1);
  });
}

function openPetForm(id = '', link = false) {
  const old = state.petsOwn.find(item => item.id === id);
  petForm = { old, link };
  modal(old ? '编辑猫狗档案' : '新建猫狗档案', `<form id="pet-form">
    <label>昵称<input name="name" placeholder="例如 奶盖" maxlength="60" value="${esc(old?.name || '')}" required></label>
    <label>类型<select name="kind" aria-label="类型"><option value="猫">猫</option><option value="狗"${old?.kind === '狗' ? ' selected' : ''}>狗</option></select></label>
    <label>外观或常见地点<textarea name="note" maxlength="200" rows="2">${esc(old?.note || '')}</textarea></label>
    <div class="actions">${command('取消', '', 'close-dialog', '', 'outline')}<button type="submit" class="button primary">保存档案</button></div>
    </form>`);
}

async function submitPet(form) {
  if (!petForm || state.ioBusy) return;
  const input = new FormData(form);
  const name = String(input.get('name') || '').trim();
  if (!name) return toast('请填写昵称');
  const { old, link } = petForm;
  const pet = { id: old?.id || uid(), name, kind: input.get('kind'), note: String(input.get('note') || '').trim() };
  if (link) {
    const draft = getDraft();
    if (!draft) return;
    draft.newPet = pet;
    draft.petId = pet.id;
    dialog.close();
    return paint();
  }
  state.ioBusy = true;
  try {
    await savePet(pet);
    state.petsOwn = [...state.petsOwn.filter(item => item.id !== pet.id), pet];
    rebuild();
    dialog.close();
    go('pet', pet.id);
    paint();
    toast('档案已保存');
  } catch { toast('未能保存档案'); }
  finally { state.ioBusy = false; }
}

async function eraseRecord(id) {
  const record = get(id);
  if (!record || record.example || state.ioBusy) return;
  state.ioBusy = true;
  try {
    await deleteRecord(id);
    dialog.close();
    state.personal = state.personal.filter(item => item.id !== id);
    releasePhotos(record.photos);
    rebuild();
    if (state.route.id === id && ['detail', 'memory', 'species'].includes(state.route.page)) go('timeline', '', true);
    else paint();
    toast('已移除这条记录');
  } catch { toast('未能移除记录'); }
  finally { state.ioBusy = false; }
}

async function erasePet(id) {
  if (state.ioBusy) return;
  state.ioBusy = true;
  try {
    await deletePet(id);
    state.petsOwn = state.petsOwn.filter(item => item.id !== id);
    state.personal = state.personal.map(record => record.petId === id ? { ...record, petId: '' } : record);
    rebuild();
    dialog.close();
    go('pets', '', true);
    toast('档案已移除，照片仍可查看');
  } catch { toast('未能移除档案'); }
  finally { state.ioBusy = false; }
}

async function updateSettings(change, notify = '') {
  const next = { ...state.settings, ...change };
  try {
    await saveSettings(next);
    state.settings = next;
    if (change.appearance) {
      try { localStorage.setItem('shiguang-appearance', change.appearance); } catch {}
    }
    applyAppearance(state.settings.appearance);
    rebuild();
    paint();
    if (notify) toast(notify);
    return true;
  } catch { toast('未能保存设置'); return false; }
}

function favorite(name) {
  const favorites = state.settings.places;
  const added = !favorites.includes(name);
  return updateSettings({ places: added ? [...favorites, name] : favorites.filter(place => place !== name) }, added ? '地点已收藏' : '已取消收藏');
}

async function locateDraft() {
  const draft = getDraft();
  if (!draft || state.pending) return;
  const stamp = locationEdit;
  state.pending = 'location';
  paint();
  try {
    const result = await coordinates();
    const name = await placeName(result);
    if (getDraft() !== draft) return;
    draft.coords = result;
    if (stamp === locationEdit) draft.location = name || (isCoordinateLabel(draft.location) ? '' : draft.location);
    toast(name ? '已填写省市区' : '已定位，可手动填写地名');
  } catch (error) { toast(error.message); }
  finally {
    if (getDraft() === draft) { state.pending = ''; paint(); }
  }
}

function askWeather() {
  const draft = getDraft();
  if (!draft || state.pending) return;
  const today = draft.takenLocal.slice(0, 10) === dateInput(new Date()).slice(0, 10);
  if (!draft.coords && !today) return toast('这张照片没有拍摄位置，可以手动填写天气');
  const copy = draft.coords ? '用大致坐标和拍摄时间查询天气。若预报服务无响应，会尝试附近气象站的实况。' :
    '这张照片没有位置，将用当前位置查询今天的天气。';
  modal('查询拍摄天气', '<p>' + copy + '</p>' + buttons('查询', 'query-weather'));
}

async function fillWeather() {
  const draft = getDraft();
  if (!draft || state.pending) return;
  dialog.close();
  const changed = weatherEdit;
  const taken = draft.takenLocal;
  const original = draft.coords;
  const positionEdit = locationEdit;
  state.pending = 'weather';
  paint();
  try {
    const where = original || await coordinates();
    const [result, place] = await Promise.all([weatherAt(where, taken), original ? '' : placeName(where)]);
    if (getDraft() !== draft || changed !== weatherEdit || taken !== draft.takenLocal || original !== draft.coords) return;
    draft.coords = where;
    if (place && positionEdit === locationEdit && !draft.location) draft.location = place;
    draft.weather = result.summary;
    draft.weatherSource = result.source;
    toast('已补上天气');
  } catch (error) { toast(error.name === 'TimeoutError' ? '天气查询超时，可手动填写' : error instanceof TypeError ? '天气服务暂不可用，可手动填写' : error.message); }
  finally {
    if (getDraft() === draft) { state.pending = ''; paint(); }
  }
}

async function updatePermissions() {
  if (android) {
    const localLabel = name => android.permission(name) ? '已授权' : '未授权 · 使用时请求';
    state.permissions = { camera: localLabel('camera'), geolocation: localLabel('geolocation') };
    if (state.route.page === 'permissions') paint();
    return;
  }
  const result = {};
  for (const name of ['camera', 'geolocation']) {
    try { result[name] = label((await navigator.permissions.query({ name })).state); }
    catch { /* Browsers expose different permission descriptors. */ }
  }
  try {
    const estimate = await navigator.storage?.estimate?.();
    const persistent = await navigator.storage?.persisted?.();
    const used = estimate?.usage ? ` · 已用约 ${Math.max(.1, estimate.usage / 1048576).toFixed(1)} MB` : '';
    result.storage = (persistent ? '已启用持久存储' : '浏览器管理存储') + used;
  } catch { /* The row stays available without an estimate. */ }
  result.notifications = 'Notification' in window ? label(Notification.permission) : '当前浏览器暂不支持';
  state.permissions = result;
  if (state.route.page === 'permissions') paint();
}

async function persist() {
  try {
    const allowed = await navigator.storage?.persist?.();
    toast(allowed ? '已启用持久存储' : '由浏览器管理存储，可随时导出备份');
  } catch { toast('当前浏览器无法申请持久存储'); }
  void updatePermissions();
}

async function notificationPermission() {
  if (!isSecureContext || !('Notification' in window)) return toast('当前地址或浏览器不支持系统通知');
  try {
    const permission = await Notification.requestPermission();
    toast(permission === 'granted' ? '通知已授权' : '仍会在打开拾光时显示回忆提示');
  } catch { toast('暂时无法请求通知权限'); }
  void updatePermissions();
}

async function maybeRemind() {
  const frequency = state.settings.reminders;
  if (frequency === 'off' || !memoryRecords(state.personal).length) return;
  const since = frequency === 'week' ? 7 : 30;
  if (Date.now() - state.settings.reminderAt < since * 86400000) return;
  const ok = await updateSettings({ reminderAt: Date.now() });
  if (!ok) return;
  toast('往年今日有新的回忆，去「回忆」看看吧', 6000);
  try {
    if (window.Notification?.permission === 'granted') {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.showNotification('拾光 · 往年今日', { body: '你有一条可以重温的往年回忆。', icon: 'assets/icon.png' });
    }
  } catch { /* The in-app reminder is shown independently. */ }
}

function navigateMonth(delta) {
  const [year, month] = state.month.split('-').map(Number);
  state.month = dateInput(new Date(year, month - 1 + delta, 1)).slice(0, 7);
  state.listLimit = 32;
  paint();
}

async function makeCard(id, share) {
  const record = get(id);
  if (state.cardBusy || !record) return;
  const chosen = { ...state.card };
  state.cardBusy = true;
  paint();
  try {
    const png = await createShareCard(record, chosen);
    const filename = `拾光-${titleOf(record).replace(/[\\/:*?"<>|]/g, '')}.png`;
    const file = new File([png], filename, { type: 'image/png' });
    state.lastShare = { id, card: chosen };
    try { localStorage.setItem('shiguang-last-card', JSON.stringify(state.lastShare)); }
    catch { /* The card remains available for this visit. */ }
    if (android) {
      const saved = await androidFile(filename, png.type, [png], share);
      if (saved && !share) toast('分享卡已保存');
      return;
    }
    if (share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: titleOf(record) });
        return;
      } catch (error) { if (error.name === 'AbortError') return; }
    }
    downloadBlob(png, filename);
    toast(share ? '卡片已下载，可以从相册分享' : '分享卡已保存');
  } catch { toast('无法制作分享卡，请再试一次'); }
  finally { state.cardBusy = false; if (state.route.page === 'share') paint(); }
}

async function exportBackup() {
  if (state.ioBusy) return;
  state.ioBusy = true;
  const name = `拾光备份-${dateInput(new Date()).slice(0, 10)}.json`;
  let stream;
  try {
    if (android) {
      toast('正在导出照片和记录…', 15000);
      const chunks = backupChunks([...state.personal], [...state.petsOwn], state.settings.places);
      if (await androidFile(name, 'application/json', chunks)) toast(`已导出 ${state.personal.length} 条记录`);
      else toast('');
      return;
    }
    if (typeof window.showSaveFilePicker === 'function') {
      let handle;
      try {
        handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: '拾光 JSON 备份', accept: { 'application/json': ['.json'] } }] });
        stream = await handle.createWritable();
      } catch (error) {
        if (error.name === 'AbortError') return;
        if (handle) throw error;
      }
    }
    toast('正在导出照片和记录…', 15000);
    const parts = [];
    for await (const chunk of backupChunks([...state.personal], [...state.petsOwn], state.settings.places)) {
      if (stream) await stream.write(chunk);
      else parts.push(chunk);
    }
    if (stream) await stream.close();
    else downloadBlob(new Blob(parts, { type: 'application/json' }), name);
    toast(`已导出 ${state.personal.length} 条记录`);
  } catch {
    await stream?.abort().catch(() => {});
    toast('未能导出备份，请检查设备剩余空间');
  } finally { state.ioBusy = false; }
}

async function importBackup(file) {
  if (!file || state.ioBusy) return;
  state.ioBusy = true;
  const before = state.personal.length;
  toast('正在检查备份和照片…', 15000);
  try {
    await restoreBackupFile(file, state.settings, percent => toast(`正在检查备份 · ${percent}%`, 15000));
    for (const record of state.personal) releasePhotos(record.photos);
    const loaded = await loadData();
    Object.assign(state, { personal: loaded.records, petsOwn: loaded.pets, settings: loaded.settings });
    rebuild();
    paint();
    const added = state.personal.length - before;
    toast(added ? `已恢复 ${added} 条新记录` : '已读取备份，已有的记录已保留');
  } catch (error) {
    toast(error.name === 'QuotaExceededError' ? '存储空间不足，已有记录保留' : '无法读取此备份，已有记录保留');
  } finally { state.ioBusy = false; }
}


function patchSearch() {
  const template = document.createElement('template');
  template.innerHTML = pageView(state);
  for (const selector of ['.result-count', '.record-list', '.species-grid', '[data-guide-count]', '[data-guide-empty]', '[data-load-more]']) {
    const current = page.querySelector(selector);
    const next = template.content.querySelector(selector);
    if (current && next) current.replaceWith(next);
  }
}

function toggleCalendarMonth(delta, direct = false) {
  const [year, month] = state.calendarMonth.split('-').map(Number);
  const chosen = new Date(year, direct ? delta - 1 : month - 1 + delta, 1);
  if (chosen.getFullYear() < 1900 || chosen.getFullYear() > 2199) return;
  state.calendarMonth = dateInput(chosen).slice(0, 7);
  state.calendarDay = '';
  paint();
}

const actions = {
  back: () => back(), 'leave-draft': () => { dialog.close(); leaveAction?.(); leaveAction = null; },
  'app-settings': () => android?.openSettings(), camera: () => startCapture(), 'pet-camera': id => startCapture(id), flash, shutter: () => shutter(),
  'flip-camera': () => {
    if (state.camera.busy || state.ioBusy) return;
    state.camera.facing = state.camera.facing === 'environment' ? 'user' : 'environment';
    if (!isSecureContext) return toast('可在系统相机中切换前后摄像头');
    void openCamera();
  },
  album: () => { if (!state.ioBusy && !state.camera.busy) album.click(); },
  burst: () => {
    if (state.camera.busy || state.ioBusy) return;
    if (state.camera.burst && state.camera.photos.length) return beginPhotos([...state.camera.photos]);
    state.camera.burst = !state.camera.burst;
    refreshCameraControls();
  },
  'finish-burst': () => { if (!state.camera.busy && !state.ioBusy) beginPhotos([...state.camera.photos]); },
  'system-camera': () => openSystemCamera(),
  'hero-index': value => { state.hero = Number(value); paint(); },
  'select-photo': value => {
    const draft = state.draft;
    if (!draft) return;
    draft.selected = Number(value);
    const chosen = draft.photos[draft.selected];
    draft.takenLocal = dateInput(chosen.taken);
    draft.timeSource = chosen.timeSource;
    draft.coords = chosen.location || null;
    draft.location = chosen.placeLabel || '';
    draft.weather = '';
    draft.weatherSource = '';
    draft.result = { status: 'off', candidates: [], message: '' };
    paint();
  },
  'use-selection': value => {
    state.draft.keep = value === 'all';
    go('identify', '', true);
    if (state.settings.recognition) void identify();
  },
  recognize: identify,
  'focus-camera': (_, event) => meterCamera(event),
  'external-identify': externalIdentify,
  'share-identification-photo': shareIdentificationPhoto,
  'plant-identification-guide': openPlantGuide,
  'edit-draft': value => pickCandidate(value === 'candidate' ? 0 : undefined),
  'pick-candidate': value => pickCandidate(Number(value)),
  'save-record': value => commitRecord(value === 'photo'),
  'record-menu': menuForRecord,
  'close-dialog': () => { dialog.close(); if (state.route.page === 'edit' || state.route.page === 'editor') paint(); },
  'view-photo': lightbox,
  'open-share': id => go('share', id),
  'open-edit': id => go('edit', id),
  'recheck-record': id => {
    const record = get(id);
    if (!record || record.example) return;
    state.draft = draftFor(record.photos, 0, record);
    go('identify');
    void identify();
  },
  'download-photo': async id => {
    const record = get(id);
    const photo = record?.photos[0]?.blob;
    if (!photo) return;
    const filename = photo.name || `${titleOf(record)}.${photo.type.split('/')[1] || 'jpg'}`;
    if (android) {
      dialog.close();
      if (await androidFile(filename, photo.type, [photo])) toast('已保存照片');
    } else downloadBlob(photo, filename);
  },
  'confirm-delete': id => modal('移除这条记录', '<p>这会移除拾光里的照片和记录。原系统相册中的照片仍会保留。</p>' + buttons('移除', 'erase-record', id, 'danger')),
  'erase-record': eraseRecord,
  'pet-edit': id => openPetForm(id),
  'pet-menu': id => modal('档案操作', `<div class="dialog-menu">${command('编辑档案', 'edit', 'pet-edit', id, 'ghost')}
    ${command('移除档案', 'trash', 'confirm-delete-pet', id, 'danger')}</div>`),
  'confirm-delete-pet': id => modal('移除猫狗档案', '<p>已收录的照片将保留，并解除与该档案的关联。</p>' + buttons('移除', 'erase-pet', id, 'danger')),
  'erase-pet': erasePet,
  'favorite-place': favorite,
  'place-add': () => modal('收藏地点', `<form id="place-form"><label>地点名称<input name="name" required maxlength="100"></label>
    <div class="actions">${command('取消', '', 'close-dialog', '', 'outline')}<button type="submit" class="button primary">收藏</button></div></form>`),
  'clear-filters': () => {
    state.filters = { ...state.filters, category: '', location: '', date: '' };
    state.listLimit = 32;
    paint();
  },
  'date-filter': () => modal('按拍摄日期筛选', `<form id="date-filter-form"><label>拍摄日期<input type="date" name="date" value="${esc(state.filters.date)}"></label>
    <div class="actions">${command('清除日期', '', 'clear-date', '', 'outline')}<button type="submit" class="button primary">应用</button></div></form>`),
  'clear-date': () => { state.filters.date = ''; state.listLimit = 32; dialog.close(); paint(); },
  'guide-sort': value => { state.guideSort = value; state.listLimit = 32; paint(); },
  'guide-layout': () => { state.guideList = !state.guideList; paint(); },
  'load-more': () => { state.listLimit += 32; paint(); },
  month: value => navigateMonth(Number(value)),
  'calendar-month': value => toggleCalendarMonth(Number(value)),
  'calendar-bar': value => toggleCalendarMonth(Number(value), true),
  'calendar-day': value => {
    state.calendarMonth = value.slice(0, 7);
    state.calendarDay = value;
    state.listLimit = 32;
    paint();
    if (page.querySelector('.calendar-photos')) {
      page.querySelector('.calendar-shots').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  },
  'calendar-today': () => {
    state.calendarDay = dateInput(new Date()).slice(0, 10);
    state.calendarMonth = state.calendarDay.slice(0, 7);
    paint();
  },
  locate: locateDraft, weather: askWeather, 'query-weather': fillWeather,
  'card-theme': value => { state.card.theme = value; paint(); },
  'save-card': id => makeCard(id, false), 'share-card': id => makeCard(id, true),
  'toggle-demo': () => updateSettings({ demo: !state.settings.demo }, state.settings.demo ? '已隐藏示例照片' : '已显示示例照片'),
  'auto-recognition': () => updateSettings({ recognition: !state.settings.recognition }),
  appearance: value => ['system', 'light', 'dark'].includes(value) && updateSettings({ appearance: value }),
  'toggle-sheet': () => expandSheet(!dialog.classList.contains('sheet-expanded')),
  'view-step': value => shiftViewer(Number(value)),
  reminders: value => updateSettings({ reminders: value, reminderAt: 0 }, '回忆提醒已设置'),
  'notify-permission': notificationPermission, persist,
  'test-location': async () => {
    try { await coordinates(); toast('定位可用'); }
    catch (error) { toast(error.message); }
    void updatePermissions();
  },
  export: exportBackup, import: () => { if (!state.ioBusy) restoreInput.click(); }
};

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action], button[data-page], video[data-action]');
  if (!button || button.disabled) return;
  if (button.dataset.page) {
    if (android && nav.contains(button) && tabRoots.has(button.dataset.page)) selectAndroidTab(button.dataset.page);
    else go(button.dataset.page, button.dataset.value);
  }
  else if (Object.hasOwn(actions, button.dataset.action)) {
    try { Promise.resolve(actions[button.dataset.action](button.dataset.value, event)).catch(error => toast(error.message || '暂时无法完成')); }
    catch (error) { toast(error.message || '暂时无法完成'); }
  }
});

function editField(input) {
  const draft = getDraft();
  if (!draft) return;
  const key = input.name;
  if (key === 'petId' && input.value === 'new') {
    input.value = draft.petId;
    pickers.sync(input);
    openPetForm('', true);
    return;
  }
  if (draft[key] === input.value) return;
  draft[key] = input.value;
  if (key === 'name') draft.identification = input.value.trim() ? '手动命名' : '待识别';
  if (key === 'location') locationEdit++;
  if (key === 'takenLocal') draft.timeSource = '手动填写';
  if (key === 'weather') { weatherEdit++; draft.weatherSource = input.value.trim() ? '手动填写' : ''; }
  if (key === 'category') {
    if (draft.category !== 'pets') draft.petId = '';
    paint();
  }
  if (key === 'note') page.querySelector('#note-counter').textContent = `${draft.note.length}/200`;
}

let searchTimer;
function scheduleSearch(input) {
  if (input.dataset.field === 'query') state.filters.query = input.value;
  else state.guideQuery = input.value;
  state.listLimit = 32;
  const route = state.route;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { if (state.route === route) patchSearch(); }, 130);
}

document.addEventListener('compositionstart', event => {
  if (['query','guide-query'].includes(event.target.dataset.field)) clearTimeout(searchTimer);
});

document.addEventListener('compositionend', event => {
  if (['query','guide-query'].includes(event.target.dataset.field)) scheduleSearch(event.target);
});

document.addEventListener('input', event => {
  const input = event.target;
  if (input.dataset.field === 'exposure') { setExposure(input); return; }
  if (input.dataset.field === 'zoom') { void adjustZoom(input); return; }
  if (input.dataset.field === 'draft' && !input.matches('select')) editField(input);
  if (!event.isComposing && ['query','guide-query'].includes(input.dataset.field)) scheduleSearch(input);
});

document.addEventListener('change', event => {
  const input = event.target;
  if (input.dataset.field === 'draft' && input.matches('select')) editField(input);
  if (input.dataset.field?.startsWith('filter-')) {
    state.filters[input.dataset.field.slice(7)] = input.value;
    state.listLimit = 32;
    paint();
  }
  if (input.dataset.field === 'card-location') { state.card.location = input.checked; paint(); }
  if (input.dataset.field === 'card-note') { state.card.note = input.checked; paint(); }
  if (input.dataset.field === 'month-value' && input.value) { state.month = input.value; state.listLimit = 32; paint(); }
  if (input.dataset.field === 'calendar-year' && input.value) {
    state.calendarMonth = input.value + state.calendarMonth.slice(4);
    state.calendarDay = '';
    paint();
  }
});

document.addEventListener('submit', event => {
  const form = event.target;
  event.preventDefault();
  if (form.id === 'record-form') void commitRecord();
  if (form.id === 'pet-form') void submitPet(form);
  if (form.id === 'date-filter-form') {
    state.filters.date = new FormData(form).get('date');
    state.listLimit = 32;
    dialog.close();
    paint();
  }
  if (form.id === 'place-form') {
    const name = String(new FormData(form).get('name')).trim();
    if (!name) return toast('请填写地点名称');
    if (state.settings.places.includes(name)) return toast('这个地点已经收藏了');
    dialog.close();
    void favorite(name);
  }
});

function filesFrom(input, action) {
  input.addEventListener('change', () => {
    const files = [...input.files];
    input.value = '';
    action(files);
  });
}
filesFrom(album, files => void importPhotos(files, 'album'));
cameraInput.addEventListener('cancel', () => {
  if (!android && state.route.page === 'capture') void openCamera();
});
filesFrom(cameraInput, files => {
  systemCameraPending = false;
  if (!files.length && !android && state.route.page === 'capture') void openCamera();
  void importPhotos(files, 'camera').finally(() => android?.releaseCaptureFile?.());
});
filesFrom(restoreInput, files => void importBackup(files[0]));
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });

let startTouch;
page.addEventListener('touchstart', event => {
  startTouch = event.target.closest('.hero') ? [event.touches[0].clientX, event.touches[0].clientY] : null;
}, { passive: true });
page.addEventListener('touchend', event => {
  if (!startTouch) return;
  const delta = event.changedTouches[0].clientX - startTouch[0];
  const vertical = event.changedTouches[0].clientY - startTouch[1];
  startTouch = null;
  const count = page.querySelectorAll('.dot').length;
  if (Math.abs(delta) > 36 && Math.abs(vertical) < Math.abs(delta) * .65 && count > 1) {
    state.hero = (state.hero + count + (delta < 0 ? 1 : -1)) % count;
    paint();
  }
}, { passive: true });

function refreshCameraControls() {
  const template = document.createElement('template');
  template.innerHTML = captureView(state);
  for (const selector of ['.capture-actions', '.camera-album']) {
    page.querySelector(selector)?.replaceWith(template.content.querySelector(selector));
  }
  const shutterButton = page.querySelector('[data-action=shutter]');
  if (shutterButton) {
    shutterButton.disabled = state.camera.busy || state.camera.pending;
    shutterButton.setAttribute('aria-label', state.camera.ready ? '拍照' : '使用系统相机');
  }
}

async function init() {
  const requested = fromHash();
  try {
    const loaded = await loadData();
    Object.assign(state, { personal: loaded.records, petsOwn: loaded.pets, settings: loaded.settings });
    state.lastShare = JSON.parse(localStorage.getItem('shiguang-last-card') || 'null');
  } catch { toast('当前浏览器的本地存储暂不可用'); }
  rebuild();
  void resolveLegacyPlaces();
  applyAppearance(state.settings.appearance);
  state.depth = history.state?.shiguang ?? 0;
  const target = flow.has(requested.page) ? { page: 'home', id: '' } : requested;
  if (target.page !== requested.page) history.replaceState({ shiguang: state.depth }, '', location.pathname);
  activate(target, state.route, true);
  if (!android && isSecureContext && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(error => console.warn('离线缓存未就绪', error.message));
  }
  void maybeRemind();
}

void init();


const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function haptic() {
  navigator.vibrate?.(8);
}

function viewerIndex(track) {
  return Math.round(track.scrollLeft / Math.max(track.clientWidth, 1));
}

function shiftViewer(direction) {
  const track = dialog.querySelector('.viewer-track');
  if (!track) return;
  const target = Math.max(0, Math.min(track.childElementCount - 1, viewerIndex(track) + direction));
  track.scrollTo({ left: track.clientWidth * target, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

function expandSheet(expanded) {
  const previousTop = dialog.getBoundingClientRect().top;
  dialog.classList.toggle('sheet-expanded', expanded);
  const dy = previousTop - dialog.getBoundingClientRect().top;
  if (dy && dialog.animate && !reducedMotion.matches) {
    dialog.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], { duration: 240, easing: 'cubic-bezier(.22,1.08,.37,1)' });
  }
  const handle = dialog.querySelector('.sheet-handle');
  if (!handle) return;
  handle.setAttribute('aria-expanded', String(expanded));
  handle.setAttribute('aria-label', expanded ? '收起操作面板' : '展开操作面板');
}

let sheetDrag;
let sheetDraggedAt = -Infinity;
dialog.addEventListener('pointerdown', event => {
  const handle = event.target.closest('.sheet-handle');
  if (!handle || event.button !== 0) return;
  sheetDrag = { id: event.pointerId, start: event.clientY, dy: 0, expanded: dialog.classList.contains('sheet-expanded') };
  handle.setPointerCapture(event.pointerId);
});
dialog.addEventListener('pointermove', event => {
  if (sheetDrag?.id !== event.pointerId) return;
  sheetDrag.dy = event.clientY - sheetDrag.start;
  if (Math.abs(sheetDrag.dy) < 5) return;
  dialog.classList.add('sheet-dragging');
  dialog.style.setProperty('--sheet-offset', `${Math.max(-18, sheetDrag.dy)}px`);
});
function finishSheetDrag(event) {
  if (sheetDrag?.id !== event.pointerId) return;
  const { dy, expanded } = sheetDrag;
  sheetDrag = undefined;
  dialog.classList.remove('sheet-dragging');
  dialog.style.removeProperty('--sheet-offset');
  if (event.type === 'pointercancel' || Math.abs(dy) < 9) return;
  sheetDraggedAt = performance.now();
  if (dy < -36) expandSheet(true);
  else if (dy > 45 && expanded) expandSheet(false);
  else if (dy > 78) dialog.close();
}
dialog.addEventListener('pointerup', finishSheetDrag);
dialog.addEventListener('pointercancel', finishSheetDrag);

let swipe;
let openRow;
let recentSwipe;
function reveal(row, shown) {
  if (shown && openRow && openRow !== row) reveal(openRow, false);
  row.toggleAttribute('data-revealed', shown);
  row.querySelector('.record-swipe-actions').inert = !shown;
  if (shown) openRow = row;
  else if (openRow === row) openRow = undefined;
}

page.addEventListener('pointerdown', event => {
  const link = event.target.closest('.record-link');
  if (!link || event.pointerType !== 'touch' || !event.isPrimary) return;
  const row = link.closest('.record-card');
  if (!row) return;
  const width = row.querySelector('.record-swipe-actions').offsetWidth;
  swipe = { row, surface: link.closest('.record-surface'), width, id: event.pointerId,
    x: event.clientX, y: event.clientY, initial: row.hasAttribute('data-revealed') ? -width : 0, offset: 0, dragging: false };
});
page.addEventListener('pointermove', event => {
  if (swipe?.id !== event.pointerId) return;
  const dx = event.clientX - swipe.x;
  if (!swipe.dragging) {
    const dy = event.clientY - swipe.y;
    if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) { swipe = undefined; return; }
    if (Math.abs(dx) < 10 || (dx > 0 && !swipe.initial)) return;
    if (openRow && openRow !== swipe.row) reveal(openRow, false);
    swipe.dragging = true;
    swipe.row.classList.add('dragging');
    swipe.surface.setPointerCapture(event.pointerId);
  }
  swipe.offset = Math.min(0, Math.max(-swipe.width, swipe.initial + dx));
  swipe.row.style.setProperty('--swipe-offset', `${swipe.offset}px`);
}, { passive: true });

function finishSwipe(event) {
  if (swipe?.id !== event.pointerId) return;
  const { row, initial, offset, width, dragging } = swipe;
  swipe = undefined;
  if (!dragging) return;
  row.classList.remove('dragging');
  row.style.removeProperty('--swipe-offset');
  const keepOpen = event.type === 'pointercancel' ? !!initial : offset < -width / 2;
  reveal(row, keepOpen);
  recentSwipe = { row, time: performance.now() };
  if (keepOpen && !initial) haptic();
}
page.addEventListener('pointerup', finishSwipe);
page.addEventListener('pointercancel', finishSwipe);

document.addEventListener('click', event => {
  const row = event.target.closest('.record-card');
  const sheetClick = performance.now() - sheetDraggedAt < 240 && event.target.closest('.sheet-handle');
  if (sheetClick || (recentSwipe?.row === row && performance.now() - recentSwipe.time < 220 && !event.target.closest('.record-swipe-actions'))) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  if (openRow && !event.target.closest('.record-swipe-actions')) {
    const closeOnly = row === openRow && event.target.closest('.record-link');
    reveal(openRow, false);
    if (closeOnly) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
}, true);

page.addEventListener('contextmenu', event => {
  const photo = event.target.closest('.record-link, .grid-photo, .feature-companion, .hero[data-page=detail]');
  if (!photo?.dataset.value) return;
  event.preventDefault();
  menuForRecord(photo.dataset.value);
});


function meterCamera(event) {
  const video = event.target.closest('video');
  const track = state.camera.stream?.getVideoTracks()[0];
  if (!video || !track || !video.videoWidth) return;
  const rect = video.getBoundingClientRect();
  const caps = track.getCapabilities?.();
  const scale = Math.max(rect.width / video.videoWidth, rect.height / video.videoHeight);
  const width = video.videoWidth * scale, height = video.videoHeight * scale;
  const x = (event.clientX - rect.left + (width - rect.width) / 2) / width;
  const y = (event.clientY - rect.top + (height - rect.height) / 2) / height;
  const point = { x: state.camera.mirrored ? 1 - x : x, y };
  const settings = { pointsOfInterest: [{ x: Math.max(0, Math.min(1, point.x)), y: Math.max(0, Math.min(1, point.y)) }] };
  if (caps?.focusMode?.includes('single-shot')) settings.focusMode = 'single-shot';
  void track.applyConstraints({ advanced: [settings] }).catch(() => {});

  const preview = video.parentElement;
  preview.querySelector('.metering-point')?.remove();
  const marker = document.createElement('span');
  marker.className = 'metering-point';
  marker.style.left = (event.clientX - rect.left) + 'px';
  marker.style.top = (event.clientY - rect.top) + 'px';
  preview.append(marker);
  setTimeout(() => marker.remove(), 700);
}

function setExposure(input) {
  const camera = state.camera;
  camera.exposure = Number(input.value);
  input.nextElementSibling.value = `${camera.exposure > 0 ? '+' : ''}${camera.exposure.toFixed(2)} EV`;
  if (camera.exposureTask) return;
  const track = camera.stream?.getVideoTracks()[0];
  const range = track?.getCapabilities?.().exposureCompensation;
  if (!range || !Number.isFinite(range.max)) return;
  camera.exposureTask = (async () => {
    let applied;
    do {
      applied = camera.exposure;
      const step = range.step || .01;
      const hardware = Math.min(range.max, Math.max(range.min, Math.round(applied / step) * step));
      try {
        await track.applyConstraints({ advanced: [{ exposureCompensation: hardware }] });
        camera.hardwareExposure = track.getSettings().exposureCompensation || 0;
      } catch { camera.hardwareExposure = 0; }
    } while (applied !== camera.exposure && track.readyState === 'live');
  })().finally(() => { camera.exposureTask = null; });
}

function externalIdentify() {
  if (!state.draft) return;
  modal('用其他 App 识图', '<p>将发送去掉定位信息的照片副本。选花伴侣等识图应用，查完后回来填名称。</p>' +
    '<div class="actions stacked">' + command('分享识图照片', 'share', 'share-identification-photo') +
    command('打开花伴侣官网', 'leaf', 'plant-identification-guide', '', 'outline') + '</div>');
}

async function shareIdentificationPhoto() {
  const draft = state.draft;
  if (!draft || state.ioBusy) return;
  const photo = draft.photos[draft.selected];
  if (!photo.blob) return;
  state.ioBusy = true;
  try {
    const blob = await processPhoto(photo.blob, 'share');
    if (!blob) throw new Error('暂时无法制作识图副本');
    const file = new File([blob], '拾光-识图.jpg', { type: 'image/jpeg' });
    dialog.close();
    if (android) await androidFile(file.name, file.type, [file], true);
    else if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      downloadBlob(file, file.name);
      toast('识图副本已下载，可以在识图平台从相册选择');
    }
  } catch (error) {
    if (error.name !== 'AbortError') toast(error.message || '暂时无法分享照片');
  } finally { state.ioBusy = false; }
}

function openPlantGuide() {
  if (android) android.openPlantGuide?.();
  else window.open('https://www.iplant.cn/hbl', '_blank', 'noopener,noreferrer');
}

function openSystemCamera(fromShutter = false) {
  const camera = state.camera;
  if (state.route.page !== 'capture' || state.ioBusy || (camera.busy && !fromShutter)) return;
  if (android && !android.permission('camera')) return android.openSettings();
  if (systemCameraPending) return;
  systemCameraPending = !!android;
  stopCamera();
  cameraInput.setAttribute('capture', camera.facing);
  cameraInput.click();
}

async function adjustZoom(input) {
  const camera = state.camera;
  const zoom = camera.zoom;
  const track = camera.stream?.getVideoTracks()[0];
  if (!zoom || !track || !camera.ready) return;
  const desired = Math.max(zoom.min, Math.min(zoom.max, Number(input.value)));
  if (!Number.isFinite(desired)) return;
  zoom.target = desired;
  if (zoom.applies) return;
  zoom.applies = true;
  try {
    while (camera === state.camera && track === camera.stream?.getVideoTracks()[0] && zoom.target !== null) {
      const next = zoom.target;
      zoom.target = null;
      await track.applyConstraints({ advanced: [{ zoom: next }] });
      zoom.value = track.getSettings().zoom ?? next;
      const display = page.querySelector('.zoom-value');
      if (display) display.textContent = `${Number(zoom.value.toFixed(2))}×`;
    }
    if (input.isConnected) input.value = String(zoom.value);
  } catch {
    if (input.isConnected) input.value = String(zoom.value);
    toast('当前镜头暂时无法调节，可使用系统相机');
  } finally { zoom.applies = false; }
}

let routeMotion;
const browsePages = new Set(['home', 'timeline', 'search', 'calendar', 'guide', 'category', 'memories', 'month', 'place', 'places']);
const focusPages = new Set(['detail', 'memory', 'species', 'pet', 'search', 'edit', 'share']);
function animateRoute(route, previous, back) {
  routeMotion?.cancel();
  if (reducedMotion.matches || !page.animate || route.page === previous.page) return;
  const entering = focusPages.has(route.page) && (browsePages.has(previous.page) || focusPages.has(previous.page));
  const returning = back && (browsePages.has(route.page) || focusPages.has(route.page)) && focusPages.has(previous.page);
  if (!entering && !returning) return;
  routeMotion = page.animate([
    { opacity: .68, transform: `translate3d(0, ${returning ? -5 : 12}px, 0)` },
    { opacity: 1, transform: 'none' }
  ], { duration: returning ? 185 : 235, easing: 'cubic-bezier(.18,.78,.23,1)' });
}

async function resolveLegacyPlaces() {
  const pending = state.personal.filter(record => record.coords && (!record.location || isCoordinateLabel(record.location)));
  if (!pending.length) return;
  const places = new Map(await Promise.all(pending.map(async record => [record, await placeName(record.coords)])));
  if (![...places.values()].some(Boolean)) return;
  state.personal = state.personal.map(record => places.get(record) ? { ...record, location: places.get(record) } : record);
  rebuild();
  if (['home','timeline','search','detail','memory','guide','category','calendar'].includes(state.route.page)) paint();
}

