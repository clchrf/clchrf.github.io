// 網站版：帳目在使用者自己的 Google 試算表。對外的函式和電腦版的 api.js 相同。
import { $, h, onSubmit } from './dom.js';

const LINK = 'money.connection';
const CACHE = 'money.state';
const PENDING = 'money.pendingKey';
const read = (name) => {
  try {
    return JSON.parse(localStorage.getItem(name));
  } catch {
    return null;
  }
};
const write = (name, value) => localStorage.setItem(name, JSON.stringify(value));
const randomKey = () => [...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, '0')).join('');

let link = read(LINK);
let latest = null; // 最近一次存檔後伺服器給的完整資料
let fresh = false; // 存檔後的第一次讀取直接用 latest，不用再等一趟
let writes = 0;
let queue = Promise.resolve();

export const cachedState = () => (link ? read(CACHE) : null);

async function call(target, method, path, body) {
  let data;
  try {
    // text/plain 才不會觸發 Google 不支援的預檢請求
    const res = await fetch(`https://script.google.com/macros/s/${target.id}/exec`, {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ key: target.key, method, path, body }), signal: AbortSignal.timeout(40_000),
    });
    data = await res.json();
  } catch (cause) {
    throw Object.assign(new Error('連不到 Google，請檢查網路後再試一次。', { cause }), { network: true });
  }
  if (data.error) throw Object.assign(new Error(data.error), { denied: data.denied });
  return data;
}

async function request(...args) {
  try {
    const data = await call(link, ...args).catch((error) => {
      if (error.network && navigator.onLine) return call(link, ...args); // 重送同一個編號，不會重複記帳
      throw error;
    });
    $('offline').hidden = true;
    return data;
  } catch (error) {
    if (error.network) {
      $('offline').textContent = '連不到 Google。畫面上是上次的資料，現在記的不會存到。';
      $('offline').hidden = false;
    }
    throw error;
  }
}

const keep = (state) => { latest = state; write(CACHE, state); return state; };

export async function api(method, path, body) {
  if (method === 'GET' && path === 'state') {
    if (fresh) { fresh = false; return latest; }
    const before = writes;
    const { state } = await request(method, path);
    return writes === before ? keep(state) : latest; // 讀取途中剛好存了新的，就別用舊的蓋掉
  }
  if (path.startsWith('mail')) return (await request(method, path, body)).result;
  // 新增時由這邊先給編號
  const full = method === 'POST' && !path.includes('/') ? `${path}/${crypto.randomUUID()}` : path;
  const job = queue.then(() => request(method, full, body));
  queue = job.catch(() => {});
  const data = await job;
  writes += 1;
  keep(data.state);
  fresh = true;
  return data.result;
}

const makeLink = ({ id, key }) => `${location.origin}${location.pathname}#connect=${id}.${key}`;

/** 看得懂兩種：剛部署好的 Google 網址，或另一台裝置給的連線連結。 */
export function parseLink(text, pendingKey) {
  const shared = /#connect=([\w-]{20,})\.([0-9a-f]{40})$/.exec(text.trim());
  if (shared) return { id: shared[1], key: shared[2] };
  const deployed = /^https:\/\/script\.google\.com\/(?:a\/(?:macros\/)?[\w.-]+\/|macros\/)(?:macros\/)?(?:u\/\d+\/)?s\/([\w-]{20,})\/exec$/.exec(text.trim());
  if (deployed) return { id: deployed[1], key: pendingKey };
  throw new Error(/\/dev$/.test(text.trim()) ? '這是測試網址，請貼上結尾是 /exec 的那一個。' : '看不懂這個網址，請貼上結尾是 /exec 的網頁應用程式網址，或另一台裝置的連線連結。');
}

