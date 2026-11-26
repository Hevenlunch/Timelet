import { icon, illustration } from './icons.mjs';
import { android } from './android-platform.mjs';
import { categories, categoryOf, known, dateInput, dateText, dayText, clockText, filterRecords, speciesGroups, memoryRecords, photoUrl } from './data.mjs';

export const esc = (input = '') => String(input).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const titleOf = record => record?.name || '待命名照片';
const a = (action, value = '') => `data-action="${action}" data-value="${esc(value)}"`;
const show = (page, value = '') => `data-page="${page}" data-value="${esc(value)}"`;
const bg = 'assets/camellia.webp';
const emptyOption = (label, value = '') => `<option value="${esc(value)}">${esc(label)}</option>`;
const option = (label, value, current) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
export const command = (label, glyph, action, value = '', variant = 'primary', disabled = false) =>
  `<button type="button" class="button ${variant}" ${a(action, value)}${disabled ? ' disabled' : ''}>${glyph ? icon(glyph) : ''}<span>${esc(label)}</span></button>`;
const link = (label, glyph, page, value = '', variant = 'primary') =>
  `<button type="button" class="button ${variant}" ${show(page, value)}>${glyph ? icon(glyph) : ''}<span>${esc(label)}</span></button>`;
const iconButton = (label, glyph, attrs, extra = '') =>
  `<button type="button" class="icon-button ${extra}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon(glyph)}</button>`;

export function tabs(active) {
  const tab = (label, glyph, screen) => `<button type="button" ${show(screen)} class="tab ${active === screen ? 'active' : ''}"${active === screen ? ' aria-current="page"' : ''}>${icon(glyph, 23)}<span>${label}</span></button>`;
  return `<div class="sidebar-brand"><img src="assets/icon.svg" alt=""><strong>拾光</strong></div>
  <div class="navigation-group" role="group" aria-label="主要页面">${tab('记录', 'leaf', 'home')}${tab('图鉴', 'book', 'guide')}
  ${tab('回忆', 'image', 'memories')}${tab('我的', 'user', 'profile')}</div>
  <button type="button" class="camera-tab" aria-label="拍照" ${a('camera')}>${icon('camera', 23)}<span>拍照</span></button>`;
}

function title(name, caption = '', end = '') {
  return `<header class="masthead"><div><h1>${esc(name)}</h1>${caption ? `<p>${esc(caption)}</p>` : ''}</div>${end}</header>`;
}

export function top(name, end = '', close = false) {
  return `<header class="topbar">${iconButton(close ? '关闭' : '返回', close ? 'close' : 'left', a('back'))}
    <h1>${esc(name)}</h1><div class="top-end">${end}</div></header>`;
}

function heading(name, end = '') {
  return `<div class="section-heading"><h2>${esc(name)}</h2>${end}</div>`;
}

function more(label, page, value = '') {
  return `<button class="text-button" type="button" ${show(page, value)}>${esc(label)}${icon('right', 15)}</button>`;
}

function picture(record, small = true, extra = '', aboveFold = false) {
  return `<img class="photo ${extra}" src="${esc(photoUrl(record.photos[0], small))}" alt="${esc(titleOf(record))}" ${small && !aboveFold ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async">`;
}

function hero(records, active, mode) {
  if (!records.length) return '';
  const index = active % records.length;
  const record = records[index];
  const target = mode === 'guide' ? show('species', record.id) : mode === 'memories' ? show('memory', record.id) : show('detail', record.id);
  const caption = mode === 'guide' ? (record.location ? `在${record.location}遇见` : '收录进我的图鉴') :
    (record.example && record.name === '山茶花' ? '冬日里温柔绽放的粉色' : record.location || dayText(record.taken));
  return `<div class="hero-wrap">
    <button type="button" class="hero hero-${mode}" ${target}>${picture(record, true, '', true)}
      <span class="hero-copy">${mode === 'memories' ? `<strong>${icon('calendar', 20)} 往年今日</strong><span>${new Date(record.taken).getFullYear()} 年的今天，<br>遇见了${esc(titleOf(record))}</span>` :
        `<strong>${esc(titleOf(record))}</strong><span>${esc(caption)}</span>`}</span>
      <span class="hero-arrow">${icon('right', 22)}</span>
    </button>
    ${records.length > 1 ? `<div class="pagination" aria-label="精选照片">${records.map((_, i) =>
      `<button type="button" class="dot ${i === index ? 'selected' : ''}" ${a('hero-index', i)} aria-label="第 ${i + 1} 张" aria-pressed="${i === index}"></button>`).join('')}</div>` : ''}
  </div>`;
}

