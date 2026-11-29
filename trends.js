// Trends: monthly spending charts by category. Plain SVG, no libraries.
(() => {
  'use strict';

  // Fixed category list. `slot` = fixed chart color (never reassigned by filters).
  const CATS = [
    { id: 'Electric', group: 'Bills', slot: 1 },
    { id: 'Gas', group: 'Bills', slot: 2 },
    { id: 'Water', group: 'Bills', slot: 3 },
    { id: 'Internet', group: 'Bills', slot: 4 },
    { id: 'Rent', group: 'Bills', slot: 5 },
    { id: 'Groceries', group: 'Spending', slot: 6 },
    { id: 'Household & Hardware', group: 'Spending', slot: 7 },
    { id: 'Yard', group: 'Spending', slot: 8 },
    { id: 'Misc', group: 'Spending', slot: 0 },
  ];
  window.SPLIT_CATEGORIES = CATS;

  const $ = (s) => document.querySelector(s);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const money = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const axisMoney = (c) => {
    const d = c / 100;
    return d >= 1000 ? '$' + (d / 1000).toFixed(d % 1000 === 0 ? 0 : 1) + 'k' : '$' + Math.round(d);
  };
  const color = (cat) => `var(--s${cat.slot})`;
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  }
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k != null && k !== false) e.append(k);
    return e;
  }

  const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  function addMonths(key, n) {
    let [y, m] = key.split('-').map(Number);
    m += n;
    while (m > 12) { m -= 12; y++; }
    while (m < 1) { m += 12; y--; }
    return `${y}-${String(m).padStart(2, '0')}`;
  }
  function monthLabel(key, withYear) {
    const [y, m] = key.split('-').map(Number);
    return MONTHS[m - 1] + (withYear ? ` '${String(y).slice(2)}` : '');
  }
  const longMonth = (key) => {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  };

  // ---------- View state (remembered per browser) ----------
  const ui = { filter: 'All', range: '12', type: 'bar' };
  try { Object.assign(ui, JSON.parse(localStorage.getItem('split.trends') || '{}')); } catch (e) { /* ignore */ }
  const save = () => { try { localStorage.setItem('split.trends', JSON.stringify(ui)); } catch (e) { /* ignore */ } };

  let expenses = [];
  const visible = () => !$('#tab-trends').hidden;

  function catsInView() {
    if (ui.filter === 'All') return CATS;
    if (ui.filter === 'Bills' || ui.filter === 'Spending') return CATS.filter((c) => c.group === ui.filter);
    return CATS.filter((c) => c.id === ui.filter);
  }
  const filterLabel = () => (ui.filter === 'All' ? 'All expenses' : ui.filter);

  function compute() {
    const inView = catsInView();
    const ids = new Set(inView.map((c) => c.id));
    const rows = expenses.filter((e) => ids.has(e.category || 'Misc'));
    const end = monthKey(new Date());
    const firstAny = expenses.length ? expenses.map((e) => e.spent_on.slice(0, 7)).sort()[0] : end;
    let start = ui.range === 'all' ? firstAny : addMonths(end, -(Number(ui.range) - 1));
    if (start < firstAny) start = firstAny; // don't pad with empty months before the first expense
    const months = [];
    for (let k = start; k <= end; k = addMonths(k, 1)) months.push(k);

    const sums = Object.fromEntries(months.map((m) => [m, {}]));
    for (const e of rows) {
      const m = e.spent_on.slice(0, 7);
      if (!sums[m]) continue;
      const c = e.category || 'Misc';
      sums[m][c] = (sums[m][c] || 0) + e.amount_cents;
    }
    const series = inView.filter((c) => months.some((m) => sums[m][c.id] > 0));
    const totals = months.map((m) => series.reduce((t, c) => t + (sums[m][c.id] || 0), 0));
    return { months, sums, series, totals };
  }

  // ---------- Controls ----------
  function renderControls() {
    const chips = $('#cat-chips');
    const opts = [
      { id: 'All' }, { id: 'Bills' }, { id: 'Spending' },
      ...CATS.map((c) => ({ id: c.id, cat: c })),
    ];
    chips.replaceChildren(...opts.map((o) => el('button', {
      type: 'button',
      class: 'chip' + (ui.filter === o.id ? ' active' : '') + (o.cat ? '' : ' group'),
      'aria-pressed': String(ui.filter === o.id),
      onclick: () => { ui.filter = o.id; save(); render(); },
    }, o.cat ? el('span', { class: 'dot', style: `background:${color(o.cat)}` }) : null, o.id)));

    $('#range').value = ui.range;
    document.querySelectorAll('#chart-type button').forEach((b) => {
      b.classList.toggle('active', b.dataset.type === ui.type);
      b.setAttribute('aria-pressed', String(b.dataset.type === ui.type));
    });
  }
  $('#range').addEventListener('change', (e) => { ui.range = e.target.value; save(); render(); });
  document.querySelectorAll('#chart-type button').forEach((b) => b.addEventListener('click', () => {
    ui.type = b.dataset.type; save(); render();
  }));

  // ---------- Stat tiles ----------
  function renderStats(d) {
    const total = d.totals.reduce((a, b) => a + b, 0);
    const avg = d.months.length ? Math.round(total / d.months.length) : 0;
    const thisMonth = d.totals[d.totals.length - 1] || 0;
    const tile = (label, value, sub) => el('div', { class: 'stat' },
      el('div', { class: 'stat-label' }, label), el('div', { class: 'stat-value' }, value),
      sub ? el('div', { class: 'stat-sub' }, sub) : null);
    $('#stats').replaceChildren(
      tile('Total', money(total), `${d.months.length} month${d.months.length === 1 ? '' : 's'}`),
      tile('Monthly average', money(avg)),
      tile('This month', money(thisMonth), monthLabel(d.months[d.months.length - 1], true)),
    );
  }

  // ---------- Chart ----------
  function niceTicks(max) {
    if (max <= 0) return { top: 10000, step: 2500 };
    const raw = max / 4;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / mag;
    const step = Math.max(100, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag);
    return { top: Math.ceil(max / step) * step, step };
  }

  function roundedTop(x, y, w, h, r) {
    r = Math.min(r, h, w / 2);
    return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
  }

  function renderChart(d) {
    const box = $('#chart');
    box.replaceChildren();
    const isLine = ui.type === 'line';
    $('#chart-title').textContent = isLine ? `${filterLabel()}: monthly total` : `${filterLabel()} by month`;

    // Legend: only for 2+ series (bars). Line = one total series, named by the title.
    const legend = $('#legend');
    legend.replaceChildren();
    if (!isLine && d.series.length >= 2) {
      legend.append(...d.series.map((c) => el('span', { class: 'leg' },
        el('span', { class: 'swatch', style: `background:${color(c)}` }), c.id)));
    }

    if (!d.series.length) {
      box.append(el('div', { class: 'chart-empty' }, `No ${ui.filter === 'All' ? '' : ui.filter + ' '}expenses in this period.`));
      renderTable(d);
      return;
    }

    const W = Math.max(280, box.clientWidth || 320);
    const H = 240;
    const pad = { l: 46, r: 14, t: 22, b: 28 };
    const iw = W - pad.l - pad.r;
    const ih = H - pad.t - pad.b;
    const { top, step } = niceTicks(Math.max(...d.totals));
    const y = (v) => pad.t + ih - (v / top) * ih;
    const band = iw / d.months.length;
    const cx = (i) => pad.l + band * (i + 0.5);

    const s = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img',
      'aria-label': `${$('#chart-title').textContent}. Details in the table below.` });

    // Grid + y labels
    for (let v = 0; v <= top + 1; v += step) {
      s.append(svg('line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: v === 0 ? 'axis' : 'grid' }));
      s.append(svg('text', { x: pad.l - 8, y: y(v), class: 'tick', 'text-anchor': 'end', 'dominant-baseline': 'central' }, axisMoney(v)));
    }
    // X labels (thinned so they never collide)
    const every = Math.max(1, Math.ceil(d.months.length / Math.floor(iw / 46)));
    d.months.forEach((m, i) => {
      if (i % every !== 0 && i !== d.months.length - 1) return;
      const withYear = i === 0 || m.endsWith('-01');
      s.append(svg('text', { x: cx(i), y: H - 8, class: 'tick', 'text-anchor': 'middle' }, monthLabel(m, withYear)));
    });

    const marks = svg('g', { class: 'marks' });
    s.append(marks);
    const groups = [];

    if (!isLine) {
      const bw = Math.min(40, band * 0.62);
      d.months.forEach((m, i) => {
        const g = svg('g', { class: 'bar' });
        let base = y(0);
        const segs = d.series.map((c) => ({ c, v: d.sums[m][c.id] || 0 })).filter((x) => x.v > 0);
        segs.forEach((seg, j) => {
          const h = (seg.v / top) * ih;
          const yTop = base - h;
          const gap = j === 0 ? 0 : 2; // 2px surface gap between stacked segments
          const hh = Math.max(0.5, h - gap);
          const x = cx(i) - bw / 2;
          if (j === segs.length - 1) g.append(svg('path', { d: roundedTop(x, yTop, bw, hh, 4), fill: color(seg.c) }));
          else g.append(svg('rect', { x, y: yTop, width: bw, height: hh, fill: color(seg.c) }));
          base = yTop;
        });
        marks.append(g);
        groups.push(g);
      });
    } else {
      const lineColor = d.series.length === 1 ? color(d.series[0]) : 'var(--s-total)';
      const pts = d.totals.map((t, i) => [cx(i), y(t)]);
      marks.append(svg('path', { d: 'M' + pts.map((p) => p.join(',')).join(' L'), class: 'line', stroke: lineColor }));
      pts.forEach(([px, py]) => {
        const dot = svg('circle', { cx: px, cy: py, r: 4, fill: lineColor, class: 'dot' });
        marks.append(dot);
        groups.push(dot);
      });
    }

    // Direct label: only the latest non-zero month's total.
    let last = -1;
    d.totals.forEach((t, i) => { if (t > 0) last = i; });
    if (last >= 0) {
      s.append(svg('text', { x: cx(last), y: y(d.totals[last]) - 8, class: 'direct', 'text-anchor': 'middle' }, money(d.totals[last])));
    }

    // Hover layer: hit target = whole month column.
    const cross = svg('line', { x1: 0, x2: 0, y1: pad.t, y2: pad.t + ih, class: 'crosshair', visibility: 'hidden' });
    s.append(cross);
    const tip = el('div', { class: 'tip', hidden: '' });
    const show = (i) => {
      groups.forEach((g, j) => g.classList.toggle('dim', j !== i));
      if (isLine) { cross.setAttribute('x1', cx(i)); cross.setAttribute('x2', cx(i)); cross.setAttribute('visibility', 'visible'); }
      tip.replaceChildren(el('div', { class: 'tip-title' }, longMonth(d.months[i])));
      for (const c of d.series) {
        const v = d.sums[d.months[i]][c.id] || 0;
        if (!v) continue;
        tip.append(el('div', { class: 'tip-row' },
          el('span', { class: 'swatch', style: `background:${color(c)}` }), el('span', {}, c.id), el('b', {}, money(v))));
      }
      if (d.series.length > 1 || !d.totals[i]) tip.append(el('div', { class: 'tip-row total' }, el('span', {}), el('span', {}, 'Total'), el('b', {}, money(d.totals[i]))));
      tip.hidden = false;
      const tw = tip.offsetWidth;
      let left = cx(i) + 12;
      if (left + tw > W) left = cx(i) - tw - 12;
      tip.style.left = Math.max(0, left) + 'px';
      let topPx = pad.t;
      if (isLine) { // keep the tooltip off the line: below high points, above low ones
        const py = y(d.totals[i]);
        topPx = py < pad.t + ih / 2 ? py + 14 : py - tip.offsetHeight - 14;
        topPx = Math.max(0, Math.min(H - tip.offsetHeight, topPx));
      }
      tip.style.top = topPx + 'px';
    };
    const hide = () => { groups.forEach((g) => g.classList.remove('dim')); cross.setAttribute('visibility', 'hidden'); tip.hidden = true; };
    d.months.forEach((m, i) => {
      const hit = svg('rect', { x: pad.l + band * i, y: pad.t, width: band, height: ih, class: 'hit' });
      hit.addEventListener('pointerenter', () => show(i));
      hit.addEventListener('pointerdown', () => show(i));
      s.append(hit);
    });
    s.addEventListener('pointerleave', hide);

    box.append(s, tip);
    renderTable(d);
  }

  function renderTable(d) {
    const cols = d.series;
    const showTotal = cols.length !== 1;
    const table = el('table', { class: 'data-table' },
      el('thead', {}, el('tr', {}, el('th', {}, 'Month'), ...cols.map((c) => el('th', {}, c.id)), showTotal ? el('th', {}, 'Total') : null)),
      el('tbody', {}, ...d.months.map((m, i) => el('tr', {},
        el('td', {}, monthLabel(m, true)),
        ...cols.map((c) => el('td', {}, d.sums[m][c.id] ? money(d.sums[m][c.id]) : '–')),
        showTotal ? el('td', {}, el('b', {}, money(d.totals[i]))) : null,
      )).reverse()),
    );
    $('#chart-table').replaceChildren(table);
  }

  function render() {
    if (!visible()) return;
    renderControls();
    const d = compute();
    renderStats(d);
    renderChart(d);
  }

  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 150); });

  window.SplitTrends = {
    setData(rows) { expenses = rows || []; render(); },
    render,
  };
})();
