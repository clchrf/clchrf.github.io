import { api, cachedState, connection, ready } from './api.js';
import {
  HISTORY_WEEKS, WEEKDAYS, addDays, formatTWD, suggest, sum, toISO, weekday, weekStart, weekSummary,
} from './calc.js';
import { $, choices, closeDialog, field, h, icon, onSubmit, openDialog, toast } from './dom.js';
import { setupMail } from './mail.js';
import { createRecord } from './record.js';
import { CATEGORIES, CATEGORY_ICONS, cleaners } from './validate.js';

const VIEWS = { record: '記帳', history: '紀錄', tomorrow: '明天', settings: '設定' };
const today = () => toISO(new Date());

let state = { entries: [], fixed: [], events: [] };
let weekOffset = 0;
let rendered = '';
let refreshMail = async () => {};

/* ---------- 文字 ---------- */

const dayName = (iso) => `週${WEEKDAYS[weekday(iso)]}`;
const shortDate = (iso) => iso.slice(5).split('-').map(Number).join('/');
const methodName = (m) => (m === 'cash' ? '付現' : '電子支付');

function friendlyDate(iso) {
  const names = { [today()]: '今天', [addDays(today(), 1)]: '明天', [addDays(today(), -1)]: '昨天' };
  return `${names[iso] ? `${names[iso]} ` : ''}${shortDate(iso)}（${dayName(iso)}）`;
}

function daysLabel(days) {
  const key = [...days].sort().join('');
  const known = { '0123456': '每天', 12345: '週一到週五', '06': '週末' }[key];
  const mondayFirst = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return known ?? `每週${mondayFirst.map((d) => WEEKDAYS[d]).join('、')}`;
}

/* ---------- 資料 ---------- */

async function refresh() {
  state = await api('GET', 'state');
  render();
}

const record = createRecord({ getState: () => state, today, refresh, dateLabel: (iso) => `${shortDate(iso)} ${dayName(iso)}` });

async function removeItem(coll, item) {
  await api('DELETE', `${coll}/${item.id}`);
  await refresh();
  toast('已刪除', async () => {
    try {
      await api('POST', `${coll}/${item.id}/restore`);
      await refresh();
      toast('已復原');
    } catch (error) {
      toast(error.message);
    }
  });
}

/* ---------- 新增和修改的面板 ---------- */

const TITLES = { entries: '紀錄', fixed: '固定花費', events: '行程' };

function formFields(coll, item) {
  const text = (name, label, placeholder, maxlength) => field(label, h('input', {
    id: `edit-${name}`, name, placeholder, maxlength: String(maxlength), autocomplete: 'off', value: item?.[name] ?? '',
  }));
  const amount = field('金額', h('input', {
    id: 'edit-amount', name: 'amount', inputmode: 'numeric', autocomplete: 'off', placeholder: '0', maxlength: '12', value: String(item?.amount ?? ''),
  }));
  const date = () => field('日期', h('input', { id: 'edit-date', name: 'date', type: 'date', value: item?.date ?? addDays(today(), 1) }));
  const method = choices('怎麼付', 'method', [['cash', '付現'], ['epay', '電子支付']], [item?.method ?? 'cash'], { className: 'split' });

  if (coll === 'entries') {
    return [
      amount,
      choices('類別', 'category', CATEGORIES.map((c) => [c, `${CATEGORY_ICONS[c]} ${c}`]), [item.category], { className: 'three' }),
      method, date(), text('note', '備註', '', 60),
      h('label', { class: 'switch', for: 'edit-planned' }, '已算在固定花費或行程裡',
        h('input', { id: 'edit-planned', name: 'planned', type: 'checkbox', checked: item.planned })),
    ];
  }
  if (coll === 'events') return [text('name', '名稱', '例如 聚餐、繳費', 30), amount, date(), method];
  const setDays = (days) => (e) => {
    for (const box of e.target.form.querySelectorAll('[name=days]')) box.checked = days.includes(box.value);
  };
  return [
    text('name', '名稱', '例如 早餐', 30), amount,
    h('div', {},
      choices('哪幾天', 'days', [1, 2, 3, 4, 5, 6, 0].map((d) => [d, WEEKDAYS[d]]), item?.days ?? [1, 2, 3, 4, 5], { type: 'checkbox', className: 'days' }),
      h('div', { class: 'presets' }, [['每天', '0123456'], ['週一到週五', '12345'], ['週末', '06']].map(([label, days]) =>
        h('button', { type: 'button', onclick: setDays(days) }, label)))),
  ];
}