function empty(glyph, label, copy = '', buttons = '') {
  return `<section class="empty"><div class="empty-icon">${icon(glyph, 32)}</div><h2>${esc(label)}</h2>${copy ? `<p>${esc(copy)}</p>` : ''}${buttons ? `<div class="actions">${buttons}</div>` : ''}</section>`;
}
const tag = text => `<span class="tag">${esc(text)}</span>`;
const moreResults = (size, limit) => `<div data-load-more>${size > limit ? command('加载更多', 'down', 'load-more', '', 'ghost full') : ''}</div>`;
const demo = rec => rec.example ? '<span class="demo-label">示例</span>' : '';
const findPet = (data, id) => data.pets.find(pet => pet.id === id);
function photoGrid(records) {
  return `<div class="photo-grid">${records.map((record, i) => `<button type="button" class="grid-photo ${i === 4 ? 'wide' : ''}" ${show('detail', record.id)} aria-label="${esc(titleOf(record))}">${picture(record)}</button>`).join('')}</div>`;
}

function libraryViews(active, category = '') {
  const items = [['home', '照片'], ['timeline', '时间线'], ['calendar', '日历']];
  return `<div class="segmented library-views" role="group" aria-label="记录视图">
    ${items.map(([id, label]) => `<button type="button" aria-pressed="${active === id}" ${show(id, id === 'timeline' ? category : '')}>${label}</button>`).join('')}
  </div>`;
}

function featured(records, active) {
  if (!records.length) return '';
  const others = records.slice(0, 3).filter((_, index) => index !== active % Math.min(records.length, 3));
  return `<div class="featured ${others.length === 2 ? 'has-companions' : ''}">
    ${hero(records.slice(0, 3), active, 'home')}
    ${others.length === 2 ? `<div class="feature-companions">${others.map(record => `<button type="button" class="feature-companion" ${show('detail', record.id)}>
      ${picture(record)}<span>${esc(titleOf(record))}</span></button>`).join('')}</div>` : ''}
  </div>`;
}

function home(data) {
  const recent = data.records.slice(0, 5);
  return `${title('拾光', '记录每天偶遇的小美好', `<div class="masthead-tools">${iconButton('动态日历', 'calendar', show('calendar'), 'masthead-button')}${iconButton('搜索记录', 'search', show('search'), 'masthead-button')}</div>`)}
    ${libraryViews('home')}
    ${featured(data.records, data.hero)}
    <div class="category-strip" aria-label="按类别查看">${categories.map(c =>
      `<button type="button" ${show('timeline', c.id)}>${icon(c.icon, 21)}<span>${c.label}</span></button>`).join('')}</div>
    ${heading('最近记录', recent.length ? more('查看更多', 'timeline') : '')}
    ${recent.length ? photoGrid(recent) : empty('camera', '收录你的第一张照片', '拍照或从相册挑一张喜欢的照片。', command('拍照', 'camera', 'camera') + command('相册导入', 'image', 'album', '', 'outline'))}
    ${!data.personal.length && data.records.some(r => r.example) ? `<div class="example-foot">当前展示示例照片 <button type="button" ${a('toggle-demo')}>隐藏示例</button></div>` : ''}`;
}

