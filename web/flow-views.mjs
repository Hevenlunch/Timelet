import { icon } from './icons.mjs';
import { android } from './android-platform.mjs';
import { categories, categoryOf, dateInput, dayText, known, photoUrl } from './data.mjs';
import { esc, top, command, titleOf } from './views.mjs';

const attrs = (action, value = '') => `data-action="${action}" data-value="${esc(value)}"`;
const img = (photo, alt, small = false) => `<img class="photo" decoding="async" src="${esc(photoUrl(photo, small))}" alt="${esc(alt)}">`;
const option = (label, value, current) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
const referencePhotos = new Map([['山茶花', 'camellia'], ['蔷薇属', 'rose'], ['三色堇', 'pansy'], ['绣球', 'hydrangea'], ['银杏树', 'ginkgo'], ['麻雀', 'sparrow']]);
const empty = (name, glyph) => `<div class="empty"><span class="empty-icon">${icon(glyph, 32)}</span><h2>${name}</h2><p>先拍照或从相册导入。</p></div>`;

export function captureView(data) {
  const cam = data.camera;
  return `${top('拍照识别', `<button class="icon-button ${cam.torch ? 'green' : ''}" type="button" ${attrs('flash')} aria-label="切换补光灯">${icon('flash')}</button>`, true)}
    <div class="camera-preview ${cam.ready ? 'live' : ''} ${cam.mirrored ? 'front' : ''}"><video id="camera-video" data-action="focus-camera" autoplay playsinline muted aria-label="相机取景画面"></video>
      ${!cam.ready ? `<div class="camera-empty">${icon('camera', 42)}<p>${cam.pending ? '正在打开相机…' : '相机取景'}</p></div>` : '<span class="target-box"></span>'}
      <span class="camera-hint">${icon(cam.error ? 'info' : 'leaf', 17)}${esc(cam.error || '对准花草、树木、小动物或有趣的小东西')}</span>
    </div>
    <div class="camera-controls">
      <button type="button" class="camera-album" ${attrs('album')} aria-label="从相册导入">${cam.thumb ? img(cam.thumb, '', true) : icon('image', 25)}<small>相册</small></button>
      <button class="shutter" type="button" ${attrs('shutter')} ${cam.busy || cam.pending ? 'disabled' : ''} aria-label="${cam.ready ? '拍照' : '使用系统相机'}"><span></span></button>
      <button class="icon-button flip" type="button" ${attrs('flip-camera')} aria-label="切换前后摄像头">${icon('rotate', 30)}</button>
    </div>
    ${cam.ready && cam.zoom ? `<label class="camera-zoom"><output class="zoom-value">${Number(cam.zoom.value.toFixed(2))}×</output>
      <input type="range" aria-label="焦段变焦" data-field="zoom" min="${cam.zoom.min}" max="${cam.zoom.max}" step="${cam.zoom.step}" value="${cam.zoom.value}"></label>` : ''}
    ${cam.ready ? `<label class="camera-zoom camera-exposure"><span>曝光</span><input type="range" aria-label="曝光补偿" data-field="exposure" min="-1.5" max="1.5" step="0.25" value="${cam.exposure}"><output>${cam.exposure.toFixed(2)} EV</output></label>` : ''}
    <div class="capture-actions">
      <button type="button" class="chip ${cam.burst ? 'selected' : ''}" ${attrs('burst')} aria-pressed="${cam.burst}">${icon('stack', 16)}连拍</button>
      ${cam.photos.length ? command(`精选 ${cam.photos.length} 张`, 'check', 'finish-burst') : ''}
      ${command('系统相机', 'camera', 'system-camera', '', 'camera-native', cam.busy)}
    </div>`;
}

export function selectionView(data) {
  const draft = data.draft;
  if (!draft) return top('精选照片') + empty('未选择照片', 'image');
  return `${top('精选照片')}
    <div class="quiet select-note">${icon('sparkle', 23)}<p>根据清晰度和曝光推荐代表照。点一下可换选，${android ? '每张照片也会写入系统相册。' : '可选择只保留代表照或保存整组。'}</p></div>
    <div class="selection-grid">${draft.photos.map((photo, index) => `<button type="button" class="select-photo ${index === draft.selected ? 'active' : ''}" ${attrs('select-photo', index)} aria-label="选第 ${index + 1} 张" aria-pressed="${index === draft.selected}">${img(photo, `第 ${index + 1} 张`, true)}
      ${index === draft.recommended ? '<span class="select-badge">' + icon('check', 16) + ' 推荐代表照</span>' : ''}
      ${index === draft.selected ? `<span class="selection-check">${icon('check', 18)}</span>` : ''}</button>`).join('')}</div>
    <div class="actions select-actions">${command('仅保留代表照', 'check', 'use-selection', 'one')}${command('保留这一组', 'tiles', 'use-selection', 'all', 'outline')}</div>`;
}

