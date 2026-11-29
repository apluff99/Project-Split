(() => {
  'use strict';

  // ---------- Small helpers ----------
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const VIEWS = ['loading', 'config', 'auth', 'setup', 'dash'];
  const show = (v) => VIEWS.forEach((n) => { $('#view-' + n).hidden = n !== v; });

  const money = (c) => '$' + (Math.abs(c) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const toCents = (v) => (v === '' || v == null ? NaN : Math.round(Number(v) * 100));
  const today = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };
  const fmtDate = (d) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  const setMsg = (sel, text, ok) => { const m = $(sel); m.textContent = text || ''; m.classList.toggle('ok', !!ok); };
  const busy = (form, on) => form.querySelectorAll('button').forEach((b) => { b.disabled = on; });

  // el('li', {class: 'x'}, child, 'text') — text is always set via textContent, never HTML.
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const k of kids) if (k != null && k !== false) e.append(k);
    return e;
  }

  // ---------- Config ----------
  const cfg = window.SPLIT_CONFIG || {};
  if (!cfg.url || !cfg.anonKey || cfg.url.includes('YOUR_') || cfg.anonKey.includes('YOUR_')) {
    show('config');
    return;
  }
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey);

  const state = { user: null, split: null, members: [], expenses: [], payments: [], channel: null };
  const me = () => state.user && state.user.id;
  const member = (id) => state.members.find((m) => m.user_id === id);
  const otherOf = (id) => state.members.find((m) => m.user_id !== id);
  const nameOf = (id) => (id === me() ? 'You' : (member(id) || {}).display_name || 'Someone');

  // ---------- Categories + tabs ----------
  const CATS = window.SPLIT_CATEGORIES || [{ id: 'Misc', group: 'Spending' }];
  const catSel = $('#exp-category');
  for (const group of ['Bills', 'Spending']) {
    const og = el('optgroup', { label: group });
    CATS.filter((c) => c.group === group).forEach((c) => og.append(el('option', { value: c.id }, c.id)));
    catSel.append(og);
  }

  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    $$('[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
    $('#tab-overview').hidden = b.dataset.tab !== 'overview';
    $('#tab-trends').hidden = b.dataset.tab !== 'trends';
    if (b.dataset.tab === 'trends' && window.SplitTrends) window.SplitTrends.render();
  }));

  // ---------- Auth ----------
  let authMode = 'login';
  $$('[data-auth]').forEach((b) => b.addEventListener('click', () => {
    authMode = b.dataset.auth;
    $$('[data-auth]').forEach((x) => x.classList.toggle('active', x === b));
    $('#auth-submit').textContent = authMode === 'login' ? 'Log in' : 'Create account';
    $('#auth-form').elements.password.autocomplete = authMode === 'login' ? 'current-password' : 'new-password';
    setMsg('#auth-msg', '');
  }));

  $('#auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const email = f.email.value.trim();
    const password = f.password.value;
    busy(e.target, true);
    setMsg('#auth-msg', '');
    try {
      if (authMode === 'login') {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({
          email, password, options: { emailRedirectTo: location.origin + location.pathname },
        });
        if (error) throw error;
        if (!data.session) setMsg('#auth-msg', 'Check your email to confirm your account, then log in.', true);
      }
    } catch (err) {
      setMsg('#auth-msg', err.message || String(err));
    } finally {
      busy(e.target, false);
    }
  });

  $('#logout').addEventListener('click', () => sb.auth.signOut());

  sb.auth.onAuthStateChange((event, session) => {
    const user = (session && session.user) || null;
    if (event === 'TOKEN_REFRESHED' || (event === 'USER_UPDATED' && user && state.user && user.id === state.user.id)) {
      state.user = user;
      return;
    }
    if (user && state.user && user.id === state.user.id && event === 'SIGNED_IN') return; // tab refocus
    state.user = user;
    setTimeout(route, 0); // don't call Supabase inside the auth callback
  });

  // ---------- Routing ----------
  async function route() {
    teardown();
    if (!state.user) {
      $('#whoami').hidden = true;
      show('auth');
      return;
    }
    $('#whoami').hidden = false;
    $('#me-email').textContent = state.user.email;
    $('#loading-text').textContent = 'Loading…';
    show('loading');

    const { data, error } = await sb
      .from('split_members')
      .select('joined_at, splits(id, name, invite_code)')
      .eq('user_id', state.user.id)
      .order('joined_at', { ascending: false })
      .limit(1);
    if (error) {
      $('#loading-text').textContent = 'Could not load your split: ' + error.message;
      return;
    }
    if (!data.length || !data[0].splits) {
      show('setup');
      return;
    }
    state.split = data[0].splits;
    if (await loadAll()) {
      subscribe();
      show('dash');
    }
  }

  function teardown() {
    if (state.channel) sb.removeChannel(state.channel);
    Object.assign(state, { split: null, members: [], expenses: [], payments: [], channel: null });
    hideForms();
  }

  // ---------- Setup: create / join ----------
  async function setupSubmit(e, fn, args) {
    e.preventDefault();
    busy(e.target, true);
    setMsg('#setup-msg', '');
    const { error } = await sb.rpc(fn, args(e.target.elements));
    busy(e.target, false);
    if (error) return setMsg('#setup-msg', error.message);
    e.target.reset();
    route();
  }
  $('#create-form').addEventListener('submit', (e) => setupSubmit(e, 'create_split',
    (f) => ({ p_name: f.name.value.trim(), p_display_name: f.display.value.trim() })));
  $('#join-form').addEventListener('submit', (e) => setupSubmit(e, 'join_split',
    (f) => ({ p_code: f.code.value.trim().toUpperCase(), p_display_name: f.display.value.trim() })));

  // ---------- Data ----------
  async function loadAll() {
    const id = state.split.id;
    const [m, x, p] = await Promise.all([
      sb.from('split_members').select('user_id, display_name, joined_at').eq('split_id', id).order('joined_at'),
      sb.from('expenses').select('*').eq('split_id', id),
      sb.from('payments').select('*').eq('split_id', id),
    ]);
    const err = m.error || x.error || p.error;
    if (err) {
      $('#loading-text').textContent = 'Could not load data: ' + err.message;
      show('loading');
      return false;
    }
    state.members = m.data;
    state.expenses = x.data;
    state.payments = p.data;
    render();
    return true;
  }

  let refreshTimer;
  const refreshSoon = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(() => state.split && loadAll(), 300); };

  function subscribe() {
    const filter = 'split_id=eq.' + state.split.id;
    state.channel = sb.channel('split-' + state.split.id);
    for (const table of ['expenses', 'payments', 'split_members']) {
      state.channel.on('postgres_changes', { event: '*', schema: 'public', table, filter }, refreshSoon);
    }
    state.channel.subscribe();
  }
  // Realtime can miss deletes; refresh whenever the tab comes back.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.split) refreshSoon(); });

  // ---------- Ledger: balance + paid status ----------
  // Walk every entry oldest-first. Each expense creates a debt (non-payer owes payer).
  // A new debt first cancels any debt running the other way; payments pay off the
  // payer's oldest debts first. An expense is "Paid" once its debt reaches zero.
  function ledger() {
    const events = [
      ...state.expenses.map((x) => ({ kind: 'expense', x, date: x.spent_on, ts: x.created_at })),
      ...state.payments.map((x) => ({ kind: 'payment', x, date: x.paid_on, ts: x.created_at })),
    ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0));

    const open = []; // { debtor, remaining, ref }
    const remaining = new Map(); // expense id -> cents still unpaid

    const payDown = (debtor, amount) => {
      for (const d of open) {
        if (amount <= 0) break;
        if (d.debtor !== debtor || d.remaining === 0) continue;
        const take = Math.min(d.remaining, amount);
        d.remaining -= take;
        amount -= take;
        if (d.ref) remaining.set(d.ref, d.remaining);
      }
      return amount;
    };

    // Gross totals since the balance was last at $0, for the "how we got here" breakdown.
    const fresh = () => ({ owes: {}, paid: {} });
    let period = fresh();
    const add = (bucket, id, c) => { bucket[id] = (bucket[id] || 0) + c; };

    for (const ev of events) {
      if (ev.kind === 'expense') {
        const e = ev.x;
        const debtor = otherOf(e.paid_by);
        if (!debtor) { remaining.set(e.id, e.owed_cents); continue; }
        const left = payDown(e.paid_by, e.owed_cents); // nets against payer's existing debt first
        open.push({ debtor: debtor.user_id, remaining: left, ref: e.id });
        remaining.set(e.id, left);
        add(period.owes, debtor.user_id, e.owed_cents);
      } else {
        const p = ev.x;
        const left = payDown(p.from_user, p.amount_cents);
        if (left > 0) open.push({ debtor: p.to_user, remaining: left, ref: null }); // overpayment
        add(period.paid, p.from_user, p.amount_cents);
      }
      if (open.every((d) => d.remaining === 0)) period = fresh();
    }

    let debtor = null;
    let amount = 0;
    for (const d of open) {
      if (d.remaining > 0) { debtor = d.debtor; amount += d.remaining; }
    }
    return { remaining, debtor, amount, events, period };
  }

  // ---------- Rendering ----------
  function render() {
    const [A, B] = state.members;
    const full = state.members.length === 2;
    const L = ledger();

    $('#split-name').textContent = state.split.name;
    $('#invite-code').textContent = state.split.invite_code;
    $('#invite-code-2').textContent = state.split.invite_code;
    $('#waiting').hidden = full;
    $('#actions').hidden = !full;
    if (!full) hideForms();

    renderBalance(L, full);
    if (window.SplitTrends) window.SplitTrends.setData(state.expenses);

    // Form labels
    if (full) {
      $$('.name-a').forEach((s) => { s.textContent = A.display_name; });
      $$('.name-b').forEach((s) => { s.textContent = B.display_name; });
      fillPeopleSelect($('#exp-paid-by'), $('#exp-paid-by').value || me());
      fillPeopleSelect($('#pay-from'), $('#pay-from').value || me());
      updatePayTo();
    }

    // History (newest first)
    const list = $('#history');
    list.replaceChildren();
    if (!L.events.length) {
      list.append(el('li', { class: 'empty muted' }, 'Nothing yet. Add your first expense.'));
      return;
    }
    for (const ev of [...L.events].reverse()) {
      list.append(ev.kind === 'expense' ? expenseRow(ev.x, L.remaining.get(ev.x.id)) : paymentRow(ev.x));
    }
  }

  // ---------- Balance card + graphic ----------
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  }
  const initials = (name) => (name || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '?';
  const shortName = (name) => { const n = (name || '').trim(); return n.length > 12 ? n.slice(0, 11) + '…' : n; };

  // Two people with an arrow from whoever owes to whoever is owed.
  // mode: 'owe' (left owes right), 'settled', or 'waiting' (no roommate yet)
  function flowGraphic(left, right, mode, amountText) {
    const s = svg('svg', { viewBox: '0 0 320 118', class: 'flow ' + mode, 'aria-hidden': 'true' });
    const person = (cx, m, cls) => {
      const g = svg('g', { class: 'person ' + cls });
      g.append(svg('circle', { cx, cy: 46, r: 30 }));
      g.append(svg('text', { x: cx, y: 46, class: 'initials', 'dominant-baseline': 'central', 'text-anchor': 'middle' }, m ? initials(m.display_name) : '?'));
      g.append(svg('text', { x: cx, y: 102, class: 'pname', 'text-anchor': 'middle' }, m ? shortName(m.display_name) : 'Roommate'));
      return g;
    };
    s.append(svg('line', { x1: 86, y1: 46, x2: 228, y2: 46, class: 'track' }));
    if (mode === 'owe') {
      s.append(svg('line', { x1: 86, y1: 46, x2: 222, y2: 46, class: 'flowline' }));
      s.append(svg('path', { d: 'M220 38 L232 46 L220 54', class: 'arrowhead' }));
      const w = Math.max(64, amountText.length * 9 + 22);
      s.append(svg('rect', { x: 160 - w / 2, y: 33, width: w, height: 26, rx: 13, class: 'pill' }));
      s.append(svg('text', { x: 160, y: 46, class: 'pill-text', 'dominant-baseline': 'central', 'text-anchor': 'middle' }, amountText));
    } else if (mode === 'settled') {
      s.append(svg('circle', { cx: 160, cy: 46, r: 15, class: 'check-bg' }));
      s.append(svg('path', { d: 'M153 46 L158 51 L168 41', class: 'check' }));
    }
    s.append(person(48, left, mode === 'owe' ? 'debtor' : 'me'));
    s.append(person(272, right, mode === 'waiting' ? 'ghost' : 'creditor'));
    return s;
  }

  function renderBalance(L, full) {
    const bal = $('#balance');
    bal.replaceChildren();
    bal.classList.toggle('settled', full && L.amount === 0);

    if (!full) {
      bal.append(flowGraphic(member(me()), null, 'waiting'));
      bal.append(el('div', { class: 'label' }, 'Waiting for your roommate to join'));
      return;
    }
    if (L.amount === 0) {
      const mine = member(me());
      bal.append(flowGraphic(mine, otherOf(me()), 'settled'));
      bal.append(el('div', { class: 'big' }, 'All settled up'));
      bal.append(el('div', { class: 'label' }, 'Nobody owes anything right now.'));
      return;
    }

    const D = member(L.debtor);
    const C = otherOf(L.debtor);
    bal.append(flowGraphic(D, C, 'owe', money(L.amount)));
    const line = D.user_id === me() ? `You owe ${C.display_name}`
      : C.user_id === me() ? `${D.display_name} owes you`
      : `${D.display_name} owes ${C.display_name}`;
    bal.append(el('div', { class: 'label' }, line), el('div', { class: 'big' }, money(L.amount)));

    // How the net was reached (since the last time it was $0)
    const { owes, paid } = L.period;
    const rows = [
      [`${D.display_name}'s share of ${C.display_name}'s bills`, owes[D.user_id] || 0, 1],
      [`${C.display_name}'s share of ${D.display_name}'s bills`, owes[C.user_id] || 0, -1],
      [`Already paid by ${D.display_name}`, paid[D.user_id] || 0, -1],
      [`Paid by ${C.display_name}`, paid[C.user_id] || 0, 1],
    ].filter((r) => r[1] > 0);
    if (rows.length > 1) {
      const tbl = el('dl', { class: 'netting' });
      for (const [label, c, sign] of rows) {
        tbl.append(el('div', { class: 'nrow' }, el('dt', {}, label), el('dd', {}, (sign < 0 ? '− ' : '') + money(c))));
      }
      tbl.append(el('div', { class: 'nrow total' }, el('dt', {}, `Net: ${D.display_name} owes ${C.display_name}`), el('dd', {}, money(L.amount))));
      bal.append(el('details', { class: 'net-details' }, el('summary', {}, 'How this nets out'), tbl));
    }
  }

  function expenseRow(x, left) {
    const payer = x.paid_by;
    const other = otherOf(payer);
    const payerShare = x.amount_cents - x.owed_cents;
    let badge;
    if (x.owed_cents === 0 || left === 0) badge = el('span', { class: 'badge paid' }, 'Paid');
    else if (left < x.owed_cents) badge = el('span', { class: 'badge partial' }, `Partly paid · ${money(left)} left`);
    else badge = el('span', { class: 'badge unpaid' }, 'Unpaid');

    const mode = x.mode === 'equal' ? '50/50'
      : x.mode === 'percent' ? `${Math.round((payerShare / x.amount_cents) * 100)}/${Math.round((x.owed_cents / x.amount_cents) * 100)}`
      : 'Exact';
    const shares = other
      ? `${member(payer).display_name} ${money(payerShare)} · ${other.display_name} ${money(x.owed_cents)}`
      : '';

    return el('li', { class: 'item' },
      el('div', { class: 'item-main' },
        el('div', { class: 'item-title' }, x.description),
        el('div', { class: 'item-sub muted' }, `${fmtDate(x.spent_on)} · ${x.category || 'Misc'} · ${nameOf(payer)} paid · ${mode}`),
        el('div', { class: 'item-sub muted' }, shares),
        x.updated_at ? el('div', { class: 'item-sub edited' }, `Edited by ${nameOf(x.updated_by) === 'You' ? 'you' : nameOf(x.updated_by)} · ${new Date(x.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`) : null,
      ),
      el('div', { class: 'item-side' },
        el('div', { class: 'item-amount' }, money(x.amount_cents)),
        badge,
        el('div', { class: 'row-actions' },
          state.members.length === 2 ? el('button', { type: 'button', class: 'link', onclick: () => openExpenseForm(x) }, 'Edit') : null,
          deleteButton('expenses', x)),
      ),
    );
  }

  function paymentRow(p) {
    return el('li', { class: 'item payment' },
      el('div', { class: 'item-main' },
        el('div', { class: 'item-title' }, `${nameOf(p.from_user)} paid ${nameOf(p.to_user) === 'You' ? 'you' : nameOf(p.to_user)}`),
        el('div', { class: 'item-sub muted' }, `${fmtDate(p.paid_on)} · ${p.method}${p.note ? ' · ' + p.note : ''}`),
      ),
      el('div', { class: 'item-side' },
        el('div', { class: 'item-amount' }, money(p.amount_cents)),
        el('span', { class: 'badge payment' }, 'Payment'),
        deleteButton('payments', p),
      ),
    );
  }

  function deleteButton(table, row) {
    if (row.created_by !== me()) return null;
    return el('button', {
      type: 'button',
      class: 'link danger',
      onclick: async () => {
        if (!confirm('Delete this entry? This cannot be undone.')) return;
        const { error } = await sb.from(table).delete().eq('id', row.id);
        if (error) alert(error.message);
        loadAll();
      },
    }, 'Delete');
  }

  function fillPeopleSelect(sel, selected) {
    sel.replaceChildren(...state.members.map((m) => {
      const o = el('option', { value: m.user_id }, m.user_id === me() ? `${m.display_name} (you)` : m.display_name);
      if (m.user_id === selected) o.selected = true;
      return o;
    }));
  }

  // ---------- Forms ----------
  function hideForms() {
    $('#expense-form').hidden = true;
    $('#payment-form').hidden = true;
  }
  $$('form .cancel').forEach((b) => b.addEventListener('click', hideForms));

  // Expense form
  const xf = $('#expense-form');
  let editingId = null;
  $('#btn-add').addEventListener('click', () => openExpenseForm(null));

  // x = expense row to edit, or null for a new one
  function openExpenseForm(x) {
    hideForms();
    xf.reset();
    setMsg('#exp-msg', '');
    editingId = x ? x.id : null;
    $('#exp-title').textContent = x ? 'Edit expense' : 'Add expense';
    $('#exp-submit').textContent = x ? 'Save changes' : 'Save expense';
    const f = xf.elements;
    if (!x) {
      f.date.value = today();
      f.category.value = 'Misc';
      categoryTouched = false;
      fillPeopleSelect($('#exp-paid-by'), me());
    } else {
      const [A] = state.members;
      f.description.value = x.description;
      f.amount.value = (x.amount_cents / 100).toFixed(2);
      f.date.value = x.spent_on;
      f.category.value = x.category || 'Misc';
      categoryTouched = true;
      fillPeopleSelect($('#exp-paid-by'), x.paid_by);
      f.mode.value = x.mode;
      const shareA = x.paid_by === A.user_id ? x.amount_cents - x.owed_cents : x.owed_cents;
      if (x.mode === 'percent') {
        const pct = Math.round((shareA / x.amount_cents) * 100);
        f.pctA.value = pct;
        f.pctB.value = 100 - pct;
      } else if (x.mode === 'exact') {
        f.exactA.value = (shareA / 100).toFixed(2);
        f.exactB.value = ((x.amount_cents - shareA) / 100).toFixed(2);
      }
    }
    updateExpenseForm();
    xf.hidden = false;
    if (x) xf.scrollIntoView({ behavior: 'smooth', block: 'start' });
    f.description.focus({ preventScroll: !!x });
  }

  function computeExpense() {
    const f = xf.elements;
    const amount = toCents(f.amount.value);
    if (!(amount > 0)) return { error: 'Enter an amount.' };
    const [A] = state.members;
    const mode = f.mode.value;
    let shareA;
    if (mode === 'equal') {
      shareA = Math.round(amount / 2);
    } else if (mode === 'percent') {
      const pct = Number(f.pctA.value);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) return { error: 'Percent must be between 0 and 100.' };
      shareA = Math.round((amount * pct) / 100);
    } else {
      const a = toCents(f.exactA.value);
      const b = toCents(f.exactB.value);
      if (!(a >= 0) || !(b >= 0)) return { error: 'Enter both amounts.' };
      if (a + b !== amount) return { error: `Those add up to ${money(a + b)}, but the total is ${money(amount)}.` };
      shareA = a;
    }
    const shareB = amount - shareA;
    const payer = f.paid_by.value;
    const owed = payer === A.user_id ? shareB : shareA;
    return { amount, owed, mode, payer };
  }

  function updateExpenseForm() {
    const f = xf.elements;
    $('#pct-fields').hidden = f.mode.value !== 'percent';
    $('#exact-fields').hidden = f.mode.value !== 'exact';
    const c = computeExpense();
    const prev = $('#exp-preview');
    if (c.error) { prev.textContent = ''; return; }
    const debtor = otherOf(c.payer);
    prev.textContent = c.owed === 0
      ? 'Nobody owes anything for this one.'
      : `${nameOf(debtor.user_id)} ${debtor.user_id === me() ? 'owe' : 'owes'} ${nameOf(c.payer) === 'You' ? 'you' : nameOf(c.payer)} ${money(c.owed)} for this.`;
  }

  // Reusing a description ("Spectrum") picks the category it had last time.
  let categoryTouched = false;
  xf.elements.category.addEventListener('change', () => { categoryTouched = true; });
  xf.elements.description.addEventListener('input', (e) => {
    if (categoryTouched) return;
    const name = e.target.value.trim().toLowerCase();
    const prev = [...state.expenses]
      .sort((a, b) => (a.spent_on < b.spent_on ? 1 : -1))
      .find((x) => x.description.trim().toLowerCase() === name);
    if (prev && prev.category) xf.elements.category.value = prev.category;
  });

  xf.addEventListener('input', (e) => {
    const f = xf.elements;
    if (e.target === f.pctA) {
      const v = Number(f.pctA.value);
      if (Number.isFinite(v)) f.pctB.value = Math.max(0, Math.min(100, 100 - v));
    }
    if (e.target === f.exactA || (e.target === f.amount && f.mode.value === 'exact')) {
      const total = toCents(f.amount.value);
      const a = toCents(f.exactA.value);
      if (total > 0 && a >= 0 && a <= total) f.exactB.value = ((total - a) / 100).toFixed(2);
    }
    setMsg('#exp-msg', '');
    updateExpenseForm();
  });

  xf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = xf.elements;
    const description = f.description.value.trim();
    if (!description) return setMsg('#exp-msg', 'Add a description.');
    if (!f.date.value) return setMsg('#exp-msg', 'Pick a date.');
    const c = computeExpense();
    if (c.error) return setMsg('#exp-msg', c.error);
    const row = {
      description,
      amount_cents: c.amount,
      owed_cents: c.owed,
      mode: c.mode,
      category: f.category.value,
      paid_by: c.payer,
      spent_on: f.date.value,
    };
    busy(xf, true);
    let error;
    if (editingId) {
      const res = await sb.from('expenses').update(row).eq('id', editingId).select('id');
      error = res.error || (!res.data || !res.data.length ? { message: "Couldn't save. This expense may have been deleted." } : null);
    } else {
      ({ error } = await sb.from('expenses').insert({ split_id: state.split.id, ...row }));
    }
    busy(xf, false);
    if (error) return setMsg('#exp-msg', error.message);
    editingId = null;
    hideForms();
    loadAll();
  });

  // Payment form
  const pf = $('#payment-form');
  function updatePayTo() {
    const from = pf.elements.from.value;
    const to = from && otherOf(from);
    $('#pay-to').value = to ? to.display_name : '';
  }
  pf.elements.from.addEventListener('change', updatePayTo);

  $('#btn-settle').addEventListener('click', () => {
    hideForms();
    pf.reset();
    const L = ledger();
    fillPeopleSelect($('#pay-from'), L.debtor || me());
    updatePayTo();
    if (L.amount > 0) pf.elements.amount.value = (L.amount / 100).toFixed(2);
    pf.elements.date.value = today();
    setMsg('#pay-msg', '');
    pf.hidden = false;
    pf.elements.amount.focus();
  });

  pf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = pf.elements;
    const from = f.from.value;
    const to = otherOf(from);
    const amount = toCents(f.amount.value);
    const note = f.note.value.trim();
    if (!(amount > 0)) return setMsg('#pay-msg', 'Enter an amount.');
    if (!f.date.value) return setMsg('#pay-msg', 'Pick a date.');
    if (!f.method.value) return setMsg('#pay-msg', 'Choose how it was paid.');
    if (f.method.value === 'Other' && !note) return setMsg('#pay-msg', 'Add a note saying how it was paid.');

    const L = ledger();
    const owes = L.debtor === from ? L.amount : 0;
    if (amount > owes && !confirm(
      owes === 0
        ? `${nameOf(from)} doesn't owe anything right now. Record this ${money(amount)} payment anyway?`
        : `That's more than the ${money(owes)} owed. Record ${money(amount)} anyway?`,
    )) return;

    busy(pf, true);
    const { error } = await sb.from('payments').insert({
      split_id: state.split.id,
      from_user: from,
      to_user: to.user_id,
      amount_cents: amount,
      method: f.method.value,
      note: note || null,
      paid_on: f.date.value,
    });
    busy(pf, false);
    if (error) return setMsg('#pay-msg', error.message);
    hideForms();
    loadAll();
  });
})();