function openForm(coll, item) {
  const form = h('form', { noValidate: true }, formFields(coll, item), h('button', { class: 'primary' }, item ? '儲存' : '加入'));
  onSubmit(form, async (data) => {
    const raw = { ...Object.fromEntries(data), days: data.getAll('days'), planned: data.has('planned'), planId: item?.planId };
    const clean = cleaners[coll](raw);
    await api(item ? 'PUT' : 'POST', item ? `${coll}/${item.id}` : coll, clean);
    await refresh();
    closeDialog();
    toast(item ? '已儲存' : `已加入 ${clean.name}`);
  });
  const remove = item && h('button', {
    type: 'button', class: 'plain', onclick: async () => {
      try {
        await removeItem(coll, item);
      } catch (error) {
        toast(error.message);
      }
      closeDialog();
    },
  }, '刪除');
  openDialog(`${item ? '修改' : '新增'}${TITLES[coll]}`, h('div', { class: 'actions' }, form, remove ?? ''));
}

/* ---------- 各頁 ---------- */

const row = (coll, item, title, detail, emoji) =>
  h('button', { type: 'button', class: 'row', onclick: () => openForm(coll, item) },
    emoji && h('span', { class: 'emoji' }, emoji),
    h('span', { class: 'label' }, title, h('small', {}, detail)),
    h('span', { class: 'num' }, formatTWD(item.amount)));
const card = (children, empty) => h('div', { class: 'card' }, children.length ? children : h('p', { class: 'empty' }, empty));
const pair = (label, amount, className = '') =>
  h('div', { class: `pair ${className}` }, h('span', {}, label), h('span', { class: 'num' }, amount));

function renderHistory() {
  const start = addDays(weekStart(today()), weekOffset * 7);
  const week = weekSummary(state.entries, start);
  const previous = weekSummary(state.entries, addDays(start, -7));
  const max = Math.max(...week.days.map((d) => d.total), 1);
  const move = (step) => () => { weekOffset += step; render(); };
  const bar = (kind, amount) => {
    if (!amount) return null;
    const i = h('i', { class: kind });
    i.style.width = `${Math.max((amount / max) * 100, 2)}%`;
    return i;
  };
  const range = `${shortDate(start)} 到 ${shortDate(addDays(start, 6))}`;
  const focused = document.activeElement?.id;
  $('week').replaceChildren(
    h('div', { class: 'pager' },
      h('button', { type: 'button', class: 'icon-button', id: 'week-prev', 'aria-label': '上一週', onclick: move(-1) }, icon('left')),
      h('div', {}, h('h2', { id: 'week-title' }, { 0: '這週', '-1': '上週' }[weekOffset] ?? range), h('p', { class: 'small muted' }, range)),
      h('button', { type: 'button', class: 'icon-button', id: 'week-next', 'aria-label': '下一週', disabled: weekOffset >= 0, onclick: move(1) }, icon('right'))),
    h('div', { class: 'card' }, h('div', { class: 'week-card' },
      h('p', { class: 'week-total num' }, formatTWD(week.total)),
      h('p', { class: 'small muted' }, `前一週 ${formatTWD(previous.total)}`),
      h('p', { class: 'legend' }, h('span', { class: 'cash' }, `付現 ${formatTWD(week.cash)}`), h('span', { class: 'epay' }, `電子支付 ${formatTWD(week.epay)}`)),
      h('ul', { class: 'bars' }, week.days.map((d) => h('li', { class: d.date === today() ? 'today' : '' },
        h('span', {}, `${dayName(d.date)}`),
        h('span', { class: 'bar' }, bar('cash', d.cash), bar('epay', d.epay)),
        h('span', { class: 'num' }, formatTWD(d.total))))))),
    ...week.days.filter((d) => d.items.length).reverse().flatMap((d) => [
      h('h2', { class: 'section day-head' }, h('span', {}, friendlyDate(d.date)), h('span', { class: 'num' }, formatTWD(d.total))),
      card(d.items.map((e) => row('entries', e, e.note || e.category,
        [e.note && e.category, methodName(e.method), e.planned && '預定內'].filter(Boolean).join('・'), CATEGORY_ICONS[e.category]))),
    ]),
    ...(week.days.some((d) => d.items.length) ? [] : [h('p', { class: 'empty' }, '這週還沒有紀錄。')]),
  );
  if (focused?.startsWith('week-')) $(focused).focus();
}

function renderTomorrow() {
  const s = suggest(state, today());
  const wd = dayName(s.date);
  const total = formatTWD(s.total);
  $('hero-date').textContent = `${shortDate(s.date)}（${wd}）`;
  $('hero-total').textContent = total;
  $('hero-total').classList.toggle('long', total.length > 9);
  $('hero-hint').textContent = s.total === 0
    ? '還沒有資料可以算。先加固定花費或明天的行程。'
    : '只算付現，不含電子支付';

  const { days, average } = s.history;
  const group = (title, amount, lines) => h('div', { class: 'group' }, pair(title, formatTWD(amount), 'head-line'), lines);
  const items = (list) => list.map((i) => pair(i.name, formatTWD(i.amount), 'sub'));
  const muted = (...text) => h('p', { class: 'small muted' }, text);
  $('how').replaceChildren(h('div', { class: 'card' },
    group('固定花費', sum(s.fixedItems), s.fixedItems.length ? items(s.fixedItems) : muted(`${wd}沒有固定花費`)),
    group('特別行程', sum(s.eventItems), s.eventItems.length + s.skippedEvents.length
      ? [...items(s.eventItems), ...s.skippedEvents.map((e) => pair(e.name, '電子支付，不算', 'sub'))]
      : muted('明天沒有特別行程')),
    group(`平常${wd}的其他現金`, average, days.length
      ? muted(`過去 ${HISTORY_WEEKS} 週有記帳的 ${days.length} 個${wd}平均：`, ...days.flatMap((d, i) =>
        [i ? '、' : '', h('span', { class: 'nowrap' }, `${shortDate(d.date)} ${formatTWD(d.amount)}`)]))
      : muted(`過去 ${HISTORY_WEEKS} 週的${wd}還沒有紀錄，先算 0 元`)),
    h('div', { class: 'group' }, pair('加起來', formatTWD(s.subtotal)), pair('進位到 10 元', total, 'head-line')),
  ));

  const upcoming = state.events.filter((e) => e.date >= today())
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  $('event-list').replaceChildren(card([
    ...upcoming.map((e) => row('events', e, e.name, `${friendlyDate(e.date)}・${methodName(e.method)}`)),
    addRow('新增行程', 'events'),
  ]));
}