function recordCard(record, compact = false) {
  const title = titleOf(record);
  return `<article class="record-card ${compact ? 'compact' : ''}" data-record="${esc(record.id)}">
    <div class="record-swipe-actions" inert><button type="button" ${a('open-share', record.id)}>${icon('share', 19)}<span>分享</span></button>
      <button type="button" ${a('record-menu', record.id)}>${icon('more', 19)}<span>更多</span></button></div>
    <div class="record-surface"><button type="button" class="record-link" ${show('detail', record.id)}>
      ${picture(record)}<span class="record-copy"><strong>${esc(title)} ${demo(record)}</strong>${tag(categoryOf(record.category).label)}
      ${record.location ? `<span>${icon('pin', 15)}${esc(record.location)}</span>` : ''}
      <span>${icon('clock', 15)}${esc(compact ? dateText(record.taken) : clockText(record.taken))}</span>
      ${record.weather ? `<span>${icon('sun', 15)}${esc(record.weather)}</span>` : ''}</span>
    </button>
    ${iconButton('记录操作', 'more', a('record-menu', record.id), 'record-more')}</div>
  </article>`;
}

function timelineContent(data, records) {
  if (!records.length) return empty('image', '这里还没有照片', '换个分类看看，或收录一张新照片。');
  const dates = new Map();
  for (const record of records.slice(0, data.listLimit)) {
    const key = dateInput(record.taken).slice(0, 10);
    if (!dates.has(key)) dates.set(key, []);
    dates.get(key).push(record);
  }
  const today = dateInput(new Date()).slice(0, 10);
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return `<div class="timeline">${[...dates].map(([key, list]) => {
    const date = new Date(list[0].taken);
    const label = key === today ? '今天' : key === dateInput(yesterday).slice(0, 10) ? '昨天' : '';
    return `<section class="date-section"><h2>${label ? `<strong>${label}</strong><span> · </span>` : ''}${esc(dayText(date))}</h2>${list.map(item => recordCard(item)).join('')}</section>`;
  }).join('')}</div>${moreResults(records.length, data.listLimit)}`;
}

function searchBox(value, attrs, placeholder = '搜索花草、动物、地点或日期') {
  return `<div class="searchbox">${icon('search', 20)}<input type="search" aria-label="${esc(placeholder)}" placeholder="${esc(placeholder)}" value="${esc(value)}" ${attrs}></div>`;
}

function timeline(data) {
  return `<div class="timeline-heading">
      ${top(data.route.id ? categoryOf(data.route.id).label + '记录' : '记录')}
      <button type="button" class="searchbox search-action" ${show('search', data.route.id)}>${icon('search', 20)}<span>搜索花草、动物、地点或日期</span></button>
    </div>
    <div class="timeline-views">
      ${libraryViews('timeline', data.route.id)}
      ${iconButton('筛选和搜索', 'filter', show('search', data.route.id), 'masthead-button timeline-filter')}
    </div>
    ${timelineContent(data, filterRecords(data.records, { category: data.route.id }))}`;
}

function filters(data) {
  const { category, location, date } = data.filters;
  const places = [...new Set(data.records.map(rec => rec.location).filter(Boolean))].sort();
  return `<div class="chips filters">
    <button type="button" class="chip ${!category && !location && !date ? 'selected' : ''}" ${a('clear-filters')}>全部</button>
    <label class="chip select-chip"><select data-field="filter-category" aria-label="分类">${emptyOption('分类')}${categories.map(c => option(c.label, c.id, category)).join('')}</select>${icon('down', 13)}</label>
    <label class="chip select-chip"><select data-field="filter-location" aria-label="地点">${emptyOption('地点')}${places.map(place => option(place, place, location)).join('')}</select>${icon('down', 13)}</label>
    <button type="button" class="chip ${date ? 'selected' : ''}" ${a('date-filter')}>${esc(date || '日期')}${icon('down', 13)}</button>
  </div>`;
}

function search(data) {
  const results = filterRecords(data.records, data.filters);
  return `${top('搜索')}${searchBox(data.filters.query, 'data-field="query"')}
    ${filters(data)}<p class="muted result-count">找到 ${results.length} 条相关记录</p>
    <div class="record-list">${results.length ? results.slice(0, data.listLimit).map(record => recordCard(record, true)).join('') :
      empty('search', '没有找到相关照片', '试试名称、地点，或调整筛选条件。')}</div>${moreResults(results.length, data.listLimit)}`;
}

