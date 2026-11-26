import { icon } from './icons.mjs';
import { dateInput } from './data.mjs';

const dayKey = date => dateInput(date).slice(0, 10);
const pad = number => String(number).padStart(2, '0');
const labelFor = field => field.getAttribute('aria-label') ||
  field.labels?.[0]?.textContent.trim() || (field.type === 'month' ? '选择月份' : '选择日期');
const textFor = field => field.matches('select') ? field.selectedOptions[0]?.textContent : field.value.replace('T', ' ');
const fields = 'select, input[type=date], input[type=datetime-local], input[type=month]';

export function createPickers() {
  const picker = document.createElement('dialog');
  picker.className = 'picker-sheet';
  picker.id = 'app-picker';
  document.body.append(picker);
  let field;
  let trigger;
  let view;
  let working;
  const controls = document.createElement('div');
  controls.className = 'picker-controls';

  function button(name, action, value = '', glyph = '') {
    const node = document.createElement('button');
    node.type = 'button';
    node.dataset.pick = action;
    node.dataset.value = value;
    if (glyph) node.innerHTML = icon(glyph, 19);
    else node.textContent = name;
    node.setAttribute('aria-label', name);
    return node;
  }

  function monthFocus(value) {
    const [year, month] = (value || dayKey(new Date())).split('-').map(Number);
    return new Date(year, month - 1, 1, 12);
  }

  function options() {
    const list = document.createElement('div');
    list.className = 'picker-options';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', labelFor(field));
    for (const option of field.options) {
      const selected = option.index === field.selectedIndex;
      const item = button(option.textContent, 'option', String(option.index));
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      item.autofocus = selected && !option.disabled;
      item.disabled = option.disabled;
      if (selected) {
        item.insertAdjacentHTML('beforeend', icon('check', 18));
        item.classList.add('selected');
      }
      list.append(item);
    }
    list.addEventListener('keydown', event => {
      if (!['ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const choices = Array.from(list.querySelectorAll('button:not(:disabled)'));
      const index = choices.indexOf(document.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? choices.length - 1 :
        (index + choices.length + (event.key === 'ArrowUp' ? -1 : 1)) % choices.length;
      choices[next]?.focus();
    });
    return list;
  }

  function dateOptions() {
    const panel = document.createElement('div');
    panel.className = 'picker-date';
    const year = view.getFullYear();
    const month = view.getMonth();
    const monthOnly = field.type === 'month';
    const step = monthOnly ? 12 : 1;
    const header = document.createElement('div');
    header.className = 'picker-date-nav';
    const date = document.createElement('strong');
    date.textContent = monthOnly ? `${year} 年` : `${year} 年 ${month + 1} 月`;
    header.append(button(monthOnly ? '上一年' : '上个月', 'move', -step, 'left'), date, button(monthOnly ? '下一年' : '下个月', 'move', step, 'right'));
    panel.append(header);
    const grid = document.createElement('div');
    grid.className = monthOnly ? 'picker-months' : 'picker-days';
    if (monthOnly) {
      for (let index = 0; index < 12; index++) {
        const key = `${year}-${pad(index + 1)}`;
        const item = button(`${index + 1} 月`, 'day', key);
        item.setAttribute('aria-pressed', String(working.date === key));
        grid.append(item);
      }
    } else {
      for (const day of ['一','二','三','四','五','六','日']) {
        const cell = document.createElement('span');
        cell.textContent = day;
        grid.append(cell);
      }
      const offset = (view.getDay() + 6) % 7;
      for (let index = 0; index < 42; index++) {
        const day = new Date(year, month, index - offset + 1, 12);
        const key = dayKey(day);
        const item = button(key, 'day', key);
        item.textContent = day.getDate();
        item.classList.toggle('muted', day.getMonth() !== month);
        item.setAttribute('aria-pressed', String(working.date === key));
        grid.append(item);
      }
    }
    panel.append(grid);
    if (field.type === 'datetime-local') {
      const time = document.createElement('div');
      time.className = 'picker-time';
      for (const [key, text, maximum] of [['hour','小时',23], ['minute','分钟',59]]) {
        const label = document.createElement('label');
        label.textContent = text;
        const input = document.createElement('input');
        input.type = 'text';
        input.inputMode = 'numeric';
        input.maxLength = 2;
        input.value = working[key];
        input.addEventListener('input', () => {
          input.value = input.value.replace(/[^0-9]/g, '').slice(0, 2);
          working[key] = input.value;
        });
        input.addEventListener('blur', () => {
          working[key] = pad(Math.min(maximum, Number(input.value)));
          input.value = working[key];
        });
        label.append(input);
        time.append(label);
      }
      panel.append(time);
    }
    controls.replaceChildren(button('取消', 'close'), button('确定', 'done'));
    panel.append(controls);
    return panel;
  }

  function render() {
    const heading = document.createElement('div');
    heading.className = 'picker-heading';
    const title = document.createElement('h2');
    title.textContent = labelFor(field);
    heading.append(title, button('关闭选项', 'close', '', 'close'));
    picker.replaceChildren(heading, field.matches('select') ? options() : dateOptions());
    picker.setAttribute('aria-label', title.textContent);
  }

  function choose(value) {
    const input = field;
    if (!input?.isConnected) return picker.close();
    input.value = value;
    trigger.querySelector('span').textContent = textFor(input) || labelFor(input);
    picker.close();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  picker.addEventListener('click', event => {
    if (event.target === picker) { picker.close(); return; }
    const control = event.target.closest('[data-pick]');
    if (!control || !field) return;
    const value = control.dataset.value;
    switch (control.dataset.pick) {
      case 'close': picker.close(); break;
      case 'option': choose(field.options[Number(value)].value); break;
      case 'move': {
        const shifted = new Date(view.getFullYear(), view.getMonth() + Number(value), 1, 12);
        if (shifted.getFullYear() >= 1900 && shifted.getFullYear() <= 2200) {
          view = shifted;
          render();
          picker.querySelector(`[data-pick=move][data-value="${value}"]`)?.focus({ preventScroll: true });
        }
        break;
      }
      case 'day':
        working.date = value;
        view = monthFocus(value);
        render();
        picker.querySelector('[data-pick=day][aria-pressed=true]')?.focus({ preventScroll: true });
        break;
      case 'done': {
        const time = field.type === 'datetime-local' ?
          `T${pad(Math.min(23, Number(working.hour)))}:${pad(Math.min(59, Number(working.minute)))}` : '';
        choose(working.date + time);
        break;
      }
    }
  });

  picker.addEventListener('close', () => {
    if (picker.open) return;
    trigger?.setAttribute('aria-expanded', 'false');
    field = undefined;
    trigger = undefined;
  });

  function mount(root) {
    for (const input of root.querySelectorAll(fields)) {
      if (input.hidden) continue;
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'picker-trigger';
      choice.setAttribute('aria-haspopup', 'dialog');
      choice.setAttribute('aria-expanded', 'false');
      choice.setAttribute('aria-controls', picker.id);
      choice.setAttribute('aria-label', labelFor(input));
      choice.innerHTML = '<span></span>' + icon('down', 14);
      choice.querySelector('span').textContent = textFor(input) || labelFor(input);
      input.hidden = true;
      input.after(choice);
      choice.addEventListener('click', () => {
        if (picker.open) return;
        field = input;
        trigger = choice;
        choice.setAttribute('aria-expanded', 'true');
        if (!input.matches('select')) {
          const [date, time] = (input.value || dateInput(new Date())).split('T');
          const [hour, minute] = (time || '12:00').split(':');
          working = { date: input.type === 'month' ? date.slice(0, 7) : date, hour, minute };
          view = monthFocus(date);
        }
        render();
        picker.showModal();
      });
    }
  }

  function sync(input) {
    const label = input.nextElementSibling?.querySelector('span');
    if (label) label.textContent = textFor(input) || labelFor(input);
  }

  return { mount, sync, close: () => { if (picker.open) { picker.close(); return true; } return false; } };
}

export function setupStretch(page, motion) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let drag;
  let frame = 0;
  let distance = 0;
  let displayed = 0;
  let release;

  function reset() {
    drag = undefined;
    cancelAnimationFrame(frame);
    frame = 0;
    distance = displayed = 0;
    release?.cancel();
    release = undefined;
    motion.style.removeProperty('transform');
    motion.style.removeProperty('transform-origin');
  }

  const transform = y => `translate3d(0, ${y}px, 0) scaleY(${1 + Math.abs(y) / 2300})`;

  page.addEventListener('touchstart', event => {
    if (release || drag) reset();
    if (reduced.matches || event.touches.length !== 1 ||
        page.matches('.route-capture') || document.activeElement?.matches('input, textarea, [contenteditable]') ||
        event.target.closest('input, textarea, select, video, .record-card[data-revealed], .picker-trigger')) return;
    const { clientX, clientY } = event.touches[0];
    const scroll = Math.max(0, page.scrollTop);
    const max = Math.max(0, page.scrollHeight - page.clientHeight);
    // Normal scrolling remains on the compositor. Only an outward drag that starts at an edge stretches.
    if (scroll <= 1 || max - scroll <= 1) drag = { x: clientX, y: clientY, top: scroll <= 1, bottom: max - scroll <= 1 };
  }, { passive: true });

  page.addEventListener('touchmove', event => {
    if (!drag || event.touches.length !== 1) return;
    const finger = event.touches[0];
    const dy = finger.clientY - drag.y;
    if (!drag.direction) {
      if (Math.abs(finger.clientX - drag.x) > Math.max(6, Math.abs(dy))) { drag = undefined; return; }
      if (Math.abs(dy) <= 6) return;
      if ((dy > 0 && !drag.top) || (dy < 0 && !drag.bottom)) { drag = undefined; return; }
      drag.direction = Math.sign(dy);
      motion.style.transformOrigin = dy > 0 ? 'top center' : 'bottom center';
    }
    const pull = Math.max(0, dy * drag.direction - 6);
    distance = drag.direction * 31 * pull / (pull + 72);
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      if (displayed === distance) return;
      displayed = distance;
      motion.style.transform = displayed ? transform(displayed) : '';
    });
  }, { passive: true });

  function end() {
    if (!drag) return;
    drag = undefined;
    cancelAnimationFrame(frame);
    frame = 0;
    if (!displayed || !motion.animate) { reset(); return; }
    release = motion.animate([{ transform: transform(displayed) }, { transform: 'none' }],
      { duration: 230, easing: 'cubic-bezier(.2,.8,.25,1)' });
    motion.style.removeProperty('transform');
    release.onfinish = reset;
  }

  page.addEventListener('touchend', end, { passive: true });
  page.addEventListener('touchcancel', end, { passive: true });
  return reset;
}

