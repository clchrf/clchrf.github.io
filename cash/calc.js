// 純計算：不碰畫面、不碰網路，瀏覽器和測試共用。
// 日期一律用 'YYYY-MM-DD' 的當地日期字串；星期 0 = 週日 … 6 = 週六。

export const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
export const HISTORY_WEEKS = 8;

const pad = (n) => String(n).padStart(2, '0');

export function toISO(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parts(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(iso, days) {
  const d = parts(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const weekday = (iso) => parts(iso).getUTCDay();

/** 該日期所在那一週的週一。 */
export const weekStart = (iso) => addDays(iso, -((weekday(iso) + 6) % 7));

export const formatTWD = (n) => `NT$${Math.round(n).toLocaleString('en-US')}`;

export const sum = (items) => items.reduce((total, item) => total + item.amount, 0);

export const fixedOn = (fixed, iso) => fixed.filter((f) => f.days.includes(weekday(iso)));

/**
 * 過去 8 週同一個星期幾的平均現金花費。
 * - 只看有記帳的日子；整天沒記的那天不當成 0 元，免得把平均拉低。
 * - 已算在固定花費或特別行程裡的紀錄（planned）不列入，免得重複計算。
 */
export function weekdayHistory(entries, target) {
  const days = [];
  for (let week = 1; week <= HISTORY_WEEKS; week += 1) {
    const date = addDays(target, -7 * week);
    const recorded = entries.filter((e) => e.date === date);
    if (recorded.length === 0) continue;
    days.push({ date, amount: sum(recorded.filter((e) => e.method === 'cash' && !e.planned)) });
  }
  const average = days.length ? Math.ceil(sum(days) / days.length) : 0;
  return { days, average };
}

/** 明天至少要帶多少現金，連同每一項的來源。 */
export function suggest({ entries, fixed, events }, today) {
  const date = addDays(today, 1);
  const fixedItems = fixedOn(fixed, date);
  const dayEvents = events.filter((e) => e.date === date);
  const eventItems = dayEvents.filter((e) => e.method === 'cash');
  const history = weekdayHistory(entries, date);
  const subtotal = sum(fixedItems) + sum(eventItems) + history.average;
  const total = Math.ceil(subtotal / 10) * 10;
  return {
    date,
    fixedItems,
    eventItems,
    skippedEvents: dayEvents.filter((e) => e.method !== 'cash'),
    history,
    subtotal,
    rounding: total - subtotal,
    total,
  };
}

/** 一週七天（週一開始）的花費。 */
export function weekSummary(entries, start) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const items = entries
      .filter((e) => e.date === date)
      .sort((a, b) => b.createdAt - a.createdAt);
    const cash = sum(items.filter((e) => e.method === 'cash'));
    const total = sum(items);
    return { date, items, cash, epay: total - cash, total };
  });
  const add = (key) => days.reduce((total, day) => total + day[key], 0);
  return { days, cash: add('cash'), epay: add('epay'), total: add('total') };
}