function details(record) {
  const date = dateText(record.taken);
  return `<dl class="detail-list panel">
    <div><dt>${icon('calendar', 20)}拍摄时间</dt><dd>${esc(date)}${record.timeSource && record.timeSource !== '相机' && !record.example ? `<small>${esc(record.timeSource)}</small>` : ''}</dd></div>
    <div><dt>${icon('pin', 20)}拍摄地点</dt><dd>${esc(record.location || '未记录')}${record.location && !record.example ? iconButton('收藏地点', 'heart', a('favorite-place', record.location), 'inline-icon') : ''}</dd></div>
    <div><dt>${icon('sun', 20)}天气</dt><dd>${esc(record.weather || '未记录')}${record.weatherSource ? `<small>${esc(record.weatherSource)}</small>` : ''}</dd></div>
  </dl>`;
}

function detail(data, record, memory = false) {
  if (!record) return missing(memory ? '往年今日' : '记录详情');
  const knowledge = known[record.name];
  const pet = findPet(data, record.petId);
  return `${top(memory ? '往年今日' : '记录详情', iconButton('更多操作', 'more', a('record-menu', record.id)))}
    <article class="${memory ? 'memory-detail panel' : 'detail'}">
      <button type="button" class="detail-image" ${a('view-photo', record.id)}>${picture(record, false)}</button>
      <div class="detail-body">
        <h2 class="display-title">${esc(titleOf(record))} ${demo(record)}</h2>
        ${!memory ? tag(knowledge?.tag || categoryOf(record.category).label) : ''}
        ${knowledge && !memory ? `<p>${esc(knowledge.blurb)}</p>` : ''}
        ${record.identification && !memory ? `<p class="muted identification">${esc(record.identification)}</p>` : ''}
        ${details(record)}
        ${record.note ? `<p class="detail-note">${esc(record.note)}</p>` : ''}
        ${pet ? `<button type="button" class="row-link panel" ${show('pet', pet.id)}>${icon('paw')}<strong>${esc(pet.name)}的相遇记录</strong>${icon('right', 17)}</button>` : ''}
        ${record.photos.length > 1 ? `<div class="album-rail">${record.photos.map((photo, i) =>
          `<button type="button" ${a('view-photo', record.id + ':' + i)} aria-label="查看第 ${i + 1} 张"><img class="photo" src="${esc(photoUrl(photo, true))}" alt=""></button>`).join('')}</div>` : ''}
      </div>
    </article>
    <div class="actions detail-actions">
      ${memory && record.location ? link('再去看看', 'pin', 'place', record.location) : ''}
      ${link(memory ? '分享回忆' : '制作分享卡', 'share', 'share', record.id, memory ? 'outline' : (record.example ? 'primary' : 'outline'))}
      ${!memory && !record.example ? link('编辑记录', 'edit', 'edit', record.id) : ''}
    </div>`;
}

function guide(data) {
  const { featured, counts } = data.guideSummary;
  return `${title('图鉴', '慢慢认识你遇见的世界')}
    <div class="guide-grid">${categories.map(c => {
      const count = counts.get(c.id) || 0;
      return `<button type="button" class="guide-tile panel" ${show('category', c.id)}>${illustration(c.illustration)}
        <span><strong>${c.label}</strong><small>${count} ${c.id === 'pets' ? '个条目' : '种'}</small></span>${icon('right', 17)}</button>`;
    }).join('')}</div>
    ${heading('最近新认识', featured.length ? more('查看更多', 'category', 'all') : '')}
    ${featured.length ? hero(featured, data.hero, 'guide') : empty('leaf', '图鉴等着你填满', '给照片一个名称，图鉴会自动整理。')}`;
}

