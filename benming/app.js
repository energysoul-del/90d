/* 本命誌 — 主程式。排盤用 iztro（MIT），其餘皆為本站原創。所有計算在瀏覽器內完成。 */
(function () {
  'use strict';
  const C = window.BM_CONTENT;
  const $ = (id) => document.getElementById(id);
  const SVGNS = 'http://www.w3.org/2000/svg';

  /* ---------- 小工具 ---------- */
  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') n.className = attrs[k];
      else if (k === 'text') n.textContent = attrs[k];
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach((c) => n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c));
    return n;
  }
  function svg(tag, attrs, text) {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }
  const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };

  /* ---------- 出生地與時間校正 ---------- */
  // [名稱, 經度, 時區中央經線]；null 表示不校正
  const CITIES = [
    ['台北', 121.56, 120], ['新北', 121.46, 120], ['基隆', 121.74, 120], ['桃園', 121.30, 120], ['新竹', 120.97, 120],
    ['苗栗', 120.82, 120], ['台中', 120.68, 120], ['彰化', 120.54, 120], ['南投', 120.68, 120], ['雲林', 120.54, 120],
    ['嘉義', 120.45, 120], ['台南', 120.21, 120], ['高雄', 120.30, 120], ['屏東', 120.49, 120], ['宜蘭', 121.75, 120],
    ['花蓮', 121.60, 120], ['台東', 121.14, 120], ['澎湖', 119.57, 120], ['金門', 118.32, 120], ['馬祖', 119.95, 120],
    ['香港', 114.17, 120], ['澳門', 113.54, 120], ['上海', 121.47, 120], ['北京', 116.41, 120], ['廣州', 113.26, 120],
    ['其他地區（不校正，直接用時鐘時間）', null, null]
  ];
  const SHICHEN = ['早子時', '丑時', '寅時', '卯時', '辰時', '巳時', '午時', '未時', '申時', '酉時', '戌時', '亥時', '晚子時'];
  const SC_RANGE = ['00:00–01:00', '01:00–03:00', '03:00–05:00', '05:00–07:00', '07:00–09:00', '09:00–11:00', '11:00–13:00',
    '13:00–15:00', '15:00–17:00', '17:00–19:00', '19:00–21:00', '21:00–23:00', '23:00–24:00'];
  const pad = (n) => String(n).padStart(2, '0');

  function dayOfYear(y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5); }
  function equationOfTime(n) { // 分鐘
    const b = 2 * Math.PI * (n - 81) / 364;
    return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  }
  function timeIndexOf(min) { return min < 60 ? 0 : min >= 1380 ? 12 : Math.floor((min + 60) / 120); }

  /* 依出生地太陽位置校正時間；回傳排盤要用的日期與時辰 */
  function correctTime(dateStr, timeStr, cityIdx, dst) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = timeStr.split(':').map(Number);
    const city = CITIES[cityIdx];
    let shift = dst ? -60 : 0;
    if (city[1] != null) shift += 4 * (city[1] - city[2]) + equationOfTime(dayOfYear(y, m, d));
    const t = new Date(Date.UTC(y, m - 1, d, hh, mm) + Math.round(shift) * 6e4);
    const min = t.getUTCHours() * 60 + t.getUTCMinutes();
    const ti = timeIndexOf(min);
    // 離時辰交界多近
    let edge = 1e9, alt = ti;
    for (let b = 60; b <= 1380; b += 120) {
      const dist = Math.abs(min - b);
      if (dist < edge) { edge = dist; alt = min < b ? timeIndexOf(b) : timeIndexOf(b - 1); }
    }
    return {
      date: t.getUTCFullYear() + '-' + (t.getUTCMonth() + 1) + '-' + t.getUTCDate(),
      timeIndex: ti, clock: pad(t.getUTCHours()) + ':' + pad(t.getUTCMinutes()),
      corrected: city[1] != null, shift: Math.round(shift), edge, alt
    };
  }

  /* ---------- 命盤模型 ---------- */
  function buildModel(date, timeIndex, gender) {
    const a = window.iztro.astro.bySolar(date, timeIndex, gender, true, 'zh-TW');
    const byName = {};
    a.palaces.forEach((p) => { byName[p.name] = p; });
    const pal = {};
    C.ORDER.forEach((name) => {
      const p = byName[name];
      const majors = p.majorStars.map((s) => s.name).filter((n) => C.STARS[n]);
      const opp = a.palaces[(p.index + 6) % 12];
      const borrowed = majors.length === 0;
      const hua = [];
      p.majorStars.concat(p.minorStars).forEach((s) => { if (s.mutagen) hua.push({ k: s.mutagen, star: s.name }); });
      pal[name] = {
        name, raw: p, majors, borrowed,
        stars: borrowed ? opp.majorStars.map((s) => s.name).filter((n) => C.STARS[n]) : majors,
        oppName: opp.name, hua
      };
    });
    const now = new Date();
    const h = a.horoscope(now.getFullYear() + '-' + (now.getMonth() + 1) + '-' + now.getDate());
    return { a, pal, gender, nominalAge: h.age.nominalAge, decadeIdx: h.decadal.index };
  }
  const archTitle = (stars) => stars.map((s) => C.STARS[s].title).join(' × ');
  function findStar(model, star) {
    for (const p of model.a.palaces) {
      if (p.majorStars.concat(p.minorStars).some((s) => s.name === star)) return p.name;
    }
    return null;
  }
  const pShow = (name) => C.PALACES[name].show;
  const pPlain = (name) => C.PALACES[name].plain;

  function domainText(P) {
    const def = C.PALACES[P.name];
    const out = [];
    if (!P.stars.length) return ['這一格和對面都沒有主星，受其他範疇的影響比較大，可以從你的本命原型來理解。'];
    if (def.lead) {
      const modes = P.stars.map((s) => C.STARS[s].mode);
      out.push(def.lead + modes[0] + (modes[1] ? '；同時也' + modes[1] : '') + '。');
    } else {
      const f = def.facet === 'self' ? 'core' : def.facet;
      P.stars.forEach((s, i) => out.push((i ? '另一面：' : '') + C.STARS[s][f]));
    }
    return out;
  }

  /* ---------- 品牌（老師版） ---------- */
  let partner = null, preview = false, unlocked = true;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  function cleanPartner(p, id) {
    if (!p || typeof p !== 'object' || typeof p.name !== 'string' || !p.name.trim()) return null;
    const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
    const url = s(p.url || (p.cta && p.cta.url), 300);
    return {
      id: id || 'preview', name: s(p.name, 16), title: s(p.title, 24), tagline: s(p.tagline, 80),
      accent: HEX.test(p.accent) ? p.accent : null,
      url: /^https:\/\//i.test(url) ? url : '', label: s(p.label || (p.cta && p.cta.label), 16) || '預約一對一解讀',
      unlockHash: typeof p.unlockHash === 'string' && /^[0-9a-f]{64}$/.test(p.unlockHash) ? p.unlockHash : null
    };
  }
  function decodePv(str) {
    try {
      const b = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
      const bytes = Uint8Array.from(b, (c) => c.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { return null; }
  }
  async function loadPartner() {
    const q = new URLSearchParams(location.search);
    if (q.get('pv')) { partner = cleanPartner(decodePv(q.get('pv'))); preview = !!partner; }
    else if (q.get('t') && /^[a-z0-9-]{1,32}$/.test(q.get('t'))) {
      try {
        const r = await fetch('partners.json', { cache: 'no-cache' });
        const all = await r.json();
        partner = cleanPartner(all[q.get('t')], q.get('t'));
      } catch (e) { partner = null; }
    }
    if (!partner) return;
    if (partner.accent) document.documentElement.style.setProperty('--accent', partner.accent);
    $('brandName').textContent = partner.name;
    $('brandSeal').textContent = Array.from(partner.name)[0];
    $('brandLink').setAttribute('href', location.search ? location.pathname + location.search : './');
    $('navPartner').hidden = true;
    $('hostTag').hidden = false;
    $('hostTag').textContent = partner.title || '本命誌 認證夥伴';
    if (partner.tagline) $('heroLede').textContent = partner.tagline;
    $('heroEyebrow').textContent = partner.name + ' · 紫微斗數白話解析';
    $('footBrand').textContent = partner.name + '｜技術提供：本命誌';
    $('pvBar').hidden = !preview;
    document.title = partner.name + '｜你的本命誌';
    $('ctaEyebrow').textContent = partner.name;
    $('ctaTitle').textContent = '想談得更深？讓' + partner.name + '陪你看';
    $('ctaText').textContent = '這份本命誌說的是傾向。帶著它預約一對一解讀，談你真正在意的那件事。';
    const b = $('ctaBtn');
    if (partner.url) { b.textContent = partner.label; b.href = partner.url; b.target = '_blank'; b.rel = 'noopener'; }
    else b.hidden = true;
    if (partner.unlockHash) {
      unlocked = store.get('bm-unlock-' + partner.id) === partner.unlockHash;
      if (partner.url) { const l = $('lockCta'); l.hidden = false; l.textContent = partner.label; l.href = partner.url; }
    }
  }
  async function sha256(t) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  function applyLock() {
    $('deep').hidden = !unlocked;
    $('lockSec').hidden = unlocked;
  }

  /* ---------- 繪製 ---------- */
  let M = null, who = '', est = null;

  function renderArch() {
    const P = M.pal['命宮'];
    const box = $('arch'); clear(box);
    const stars = P.stars;
    box.appendChild(el('p', { class: 'k', text: (who ? who + ' 的' : '你的') + '本命原型' }));
    if (!stars.length) {
      box.appendChild(el('h2', { text: '留白者' }));
      box.appendChild(el('p', { class: 'core', text: '你的命宮與對宮都沒有主星，特質更多來自其他範疇。請從下方十二個範疇認識自己。' }));
      clear($('trio')); return;
    }
    box.appendChild(el('h2', { class: stars.length > 1 ? 'duo' : '', text: archTitle(stars) }));
    box.appendChild(el('p', { class: 'en', text: stars.map((s) => C.STARS[s].en).join(' × ') }));
    const st = el('p', { style: 'margin:0' });
    stars.forEach((s) => st.appendChild(el('span', { class: 'star', text: s })));
    box.appendChild(st);
    const tags = el('ul', { class: 'tags' });
    stars.forEach((s) => C.STARS[s].tags.slice(0, stars.length > 1 ? 2 : 3).forEach((t) => tags.appendChild(el('li', { text: t }))));
    box.appendChild(tags);
    box.appendChild(el('p', { class: 'core', text: C.STARS[stars[0]].core }));
    if (P.borrowed) box.appendChild(el('p', { class: 'core', style: 'font-size:13.5px;color:var(--on-ink2)',
      text: '你的命宮沒有主星，傳統上借對面「' + pShow(P.oppName) + '」的星來看。這代表你的可塑性高，這些特質在外面的世界、與人互動時特別明顯。' }));

    const src = '依據：' + (P.borrowed ? pShow(P.oppName) + '（借星）' : '命宮') + '・';
    const trio = $('trio'); clear(trio);
    const s0 = C.STARS[stars[0]];
    const card = (h, t, star) => el('div', { class: 'tcard' }, [el('h4', { text: h }), el('p', { text: t }), el('span', { class: 'src', text: src + star })]);
    trio.appendChild(card('你的天賦', s0.gift, stars[0]));
    trio.appendChild(card('盲點與解法', s0.shadow, stars[0]));
    trio.appendChild(card('跟我相處的方式', '「' + s0.ask + '」', stars[0]));
    if (stars[1]) {
      const s1 = C.STARS[stars[1]];
      trio.appendChild(card('你的另一面：' + s1.title, s1.core, stars[1]));
      trio.appendChild(card('另一面的天賦', s1.gift, stars[1]));
      trio.appendChild(card('另一面的提醒', s1.shadow, stars[1]));
    }
  }

  const SHORT = { 命宮: '自己', 兄弟: '手足', 夫妻: '感情', 子女: '子女', 財帛: '金錢', 疾厄: '身體', 遷移: '在外', 僕役: '人際', 官祿: '事業', 田宅: '家', 福德: '內心', 父母: '父母' };
  function renderWheel() {
    const w = $('wheel'); clear(w);
    const cx = 200, cy = 200, r0 = 66, r1 = 196;
    const pt = (r, deg) => { const t = deg * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; };
    C.ORDER.forEach((name, i) => {
      const a0 = -105 + i * 30, a1 = a0 + 30, mid = a0 + 15;
      const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
      const g = svg('g', { class: 'sec' + (name === '命宮' ? ' self' : ''), tabindex: '0', role: 'button', 'aria-label': pPlain(name), 'data-p': name });
      g.appendChild(svg('path', { d: `M${x0},${y0}A${r1},${r1} 0 0 1 ${x1},${y1}L${x2},${y2}A${r0},${r0} 0 0 0 ${x3},${y3}Z` }));
      const [lx, ly] = pt(170, mid);
      g.appendChild(svg('text', { x: lx, y: ly + 4 }, SHORT[name]));
      const P = M.pal[name];
      const stars = P.stars.length ? P.stars : ['—'];
      stars.slice(0, 2).forEach((s, k) => {
        const [sx, sy] = pt(stars.length > 1 ? 140 - k * 24 : 128, mid);
        g.appendChild(svg('text', { x: sx, y: sy + 5, class: 'st', opacity: P.borrowed ? '.55' : '1' }, s));
      });
      const go = () => openDomain(name);
      g.addEventListener('click', go);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
      w.appendChild(g);
    });
    w.appendChild(svg('circle', { cx, cy, r: r0 - 1, class: 'hub' }));
    w.appendChild(svg('text', { x: cx, y: cy + 6, class: 'hubt' }, '十二宮'));
  }
  function openDomain(name) {
    document.querySelectorAll('#doms .dom').forEach((d) => { d.open = d.dataset.p === name; });
    document.querySelectorAll('#wheel .sec').forEach((g) => g.classList.toggle('on', g.dataset.p === name));
    const t = document.querySelector('#doms .dom[data-p="' + name + '"]');
    if (t) t.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function renderDomains() {
    const box = $('doms'); clear(box);
    C.ORDER.forEach((name) => {
      const P = M.pal[name];
      const sum = el('summary', null, [
        el('span', { class: 'nm', text: pPlain(name) }),
        el('span', { class: 'ss', text: P.stars.length ? P.stars.join('・') + (P.borrowed ? '（借）' : '') : '無主星' })
      ]);
      P.hua.forEach((x) => sum.querySelector('.ss').appendChild(el('span', { class: 'hua', text: C.HUA[x.k].name })));
      sum.appendChild(el('span', { class: 'pm', text: '+', 'aria-hidden': 'true' }));
      const body = el('div', { class: 'body' });
      domainText(P).forEach((t) => body.appendChild(el('p', { text: t })));
      if (name === '命宮' && P.stars[0]) body.appendChild(el('p', { text: '跟你相處的方式：「' + C.STARS[P.stars[0]].ask + '」' }));
      P.hua.forEach((x) => body.appendChild(el('p', { text: '這一格帶著' + C.HUA[x.k].name + '（' + C.HUA[x.k].plain + '，在' + x.star + '）：' + C.HUA[x.k].text })));
      if (P.borrowed && P.stars.length) body.appendChild(el('p', { class: 'src', text: '這一格沒有主星，借對面「' + pShow(P.oppName) + '」的星來看，影響比較間接。' }));
      body.appendChild(el('p', { class: 'src', text: '依據：' + pShow(name) + (P.stars.length ? '・' + P.stars.join('、') : '') }));
      box.appendChild(el('details', { class: 'dom', 'data-p': name }, [sum, body]));
    });
  }
  function renderHua() {
    const box = $('hua'); clear(box);
    ['祿', '權', '科', '忌'].forEach((k) => {
      let hit = null;
      C.ORDER.forEach((name) => M.pal[name].hua.forEach((x) => { if (x.k === k) hit = { name, star: x.star }; }));
      if (!hit) return;
      box.appendChild(el('div', { class: 'hcard' }, [
        el('div', { class: 'hn' }, [C.HUA[k].name, el('small', { text: C.HUA[k].plain })]),
        el('div', { class: 'hw', text: hit.star + ' → ' + pPlain(hit.name) + '（' + pShow(hit.name) + '）' }),
        el('p', { text: C.HUA[k].text })
      ]));
    });
  }
  function renderTimeline() {
    const tl = $('tl'); clear(tl);
    M.a.palaces.slice().sort((x, y) => x.decadal.range[0] - y.decadal.range[0]).forEach((p) => {
      const [f, t] = p.decadal.range;
      if (f > 93) return;
      const cls = M.nominalAge > t ? 'past' : (M.nominalAge >= f ? 'now' : '');
      tl.appendChild(el('li', { class: cls }, [
        el('span', { class: 'ag', text: f + '–' + t + ' 歲' }),
        el('span', null, [el('b', { text: pShow(p.name) }), C.PALACES[p.name].decade])
      ]));
    });
  }
  function renderYear(y) {
    document.querySelectorAll('#yrTabs button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.y === y)));
    const h = M.a.horoscope(y + '-7-1');
    const focus = M.a.palaces[h.yearly.index].name;
    const box = $('yr'); clear(box);
    const main = el('div', { class: 'yr-main' });
    const h3 = el('h3', null, [y + ' 年的主場：', el('em', { text: pPlain(focus) })]);
    main.appendChild(h3);
    main.appendChild(el('p', { text: '這一年，「' + pPlain(focus) + '」這個範疇的事情會比較多，值得你多放心思。' + (focus === '命宮' ? '這指的是你整個人的狀態與方向，不是個性會改變。' : '') }));
    domainText(M.pal[focus]).slice(0, 1).forEach((t) => main.appendChild(el('p', { style: 'color:var(--text2);font-size:15px', text: '你在這個範疇的慣性：' + t })));
    main.appendChild(el('p', { class: 'src', style: 'font-size:12.5px;color:var(--mute);margin:0', text: '依據：' + y + ' 年流年命宮落在本命' + pShow(focus) }));
    main.appendChild(el('div', { class: 'act' }, [el('span', { text: '先做這一件' }), C.PALACES[focus].action]));
    box.appendChild(main);
    const grid = el('div', { class: 'hua-grid' });
    ['祿', '權', '科', '忌'].forEach((k, i) => {
      const star = h.yearly.mutagen[i];
      const at = findStar(M, star);
      if (!at) return;
      grid.appendChild(el('div', { class: 'hcard' }, [
        el('div', { class: 'hn' }, [C.HUA[k].name, el('small', { text: C.HUA[k].plain })]),
        el('div', { class: 'hw', text: star + ' → ' + pPlain(at) }),
        el('p', { text: k === '忌' ? '這一年要多花心思的地方。可以先做：' + C.PALACES[at].action : C.HUA[k].text })
      ]));
    });
    box.appendChild(grid);
  }
  function renderYearTabs() {
    const now = new Date(), y0 = now.getFullYear();
    const def = now.getMonth() >= 10 ? y0 + 1 : y0;
    const tabs = $('yrTabs'); clear(tabs);
    [y0, y0 + 1, y0 + 2].forEach((y) => tabs.appendChild(el('button', { type: 'button', 'data-y': y, text: String(y), onclick: () => renderYear(y) })));
    renderYear(def);
  }
  function renderQuestions() {
    const box = $('qs'); clear(box);
    C.QUESTIONS.forEach((g, gi) => {
      const grp = el('div', { class: 'qgrp' }, [el('h4', { text: g.ch })]);
      g.qs.forEach((q, qi) => {
        const cb = el('input', { type: 'checkbox', value: q });
        if (qi === 0 || (gi === 3 && qi === 2)) cb.checked = true;
        grp.appendChild(el('label', { class: 'q' }, [cb, el('span', { text: q })]));
      });
      box.appendChild(grp);
    });
  }
  function buildPrompt() {
    const qs = Array.from(document.querySelectorAll('#qs input:checked')).map((c) => c.value);
    const L = [];
    L.push('你是一位用白話解說紫微斗數的顧問。請根據下面的命盤回答我的問題。');
    L.push('回答規則：');
    L.push('1. 使用台灣繁體中文與日常口吻，術語第一次出現時用一句話解釋。');
    L.push('2. 每個論點都標出根據哪一個宮位、哪一顆星。');
    L.push('3. 只談傾向與建議，不做宿命式的斷言；不預測壽命、疾病、投資報酬或關係結局。');
    L.push('4. 每一題最後給一個本週就能做的具體行動。');
    L.push('');
    L.push('【我的命盤】');
    L.push('性別：' + M.gender + '｜五行局：' + M.a.fiveElementsClass + '｜目前虛歲：' + M.nominalAge);
    C.ORDER.forEach((name) => {
      const p = M.pal[name].raw;
      const f = (s) => s.name + (s.brightness ? '(' + s.brightness + ')' : '') + (s.mutagen ? '化' + s.mutagen : '');
      const maj = p.majorStars.length ? p.majorStars.map(f).join('、') : '無主星（借對宮' + pShow(M.pal[name].oppName) + '：' + (M.pal[name].stars.join('、') || '無') + '）';
      const min = p.minorStars.length ? '；輔星：' + p.minorStars.map(f).join('、') : '';
      L.push('・' + pShow(name) + '（' + p.heavenlyStem + p.earthlyBranch + (p.isBodyPalace ? '，身宮' : '') + '，大限 ' + p.decadal.range.join('–') + ' 歲）：' + maj + min);
    });
    L.push('目前大限在：' + pShow(M.a.palaces[M.decadeIdx].name));
    if (est) L.push('注意：出生時間為推估，請提醒我哪些結論會因時辰不同而改變。');
    L.push('');
    L.push('【我的問題】');
    (qs.length ? qs : [C.QUESTIONS[0].qs[0]]).forEach((q, i) => L.push((i + 1) + '. ' + q));
    return L.join('\n');
  }
  async function copyPrompt() {
    const text = buildPrompt();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const ta = el('textarea', { style: 'position:fixed;opacity:0' }); ta.value = text; document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove();
    }
    $('copied').textContent = ok ? '已複製，貼到 AI 對話框就可以了。' : '複製失敗，請再試一次。';
  }
  const CELL = { 3: [1, 1], 4: [1, 2], 5: [1, 3], 6: [1, 4], 7: [2, 4], 8: [3, 4], 9: [4, 4], 10: [4, 3], 11: [4, 2], 0: [4, 1], 1: [3, 1], 2: [2, 1] };
  function renderPro() {
    const box = $('pro'); clear(box);
    M.a.palaces.forEach((p) => {
      const [r, c] = CELL[p.index];
      const cell = el('div', { style: 'grid-row:' + r + ';grid-column:' + c });
      const line = (stars, cls) => {
        if (!stars.length) return;
        const d = el('div', { class: cls });
        stars.forEach((s, i) => {
          d.appendChild(document.createTextNode((i ? ' ' : '') + s.name + (s.brightness || '')));
          if (s.mutagen) d.appendChild(el('i', { text: s.mutagen }));
        });
        cell.appendChild(d);
      };
      line(p.majorStars, 'ms'); line(p.minorStars, 'mn');
      cell.appendChild(el('div', { class: 'ft' }, [
        el('span', { text: p.decadal.range.join('–') }),
        el('b', { text: pShow(p.name).replace('宮', '') + (p.isBodyPalace ? '·身' : '') }),
        el('span', { text: p.heavenlyStem + p.earthlyBranch })
      ]));
      box.appendChild(cell);
    });
    box.appendChild(el('div', { class: 'mid' }, [
      el('b', { text: who || '本命盤' }),
      el('div', { text: M.gender + '｜' + M.a.fiveElementsClass }),
      el('div', { text: '農曆 ' + M.a.lunarDate }),
      el('div', { text: M.a.chineseDate }),
      el('div', { text: M.a.time + '（' + M.a.timeRange + '）' })
    ]));
  }

  /* ---------- 分享圖 ---------- */
  function wrapText(ctx, text, maxW) {
    const lines = []; let cur = '';
    for (const ch of Array.from(text)) {
      if (ctx.measureText(cur + ch).width > maxW && cur && !'，。、；：！？」）'.includes(ch)) { lines.push(cur); cur = ch; } else cur += ch;
    }
    if (cur) lines.push(cur);
    return lines;
  }
  async function makeCard() {
    const P = M.pal['命宮']; if (!P.stars.length) return null;
    try { await document.fonts.ready; } catch (e) {}
    const cv = $('cv'), x = cv.getContext('2d'), W = 1080, H = 1350;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#c4442f';
    const serif = '"Noto Serif TC","Songti TC","PMingLiU",serif', sans = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
    x.fillStyle = '#12141c'; x.fillRect(0, 0, W, H);
    let g = x.createRadialGradient(950, 60, 0, 950, 60, 720); g.addColorStop(0, accent + '44'); g.addColorStop(1, 'transparent');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    g = x.createRadialGradient(60, 1300, 0, 60, 1300, 700); g.addColorStop(0, '#b3925c33'); g.addColorStop(1, 'transparent');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = '#b3925c88'; x.lineWidth = 2; x.strokeRect(40, 40, W - 80, H - 80);
    x.strokeStyle = '#b3925c44'; x.beginPath(); x.arc(W / 2, 560, 380, 0, 7); x.stroke();
    x.setLineDash([4, 14]); x.beginPath(); x.arc(W / 2, 560, 440, 0, 7); x.stroke(); x.setLineDash([]);
    x.textAlign = 'center';
    x.fillStyle = '#b3925c'; x.font = '30px ' + sans;
    x.fillText((partner ? partner.name : '本 命 誌') + '  ·  我的本命原型', W / 2, 150);
    // 星名印章
    const stars = P.stars; const sw = 150, gap = 24, total = stars.length * sw + (stars.length - 1) * gap;
    stars.forEach((s, i) => {
      const sx = W / 2 - total / 2 + i * (sw + gap);
      x.fillStyle = accent; x.beginPath(); x.roundRect(sx, 300, sw, 76, 10); x.fill();
      x.fillStyle = '#fff'; x.font = '600 44px ' + serif; x.fillText(s, sx + sw / 2, 354);
    });
    const title = archTitle(stars);
    let fs = 150; x.font = '900 ' + fs + 'px ' + serif;
    while (x.measureText(title).width > 900 && fs > 60) { fs -= 6; x.font = '900 ' + fs + 'px ' + serif; }
    x.fillStyle = '#f3ecdc'; x.fillText(title, W / 2, 560);
    x.fillStyle = '#a9a394'; x.font = 'italic 38px Georgia,serif'; x.fillText(stars.map((s) => C.STARS[s].en).join(' × '), W / 2, 630);
    // 關鍵字
    const tags = []; stars.forEach((s) => C.STARS[s].tags.slice(0, stars.length > 1 ? 2 : 3).forEach((t) => tags.push(t)));
    x.font = '34px ' + sans; const tw = tags.map((t) => x.measureText(t).width + 64); const tt = tw.reduce((a, b) => a + b, 0) + (tags.length - 1) * 18;
    let tx = W / 2 - tt / 2;
    tags.forEach((t, i) => {
      x.strokeStyle = '#b3925c'; x.lineWidth = 2; x.beginPath(); x.roundRect(tx, 700, tw[i], 62, 31); x.stroke();
      x.fillStyle = '#ece6d8'; x.fillText(t, tx + tw[i] / 2, 743); tx += tw[i] + 18;
    });
    x.fillStyle = '#ece6d8'; x.font = '40px ' + serif;
    wrapText(x, C.STARS[stars[0]].core, 820).slice(0, 4).forEach((l, i) => x.fillText(l, W / 2, 880 + i * 66));
    if (who) { x.fillStyle = '#b3925c'; x.font = '36px ' + serif; x.fillText('— ' + who, W / 2, 1170); }
    x.fillStyle = '#a9a394'; x.font = '28px ' + sans;
    x.fillText('輸入生日，看你的本命原型', W / 2, 1240);
    x.fillStyle = '#6f6a5e'; x.font = '24px ' + sans; x.fillText(location.host + location.pathname.replace(/index\.html$/, ''), W / 2, 1282);
    return new Promise((res) => cv.toBlob(res, 'image/png'));
  }
  async function shareCard() {
    const blob = await makeCard(); if (!blob) return;
    const file = new File([blob], 'benming.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: '我的本命原型', text: '我的本命原型是「' + archTitle(M.pal['命宮'].stars) + '」，你的呢？' }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const a = el('a', { href: URL.createObjectURL(blob), download: 'benming.png' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* ---------- 流程 ---------- */
  function showResult(date, timeIndex, gender, info) {
    M = buildModel(date, timeIndex, gender);
    est = info && info.est ? info : null;
    const note = $('timeNote'); clear(note);
    const add = (parts) => note.appendChild(el('p', { class: 'note' }, parts));
    if (info && info.est) add([el('b', { text: '出生時間為推估。' }), '目前用「' + SHICHEN[timeIndex] + '」排盤；查到出生證明後請回來確認，命宮與十年節奏都可能不同。']);
    else if (info) {
      add(['排盤時辰：', el('b', { text: SHICHEN[timeIndex] + '（' + SC_RANGE[timeIndex] + '）' }),
        info.corrected ? '。已依出生地的太陽位置校正，校正後時間約 ' + info.clock + '（' + (info.shift >= 0 ? '+' : '') + info.shift + ' 分鐘）。' : '。未做出生地校正。']);
      if (info.edge <= 10 && info.alt !== timeIndex) {
        const btn = el('button', { class: 'btn ghost sm', type: 'button', style: 'margin-top:8px', text: '改用' + SHICHEN[info.alt] + '看看',
          onclick: () => { showResult(info.altDate || date, info.alt, gender, Object.assign({}, info, { edge: 99 })); } });
        add([el('b', { text: '你的出生時間離時辰交界只有 ' + info.edge + ' 分鐘。' }), '出生證明上的時間若有幾分鐘誤差，命盤就會不同。兩個時辰都看一下，挑比較像你的。', el('br'), btn]);
      }
    }
    renderArch(); renderWheel(); renderDomains(); renderHua(); renderTimeline(); renderYearTabs(); renderQuestions(); renderPro();
    applyLock();
    $('candSec').hidden = true; $('result').hidden = false;
    $('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function showCandidates(dateStr, gender) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = y + '-' + m + '-' + d;
    const box = $('cands'); clear(box);
    for (let ti = 0; ti < 12; ti++) {
      const a = window.iztro.astro.bySolar(date, ti, gender, true, 'zh-TW');
      const p = a.palaces.find((q) => q.name === '命宮');
      let stars = p.majorStars.map((s) => s.name).filter((n) => C.STARS[n]);
      const b = !stars.length;
      if (b) stars = a.palaces[(p.index + 6) % 12].majorStars.map((s) => s.name).filter((n) => C.STARS[n]);
      box.appendChild(el('button', { class: 'cand', type: 'button', onclick: () => showResult(date, ti, gender, { est: true }) }, [
        el('small', { text: SHICHEN[ti].replace('早', '') + ' ' + (ti === 0 ? '23:00–01:00' : SC_RANGE[ti]) }),
        el('b', { text: stars.length ? archTitle(stars) : '留白者' }),
        el('span', { text: (stars.join('・') || '無主星') + (b && stars.length ? '（借）' : '') })
      ]));
    }
    $('result').hidden = true; $('candSec').hidden = false;
    $('candSec').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function fail(msg) { const e = $('formErr'); e.textContent = msg; e.hidden = !msg; }
  function submit(ev) {
    if (ev) ev.preventDefault();
    fail('');
    const date = $('fDate').value, time = $('fTime').value, unknown = $('fUnknown').checked;
    const gender = document.querySelector('input[name=g]:checked').value;
    who = $('fName').value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail('請填寫出生日期。');
    const yr = +date.slice(0, 4);
    if (yr < 1900 || yr > 2100) return fail('出生年份請填 1900 到 2100 之間。');
    if (!unknown && !/^\d{2}:\d{2}/.test(time)) return fail('請填寫出生時間，或勾選「不確定出生時間」。');
    if (!window.iztro) return fail('排盤引擎還在載入，請稍等幾秒再按一次。');
    store.set('bm-form', { n: who, d: date, t: time, u: unknown, c: $('fCity').value, g: gender, s: $('fDst').checked });
    try {
      if (unknown) return showCandidates(date, gender);
      const info = correctTime(date, time, +$('fCity').value, $('fDst').checked);
      showResult(info.date, info.timeIndex, gender, info);
    } catch (e) { fail('排盤時發生問題，請確認日期是否正確。'); }
  }

  function init() {
    const ticks = $('dialTicks');
    for (let i = 0; i < 12; i++) {
      const t = i * 30 * Math.PI / 180;
      ticks.appendChild(svg('line', { x1: 200 + 150 * Math.cos(t), y1: 200 + 150 * Math.sin(t), x2: 200 + 190 * Math.cos(t), y2: 200 + 190 * Math.sin(t) }));
    }
    const sel = $('fCity');
    CITIES.forEach((c, i) => sel.appendChild(el('option', { value: i, text: c[0] })));
    const syncDst = () => { const y = +($('fDate').value || '').slice(0, 4); $('dstRow').hidden = !(y && y <= 1991); if ($('dstRow').hidden) $('fDst').checked = false; };
    $('dstRow').querySelector('span').textContent = '出生時當地正在實施夏令時間（日光節約時間）。台灣 1946–1961、1974、1975、1979 年，香港至 1979 年，中國大陸 1986–1991 年的夏季曾實施；不確定可先不勾。';
    $('fDate').addEventListener('change', syncDst);
    $('fUnknown').addEventListener('change', () => { $('fTime').disabled = $('fUnknown').checked; });
    const saved = store.get('bm-form');
    if (saved) {
      $('fName').value = saved.n || ''; $('fDate').value = saved.d || ''; $('fTime').value = saved.t || '';
      $('fUnknown').checked = !!saved.u; $('fTime').disabled = !!saved.u; sel.value = saved.c || 0;
      const r = document.querySelector('input[name=g][value="' + saved.g + '"]'); if (r) r.checked = true;
      syncDst(); $('fDst').checked = !!saved.s && !$('dstRow').hidden;
    }
    $('form').addEventListener('submit', submit);
    $('btnSample').addEventListener('click', () => {
      who = '範例'; fail('');
      if (!window.iztro) return fail('排盤引擎還在載入，請稍等幾秒再按一次。');
      const info = correctTime('1995-06-15', '10:30', 0, false);
      showResult(info.date, info.timeIndex, '女', info);
    });
    $('btnAgain').addEventListener('click', () => { $('form').scrollIntoView({ behavior: 'smooth' }); $('fDate').focus({ preventScroll: true }); });
    $('btnShare').addEventListener('click', shareCard);
    $('btnCopy').addEventListener('click', copyPrompt);
    $('btnClear').addEventListener('click', () => {
      store.del('bm-form'); $('form').reset(); $('fTime').disabled = false; $('result').hidden = true; $('candSec').hidden = true;
      $('btnClear').textContent = '已清除';
    });
    $('codeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const ok = partner && partner.unlockHash && (await sha256($('codeIn').value.trim())) === partner.unlockHash;
      $('codeErr').hidden = !!ok;
      if (ok) { unlocked = true; store.set('bm-unlock-' + partner.id, partner.unlockHash); applyLock(); $('deep').scrollIntoView({ behavior: 'smooth' }); }
    });
    const faq = $('faq');
    C.FAQ.forEach(([q, a]) => faq.appendChild(el('details', null, [el('summary', { text: q }), el('p', { text: a })])));
    loadPartner();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.BM_TEST = { correctTime, timeIndexOf };
})();