export function recognitionView(data) {
  const draft = data.draft;
  if (!draft) return top('识别结果') + empty('未选择照片', 'scan');
  const { status, candidates, message } = draft.result;
  const first = candidates[0];
  const name = first?.name || (status === 'loading' ? '正在识别…' : status === 'off' ? '手动收录' : '暂未识别');
  const match = first?.prob >= .75 && !first.caution && !first.categoryOnly ? '可能性较高' : '建议核对';
  const caption = first?.categoryOnly ? '可以先按这个类别收录，稍后再给照片命名。' : first ? (known[first.name]?.blurb || (first.category === 'pets' ? '可以给这只小家伙建一份档案。' : '确认候选，或在保存前修改名称。')) :
    (message || (status === 'loading' ? '正在设备上分析这张照片。' : '可以给照片命名，也可以稍后再识别。'));
  return `${top('识别结果')}
    <div class="result-image">${img(draft.photos[draft.selected], '待识别的照片')}</div>
    <section class="result-panel panel">
      <h2 class="display-title">${esc(name)} ${status === 'loading' ? '<span class="spinner"></span>' : ''}</h2>
      ${first ? `<div class="result-tags"><span class="tag">${esc(categoryOf(first.category).label)}</span><span class="tag">${match}</span></div>` : ''}
      <p aria-live="polite">${esc(caption)}</p>
      <div class="actions">${command(first ? '加入记录' : '填写记录', first ? 'plus' : 'edit', 'edit-draft', first ? 'candidate' : '')}
        ${command(status === 'off' ? '识别这张照片' : '重新识别', 'rotate', 'recognize', '', 'outline', status === 'loading')}</div>
    </section>
    ${candidates.length > 1 ? `<section class="candidate-list"><h2>其他可能的结果</h2>
      ${candidates.slice(1).map((candidate, index) => {
        const reference = referencePhotos.get(candidate.name);
        const art = reference ? `<img class="candidate-reference" src="assets/${reference}.webp" alt="参考图">` : `<span class="empty-icon">${icon(categoryOf(candidate.category).icon, 24)}</span>`;
        return `<button type="button" class="candidate panel" ${attrs('pick-candidate', index + 1)}>
        ${art}<span><strong>${esc(candidate.name)}</strong><small>${esc(categoryOf(candidate.category).label)} · ${reference ? '参考图' : '模型候选'}</small></span>${icon('right', 18)}</button>`;
      }).join('')}
    </section>` : ''}
    ${command('用其他 App 识图', 'share', 'external-identify', '', 'outline full')}
    <button type="button" class="button ghost full" ${attrs('edit-draft')}>稍后识别，先收录照片</button>`;
}