function category(data) {
  const id = data.route.id;
  const label = id === 'all' ? '全部图鉴' : categoryOf(id).label;
  const query = data.guideQuery.trim().toLowerCase();
  let groups = speciesGroups(data.records.filter(r => id === 'all' || r.category === id));
  if (query) groups = groups.filter(g => [g.sample.name, findPet(data, g.sample.petId)?.name].some(name => name?.toLowerCase().includes(query)));
  if (data.guideSort === 'count') groups.sort((a, b) => b.count - a.count);
  return `${top(label, id === 'pets' ? iconButton('管理猫狗档案', 'paw', show('pets'), 'green') : '')}
    ${searchBox(data.guideQuery, 'data-field="guide-query"', '搜索图鉴名称')}
    <div class="chips"><button type="button" class="chip ${!data.guideSort ? 'selected' : ''}" ${a('guide-sort')}>最近遇见</button>
    <button type="button" class="chip ${data.guideSort ? 'selected' : ''}" ${a('guide-sort', 'count')}>我拍过最多</button>
    ${id === 'pets' ? `<button type="button" class="chip" ${show('pets')}>猫狗档案</button>` : ''}</div>
    <div class="section-heading"><p class="muted" data-guide-count>共 ${groups.length} 个条目</p>${iconButton(data.guideList ? '切换为网格' : '切换为列表', data.guideList ? 'tiles' : 'list', a('guide-layout'), 'green')}</div>
    <div class="species-grid ${data.guideList ? 'one-column' : ''}">
      ${groups.slice(0, data.listLimit).map(({ sample, count }) => {
        const pet = findPet(data, sample.petId);
        return `<button type="button" class="species-tile panel" ${pet ? show('pet', pet.id) : show('species', sample.id)}>
          ${picture(sample)}<span><strong>${esc(pet?.name || titleOf(sample))}</strong><small>${icon('leaf', 16)} 遇见 ${count} 次 ${demo(sample)}</small></span></button>`;
      }).join('')}
    </div>
    <div data-guide-empty>${groups.length ? '' : empty(categoryOf(id).icon, '暂无图鉴条目', '为这个分类的照片命名后，条目就会出现在这里。')}</div>
    ${moreResults(groups.length, data.listLimit)}`;
}

function encounters(records) {
  return `<div class="encounters">${records.map(record => `<button type="button" class="encounter" ${show('detail', record.id)}>
    ${picture(record)}<span>${esc(dateText(record.taken))}${record.location ? `<small>${icon('pin', 15)}${esc(record.location)}</small>` : ''}</span>${icon('right', 15)}
  </button>`).join('')}</div>`;
}

function species(data, record) {
  if (!record) return missing('图鉴详情');
  if (record.petId && findPet(data, record.petId)) return petPage(data, findPet(data, record.petId));
  const knowledge = known[record.name];
  const list = data.records.filter(item => item.name && item.name === record.name && item.category === record.category);
  return `${top(titleOf(record), iconButton('查看照片记录', 'more', show('detail', record.id)))}
    <div class="species-hero">${picture(record, false)}</div>
    <article class="specimen panel"><h2 class="display-title">${esc(titleOf(record))}</h2>
      ${tag(knowledge?.tag || categoryOf(record.category).label)}
      ${knowledge?.blurb ? `<p>${esc(knowledge.blurb)}</p>` : ''}
    </article>
    <section class="panel info-section"><h2>${icon('book', 20)} 基本信息</h2>
      <div><span>分类</span><strong>${categoryOf(record.category).label}</strong></div>
      ${knowledge?.family ? `<div><span>科属</span><strong>${esc(knowledge.family)}</strong></div>` : ''}
      ${knowledge?.season ? `<div><span>常见时节</span><strong>${esc(knowledge.season)}</strong></div>` : ''}
    </section>
    ${knowledge?.fact ? `<section class="info-section quiet"><h2>${icon('bulb', 20)} 有趣小知识</h2><p>${esc(knowledge.fact)}</p></section>` : ''}
    <section class="panel info-section"><h2>${icon('leaf', 20)} 我的记录 <small>${list.length} 次</small></h2>
    ${encounters(list)}</section>`;
}

function petPage(data, pet) {
  if (!pet) return missing('相遇记录');
  const list = data.records.filter(rec => rec.petId === pet.id);
  return `${top('熟悉的小家伙', pet.example ? '' : iconButton('档案操作', 'more', a('pet-menu', pet.id)))}
    ${list.length ? `<div class="species-hero">${picture(list[0], false)}<span class="overlay-badge">${icon('paw', 15)}已标记个体</span></div>` : ''}
    <article class="specimen panel">
      <h2 class="display-title">${esc(pet.name)} ${pet.example ? '<span class="demo-label">示例</span>' : ''}</h2>
      ${tag(pet.kind)}${pet.note ? `<p>${esc(pet.note)}</p>` : ''}
    </article>
    <section class="panel info-section"><h2>${icon('paw', 20)} 相遇记录 <small>共 ${list.length} 次</small></h2>
    ${list.length ? encounters(list) : '<p class="muted">添加照片时可以选中这个档案。</p>'}</section>
    ${pet.example ? '' : `<div class="actions">${command('继续记录', 'camera', 'pet-camera', pet.id)}${command('编辑档案', 'edit', 'pet-edit', pet.id, 'outline')}</div>`}`;
}

