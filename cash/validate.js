// 輸入檢查：畫面和伺服器共用同一套規則。

export const CATEGORY_ICONS = {
  早餐: '🥐', 午餐: '🍱', 晚餐: '🍜', 飲料: '🧋', 交通: '🚇', 購物: '🛍️', 娛樂: '🎮', 帳單: '🧾', 其他: '📦',
};
export const CATEGORIES = Object.keys(CATEGORY_ICONS);
export const MAX_AMOUNT = 9_999_999;

const fail = (message) => {
  throw new RangeError(message);
};

/** 接受 1200、1,200、NT$1,200 和全形數字；只收正整數。 */
export function parseAmount(raw) {
  const text = String(raw ?? '').normalize('NFKC').replace(/NT\$|[$,\s元]/gi, '');
  if (!text) return fail('請輸入金額');
  if (!/^\d+$/.test(text)) return fail('金額請輸入整數，例如 80');
  const amount = Number(text);
  if (amount < 1) return fail('金額要大於 0');
  if (amount > MAX_AMOUNT) return fail('金額太大了，最多 9,999,999 元');
  return amount;
}

function parseDate(raw) {
  const text = String(raw ?? '');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T00:00:00Z`) : null;
  if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    return fail('請選擇日期');
  }
  return text;
}

const parseText = (raw, max) => String(raw ?? '').trim().slice(0, max);
const parseName = (raw) => parseText(raw, 30) || fail('請輸入名稱');
const parseMethod = (raw) => (['cash', 'epay'].includes(raw) ? raw : fail('請選擇付現或電子支付'));

function parseDays(raw) {
  const days = [...new Set(Array.isArray(raw) ? raw.map(Number) : [])].sort();
  if (!days.length) return fail('請至少選一天');
  if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return fail('星期不正確');
  return days;
}

export const cleaners = {
  entries: (x) => ({
    amount: parseAmount(x.amount),
    category: CATEGORIES.includes(x.category) ? x.category : fail('請選擇類別'),
    method: parseMethod(x.method),
    date: parseDate(x.date),
    note: parseText(x.note, 60),
    planned: x.method === 'cash' && x.planned === true,
    planId: x.method === 'cash' && x.planned === true ? parseText(x.planId, 60) : '',
  }),
  fixed: (x) => ({
    name: parseName(x.name),
    amount: parseAmount(x.amount),
    days: parseDays(x.days),
  }),
  events: (x) => ({
    name: parseName(x.name),
    amount: parseAmount(x.amount),
    method: parseMethod(x.method),
    date: parseDate(x.date),
  }),
};