export function editView(data, draft) {
  if (!draft) return top('保存记录') + empty('未找到照片', 'image');
  const row = (name, glyph, content) => `<div class="edit-row"><label for="edit-${glyph}">${icon(glyph, 20)}<span>${name}</span></label>${content.replace(/^<(input|select)/, `<$1 id="edit-${glyph}"`)}</div>`;
  const input = (key, type, hint, max) => `<input type="${type}" name="${key}" data-field="draft" value="${esc(draft[key] || '')}"${type === 'text' ? ` placeholder="${hint}" maxlength="${max}"` : ''}>`;
  const busyLoc = data.pending === 'location';
  const busyWeather = data.pending === 'weather' || busyLoc;
  const pets = data.pets.filter(pet => !pet.example);
  return `${top(draft.editId ? '编辑记录' : '保存记录')}
    <div class="edit-photo">${img(draft.photos[draft.selected], '记录照片', true)}</div>
    <form id="record-form" class="edit-form" novalidate>
      ${row('名称', 'edit', input('name', 'text', '待命名', 80))}
      ${row('分类', 'stack', `<select data-field="draft" name="category" aria-label="分类">${categories.map(item => option(item.label, item.id, draft.category)).join('')}</select>`)}
      ${row('拍摄地点', 'pin', input('location', 'text', draft.coords ? '已定位，可填写地名' : '添加地点', 100))}
      <div class="field-tools">
        ${command(busyLoc ? '定位中…' : '取当前位置', 'pin', 'locate', '', 'tiny', busyLoc)}
      </div>
      ${row('拍摄时间', 'calendar', input('takenLocal', 'datetime-local'))}
      ${draft.timeSource === '导入时间 · 可修改' ? '<p class="field-caption">原图缺少拍摄时间，可手动补填。</p>' : ''}
      ${row('天气', 'sun', input('weather', 'text', '可填写', 80))}
      <div class="field-tools">${draft.weatherSource ? `<small>${esc(draft.weatherSource)}</small>` : ''}
        ${command(data.pending === 'weather' ? '查询中…' : '查询拍摄天气', 'sun', 'weather', '', 'tiny', busyWeather)}</div>
      ${draft.category === 'pets' ? row('猫狗档案', 'paw', `<select data-field="draft" name="petId" aria-label="猫狗档案">
        ${option('未关联', '', draft.petId)}${pets.map(pet => option(pet.name, pet.id, draft.petId)).join('')}
        ${draft.newPet ? option(draft.newPet.name, draft.newPet.id, draft.petId) : ''}
        ${option('＋ 新建档案', 'new', draft.petId)}</select>`) : ''}
      <div class="edit-note"><label for="note">${icon('note', 20)} 备注</label><textarea id="note" name="note" maxlength="200" data-field="draft" placeholder="记录此刻的发现、心情或有趣的细节…">${esc(draft.note)}</textarea><small id="note-counter">${draft.note.length}/200</small></div>
    </form>
    <div class="actions stacked">
      ${command(data.saving ? '正在保存…' : (draft.editId ? '保存更改' : '保存到拾光'), 'check', 'save-record', '', 'primary', data.saving)}
      ${!draft.editId ? command('仅保存照片', 'image', 'save-record', 'photo', 'outline', data.saving) : ''}
    </div>`;
}

export function shareView(data, record) {
  if (!record) return top('制作分享卡') + empty('记录已移除', 'image');
  const { theme, location, note } = data.card;
  const short = record.note || known[record.name]?.blurb;
  const when = new Date(record.taken);
  const showPlace = location ? record.location : '';
  return `${top('制作分享卡')}
    <div class="share-styles segmented" role="group" aria-label="分享卡样式">${[['simple','简洁'],['fresh','清新'],['journal','日记感']].map(([id, label]) =>
      `<button type="button" class="chip ${theme === id ? 'selected' : ''}" ${attrs('card-theme', id)} aria-pressed="${theme === id}">${label}</button>`).join('')}</div>
    <article class="share-preview card-${theme}">
      ${theme === 'journal' ? `<div class="journal-date"><strong>${String(when.getDate()).padStart(2, '0')}</strong><span>${when.getFullYear()} 年 ${when.getMonth() + 1} 月<br>${new Intl.DateTimeFormat('zh-CN', { weekday: 'long' }).format(when)}</span></div>` : ''}
      <div class="share-photo">${img(record.photos[0], titleOf(record))}</div>
      <div class="share-text">
        ${theme === 'fresh' ? `<time class="postcard-date" datetime="${dateInput(when).slice(0, 10)}">${dateInput(when).slice(0, 10).replaceAll('-', '.')}</time>` : ''}
        <h2 class="display-title">${esc(titleOf(record))}</h2>
        ${theme === 'simple' ? `<p>${icon('calendar', 18)} ${dayText(record.taken)}</p>` : ''}
        ${showPlace ? `<p>${icon('pin', 18)} ${esc(showPlace)}</p>` : ''}
        ${note && short ? `<p class="card-note">${esc(short)}</p>` : ''}
        <footer>${icon('leaf', 22)} 拾光</footer>
      </div>
    </article>
    <div class="share-options">
      ${record.location ? `<label><input type="checkbox" data-field="card-location"${location ? ' checked' : ''}>显示地点</label>` : ''}
      ${short ? `<label><input type="checkbox" data-field="card-note"${note ? ' checked' : ''}>显示短句</label>` : ''}
    </div>
    <div class="actions">${command('保存图片', 'download', 'save-card', record.id, 'primary', data.cardBusy)}
      ${command('分享', 'share', 'share-card', record.id, 'outline', data.cardBusy)}</div>`;
}

