'use strict';
// The flowers of the whole site. One set of shapes feeds both the SVG flowers in the page and the pond's texture (pond.js).
// A flower is a list of layers, back to front: [SVG path, tone from 0 (dark) to 1 (light), belongs to the centre?].
window.FLORA = (() => {
  // Half a petal as cubic curves: x in half-widths, y from 0 (base) to 1 (tip). The other half is its mirror image.
  const HALF = {
    round: [[.6, 0, 1, .36, 1, .62], [1, .9, .56, 1, 0, 1]],
    notch: [[.62, .02, 1.04, .38, 1, .64], [.97, .84, .62, .99, .3, 1], [.2, .97, .1, .9, 0, .85]],
    comb: [[.4, .04, .94, .4, 1, .78], [1.02, .9, .84, .98, .64, .93], [.5, 1.03, .3, 1.03, .2, .95], [.12, 1.01, .05, 1.01, 0, .99]],
    point: [[.8, .06, 1.3, .52, 0, 1]],
    strap: [[.8, .02, 1, .3, 1, .72], [1, .92, .6, 1, 0, 1]],
  };
  const at = (x, y, a) => `${(x * Math.cos(a) - y * Math.sin(a)).toFixed(1)} ${(x * Math.sin(a) + y * Math.cos(a)).toFixed(1)}`;
  const half = (shape, side, base, tip, w, a) => `M${at(0, -base, a)}` + HALF[shape].map((c) =>
    'C' + [0, 2, 4].map((k) => at(side * w * c[k], -(base + (tip - base) * c[k + 1]), a)).join(' ')).join('') + 'Z';
  const spin = (n, turn, f) => Array.from({ length: n }, (_, i) => f(turn + i * 2 * Math.PI / n)).join('');
  const disc = (x, y, r) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

  // A ring of petals in two tones: the light and dark halves give every petal a crisp fold.
  const ring = (shape, n, base, tip, w, light, dark, turn = 0, centre = false) =>
    [[spin(n, turn, (a) => half(shape, -1, base, tip, w, a)), light, centre], [spin(n, turn, (a) => half(shape, 1, base, tip, w, a)), dark, centre]];
  const dots = (n, r, size, tone, turn = 0) => [spin(n, turn, (a) => disc(r * Math.sin(a), -r * Math.cos(a), size)), tone, true];
  const eye = (r, tone) => [disc(0, 0, r), tone, true];

  // Ordered by number of petals, so that a company with more contributors gets a fuller flower.
  const FLOWERS = {
    ume: [...ring('round', 5, 4, 98, 47, 1, .62), ...ring('point', 5, 4, 46, 9, .3, .16), ...ring('strap', 15, 8, 36, 1.3, 1, .8, .2, true), dots(15, 36, 3.2, 1, .2), eye(10, .55)],
    sakura: [...ring('notch', 5, 4, 98, 42, 1, .62), ...ring('point', 5, 4, 54, 10, .34, .2), ...ring('strap', 10, 8, 30, 1.2, 1, .8, .3, true), dots(10, 31, 3, 1, .3), eye(8, .5)],
    cosmos: [...ring('comb', 8, 6, 98, 32, 1, .6), ...ring('point', 8, 6, 52, 7, .3, .14), eye(17, .5), dots(12, 13.5, 2.6, 1), dots(6, 6.5, 2.6, 1, .3)],
    anemone: [...ring('round', 6, 4, 98, 44, .84, .46), ...ring('round', 6, 4, 80, 37, 1, .62, Math.PI / 6), ...ring('point', 12, 4, 44, 6, .26, .12), dots(24, 30, 2.4, 1), dots(18, 24, 2, .8, .1), eye(17, 0), eye(10, .3)],
    lily: [...ring('point', 8, 6, 99, 27, .7, .3), ...ring('point', 8, 6, 82, 25, .88, .5, Math.PI / 8), ...ring('point', 8, 6, 62, 21, 1, .72), ...ring('point', 16, 4, 36, 4.4, 1, .55, .1, true), eye(11, .4), dots(8, 6.5, 1.8, 1)],
    gerbera: [...ring('strap', 18, 10, 98, 15, .8, .42), ...ring('strap', 18, 10, 82, 13.6, 1, .6, Math.PI / 18), ...ring('strap', 18, 10, 44, 6.4, .5, .24), eye(24, .28), dots(18, 20, 2.3, 1), dots(12, 13, 2.3, .8, .2), eye(7, .06)],
    dahlia: [...ring('point', 14, 8, 99, 23, .46, .14), ...ring('point', 14, 8, 85, 21, .64, .28, Math.PI / 14), ...ring('point', 12, 6, 69, 19, .8, .42), ...ring('point', 12, 4, 52, 15.5, .92, .54, Math.PI / 12), ...ring('point', 8, 2, 34, 12.5, 1, .66), eye(7, .85)],
    kiku: [...ring('strap', 30, 10, 99, 10.4, .42, .12), ...ring('strap', 26, 8, 84, 10, .6, .26, .1), ...ring('strap', 20, 6, 67, 9.8, .78, .4), ...ring('strap', 16, 4, 50, 9, .92, .54, .1), ...ring('strap', 10, 2, 32, 8.6, 1, .66), eye(8, .7)],
  };
  const NAMES = Object.keys(FLOWERS);

  // Five tones per colour: petals dark, middle, light; centre dark, light. The last value is a deep ground that white text reads well on.
  const COLOURS = {
    vermilion: ['#c01a0a', '#f5401f', '#ff7a52', '#c25a00', '#ffd84a', '#a3190b'],
    peach: ['#ee4f7e', '#ff8fab', '#ffd0da', '#d98200', '#fff09a', '#b02457'],
    crimson: ['#a0064b', '#e4186b', '#ff5f97', '#c96a00', '#ffe05c', '#8c0641'],
    marigold: ['#e27a00', '#ffb200', '#ffdc58', '#7a2c00', '#d9660a', '#8f4500'],
    white: ['#b9c3ec', '#eceffe', '#ffffff', '#e08a00', '#ffd23a', '#2b3f9e'],
    wisteria: ['#7a4be6', '#ad87ff', '#dccbff', '#d08a00', '#fff08c', '#5530b0'],
    orange: ['#d24a00', '#ff7a14', '#ffb061', '#5a1c00', '#b34700', '#983800'],
    sky: ['#1786e0', '#5cc0ff', '#bfeaff', '#d99a00', '#fff6ad', '#0b5796'],
    lime: ['#7fa312', '#bfdc3f', '#eaf7a0', '#4f6a00', '#8db022', '#4a6600'],
    peony: ['#9a1fb8', '#d94ff0', '#f5a8ff', '#d08a00', '#fff08c', '#77148f'],
  };
  const TINTS = Object.keys(COLOURS);

  // The same id always gets the same flower.
  function hash(id) {
    let h = 2166136261;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    return (h ^ (h >>> 13)) >>> 0;
  }
  // members: number of contributors, for a company. A person's flower comes from the id alone.
  function pick(id, members) {
    const h = hash(id), name = members === undefined ? NAMES[(h >>> 8) % NAMES.length]
      : members < 2 ? NAMES[(h >>> 8) % 2] : NAMES[[4, 8, 16, 40, 100, Infinity].findIndex((n) => members < n) + 2];
    const size = members === undefined ? .16 + (h >>> 16) % 100 / 170 : (Math.log(Math.max(1, members)) / Math.log(341)) ** 1.35;
    return { name, tint: TINTS[h % TINTS.length], size };
  }

  // ---- flowers in the page: one <symbol> each, coloured by the custom properties of the element that shows it ----
  const mix = (a, b, t) => `color-mix(in srgb, var(--${b}) ${Math.round(t * 100)}%, var(--${a}))`;
  const fill = (tone, centre) => centre ? mix('c0', 'c1', tone) : tone < .5 ? mix('p0', 'p1', tone * 2) : mix('p1', 'p2', tone * 2 - 1);
  document.head.append(Object.assign(document.createElement('style'), { textContent: TINTS.map((t) =>
    `[data-tint=${t}]{${COLOURS[t].map((c, i) => `--${['p0', 'p1', 'p2', 'c0', 'c1', 'deep'][i]}:${c}`).join(';')}}`).join('\n') }));
  document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${NAMES.map((n) =>
    `<symbol id="flower-${n}" viewBox="-100 -100 200 200">${FLOWERS[n].map(([d, tone, centre]) => `<path d="${d}" style="fill:${fill(tone, centre)}"/>`).join('')}</symbol>`).join('')}</svg>`);
  function flower(name) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), use = document.createElementNS(NS, 'use');
    svg.setAttribute('class', 'flower'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '-100 -100 200 200');
    use.setAttribute('href', `#flower-${name}`); for (const [k, v] of [['x', -100], ['y', -100], ['width', 200], ['height', 200]]) use.setAttribute(k, v);
    svg.append(use); return svg;
  }
  return { FLOWERS, NAMES, COLOURS, TINTS, ring, disc, spin, at, pick, flower };
})();
