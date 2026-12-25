const $ = s => document.querySelector(s), root = window.ROOT || './';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n, d = 0) => n.toLocaleString('en-US', { maximumFractionDigits: d });

// ---------- Menu ----------
$('#menu').onclick = () => $('#menu').setAttribute('aria-expanded', $('#nav').classList.toggle('open'));

// ---------- Search ----------
const q = $('#q'), hits = $('#hits');
let pages, at = -1;
const load = () => pages ??= fetch(root + 'search.json').then(r => r.json());
q.onfocus = load;
q.oninput = async () => {
  const text = q.value.trim().toLowerCase(); at = -1;
  if (!text) { hits.hidden = true; return; }
  const all = await load(), words = text.split(/\s+/);
  if (q.value.trim().toLowerCase() !== text) return;
  const score = ([n, k, , , sub]) => { const l = n.toLowerCase(), whole = `${l} ${k} ${sub}`.toLowerCase(); return !words.every(w => whole.includes(w)) ? 0 : l === text ? 4 : l.startsWith(text) ? 3 : l.includes(text) ? 2 : 1; };
  const found = all.map((p, i) => [score(p), i, p]).filter(x => x[0]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  hits.innerHTML = found.length ? found.slice(0, 20).map(([, , p]) => `<a role="option" href="${root}${p[2]}"><img src="${root}${p[3]}" alt=""><span>${esc(p[0])}<small>${p[1]} · ${esc(p[4])}</small></span></a>`).join('') + (found.length > 20 ? `<p>${found.length - 20} more. Keep typing.</p>` : '') : '<p>Nothing found.</p>';
  hits.hidden = false;
};
q.onkeydown = e => {
  const l = [...hits.querySelectorAll('a')];
  if (e.key === 'Escape') hits.hidden = true;
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && l.length) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length; l.forEach((a, i) => a.setAttribute('aria-selected', i === at)); l[at].scrollIntoView({ block: 'nearest' }); }
};
$('.find').onsubmit = e => { e.preventDefault(); (hits.querySelectorAll('a')[Math.max(0, at)])?.click(); };
document.addEventListener('click', e => { if (!e.target.closest('.find')) hits.hidden = true; });
document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); } });

// ---------- Lists ----------
if ($('#only')) {
  const only = $('#only'), cap = $('#cap'), chips = [...document.querySelectorAll('.chips button')], groups = [...document.querySelectorAll('#list section')];
  let group = '';
  const show = () => {
    const words = only.value.toLowerCase().split(/\s+/).filter(Boolean), top = +cap?.value || 99; let n = 0;
    for (const g of groups) {
      let here = 0;
      for (const a of g.querySelectorAll('.card')) { const ok = (!group || g.dataset.group === group) && +(a.dataset.l ?? 0) <= top && words.every(w => a.dataset.n.includes(w)); a.hidden = !ok; if (ok) here++; }
      g.hidden = !here; n += here;
    }
    $('#count').textContent = `${num(n)} page${n === 1 ? '' : 's'}`; $('#none').hidden = n > 0;
  };
  only.oninput = show; if (cap) cap.oninput = show;
  for (const c of chips) c.onclick = () => { group = c.dataset.group; chips.forEach(x => x.setAttribute('aria-pressed', x === c)); show(); };
  if (only.value || cap?.value) show();
}

