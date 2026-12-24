// 每天寄信提醒的設定
import { api } from './api.js';
import { $, choices, field, h, icon, onSubmit, openDialog, closeDialog, toast } from './dom.js';

const PASSWORD_PAGE = 'https://myaccount.google.com/apppasswords';

export async function setupMail(local) {
  let mail = await api('GET', 'mail');

  function render() {
    const cloud = mail.managed;
    const summary = mail.enabled ? `${mail.when === 'evening' ? '前一天' : '當天'} ${mail.time} 寄到 ${mail.email}` : '還沒開啟';
    $('mail').replaceChildren(
      h('div', { class: 'card' },
        local
          ? h('button', { type: 'button', class: 'row', onclick: openSettings },
            h('span', { class: 'label' }, 'Gmail 提醒', h('small', {}, summary)), icon('right'))
          : h('div', { class: 'row' }, h('span', { class: 'label' }, 'Gmail 提醒', h('small', {}, summary))),
        local && mail.hasPassword && h('button', { type: 'button', class: 'row', id: 'mail-test', onclick: sendTest },
          h('span', { class: 'label' }, '現在寄一封試試'))),
      mail.lastError ? h('p', { class: 'caption error', role: 'alert' }, `上次沒寄成功：${mail.lastError}`) : '',
      h('p', { class: 'caption' }, local
        ? cloud ? '由你的 Google 帳號寄出，電腦關著也會寄。大約會晚 0 到 10 分鐘。'
          : '寄信時電腦要開著，程式也要開著。前一晚錯過的話，隔天中午前開機會補寄。'
        : '這個設定要在電腦上改。'),
    );
  }

  async function sendTest(event) {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      mail = await api('POST', 'mail/test', {});
      toast(`已寄到 ${mail.email}`);
    } catch (error) {
      toast(error.message);
    }
    render();
  }

  function openSettings() {
    const form = h('form', { noValidate: true },
      h('label', { class: 'switch', for: 'mail-enabled' }, '每天寄信提醒我', h('input', { type: 'checkbox', id: 'mail-enabled', name: 'enabled', checked: mail.enabled || !mail.hasPassword })),
      ...(mail.managed ? [] : [field('Gmail', h('input', { id: 'mail-email', name: 'email', type: 'email', autocomplete: 'email', placeholder: 'you@gmail.com', value: mail.email })),
      field('Google 應用程式密碼', h('input', {
        id: 'mail-password', name: 'password', type: 'password', autocomplete: 'off', placeholder: mail.hasPassword ? '已儲存，不用再填' : '16 個英文字母',
      })),
      h('ol', { class: 'steps small' },
        h('li', {}, 'Google 帳號要先開啟兩步驟驗證'),
        h('li', {}, '打開 ', h('a', { href: PASSWORD_PAGE, target: '_blank', rel: 'noreferrer' }, 'Google 應用程式密碼'), '，取名後按建立'),
        h('li', {}, '把那 16 個字母貼到上面'))]),
      h('div', { class: 'two' },
        choices('哪一天寄', 'when', [['evening', '前一天'], ['morning', '當天']], [mail.when], { className: 'split' }),
        field('幾點', h('input', { id: 'mail-time', name: 'time', type: 'time', value: mail.time }))),
      h('button', { class: 'primary' }, '儲存'));
    onSubmit(form, async (data) => {
      mail = await api('PUT', 'mail', { ...Object.fromEntries(data), enabled: data.has('enabled') });
      closeDialog();
      render();
      toast(mail.enabled ? '已開啟提醒' : '已儲存，提醒關閉中');
    });
    openDialog('Gmail 提醒', form);
  }

  render();
  return async () => { mail = await api('GET', 'mail'); render(); };
}