function petList(data) {
  return `${top('猫狗档案', iconButton('新建档案', 'plus', a('pet-edit'), 'green'))}
    ${data.pets.length ? `<div class="panel settings-list">${data.pets.map(pet => {
      const list = data.records.filter(r => r.petId === pet.id);
      return settingRow('paw', pet.name, `${pet.kind} · ${list.length} 次相遇${pet.example ? ' · 示例' : ''}`, show('pet', pet.id));
    }).join('')}</div>` : empty('paw', '还没有猫狗档案', '为常遇见的猫狗建个档案，收在一起。')}
    <div class="actions">${command('新建档案', 'plus', 'pet-edit')}</div>`;
}

function memories(data) {
  const past = memoryRecords(data.records);
  const date = dateInput(new Date()).slice(0, 7);
  const month = filterRecords(data.records, { date }).slice(0, 3);
  const recentCard = data.lastShare && data.records.find(record => record.id === data.lastShare.id);
  const favorite = data.settings.places[0] || (data.settings.demo ? '滨河公园' : '');
  const favoriteRecord = data.records.find(record => record.location === favorite);
  const item = (glyph, heading, hint, page, art, id = '') => `<button type="button" class="memory-tile panel" ${show(page, id)}>
    <span><strong>${icon(glyph, 23)} ${heading}</strong><small>${hint}</small></span>${art}</button>`;
  return `${title('回忆', '重温与自然相遇的美好')}
    ${past.length ? hero(past.slice(0, 4), data.hero, 'memories') : empty('calendar', '今天没有往年记录', '拍下的今天，会成为以后的回忆。')}
    <div class="memory-rows">
      ${item('paw', '猫狗档案', '给熟悉的小家伙建档，留下每次相遇', 'pets', '')}
      ${item('calendar', '月度回顾', '看看本月都遇见了什么', 'month', month.length ? `<div class="memory-strip">${month.map(record => picture(record)).join('')}</div>` : '')}
      ${item('image', '最近分享卡', '查看做过的自然分享卡', 'shares', recentCard ? `<div class="polaroid">${picture(recentCard)}<small>${esc(titleOf(recentCard))}</small></div>` :
        data.settings.demo ? '<div class="polaroid"><img class="photo" src="assets/camellia.webp" alt=""><small>山茶花</small></div>' : '')}
      ${item('pin', '收藏地点', '常去的自然观察地', 'places', favoriteRecord ? `<div class="memory-thumb">${favorite === '滨河公园' && data.settings.demo ? '<img class="photo" src="assets/park.webp" alt="">' : picture(favoriteRecord)}</div>` : '')}
    </div>`;
}

function month(data) {
  return `${top('月度回顾')}<div class="month-control panel">
    ${iconButton('上个月', 'left', a('month', '-1'))}
    <input aria-label="回顾月份" type="month" data-field="month-value" value="${esc(data.month)}">
    ${iconButton('下个月', 'right', a('month', '1'))}
    </div>${timelineContent(data, filterRecords(data.records, { date: data.month }))}`;
}

function settingRow(glyph, name, copy, attrs, tail) {
  return `<button type="button" class="setting-row" ${attrs}>
    <span class="setting-icon">${icon(glyph, 25)}</span><span class="setting-text"><strong>${esc(name)}</strong>${copy ? `<small>${esc(copy)}</small>` : ''}</span>${tail || icon('right', 17)}
  </button>`;
}