const addRow = (label, coll) => h('button', { type: 'button', class: 'row', onclick: () => openForm(coll) },
  h('span', { class: 'label' }, label), icon('add'));

function renderSettings() {
  $('fixed-list').replaceChildren(card([
    ...state.fixed.map((f) => row('fixed', f, f.name, daysLabel(f.days))),
    addRow('新增固定花費', 'fixed'),
  ]));
}

function render() {
  const key = today() + weekOffset + JSON.stringify(state);
  if (key === rendered) return;
  rendered = key;
  record.render();
  renderHistory();
  renderTomorrow();
  renderSettings();
}

/* ---------- 用手機打開 ---------- */

function setupConnect(info) {
  const open = async () => {
    if (!info.link) {
      openDialog('用手機打開', h('p', {}, info.offline));
      return;
    }
    const { default: qrcode } = await import('./vendor/qrcode.mjs');
    const qr = qrcode(0, 'M');
    qr.addData(info.link);
    qr.make();
    openDialog('用手機打開', h('div', { class: 'connect' },
      h('p', {}, info.intro),
      h('img', { class: 'qr', src: qr.createDataURL(6, 0), alt: '開啟網址的條碼' }),
      info.manual.map(([label, value]) => h('p', {}, label, h('br'), h('strong', {}, value))),
      info.copy && h('button', { type: 'button', class: 'primary', onclick: async () => toastCopied(await info.copy()) }, '複製連線連結'),
      h('p', { class: 'small muted' }, info.warning)));
  };
  const toastCopied = (ok) => { closeDialog(); toast(ok ? '已複製' : '複製失敗，請改用掃描'); };
  const action = (label, onclick) => h('button', { type: 'button', class: 'row', onclick }, h('span', { class: 'label' }, label), icon('right'));
  $('connect').append(h('h2', { class: 'section' }, info.disconnect ? '裝置' : '手機'), h('div', { class: 'card' },
    action('用手機打開', open),
    info.disconnect && action('在這台裝置登出', () => openDialog('登出', h('div', { class: 'actions' },
      h('p', {}, '帳目會留在你的 Google 試算表，這台裝置之後要用連線連結才能再打開。'),
      h('button', { type: 'button', class: 'primary', onclick: info.disconnect }, '登出'))))));
}

/* ---------- 導覽與啟動 ---------- */

function showView() {
  const wanted = location.hash.slice(1);
  const view = Object.hasOwn(VIEWS, wanted) ? wanted : 'record';
  for (const name of Object.keys(VIEWS)) {
    $(`view-${name}`).hidden = name !== view;
    const link = document.querySelector(`.tabs a[href="#${name}"]`);
    if (name === view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (view === 'settings') refreshMail().catch(() => {});
}

$('tabs').append(...Object.entries(VIEWS).map(([name, label]) => h('a', { href: `#${name}` }, icon(name), label)));
$('event-add').append(icon('add'));
$('event-add').addEventListener('click', () => openForm('events'));
$('dialog-close').addEventListener('click', closeDialog);
$('dialog').addEventListener('click', (e) => {
  if (e.target === $('dialog') && e.clientY < $('dialog').getBoundingClientRect().top) closeDialog();
});
addEventListener('hashchange', showView);
let started = false;
async function start() {
  await ready();
  await refresh();
  const info = await connection();
  refreshMail = await setupMail(Boolean(info));
  if (info) setupConnect(info);
  started = true;
  document.body.dataset.ready = 'yes';
}
let starting = null;
/** 一開始沒連上的話，回到畫面時會再試一次。 */
const quietRefresh = () => {
  if (started) return refresh().catch(() => {});
  starting ??= start().catch((error) => toast(error.message)).finally(() => { starting = null; });
  return starting;
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) quietRefresh(); });
addEventListener('focus', quietRefresh);
setInterval(render, 30_000);

state = cachedState() ?? state;
showView();
render();
await quietRefresh();
