// 記帳頁：打開 → 輸入金額 → 選分類 → 儲存
import { api } from './api.js';
import { fixedOn, formatTWD, suggest } from './calc.js';
import { $, choices, closeDialog, h, icon, openDialog } from './dom.js';
import { CATEGORIES, CATEGORY_ICONS, MAX_AMOUNT } from './validate.js';

const LAST = 'money.lastCategory';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'erase'];

/** 某天預定要付現的固定花費和行程。 */
export function plansOn(state, date) {
  return [...fixedOn(state.fixed, date), ...state.events.filter((e) => e.date === date && e.method === 'cash')];
}
export function pendingPlans(state, date) {
  const logged = new Set(state.entries.filter((e) => e.date === date).map((e) => e.planId));
  return plansOn(state, date).filter((plan) => !logged.has(plan.id));
}

export function createRecord({ getState, today, refresh, dateLabel }) {
  let digits = '';
  let category = CATEGORIES.includes(localStorage.getItem(LAST)) ? localStorage.getItem(LAST) : CATEGORIES[0];
  let date = null; // null 代表跟著今天走，開過午夜也不會記錯天
  let planned = null; // null 代表自動判斷
  let flash = null;
  let flashTimer;
  let saving = false;

  const dateInput = h('input', { type: 'date', id: 'record-date', 'aria-label': '日期' });
  const dateText = h('span');
  const save = h('button', { type: 'button', class: 'save', onclick: submit }, '儲存');
  const amount = h('output', { id: 'record-amount', 'aria-live': 'polite' });
  const status = h('p', { class: 'status', role: 'status' });
  const plans = h('div', { class: 'plans' });
  const categoryButton = h('button', { type: 'button', id: 'record-category', onclick: pickCategory });
  const method = choices(null, 'record-method', [['cash', '付現'], ['epay', '電子支付']], ['cash'], { className: 'split' });
  const note = h('input', { id: 'record-note', placeholder: '備註', 'aria-label': '備註', maxlength: '60', autocomplete: 'off' });
  const plannedBox = h('input', { type: 'checkbox', id: 'record-planned' });
  const plannedRow = h('label', { class: 'meta-row switch', for: 'record-planned' }, '已算在固定花費或行程裡', plannedBox);

  $('view-record').append(
    h('div', { class: 'record-top' }, h('label', { class: 'date-pill' }, icon('calendar'), dateText, icon('down'), dateInput), save),
    h('div', { class: 'amount' }, h('div', {}, amount, h('small', {}, 'TWD')), status),
    plans,
    h('div', { class: 'meta' },
      h('div', { class: 'meta-row' }, categoryButton, method),
      h('div', { class: 'meta-row' }, h('label', { class: 'note', for: 'record-note' }, icon('note'), note)),
      plannedRow),
    h('div', { class: 'keypad' }, KEYS.map((key) => h('button', {
      type: 'button', 'aria-label': { clear: '清除金額', erase: '刪除一位數字' }[key] ?? key, onclick: () => press(key),
    }, { clear: icon('reset'), erase: icon('erase') }[key] ?? key))),
  );

  const currentMethod = () => method.querySelector('input:checked').value;
  const currentDate = () => date ?? today();
  const matchPlan = () => pendingPlans(getState(), currentDate()).find((p) => [category, note.value.trim()].includes(p.name));

  dateInput.addEventListener('change', () => { date = dateInput.value && dateInput.value !== today() ? dateInput.value : null; render(); });
  dateInput.addEventListener('click', () => dateInput.showPicker?.());
  method.addEventListener('change', render);
  note.addEventListener('input', render);
  note.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) submit(); });
  plannedBox.addEventListener('change', () => { planned = plannedBox.checked; });

  // 電腦上可以直接用鍵盤打數字
  document.addEventListener('keydown', (e) => {
    if ($('view-record').hidden || $('dialog').open || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.matches('input')) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('erase');
    else if (e.key === 'Enter' && !e.target.matches('button, a')) submit();
  });

  function press(key) {
    if (saving) return; // 存檔中先不收新數字，免得存完被清掉
    if (key === 'clear') digits = '';
    else if (key === 'erase') digits = digits.slice(0, -1);
    else if (Number(digits + key) <= MAX_AMOUNT) digits = String(Number(digits + key) || '');
    flash = null;
    render();
  }

  function pickCategory() {
    openDialog('選擇分類', h('div', { class: 'picker' }, CATEGORIES.map((name) => h('button', {
      type: 'button', 'aria-pressed': String(name === category),
      onclick: () => { category = name; planned = null; closeDialog(); render(); },
    }, h('span', { class: 'emoji' }, CATEGORY_ICONS[name]), name))));
  }

  function say(message, stay = false) {
    flash = message;
    clearTimeout(flashTimer);
    if (!stay) flashTimer = setTimeout(() => { flash = null; render(); }, 3000);
    render();
  }

  async function post(entry, message) {
    saving = true;
    say('儲存中…', true);
    try {
      await api('POST', 'entries', entry);
      await refresh();
      say(message);
      return true;
    } catch (error) {
      say(error.message);
      return false;
    } finally {
      saving = false;
      render();
    }
  }

  async function submit() {
    if (!digits || saving) return;
    const entry = {
      amount: Number(digits), category, method: currentMethod(), date: currentDate(), note: note.value,
      planned: !plannedRow.hidden && plannedBox.checked, planId: matchPlan()?.id ?? '',
    };
    if (!await post(entry, `已記下 ${category} ${formatTWD(entry.amount)}`)) return;
    localStorage.setItem(LAST, category);
    digits = '';
    note.value = '';
    date = null;
    planned = null;
    render();
  }

  function logPlan(plan) {
    const known = CATEGORIES.includes(plan.name);
    if (saving) return;
    post({
      amount: plan.amount, category: known ? plan.name : '其他', note: known ? '' : plan.name,
      method: 'cash', date: today(), planned: true, planId: plan.id,
    }, `已記下 ${plan.name} ${formatTWD(plan.amount)}`);
  }

  function render() {
    const text = `$${Number(digits).toLocaleString('en-US')}`;
    amount.textContent = text;
    amount.className = text.length <= 6 ? '' : text.length <= 8 ? 'md' : 'sm';
    save.disabled = !digits || saving;
    dateText.textContent = currentDate() === today() ? '今天' : dateLabel(currentDate());
    dateInput.value = currentDate();
    categoryButton.replaceChildren(h('span', { class: 'emoji' }, CATEGORY_ICONS[category]), category, icon('down'));
    status.textContent = flash ?? `明天至少帶 ${formatTWD(suggest(getState(), today()).total)}`;
    status.classList.toggle('strong', Boolean(flash));

    const list = pendingPlans(getState(), today());
    plans.hidden = !list.length || Boolean(digits);
    plans.replaceChildren(...list.map((plan) => h('button', {
      type: 'button', onclick: (e) => { e.currentTarget.disabled = true; logPlan(plan); },
    }, `${plan.name} ${formatTWD(plan.amount)}`)));

    plannedRow.hidden = currentMethod() !== 'cash' || !plansOn(getState(), currentDate()).length;
    plannedBox.checked = planned ?? Boolean(matchPlan());
  }
  return { render };
}
