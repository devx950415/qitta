'use strict';
// Shared by index.html (companies) and contributors.html; <body data-page> says which list to show.
// The view lives in the URL hash (#p=2&q=...&id=...), so Back, reload and links to one entry work even from file://.
(function main() {
  const COMPANIES = window.COMPANIES, PEOPLE = window.CONTRIBUTORS;
  const onCompanies = document.body.dataset.page === 'companies';
  const PER_PAGE = 60;
  const $ = (id) => document.getElementById(id);
  const modal = $('modal'), search = $('search');
  if (!COMPANIES || !PEOPLE) {
    $('status').textContent = 'データを読み込めませんでした。dataフォルダーが同じ場所にあるか確認してください。';
    return;
  }
  const items = onCompanies ? COMPANIES : PEOPLE;
  const noun = onCompanies ? '企業' : '寄稿者', unit = onCompanies ? '社' : '人';
  const byId = new Map(items.map((x) => [x.id, x]));
  const num = (n) => (n || 0).toLocaleString('ja-JP');
  const title = (x) => x.name || x.id;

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
    node.append(...kids.flat().filter((k) => k !== undefined && k !== null && k !== ''));
    return node;
  }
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
  const row = (name, value) => (value ? [el('dt', { textContent: name }), el('dd', {}, value)] : []);
  function urlRow(name, url) {
    if (!url) return [];
    if (!/^https?:\/\//i.test(url)) return row(name, url);
    let text = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
    try { text = decodeURI(text); } catch { /* keep the encoded form */ }
    return row(name, el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: text }));
  }
  const stat = (name, n) => el('div', {}, el('dt', { textContent: name }), el('dd', { textContent: num(n) }));
  const chip = (x, page, src, kind) => el('li', {}, el('a', { href: page + hash({ id: x.id }) }, pic(src, title(x), kind), el('span', { textContent: title(x) })));

  // ---- modal ----
  const companyDetail = (c) => [
    c.description && el('p', { className: 'text', textContent: c.description }),
    el('dl', { className: 'stats' }, stat('寄稿者', c.members.length), stat('記事', c.articles), stat('いいね', c.likes), stat('フォロワー', c.followers)),
    el('dl', { className: 'facts' },
      urlRow('Qiita', `https://qiita.com/organizations/${c.id}`), urlRow('公式サイト', c.website), urlRow('GitHub', c.github), urlRow('X', c.x),
      urlRow('Facebook', c.facebook), urlRow('connpass', c.connpass), urlRow('はてなブログ', c.hatena), row('所在地', c.address)),
    el('h3', { textContent: `寄稿者 ${num(c.members.length)}人` }),
    el('ul', { className: 'chips', role: 'list' }, c.members.map((k) => chip(PEOPLE[k], 'contributors.html', PEOPLE[k].avatar, 'avatar'))),
  ];
  const personDetail = (u) => [
    u.missing && el('p', { className: 'text', textContent: 'このユーザーのプロフィールページは、データの取得時点でQiita上に存在しませんでした。' }),
    u.profile && el('p', { className: 'text', textContent: u.profile }),
    el('dl', { className: 'facts' },
      u.missing ? [] : urlRow('Qiita', `https://qiita.com/${u.id}`), urlRow('GitHub', u.github), urlRow('Sponsors', u.sponsors), urlRow('X', u.x),
      urlRow('Facebook', u.facebook), urlRow('LinkedIn', u.linkedin), urlRow('Webサイト', u.website), row('所属', u.org), row('居住地', u.location)),
    el('h3', { textContent: '所属企業' }),
    el('ul', { className: 'chips', role: 'list' }, u.companies.map((k) => chip(COMPANIES[k], 'index.html', COMPANIES[k].logo, 'logo'))),
  ];
  let openId = '';
  function openModal(x) {
    openId = x.id;
    modal.replaceChildren(
      el('div', { className: 'head' },
        pic(onCompanies ? x.logo : x.avatar, title(x), onCompanies ? 'logo' : 'avatar'),
        el('div', {}, el('h2', { id: 'modal-title', textContent: title(x) }), el('p', { textContent: `@${x.id}` })),
        el('button', { type: 'button', className: 'close', ariaLabel: '閉じる', textContent: '×', onclick: () => modal.close() })),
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
  const card = (x, view) => el('li', {}, el('a', { href: hash({ ...view, id: x.id }) },
    pic(onCompanies ? x.logo : x.avatar, title(x), onCompanies ? 'logo' : 'avatar'),
    el('span', {},
      el('strong', { textContent: title(x) }),
      el('small', { textContent: onCompanies ? `寄稿者 ${num(x.members.length)}人` : `@${x.id}` }),
      el('span', { className: 'clip', textContent: onCompanies ? x.description || '' : x.companies.map((k) => COMPANIES[k].name).join('、') }))));

  let shown = null;
  function render() {
    const view = read();
    const key = `${view.p}\n${view.q}`;
    if (key !== shown) { // opening or closing the modal leaves the list, scroll and focus alone
      const hits = find(view.q), pages = Math.max(1, Math.ceil(hits.length / PER_PAGE));
      const p = Math.min(view.p, pages), from = (p - 1) * PER_PAGE, q = view.q;
      $('list').replaceChildren(...hits.slice(from, from + PER_PAGE).map((x) => card(x, { p, q })));
      $('status').textContent = hits.length
        ? `${q ? `「${q}」に一致する${noun} ` : ''}${num(hits.length)}${unit}中 ${num(from + 1)}〜${num(Math.min(from + PER_PAGE, hits.length))}${unit}目`
        : `「${q}」に一致する${noun}は見つかりませんでした。`;
      $('pager').hidden = pages === 1;
      $('page').value = p; $('page').max = pages; $('pages').textContent = num(pages);
      for (const [id, to, ok] of [['prev', p - 1, p > 1], ['next', p + 1, p < pages]]) {
        if (ok) $(id).href = hash({ p: to, q }); else $(id).removeAttribute('href');
      }
      if (document.activeElement !== search) search.value = q; // never touch the field mid-typing (IME)
      if (shown !== null) scrollTo(0, 0);
      shown = key;
    }
    const item = view.id && byId.get(view.id);
    if (item) openModal(item); else if (modal.open) modal.close();
  }

  let timer;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => go({ q: search.value.trim(), p: 1, id: '' }), 120); });
  $('page').addEventListener('change', (e) => { location.hash = hash({ ...read(), p: Math.min(Math.max(1, +e.target.value || 1), +e.target.max) }); });
  addEventListener('hashchange', render);
  $('total').textContent = num(items.length) + unit;
  render();
})();
