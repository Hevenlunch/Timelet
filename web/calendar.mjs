import { dateInput, dayText, photoUrl } from './data.mjs';
import { esc, top, titleOf, command } from './views.mjs';
import { icon } from './icons.mjs';

const serialDay = key => Date.parse(key + 'T00:00:00Z') / 86400000;

export function calendarStats(records, year) {
  const days = new Map();
  const months = new Array(12).fill(0);
  const prefix = year + '-';
  let photos = 0;
  for (const record of records) {
    record.photos.forEach((photo, index) => {
      const key = dateInput(index && photo.taken ? photo.taken : record.taken).slice(0, 10);
      if (!key.startsWith(prefix)) return;
      if (!days.has(key)) days.set(key, []);
      days.get(key).push({ record, photo, index });
      months[Number(key.slice(5, 7)) - 1]++;
      photos++;
    });
  }
  let longest = 0;
  let running = 0;
  let previous = -Infinity;
  for (const key of [...days.keys()].sort()) {
    const day = serialDay(key);
    running = day === previous + 1 ? running + 1 : 1;
    longest = Math.max(longest, running);
    previous = day;
  }
  return { days, photos, longest, months };
}

export function monthGrid(value) {
  const [year, month] = value.split('-').map(Number);
  const first = new Date(year, month - 1, 1);
  const leading = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, offset) => {
    const date = new Date(year, month - 1, 1 + offset - leading, 12);
    const key = dateInput(date).slice(0, 10);
    return { key, date, day: date.getDate(), inMonth: date.getMonth() === month - 1 };
  });
}

const cache = new WeakMap();
function cachedStats(records, year) {
  if (!cache.has(records)) cache.set(records, new Map());
  const byYear = cache.get(records);
  if (!byYear.has(year)) byYear.set(year, calendarStats(records, year));
  return byYear.get(year);
}

const level = count => count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : 3;
const action = (name, value = '') => `data-action="${name}" data-value="${esc(value)}"`;
const arrow = (label, glyph, attrs) => `<button type="button" class="icon-button green" aria-label="${label}" ${attrs}>${icon(glyph, 20)}</button>`;

export function calendarView(data) {
  const today = dateInput(new Date()).slice(0, 10);
  const currentYear = Number(today.slice(0, 4));
  // Personal entries take precedence once there is a real photo to count.
  const source = data.personal.length ? data.personal : data.records;
  const [year, month] = data.calendarMonth.split('-').map(Number);
  const selected = data.calendarDay || (today.startsWith(data.calendarMonth) ? today : `${data.calendarMonth}-01`);
  const stats = cachedStats(source, year);
  const shots = stats.days.get(selected) || [];
  const peak = Math.max(...stats.months, 1);
  const years = new Set([currentYear, year, ...source.flatMap(record =>
    [new Date(record.taken).getFullYear(), ...record.photos.filter(photo => photo.taken).map(photo => new Date(photo.taken).getFullYear())])]);
  const dayLabel = dayText(new Date(selected + 'T12:00:00'));
  return `${top('动态日历', arrow('回到今天', 'calendar', action('calendar-today')))}
    <section class="calendar-overview">
      <div class="calendar-primary"><strong>${stats.days.size}</strong><span>${year} 年记录天数</span>
        ${data.personal.length === 0 && source.length ? '<small class="demo-label">示例数据</small>' : ''}</div>
      <div class="calendar-totals">
        <div><strong>${stats.photos}</strong><span>照片</span></div>
        <div><strong>${stats.longest}</strong><span>最长连续天数</span></div>
      </div>
    </section>
    <section class="year-summary" aria-label="年度足迹">
      <div class="year-heading"><h2>年度足迹</h2><label><select aria-label="统计年份" data-field="calendar-year">
      ${[...years].sort((a, b) => b - a).map(value => `<option value="${value}"${year === value ? ' selected' : ''}>${value} 年</option>`).join('')}
      </select>${icon('down', 14)}</label></div>
      <div class="year-bars">${stats.months.map((count, i) => `<button type="button" class="year-bar ${i + 1 === month ? 'active' : ''}"
        aria-label="${i + 1} 月，${count} 张照片" aria-pressed="${i + 1 === month}" ${action('calendar-bar', i + 1)}>
        <span class="bar-slot"><i style="--bar-height:${count ? Math.max(7, count / peak * 100) : 0}%"></i></span><span>${i + 1}</span>
      </button>`).join('')}</div>
    </section>
    <section class="calendar-section" aria-label="月历">
      <div class="calendar-heading"><h2>${year}年${month}月</h2>
        ${arrow('上个月', 'left', action('calendar-month', -1))}
        ${arrow('下个月', 'right', action('calendar-month', 1))}
      </div>
      <div class="calendar-weekdays" aria-hidden="true">${['一','二','三','四','五','六','日'].map(day => `<span>${day}</span>`).join('')}</div>
      <div class="calendar-grid">${monthGrid(data.calendarMonth).map(item => {
        const count = item.inMonth ? stats.days.get(item.key)?.length || 0 : 0;
        return `<button type="button" class="calendar-cell level-${level(count)}${item.inMonth ? '' : ' adjacent'}${item.key === selected ? ' active' : ''}"
          ${item.key === today ? ' aria-current="date"' : ''} aria-pressed="${item.key === selected}" aria-label="${dayText(item.date)}${item.inMonth ? `，${count} 张照片` : ''}" ${action('calendar-day', item.key)}>
          <span>${item.day}</span>${count ? `<small>${count} 张</small>` : ''}</button>`;
      }).join('')}</div>
      <div class="calendar-legend" aria-label="颜色从浅到深代表照片从少到多">少
        ${[0, 1, 2, 3].map(i => `<i class="level-${i}"></i>`).join('')} 多
      </div>
    </section>
    <section class="calendar-shots">
      <div class="section-heading"><h2>${esc(dayLabel.slice(5))}</h2><span class="muted">${shots.length} 张照片</span></div>
      ${shots.length ? `<div class="calendar-photos">${shots.slice(0, data.listLimit).map(({ record, photo, index }) =>
        `<button type="button" ${action('view-photo', record.id + ':' + index)} aria-label="查看${esc(titleOf(record))}"><img class="photo" loading="lazy" decoding="async" src="${esc(photoUrl(photo, true))}" alt=""><span>${esc(titleOf(record))}</span></button>`).join('')}</div>` :
        '<p class="calendar-no-photos muted">这一天还没有照片。</p>'}
      ${shots.length > data.listLimit ? command('加载更多', 'down', 'load-more', '', 'ghost full') : ''}
    </section>`;
}