// ---------- Tools ----------
const page = $('.tool')?.id;
if (page) fetch(root + 'tools.json').then(r => r.json()).then(T => {
  const ref = (n, u, i) => `<a class="ref" href="${root}${u}"><img src="${root}${i}" alt="" width="32" height="32"><span>${esc(n)}</span></a>`;
  const item = id => ref(T.items[id].n, T.items[id].u, T.items[id].i);
  const table = (heads, rows) => `<div class="scroll"><table><thead><tr>${heads.map(h => `<th class="${h[0] === '#' ? 'num' : ''}">${h.replace('#', '')}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${heads[i][0] === '#' ? 'num' : ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const time = s => s >= 3600 ? `${num(s / 3600, 1)} h` : s >= 60 ? `${num(s / 60)} min` : `${num(s)} s`;
  const prof = id => T.professions.find(p => p.id === id);
  // The two wood and iron hatchets share a name: tell them apart by address.
  const slug = id => T.items[id].u.split('/')[1], label = id => Object.values(T.items).filter(x => x.n === T.items[id].n).length > 1 ? `${T.items[id].n} (${slug(id)})` : T.items[id].n;
  const fill = (el, ids) => { el.innerHTML = ids.sort((a, b) => T.items[a].n.localeCompare(T.items[b].n)).map(id => `<option value="${esc(label(id))}">`).join(''); };
  const pick = (el, ids) => ids.find(id => label(id).toLowerCase() === el.value.trim().toLowerCase());
  const whole = (el, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(+el.value) || lo));

  if (page === 'materials') {
    const ids = Object.keys(T.recipes), box = $('#m-item'), n = $('#m-n'); fill($('#m-items'), ids);
    const draw = () => {
      const id = pick(box, ids), out = $('#m-out');
      if (!id) { out.innerHTML = box.value ? '<p>Choose a craft from the list.</p>' : ''; return; }
      const want = whole(n, 1, 100000), raw = {}, craft = {};
      const walk = (x, k) => { const r = T.recipes[x]; if (!r) { raw[x] = (raw[x] ?? 0) + k; return; } craft[x] = (craft[x] ?? 0) + k; for (const [m, c] of r.m) walk(m, c * k); };
      walk(id, want);
      // Stations leave by-products and burn fuel on the way.
      let fuel = 0;
      for (const [x, k] of Object.entries(craft)) { const r = T.recipes[x]; if (r.f) fuel += k; if (r.b && raw[r.b[0]] && !(raw[r.b[0]] = Math.max(0, raw[r.b[0]] - k * r.b[1]))) delete raw[r.b[0]]; }
      const left = new Set(Object.values(T.recipes).filter(r => r.b).map(r => r.b[0]));
      const trips = Object.entries(raw).map(([m, k]) => { const s = T.nodes.filter(x => x.item === m).sort((a, b) => a.l - b.l)[0]; return [m, k, s]; }), secs = trips.reduce((a, [, k, s]) => a + (s ? k * s.s : 0), 0);
      out.innerHTML = `<p class="answer">${num(want)} × ${item(id)}</p>${secs ? `<p>About ${time(secs)} of gathering with the tool each one needs.</p>` : ''}<h2>Raw materials</h2>` + table(['Material', '#Amount', 'Where', '#Time'], trips.map(([m, k, s]) => [item(m), num(k), s ? `${ref(s.n, s.u, s.i)} ${prof(s.p).n} Lv ${s.l}` : left.has(m) ? 'Left over at a station' : T.drops[m] ? 'Creature drop' : 'Shop or reward', s ? time(k * s.s) : '']))
        + (fuel ? `<p>The stations also burn ${num(fuel)} ${item('wood')} or ${num(Math.ceil(fuel / 2))} ${item('coal')}.</p>` : '')
        + '<h2>Crafts, first to last</h2>' + table(['Craft', '#Amount', 'Profession', '#XP'], Object.entries(craft).reverse().map(([x, k]) => [item(x), num(k), `${prof(T.recipes[x].p).n} Lv ${T.recipes[x].l}`, num(k * T.recipes[x].x)]));
      history.replaceState(null, '', '#' + slug(id));
    };
    const from = ids.find(id => slug(id) === location.hash.slice(1)); box.value = label(from ?? 'iron_sword'); box.oninput = n.oninput = draw; draw();
  }
  if (page === 'levels') {
    const s = $('#l-prof'), a = $('#l-a'), b = $('#l-b');
    s.innerHTML = T.professions.map(p => `<option value="${p.s}">${p.n}</option>`).join(''); if (T.professions.some(p => p.s === location.hash.slice(1))) s.value = location.hash.slice(1);
    const draw = () => {
      const p = T.professions.find(p => p.s === s.value), lo = whole(a, 1, 99), hi = whole(b, 1, 100); history.replaceState(null, '', '#' + p.s);
      if (hi <= lo) { $('#l-out').innerHTML = '<p>Choose a higher level to reach.</p>'; return; }
      const need = p.x.slice(lo - 1, hi - 1).reduce((x, y) => x + y, 0);
      const ways = [...T.nodes.filter(n => n.p === p.id).map(n => ({ n: ref(n.n, n.u, n.i), l: n.l, x: n.x, s: n.s })), ...Object.entries(T.recipes).filter(([, r]) => r.p === p.id).map(([id, r]) => ({ n: item(id), l: r.l, x: r.x, m: r.m }))].filter(w => w.l <= lo).sort((x, y) => y.x / (y.s ?? 1) - x.x / (x.s ?? 1)), trips = ways.some(w => w.s);
      $('#l-out').innerHTML = `<p class="answer">${num(need)} XP</p>` + (ways.length ? `<p>What level ${lo} can already do, most XP first:</p>` + table(trips ? ['Resource', '#Level', '#XP each', '#Times', '#Time'] : ['Recipe', '#Level', '#XP each', '#Times', 'Materials'], ways.slice(0, 15).map(w => { const k = Math.ceil(need / w.x); return [w.n, w.l, num(w.x, 1), num(k), w.s ? time(k * w.s) : w.m.map(([m, c]) => `${num(c * k)} ${esc(T.items[m].n)}`).join(', ')]; })) : '<p>Nothing trains it at this level yet.</p>');
    };
    s.onchange = a.oninput = b.oninput = draw; draw();
  }
  if (page === 'drops') {
    const ids = Object.keys(T.drops), box = $('#d-item'), bonus = $('#d-b'); fill($('#d-items'), ids);
    const draw = () => {
      const id = pick(box, ids), out = $('#d-out');
      if (!id) { out.innerHTML = box.value ? '<p>Choose an item from the list.</p>' : ''; return; }
      const wins = (p, c) => p >= 1 ? 1 : Math.ceil(Math.log(1 - c) / Math.log(1 - p)), k = 1 + Math.max(0, +bonus.value || 0) / 100;
      out.innerHTML = `<p class="answer">${item(id)}</p><p>Wins until the chance of at least one reaches 50%, 90% and 99%:</p>` + table(['Creature', 'Level', '#Per win', '#50%', '#90%', '#99%'], T.drops[id].map(d => [...d.slice(0, 4), Math.min(1, d[4] * k)]).sort((x, y) => y[4] - x[4]).map(d => [ref(d[0], d[1], d[2]), d[3], num(d[4] * 100, 3) + '%', ...[.5, .9, .99].map(c => num(wins(d[4], c)))]));
      history.replaceState(null, '', '#' + slug(id));
    };
    const from = ids.find(id => slug(id) === location.hash.slice(1)); box.value = label(from ?? 'footpad_boots'); box.oninput = bonus.oninput = draw; draw();
  }
});