function my(data) {
  const records = data.personal;
  const count = speciesGroups(records).length;
  const blurb = records.length ? '记录自然，收藏时光' : '从第一张照片开始';
  return `${title('我的')}
    <section class="profile-card panel">
      <div class="profile-main"><img src="${esc(records[0] ? photoUrl(records[0].photos[0], true) : bg)}" alt=""><div><h2>拾光</h2><p>${blurb}</p></div></div>
      <div class="profile-stats"><div><span>已记录</span><strong>${records.length}</strong></div><div><span>图鉴</span><strong>${count}</strong></div>
      <div><span>回忆</span><strong>${memoryRecords(records).length}</strong></div></div>
    </section>
    <div class="settings-list panel">
      ${settingRow('sun', '外观', ({ system: '跟随系统', light: '浅色', dark: '深色' })[data.settings.appearance] || '跟随系统', show('appearance'))}
      ${settingRow('scan', '识别方式', '在设备上识别照片', show('recognition'))}
    </div>
    <div class="settings-list panel">
      ${settingRow('cloud', '备份与恢复', '导出和导入本地 JSON', show('backup'))}
      ${settingRow('shield', '权限管理', '相机、位置、存储和通知', show('permissions'))}
      ${settingRow('lock', '隐私', '照片和记录存放在当前浏览器', show('privacy'))}
      ${settingRow('bell', '回忆提醒', '按周或按月回顾往年今日', show('reminders'))}
    </div>`;
}

function configPanel(name, body) {
  return `${top(name)}${body}`;
}

function settings(data, screen) {
  const box = (glyph, name, copy) => `<div class="setting-intro"><span class="empty-icon">${icon(glyph, 30)}</span><h2>${name}</h2><p>${copy}</p></div>`;
  const toggle = value => `<span class="switch ${value ? 'on' : ''}" aria-hidden="true"></span>`;
  switch (screen) {
    case 'appearance':
      return configPanel('外观', `<div class="panel settings-list">${[['system','跟随系统','sliders'], ['light','浅色','sun'], ['dark','深色','moon']].map(([id, title, glyph]) =>
        settingRow(glyph, title, '', a('appearance', id), (data.settings.appearance || 'system') === id ? icon('check', 21) : '<span class="choice-circle"></span>')).join('')}</div>`);
    case 'backup':
      return configPanel('备份与恢复', `${box('cloud', '把记录带到新设备', '一个 JSON 文件包含照片、记录、收藏地点和猫狗档案。换设备后打开拾光，选中同一个文件即可恢复。')}
        <div class="panel settings-list">
          ${settingRow('download', '导出 JSON 备份', `${data.personal.length} 条个人记录 · ${data.personal.reduce((sum, r) => sum + r.photos.length, 0)} 张照片`, a('export'))}
          ${settingRow('upload', '从 JSON 恢复', '合并导入，保留设备上已有的同 ID 记录', a('import'))}
        </div><p class="muted inset-copy">备份包含个人照片和信息，请保存在自己信任的设备或存储空间。</p>`);
    case 'recognition':
      return configPanel('识别方式', `${box('scan', '在设备上识别', '照片由设备上的模型处理。支持部分常见花卉、鸟虫和猫狗类别，结果需你确认。')}
        <div class="panel settings-list">${settingRow('sparkle', '拍摄和导入后自动识别', data.settings.recognition ? '已开启' : '已关闭', `${a('auto-recognition')} role="switch" aria-checked="${data.settings.recognition}"`, toggle(data.settings.recognition))}</div>
        <p class="muted inset-copy">光线充足、主体清楚时更容易分辨。树木、风景和模型覆盖以外的物种可手动命名与分类。</p>`);
    case 'permissions':
      if (android) return configPanel('权限管理', `<div class="panel settings-list">
        ${settingRow('camera', '相机', data.permissions.camera || '拍照时按需请求', a('camera'))}
        ${settingRow('pin', '位置', data.permissions.geolocation || '填写拍摄地点时按需请求', a('test-location'))}
        ${settingRow('sliders', '系统应用设置', '管理拾光的相机和位置授权', a('app-settings'))}
        </div><p class="muted inset-copy">相册仅读取你选中的照片。往年回忆会在打开拾光时提示。</p>`);
      return configPanel('权限管理', `<div class="panel settings-list">
        ${settingRow('camera', '相机', (data.permissions.camera || (globalThis.isSecureContext ? '使用相机时请求' : '当前网页可使用系统拍摄入口')), a('camera'))}
        ${settingRow('pin', '位置', data.permissions.geolocation || '填写拍摄地点时按需请求', a('test-location'))}
        ${settingRow('shield', '浏览器存储', data.permissions.storage || '可请求保留本地数据', a('persist'))}
        ${settingRow('bell', '通知', data.permissions.notifications || '设置回忆提醒时按需请求', a('notify-permission'))}
        </div><p class="muted inset-copy">可以在浏览器的网站设置中更改授权。相册只读取你选中的照片。</p>`);
    case 'privacy':
      return configPanel('隐私', `${box('lock', android ? '照片留在你的设备' : '照片留在你的浏览器', '拍摄、识别和保存无需账号。只有点按查询天气时，会向 Open-Meteo 发送用于查询的大致坐标和时间。')}
        <div class="panel settings-list">${settingRow('image', '显示示例记录', data.settings.demo ? '已开启' : '已关闭', `${a('toggle-demo')} role="switch" aria-checked="${data.settings.demo}"`, toggle(data.settings.demo))}</div>
        <p class="muted inset-copy">分享卡默认隐藏地点，生成的新图片不携带原照片的 EXIF。${android ? '清除应用数据或卸载前' : '清除网站数据前'}，可先导出 JSON 备份。</p>`);
    case 'reminders':
      return configPanel('回忆提醒', `${box('bell', '偶尔想起那一天', '打开拾光时检查往年今日。若有回忆，会按你选的频率提示。')}
        <div class="panel settings-list">${[['off','关闭'],['week','每周最多一次'],['month','每月最多一次']].map(([value, label]) =>
          settingRow('calendar', label, '', a('reminders', value), data.settings.reminders === value ? icon('check', 20) : '<span class="choice-circle"></span>')).join('')}</div>`);
  }
}

