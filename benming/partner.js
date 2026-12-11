/* 老師合作頁：在瀏覽器裡產生品牌預覽連結，不送出任何資料。 */
(function () {
  'use strict';
  /* 站長的聯絡連結（LINE 或表單）。填入後，「複製開通申請資料」會提示老師傳到這裡。 */
  const OWNER_CONTACT = '';
  const COLORS = ['#c4442f', '#2f6f6a', '#6a4c93', '#b0782a', '#355c8a', '#a13d63'];
  const $ = (id) => document.getElementById(id);

  const sw = $('sw');
  COLORS.forEach((c, i) => {
    const l = document.createElement('label');
    const r = document.createElement('input'); r.type = 'radio'; r.name = 'c'; r.value = c; r.checked = i === 0;
    r.setAttribute('aria-label', '主色 ' + (i + 1));
    const s = document.createElement('span'); s.style.background = c;
    l.appendChild(r); l.appendChild(s); sw.appendChild(l);
  });

  function encode(obj) {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = ''; bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  let last = null;
  $('pf').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('pErr'); err.hidden = true;
    const name = $('pName').value.trim(), url = $('pUrl').value.trim();
    if (!name) { err.textContent = '請填寫品牌或老師名稱。'; err.hidden = false; return; }
    if (url && !/^https:\/\//i.test(url)) { err.textContent = '預約連結需要以 https:// 開頭。'; err.hidden = false; return; }
    last = { name, title: $('pTitle').value.trim(), tagline: $('pTag').value.trim(), url,
      accent: document.querySelector('input[name=c]:checked').value };
    const link = new URL('./', location.href); link.search = '?pv=' + encode(last);
    $('pLink').textContent = link.href;
    $('pOpen').href = link.href;
    $('pOut').hidden = false;
  });
  $('pCopy').addEventListener('click', async () => {
    if (!last) return;
    const text = '【本命誌 開通申請】\n名稱：' + last.name + '\n頭銜：' + (last.title || '—') + '\n首頁一句話：' + (last.tagline || '—') +
      '\n預約連結：' + (last.url || '—') + '\n主色：' + last.accent + '\n想了解的方案：';
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (err) {}
    $('pMsg').textContent = ok
      ? '已複製申請資料。' + (OWNER_CONTACT ? '請貼到這裡傳給我們：' + OWNER_CONTACT : '請貼給邀請你的窗口，我們會為你開通正式網址。')
      : '複製失敗，請手動複製上方的連結。';
  });
})();
