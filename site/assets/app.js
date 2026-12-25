'use strict';
// Shared by index.html (companies) and contributors.html; <html data-page> says which list to show.
// The view lives in the URL hash (#p=2&q=...&id=...), so Back, reload and links to one entry work even from file://.
(() => {
  const onCompanies = document.documentElement.dataset.page === 'companies', PER_PAGE = 60;
  const $ = (id) => document.getElementById(id), { pick, flower } = FLORA, pond = window.POND;
  const modal = $('modal'), search = $('search'), list = $('list');
  const noun = onCompanies ? '企業' : '寄稿者', unit = onCompanies ? '社' : '人';
  const num = (n) => (n || 0).toLocaleString('ja-JP');
  const title = (x) => x.name || x.id;
  let COMPANIES, PEOPLE, items = [], byId = new Map();

  // The data files are plain scripts, because file:// allows nothing else. Each one is used as soon as it arrives.
  const load = (name) => new Promise((done, fail) => {
    const tag = document.querySelector(`script[src="data/${name}.js"]`), check = () => (window[name.toUpperCase()] ? done(window[name.toUpperCase()]) : fail());
    if (window[name.toUpperCase()]) check(); else { tag.addEventListener('load', check); tag.addEventListener('error', fail); }
  });

  // ---- URL state ----
  const read = () => {
    const h = new URLSearchParams(location.hash.slice(1));
    return { p: Math.max(1, parseInt(h.get('p'), 10) || 1), q: h.get('q') || '', id: h.get('id') || '' };
  };
  // p is always present: an empty hash would make the browser jump to the top of the page.
  const hash = ({ p = 1, q, id }) => '#' + new URLSearchParams({ p, ...(q && { q }), ...(id && { id }) });
  const go = (change) => location.replace(hash({ ...read(), ...change }));

  // ---- building blocks ----
  // The data is text written by Qiita users: it enters the page only as text or checked URLs, never as HTML.
  function el(tag, props, ...kids) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...kids.flat().filter((k) => k !== undefined && k !== null && k !== '' && k !== false));
    return node;
  }
  // Where a long text may break: beside "株式会社" instead of inside it (but never before "、" or after "("); an address or ID after a sign (SIGN),
  // and if it is very long also before "(" or where small letters turn into capitals or digits (TURN).
  const breaks = (text, at) => text.split(at).flatMap((part, i) => (i ? [el('wbr'), part] : [part]));
  const COMPANY = /(?<=株式会社|合同会社|有限会社)(?![\s\p{Pe}\p{Pf}\p{Po}ー])|(?<![\p{Ps}\p{Pi}])(?=株式会社|合同会社|有限会社)/u;
  const SIGN = /(?<=\S[/_.@=&?-])/, TURN = /(?<=\S[/_.@=&?-])|(?<=[^\s(])(?=\()|(?<=[a-z])(?=[A-Z\d])/;
  // Names and IDs: a long word gets smaller letters instead of losing its last ones to the next line; --w tells style.css the width of the widest word in em.
  // FIT: the weight of each kind of text, the widest word that fits on a phone at the smallest size (words above that may break like an address), and whether it is an ID, which stays on one line if it can.
  const FIT = { strong: [700, 11.5], span: [400, 12.5], h2: [700, 7.5], small: [400, 12.5, true], p: [600, 12, true] };
  const pen = document.createElement('canvas').getContext('2d'), FONT = getComputedStyle(document.body).fontFamily;
  // Letters other than Japanese or Korean ones, together with the brackets and marks that may not be parted from them.
  const WORD = /[\p{Ps}\p{Pi}]*[^\s\p{sc=Han}\p{sc=Hira}\p{sc=Kana}\p{sc=Hang}\u3000-\u303F\uFF00-\uFFEF・ー-]+-?[\p{Pe}\p{Pf}、。，．！？・ー]*/gu;
  function fit(tag, text, props) {
    const [weight, limit, id] = FIT[tag]; pen.font = `${weight} 100px ${FONT}`;
    const widest = (words) => Math.max(1, ...words.map((w) => pen.measureText(w).width / 100)), words = id ? [text] : text.match(WORD) ?? [], split = widest(words) > limit;
    const node = el(tag, props, breaks(text, COMPANY).flatMap((part) => (typeof part !== 'string' ? [part] : split ? breaks(part, TURN) : hold(part))));
    node.style.setProperty('--w', widest(split ? words.flatMap((w) => w.split(TURN)) : words).toFixed(2));
    return node;
  }
  // The browser's phrase breaking may put a small kana at the start of a line: tie it to the character before.
  const hold = (text) => text.split(/(.[ぁぃぅぇぉっゃゅょ]+)/u).map((part, i) => (i % 2 ? el('span', { className: 'tie', textContent: part }) : part));
  function pic(src, name, kind) {
    const box = el('span', { className: `pic ${kind}`, ariaHidden: 'true' });
    const initial = () => box.replaceChildren([...name][0].toUpperCase());
    if (!src) { initial(); return box; }
    const img = el('img', { alt: '', loading: 'lazy', decoding: 'async' });
    img.addEventListener('error', initial);
    img.src = src;
    box.append(img);
    return box;
  }
  const flowerOf = (x) => pick(x.id, onCompanies ? x.members.length : undefined);
  const portrait = (x, name) => el('span', { className: 'portrait' }, flower(name), pic(x.avatar, title(x), 'avatar'));
  const figure = (name, n) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: num(n) }));
  const chip = (x, page, src, kind) => el('li', {}, el('a', { href: page + hash({ id: x.id }) }, pic(src, title(x), kind), el('span', { textContent: title(x) })));

  // Icons on a 24 × 24 grid; those starting with "=" are filled, the others are drawn as lines.
  const GLOBE = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3.5 12h17M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z', PIN = 'M12 21s7-6 7-11.5a7 7 0 0 0-14 0C5 15 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z';
  const ICONS = {
    Qiita: 'M6 3h8l4 4v14H6ZM9 9h3M9 13h6M9 17h6', 公式サイト: GLOBE, Webサイト: GLOBE, 所在地: PIN, 居住地: PIN,
    所属: 'M4 21V4h10v17M14 9h6v12M2.5 21h19M7.5 8h3M7.5 12h3M7.5 16h3', Sponsors: 'M12 20s-8-4.7-8-10.4A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 8 2.4C20 15.3 12 20 12 20Z',
    connpass: 'M4 6h16v14H4ZM4 10.5h16M8.5 3v5M15.5 3v5', はてなブログ: 'M4 20l1-4.2L16.3 4.5a2 2 0 0 1 2.9 0 2 2 0 0 1 0 2.9L8 18.8ZM14.5 6.5l3 3',
    GitHub: '=M12 1.5a10.5 10.5 0 0 0-3.3 20.5c.5.1.7-.2.7-.5v-1.9c-2.9.6-3.5-1.2-3.5-1.2-.5-1.2-1.2-1.5-1.2-1.5-1-.7.1-.7.1-.7 1 .1 1.6 1.1 1.6 1.1.9 1.6 2.5 1.1 3.1.9.1-.7.4-1.2.7-1.4-2.3-.3-4.8-1.2-4.8-5.2 0-1.1.4-2.1 1.1-2.8-.1-.3-.5-1.3.1-2.8 0 0 .9-.3 2.9 1.1a10 10 0 0 1 5.3 0c2-1.4 2.9-1.1 2.9-1.1.6 1.5.2 2.5.1 2.8.7.7 1.1 1.7 1.1 2.8 0 4-2.5 4.9-4.8 5.2.4.3.7 1 .7 1.9v2.9c0 .3.2.6.7.5A10.5 10.5 0 0 0 12 1.5Z',
    X: '=M17.7 3h3.3l-7.2 8.2L22.3 21h-6.6l-5.2-6.2L4.6 21H1.3l7.7-8.8L1.7 3h6.8l4.7 5.7L17.7 3Zm-1.2 16h1.8L7.6 4.9H5.6L16.5 19Z',
    Facebook: '=M13.6 21.5v-8.6h2.9l.5-3.4h-3.4V7.4c0-1 .4-1.8 1.9-1.8h1.6v-3c-.3 0-1.3-.1-2.4-.1-2.6 0-4.3 1.5-4.3 4.4v2.6H7.5v3.4h2.9v8.6h3.2Z',
    LinkedIn: '=M3.5 9h3.7v11.5H3.5V9Zm1.9-5.5a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2ZM9.5 9H13v1.6c.6-1 1.8-1.9 3.6-1.9 3.7 0 4.4 2.3 4.4 5.5v6.3h-3.7v-5.6c0-1.3 0-3-1.9-3s-2.2 1.4-2.2 2.9v5.7H9.5V9Z',
  };
  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'), solid = ICONS[name][0] === '=';
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', solid ? 'icon solid' : 'icon');
    path.setAttribute('d', ICONS[name].slice(solid ? 1 : 0)); svg.append(path); return svg;
  }
  const row = (name, value) => value && el('div', {}, icon(name), el('dt', { textContent: name }), el('dd', {}, typeof value === 'string' ? breaks(value, COMPANY) : value));
  function urlRow(name, url) {
    if (!url || !/^https?:\/\//i.test(url)) return row(name, url);
    let text = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
    try { text = decodeURI(text); } catch { /* keep the encoded form */ }
    return row(name, el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, breaks(text, SIGN).flatMap((part) => (part.length > 22 ? breaks(part, TURN) : [part]))));
  }

  // ---- modal ----
  function memberChips(c) { // the people may still be loading when the first company is opened
    const box = el('ul', { className: 'chips', role: 'list' }, Array.from({ length: Math.min(c.members.length, 9) }, () => el('li', { className: 'ghost' })));
    people.then(() => box.replaceChildren(...c.members.map((k) => chip(PEOPLE[k], 'contributors.html', PEOPLE[k].avatar, 'avatar'))),
      () => box.replaceWith(el('p', { textContent: '寄稿者のデータを読み込めませんでした。ページを再読み込みしてください。' })));
    return box;
  }
  const companyDetail = (c) => [
    c.description && el('p', { className: 'text', textContent: c.description }),
    el('dl', { className: 'stats' }, figure('寄稿者', c.members.length), figure('記事', c.articles), figure('いいね', c.likes), figure('フォロワー', c.followers)),
    el('dl', { className: 'facts' },
      urlRow('Qiita', `https://qiita.com/organizations/${c.id}`), urlRow('公式サイト', c.website), urlRow('GitHub', c.github), urlRow('X', c.x),
      urlRow('Facebook', c.facebook), urlRow('connpass', c.connpass), urlRow('はてなブログ', c.hatena), row('所在地', c.address)),
    el('h3', { textContent: `寄稿者 ${num(c.members.length)}人` }), memberChips(c),
  ];
  const personDetail = (u) => [
    u.missing && el('p', { className: 'text', textContent: 'このユーザーのプロフィールページは、データの取得時点でQiita上に存在しませんでした。' }),
    u.profile && el('p', { className: 'text', textContent: u.profile }),
    el('dl', { className: 'facts' },
      !u.missing && urlRow('Qiita', `https://qiita.com/${u.id}`), urlRow('GitHub', u.github), urlRow('Sponsors', u.sponsors), urlRow('X', u.x),
      urlRow('Facebook', u.facebook), urlRow('LinkedIn', u.linkedin), urlRow('Webサイト', u.website), row('所属', u.org), row('居住地', u.location)),
    el('h3', { textContent: '所属企業' }),
    el('ul', { className: 'chips', role: 'list' }, u.companies.map((k) => chip(COMPANIES[k], 'index.html', COMPANIES[k].logo, 'logo'))),
  ];
  let openId = '';
  function openModal(x) {
    const { name, tint } = flowerOf(x);
    openId = x.id;
    modal.dataset.tint = tint;
    modal.replaceChildren(
      el('div', { className: 'head' },
        flower(name), onCompanies ? pic(x.logo, title(x), 'logo') : portrait(x, name),
        el('div', {}, fit('h2', title(x), { id: 'modal-title' }), fit('p', `@${x.id}`)),
        el('button', { type: 'button', className: 'close', ariaLabel: '閉じる', onclick: () => modal.close() })),
      el('div', { className: 'content' }, onCompanies ? companyDetail(x) : personDetail(x)));
    if (!modal.open) modal.showModal();
  }
  // The close event arrives slightly after closing; by then another card may already have been clicked.
  modal.addEventListener('close', () => { if (!modal.open && read().id === openId) go({ id: '' }); });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.close(); }); // backdrop

  // ---- list ----
  const norm = (s) => s.normalize('NFKC').toLowerCase();
  let haystacks; // built on the first search
  function find(q) {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return items;
    haystacks ??= items.map((x) => norm((onCompanies
      ? [x.name, x.id, x.description, x.address]
      : [x.name, x.id, x.profile, x.org, x.location, x.github, x.x, ...x.companies.map((k) => COMPANIES[k].name)]).join(' ')));
    return items.filter((_, i) => terms.every((t) => haystacks[i].includes(t)));
  }
  function card(x, view, i) {
    const { name, tint } = flowerOf(x), link = el('a', { href: hash({ ...view, id: x.id }) }, onCompanies
      ? [flower(name), pic(x.logo, title(x), 'logo'), fit('strong', title(x)), el('span', { className: 'clip', textContent: x.description || '' }),
        el('dl', { className: 'stats' }, figure('寄稿者', x.members.length), figure('記事', x.articles), figure('いいね', x.likes))]
      : [portrait(x, name), fit('strong', title(x)), fit('small', `@${x.id}`), fit('span', x.companies.map((k) => COMPANIES[k].name).join('、'), { className: 'clip' })]);
    link.dataset.tint = tint; link.style.setProperty('--i', Math.min(i, 14));
    return el('li', {}, link);
  }
  const nothing = (q) => {
    const box = el('li', { className: 'empty' }, flower('ume'), el('p', { textContent: `「${q}」に一致する${noun}は見つかりませんでした。` }),
      el('button', { type: 'button', textContent: '検索を取り消す', onclick: () => { search.value = ''; go({ q: '', p: 1 }); search.focus(); } }));
    box.dataset.tint = 'peach'; return box;
  };

  let shown = null, page = 1;
  function render() {
    const view = read();
    const key = `${view.p}\n${view.q}`;
    if (key !== shown) { // opening or closing the modal leaves the list, scroll and focus alone
      const hits = find(view.q), pages = Math.max(1, Math.ceil(hits.length / PER_PAGE));
      const p = Math.min(view.p, pages), from = (p - 1) * PER_PAGE, q = view.q, part = hits.slice(from, from + PER_PAGE);
      list.classList.toggle('typing', document.activeElement === search);
      list.replaceChildren(...(part.length ? part.map((x, i) => card(x, { p, q }, i)) : [nothing(q)]));
      $('status').textContent = hits.length
        ? `${q ? `「${q}」に一致する${noun} ` : ''}${num(hits.length)}${unit}中 ${num(from + 1)}〜${num(Math.min(from + PER_PAGE, hits.length))}${unit}目`
        : `「${q}」に一致する${noun}は見つかりませんでした。`;
      $('pager').hidden = pages === 1;
      $('page').value = p; $('page').max = pages; $('pages').textContent = num(pages);
      for (const [id, to, ok] of [['prev', p - 1, p > 1], ['next', p + 1, p < pages]]) {
        if (ok) $(id).href = hash({ p: to, q }); else $(id).removeAttribute('href');
      }
      if (document.activeElement !== search) search.value = q; // never touch the field mid-typing (IME)
      const start = document.querySelector('header').offsetHeight - 12; // a new page starts at the search bar, below the heading
      if (shown !== null && (scrollY > start || shown.split('\n')[1] === q)) scrollTo(0, start);
      pond?.set(part.map(flowerOf), shown === null ? 0 : Math.sign(p - page)); // the pond carries the same flowers as the cards
      shown = key; page = p;
    }
    const item = view.id && byId.get(view.id);
    if (item) openModal(item); else if (modal.open) modal.close();
  }

  // ---- start ----
  let timer;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => go({ q: search.value.trim(), p: 1, id: '' }), 120); });
  $('page').addEventListener('change', (e) => { location.hash = hash({ ...read(), p: Math.min(Math.max(1, +e.target.value || 1), +e.target.max) }); });
  document.querySelectorAll('header nav a').forEach((a, i) => { a.dataset.tint = ['peach', 'marigold'][i]; a.prepend(flower(['sakura', 'gerbera'][i])); });
  document.querySelector('#pager label').prepend(flower('kiku')); $('pager').dataset.tint = onCompanies ? 'vermilion' : 'crimson';
  list.replaceChildren(...Array.from({ length: 12 }, (_, i) => { // buds, until the data arrives
    const { name, tint } = pick(`bud${i}`), box = el('li', { className: 'ghost' }, flower(name)); box.dataset.tint = tint; return box;
  }));

  const tools = document.querySelector('.tools');
  new IntersectionObserver(([e]) => tools.classList.toggle('stuck', !e.isIntersecting)).observe(document.querySelector('header'));

  const people = load('contributors').then((data) => { PEOPLE = data; });
  Promise.all([load('companies').then((data) => { COMPANIES = data; }), onCompanies || people]).then(() => {
    items = onCompanies ? COMPANIES : PEOPLE;
    byId = new Map(items.map((x) => [x.id, x]));
    $('total').textContent = num(items.length) + unit;
    addEventListener('hashchange', render);
    render();
  }, () => {
    list.replaceChildren();
    $('status').textContent = 'データを読み込めませんでした。ページを再読み込みしてください。手元で開いている場合は、dataフォルダーが同じ場所にあるか確認してください。';
  });
  people.catch(() => {}); // the modal reports this one

  // ---- the page touches the water ----
  if (!pond?.live) return;
  const motion = $('motion'), label = () => { motion.textContent = pond.paused ? '背景を動かす' : '背景を止める'; motion.classList.toggle('paused', pond.paused); };
  motion.hidden = false; label(); pond.onchange = label;
  motion.addEventListener('click', () => { pond.pause(!pond.paused); label(); try { localStorage.setItem('motion', pond.paused ? 'off' : 'on'); } catch { /* storage may be blocked */ } });
  let from = null;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const d = from ? Math.hypot(e.clientX - from[0], e.clientY - from[1]) : 0;
    if (!from || d > 9) { if (from) pond.drop(e.clientX, e.clientY, Math.min(.5, .1 + d * .007), 24); from = [e.clientX, e.clientY]; }
  }, { passive: true });
  addEventListener('pointerdown', (e) => { if (!e.target.closest('a, button, input, dialog, .tools > div')) pond.feed(e.clientX, e.clientY); });
  list.addEventListener('pointerover', (e) => { const a = e.target.closest('a'); if (a && !a.contains(e.relatedTarget)) pond.nudge(a.getBoundingClientRect()); });
})();