async function connect(target) {
  try {
    keep((await call(target, 'GET', 'state')).state);
  } catch (error) {
    if (error.network) throw new Error('連不上這個網址。請確認「誰可以存取」選的是「所有人」，而且已經授權。', { cause: error });
    if (error.denied) throw new Error('連線碼不對。請重新複製程式碼、貼到 Google，再部署成新版本。', { cause: error });
    throw error;
  }
  link = target;
  fresh = true;
  write(LINK, link);
  localStorage.removeItem(PENDING);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function showSetup(message) {
  return new Promise((resolve) => {
    const pending = read(PENDING) ?? randomKey();
    write(PENDING, pending);
    // 先抓好，按下複製時才能馬上寫進剪貼簿（Safari 的規定）
    let code = '';
    const loaded = fetch('backend.txt').then((r) => r.text()).then((text) => { code = text.replace('__KEY__', pending); });
    const copied = h('p', { class: 'small', role: 'status' });
    const copy = h('button', {
      type: 'button', class: 'primary', onclick: async () => {
        if (!code) await loaded.catch(() => {});
        copied.textContent = code && await copyText(code) ? '已複製' : '複製失敗，請重新整理再試一次';
      },
    }, '複製程式碼');
    const step = (title, ...body) => h('li', {}, h('h2', {}, title), body);
    const out = (href, text) => h('a', { href, target: '_blank', rel: 'noreferrer' }, text);
    const form = h('form', { noValidate: true },
      h('label', { class: 'field', for: 'setup-url' }, '網頁應用程式網址，或另一台裝置的連線連結',
        h('input', { id: 'setup-url', name: 'url', autocomplete: 'off', placeholder: 'https://script.google.com/…/exec' })),
      h('button', { class: 'primary' }, '連線'));
    onSubmit(form, async (data) => {
      await connect(parseLink(data.get('url'), pending));
      screen.remove();
      document.querySelector('.app').hidden = false;
      resolve();
    });
    const screen = h('main', { class: 'setup', id: 'setup' },
      h('h1', {}, '明天帶多少'),
      h('p', { class: 'muted' }, '帳目存在你自己的 Google 試算表，提醒信也由你自己的 Google 帳號寄。第一次用要設定一次，建議在電腦上做。'),
      message && h('p', { class: 'error', role: 'alert' }, message),
      h('details', { open: !matchMedia('(max-width: 640px)').matches },
        h('summary', {}, '第一次設定'),
        h('ol', { class: 'setup-steps' },
          step('複製程式碼', copy, copied),
          step('貼到新的試算表', h('p', {}, '打開', out('https://sheets.new', '新的試算表'), '，選「擴充功能 → Apps Script」。刪掉裡面原本的字，貼上，按存檔圖示。')),
          step('部署', h('p', {}, '按右上角「部署 → 新增部署作業」，齒輪選「網頁應用程式」。「執行身分」選我，「誰可以存取」選「所有人」，再按部署。')),
          step('授權', h('p', {}, '選你的帳號。Google 會說「這個應用程式未經驗證」，因為這是你自己的程式：按「進階」，再按「前往」，然後允許。'),
            h('p', { class: 'small muted' }, '它只能用這一份試算表、寄信、定時執行，以及看你的 Email 地址。')),
          step('貼回網址', h('p', {}, '複製「網頁應用程式」的網址，貼到下面。')))),
      form,
      h('p', { class: 'small muted' }, '已經在別台裝置設定過？到那台的「設定 → 用手機打開」掃條碼，或複製連線連結貼在這裡。'));
    document.querySelector('.app').hidden = true;
    $('setup')?.remove();
    document.body.prepend(screen);
  });
}

export async function ready() {
  const shared = /^#connect=/.test(location.hash) ? location.href : null;
  if (shared) {
    history.replaceState(null, '', location.pathname); // 連線碼不留在網址列
    try {
      await connect(parseLink(shared));
      return;
    } catch (error) {
      if (!link) await showSetup(error.message);
      return;
    }
  }
  if (!link) await showSetup();
}

export async function connection() {
  const url = makeLink(link);
  return {
    link: url,
    intro: '用手機相機掃這個條碼，就會連到同一本帳。',
    manual: [],
    copy: () => copyText(url),
    warning: '連結裡有你的連線碼，拿到的人就看得到、也改得了你的帳，不要傳給別人。加到 iPhone 主畫面後若要求連線，把複製的連結貼上。',
    disconnect: () => {
      for (const name of [LINK, CACHE, PENDING]) localStorage.removeItem(name);
      location.assign(location.pathname);
      if (location.hash) location.reload();
    },
  };
}