function places(data) {
  const list = [...new Set([...data.settings.places, ...(data.settings.demo && data.records.some(r => r.location === '滨河公园') ? ['滨河公园'] : [])])];
  return `${top('收藏地点', iconButton('添加地点', 'plus', a('place-add'), 'green'))}
    ${list.length ? `<div class="panel settings-list">${list.map(name => settingRow('pin', name,
      `${data.records.filter(r => r.location === name).length} 条记录`, show('place', name))).join('')}</div>` :
      empty('pin', '还没有收藏地点', '在记录详情中收藏地点，也可以手动添加。', command('添加地点', 'plus', 'place-add'))}`;
}

function place(data) {
  const name = data.route.id;
  return `${top(name, iconButton(data.settings.places.includes(name) ? '取消收藏' : '收藏地点', 'heart', a('favorite-place', name),
    data.settings.places.includes(name) ? 'favorited' : 'green'))}
    ${timelineContent(data, data.records.filter(record => record.location === name))}`;
}

function shares(data) {
  const last = data.lastShare && data.records.find(record => record.id === data.lastShare.id);
  const example = data.records.find(record => record.id === 'demo-camellia');
  return `${top('最近分享卡')}${last ? `<div class="record-list">${settingRow('image', titleOf(last), '打开分享卡', show('share', last.id))}</div>` :
    empty('image', '还没有制作分享卡', '打开照片详情即可制作。', example ? link('试做一张示例分享卡', 'image', 'share', example.id) : link('查看照片', 'image', 'home'))}`;
}

function missing(name) {
  return `${top(name)}${empty('image', '没有找到这条记录', '记录可能已移除。', link('回到首页', 'leaf', 'home'))}`;
}


const views = { home, timeline, search, guide, category, memories, month, profile: my, pets: petList, places, place, shares };
export function pageView(data) {
  const route = data.route;
  const record = data.records.find(item => item.id === route.id);
  if (Object.hasOwn(views, route.page)) return views[route.page](data);
  if (route.page === 'detail') return detail(data, record);
  if (route.page === 'memory') return detail(data, record, true);
  if (route.page === 'species') return species(data, record);
  if (route.page === 'pet') return petPage(data, findPet(data, route.id));
  return settings(data, route.page) || home(data);
}