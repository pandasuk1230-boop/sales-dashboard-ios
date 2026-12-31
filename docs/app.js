{
const L = Logic, $ = i => document.getElementById(i), main = $('main');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const int = n => Math.round(n).toLocaleString('ko-KR');
const won = n => { const a = Math.abs(n); return a >= 1e8 ? (n / 1e8).toFixed(a >= 1e9 ? 1 : 2) + '억' : a >= 1e4 ? int(n / 1e4) + '만' : int(n); };
const pct = x => x == null ? '–' : (x * 100).toFixed(1) + '%';
let tt; const toast = m => { $('toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('toast').textContent = '', 3500); };

const KPI = [
  { k: 'q', t: '판매수량 (순)', f: v => int(v) + '개', x: c => `판매 ${int(c.s)} · 환입 ${int(c.r)}` },
  { k: 'n', t: '정상가금액', f: v => won(v) + '원', need: 'normal' },
  { k: 'disc', t: '할인율', f: pct, p: 1, need: 'normal' },
  { k: 'rate', t: '환입율', f: pct, p: 1, x: c => `환입 ${int(c.r)} / 판매 ${int(c.s)}` },
  { k: 'avg', t: '개당 평균 실판가', f: v => v == null ? '–' : int(v) + '원' },
  { k: 's', t: '판매수량 (환입 전)', f: v => int(v) + '개' },
  { k: 'r', t: '환입수량', f: v => int(v) + '개', bad: 1 },
];
const SEC = { kpi: '핵심 지표', trend: '기간별 추이', store: '매장별 실적', cat: '분류별 실적', best: '판매 베스트' };
const LAY = () => ({ order: ['kpi', 'trend', 'store', 'best', 'cat'], off: [], kpi: ['q', 'n', 'disc', 'rate'] });

// ---- 저장: 이 기기의 브라우저 안(IndexedDB) ----
let idb = null, memo = [];
const open = () => new Promise(r => { try { const q = indexedDB.open('sales-dash', 1); q.onupgradeneeded = () => q.result.createObjectStore('dash', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = q.onblocked = () => r(null); } catch { r(null); } });
const tx = (m, f) => new Promise((ok, no) => { const t = idb.transaction('dash', m), q = f(t.objectStore('dash')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); });
async function save(d) {
  if (d.sample) return; const i = memo.findIndex(x => x.id === d.id); i < 0 ? memo.push(d) : memo[i] = d;
  try { if (!idb) throw 0; await tx('readwrite', s => s.put(d)); } catch { toast('이 브라우저에 저장하지 못했습니다. 창을 닫으면 사라집니다.'); }
}
const pref = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('sd-' + k)); localStorage.setItem('sd-' + k, JSON.stringify(v)); } catch { return null; } };

const smp = L.sample();
const sampleDash = () => ({ id: 'sample', sample: 1, name: '예시 판매 실적', file: '예시 데이터', grid: smp.grid, map: L.guess(smp.grid, 0), layout: LAY(), imgs: {} });
let booted = false, dash, rows = [], pers = [], v = Object.assign({ unit: 'w', cum: 0, m: 'a', by: 'q', top: 20, st: '', find: '' }, pref('view'), { st: '', find: '' }), at = 0, built;

function use(d) {
  dash = d; d.layout = Object.assign(LAY(), d.layout); built = L.build(d.grid, d.map, d.d1904); rows = built.rows;
  v.st = ''; v.find = ''; if (booted) pref('last', d.id); periods(); render(); scrollTo(0, 0);
}
function periods(keep) { pers = L.periods(rows, v.unit); at = keep == null ? pers.length - 1 : Math.max(0, pers.findIndex(p => keep <= p.b)); if (at < 0) at = 0;
  // 막 시작한 기간은 비교가 어려우니 마지막으로 끝난 기간부터 보여준다.
  if (keep == null && pers.length > 1 && pers.hi < pers[at].b) at--; }
const pw = () => v.unit === 'w' ? '전주' : '전월';
const vs = () => v.cum ? `${pw()}까지 누적 대비` : `${pw()} 대비`;
const slice = (i, src = rows) => i < 0 ? [] : src.filter(r => r.d <= pers[i].b && (v.cum || r.d >= pers[i].a));

function delta(c, p, k) {
  const has = p.c > 0;
  if (!has || p[k.k] == null || c[k.k] == null) return '<span class="d z">비교 없음</span>';
  const x = k.p ? c[k.k] - p[k.k] : L.change(c[k.k], p[k.k]);
  if (x == null) return `<span class="d z">${c[k.k] ? '신규' : '비교 없음'}</span>`;
  if (Math.abs(x) < .0005) return '<span class="d z">변동 없음</span>';
  return `<span class="d ${(x > 0) === !(k.p || k.bad) ? 'u' : 'w'}">${x > 0 ? '▲' : '▼'} ${(Math.abs(x) * 100).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%${k.p ? 'p' : ''}</span>`;
}

function render() {
  pref('view', { unit: v.unit, cum: v.cum, m: v.m, by: v.by, top: v.top });
  $('pick').innerHTML = `${esc(dash.name)} <small>▾ 목록</small>`;
  document.querySelectorAll('[data-unit]').forEach(b => b.setAttribute('aria-pressed', b.dataset.unit === v.unit));
  document.querySelectorAll('[data-cum]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.cum === v.cum));
  $('note').hidden = !dash.sample;
  $('note').innerHTML = '<div class="in"><span>지금은 예시 데이터입니다. 판매 엑셀을 올리면 내 대시보드가 만들어집니다.</span></div>';
  if (!pers.length) { $('hero').firstElementChild.innerHTML = '<p>표시할 판매 기록이 없습니다.</p>'; $('per').innerHTML = main.innerHTML = ''; $('prev').disabled = $('next').disabled = true; return; }
  $('per').innerHTML = pers.map((p, i) => `<option value="${i}">${esc(p.t)}</option>`).reverse().join(''); $('per').value = at;
  $('prev').disabled = at < 1; $('next').disabled = at > pers.length - 2;
  const P = pers[at], cr = slice(at), pr = slice(at - 1), c = L.sum(cr), p = L.sum(pr);
  const part = pers.hi < P.b ? ` · ${L.md(pers.hi)}까지의 데이터` : '';
  $('hero').firstElementChild.innerHTML = `<p>실판가금액${v.cum ? ` · ${L.md(pers.lo)}부터 누적` : ''}${part}</p><div class="big">${won(c.a)}원</div><div class="d">${vs()} ${delta(c, p, { k: 'a' })}</div>`;
  const scope = v.cum ? `${P.t}까지 누적` : P.t, H = {
    kpi: () => `<h2 hidden>핵심 지표</h2><dl class="kpis" style="margin:0">${KPI.filter(k => dash.layout.kpi.includes(k.k) && (!k.need || dash.map.col[k.need] >= 0)).map(k => `<div><dt>${k.t}</dt><dd><b>${k.f(c[k.k])}</b>${delta(c, p, k)}${k.x ? `<div class="sub" style="margin:0">${k.x(c)}</div>` : ''}</dd></div>`).join('')}</dl>`,
    trend: () => `<div class="row"><div><h2>${v.unit === 'w' ? '주차별' : '월별'} 추이</h2><p class="sub">막대를 누르면 그 기간으로 이동합니다.</p></div><select class="sel" id="met" aria-label="추이 지표"><option value="a">실판가금액</option>${dash.map.col.normal >= 0 ? '<option value="n">정상가금액</option>' : ''}<option value="q">판매수량 (순)</option></select></div><div id="read"></div><svg id="chart" tabindex="0" role="group" aria-label="기간별 추이 차트. 왼쪽, 오른쪽 화살표로 기간을 바꿉니다."></svg>`,
    store: () => bars('매장별 실적', 'st', cr, pr, c, p, scope),
    cat: () => bars('분류별 실적', 'cat', cr, pr, c, p, scope),
    best: () => `<h2>판매 베스트</h2><p class="sub">${esc(scope)} · 증감과 순위 변동은 ${vs()}</p><div class="filt"><input class="sel" id="find" type="search" placeholder="상품명·품목코드 찾기" aria-label="상품 찾기"><select class="sel" id="bst" aria-label="매장"><option value="">전체 매장</option>${[...new Set(rows.map(r => r.st))].sort().map(s => `<option>${esc(s)}</option>`).join('')}</select><select class="sel" id="by" aria-label="정렬"><option value="q">판매수량순</option><option value="a">실판가순</option><option value="r">환입 많은 순</option></select><select class="sel" id="top" aria-label="표시 개수"><option value="10">TOP 10</option><option value="20">TOP 20</option><option value="50">TOP 50</option><option value="9999">전체</option></select></div><div id="list"></div>`,
  };
  main.innerHTML = dash.layout.order.filter(k => !dash.layout.off.includes(k) && (k !== 'cat' || dash.map.col.cat >= 0) && (k !== 'store' || dash.map.col.store >= 0)).map(k => `<section data-s="${k}">${H[k]()}</section>`).join('') || '<p class="empty">표시할 섹션이 없습니다. 위의 구성에서 켜 주세요.</p>';
  if ($('met')) { if (v.m === 'n' && dash.map.col.normal < 0) v.m = 'a'; $('met').value = v.m; $('met').onchange = e => { v.m = e.target.value; render(); }; ro.disconnect(); ro.observe($('chart')); wire(); draw(); }
  if ($('list')) {
    for (const [i, k] of [['bst', 'st'], ['by', 'by'], ['top', 'top'], ['find', 'find']]) { $(i).value = v[k]; $(i).oninput = e => { v[k] = k === 'top' ? +e.target.value : e.target.value; list(cr, pr); pref('view', { unit: v.unit, cum: v.cum, m: v.m, by: v.by, top: v.top }); }; }
    list(cr, pr);
  }
  $('foot').innerHTML = `${esc(dash.file)} · 데이터 기간 ${L.full(pers.lo)}–${L.full(pers.hi)} · ${int(rows.length)}건${built.skip ? ` · 날짜나 값이 없어 제외한 행 ${int(built.skip)}개` : ''}<br>데이터는 이 기기의 브라우저에만 저장됩니다. 목록에서 백업 파일을 받아 두세요.`;
}

function bars(t, key, cr, pr, c, p, scope) {
  const a = L.group(cr, key), b = L.group(pr, key), l = L.rank(a, 'a'), mx = Math.max(1, ...l.map(g => Math.abs(g.a))), N = dash.map.col.normal >= 0;
  const row = (g, q, name, tot) => `<div class="st ${tot ? 'tot' : ''}"><div class="l"><span><b>${esc(name)}</b></span><span><b>${int(g.a)}원</b> ${delta(g, q || { c: 0 }, { k: 'a' })}</span></div>${tot ? '' : `<i class="${g.a < 0 ? 'neg' : ''}" style="width:${Math.abs(g.a) / mx * 100}%"></i>`}<p><span class="k">순판매 ${int(g.q)}개 (판매 ${int(g.s)} · 환입 ${int(g.r)})</span>${N ? `<span class="k">정상가 ${int(g.n)}</span><span class="k">할인율 ${pct(g.disc)}</span>` : ''}<span class="k">환입율 ${pct(g.rate)}</span></p></div>`;
  return `<h2>${t}</h2><p class="sub">${esc(scope)} · 실판가금액, 증감은 ${vs()}</p>${l.length ? `<div class="grid" style="margin-top:8px">${l.map(g => row(g, b.get(g.k), g.k)).join('')}${row(c, p, '합계', 1)}</div>` : '<p class="empty">이 기간에는 판매 기록이 없습니다.</p>'}`;
}

const SHAPE = { TS: 'M18 20l9-5q0 5 5 5t5-5l9 5 5 12-7 3-2-4v21H22V31l-2 4-7-3z', PT: 'M22 14h20l3 40H35l-3-25-3 25H19z', KN: 'M18 19l9-5 5 9 5-9 9 5 5 26-6 2-3-14v20H22V33l-3 14-6-2zM31 24h2v29h-2z', CP: 'M16 38q0-18 16-18t16 18q8 1 9 5-12 2-25-1-10-1-16 0z' };
function photo(id) {
  if (dash.imgs?.[id]) return `<img class="ph" src="${esc(dash.imgs[id])}" alt="">`;
  const a = dash.sample && smp.art[id]; return `<svg class="ph" viewBox="0 0 64 70" aria-hidden="true"><path d="${SHAPE[a ? a[0] : 'TS']}" fill="${a ? a[1] : 'currentColor'}" ${a ? '' : 'opacity=".28"'}/></svg>`;
}
function list(cr, pr) {
  const f = r => !v.st || r.st === v.st, a = L.group(cr.filter(f), 'id'), b = L.group(pr.filter(f), 'id'); L.rank(b, v.by);
  const s = v.find.trim().toLowerCase(), all = L.rank(a, v.by).filter(g => (v.by !== 'r' || g.r) && (!s || (g.name + ' ' + g.code).toLowerCase().includes(s))), l = all.slice(0, v.top);
  $('list').innerHTML = l.map(g => {
    const q = b.get(g.k), mv = !q ? '<small class="u">NEW</small>' : q.rank === g.rank ? '<small class="z">–</small>' : `<small class="${q.rank > g.rank ? 'u' : 'w'}">${q.rank > g.rank ? '▲' : '▼'}${Math.abs(q.rank - g.rank)}</small>`;
    const dq = g[v.by === 'r' ? 'r' : 'q'] - (q ? q[v.by === 'r' ? 'r' : 'q'] : 0);
    return `<button class="it" data-id="${esc(g.k)}"><span class="rk">${g.rank}${mv}</span>${photo(g.k)}<span><span class="n">${esc(g.name)}</span><span class="m">${esc(g.code)}${g.code ? '<br>' : ''}${dash.map.col.normal >= 0 ? `할인 ${pct(g.disc)} · ` : ''}환입 ${pct(g.rate)}</span></span><span class="v"><b>${v.by === 'r' ? '환입 ' + int(g.r) : int(g.q)}개 <span class="d ${dq ? (dq > 0) === (v.by !== 'r') ? 'u' : 'w' : 'z'}">${dq > 0 ? '+' : ''}${dq || '±0'}</span></b><span class="m">${int(g.a)}원</span><br>${delta(g, q || { c: 0 }, { k: 'a' }).replace('비교 없음', '신규')}</span></button>`;
  }).join('') + (all.length > l.length ? `<p class="sub" style="padding-top:12px">전체 ${int(all.length)}개 상품 중 ${int(l.length)}개 표시</p>` : '') || `<p class="empty">${s ? '찾는 상품이 없습니다.' : '이 기간에는 판매 기록이 없습니다.'}</p>`;
  $('list').querySelectorAll('.it').forEach(e => e.onclick = () => product(e.dataset.id));
}

// ---- 추이 차트: 금액 막대와 환입율 선을 축이 섞이지 않게 위아래로 나눈다 ----
const each = src => pers.map(p => L.sum(src.filter(r => r.d >= p.a && r.d <= p.b)));
const nice = m => { if (m <= 0) return 1; const e = 10 ** Math.floor(Math.log10(m)); return [1, 1.5, 2, 3, 4, 5, 8, 10].find(k => k * e >= m) * e; };
let geo;
function plot(svg, S, k, sel, withRate) {
  const W = svg.clientWidth || 340, l = 46, r = 6, top = 12, h = 150, step = (W - l - r) / S.length, bw = Math.max(2, Math.min(40, step - 2));
  const vals = S.map(s => s[k]), hi = k === 'q' ? Math.ceil(nice(Math.max(...vals, 1)) / 2) * 2 : nice(Math.max(...vals, 1)), lo = Math.min(0, ...vals), Y = x => top + (hi - x) / (hi - lo) * h, f = x => k === 'q' ? int(x) : won(x);
  let o = ''; for (const t of [0, hi / 2, hi]) o += `<line x1="${l}" x2="${W - r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--line)"/><text x="${l - 6}" y="${Y(t) + 4}" text-anchor="end">${f(t)}</text>`;
  S.forEach((s, i) => { const x = l + i * step + (step - bw) / 2, y0 = Y(0), y1 = Y(s[k]), H = Math.abs(y1 - y0), q = Math.min(4, bw / 2, H), g = s[k] < 0 ? 1 : -1; if (H) o += `<path d="M${x} ${y0}v${g * (H - q)}q0 ${g * q} ${q} ${g * q}h${bw - 2 * q}q${q} 0 ${q} ${-g * q}v${-g * (H - q)}z" fill="var(${i === sel ? '--bar' : '--pale'})"/>`; });
  let y = top + h + 18; const n = Math.ceil(38 / step), X = i => l + (i + .5) * step;
  pers.forEach((p, i) => { if ((sel - i) % n === 0) o += `<text x="${X(i)}" y="${y}" text-anchor="middle" ${i === sel ? 'style="fill:var(--ink);font-weight:700"' : ''}>${p.s}</text>`; });
  if (withRate) {
    const rh = 64, t0 = y + 40, m = nice(Math.max(...S.map(s => s.rate || 0), .01)), R = x => t0 + (1 - x / m) * rh;
    o += `<text x="0" y="${t0 - 14}" style="fill:var(--ink);font-weight:650">환입율</text>`;
    for (const t of [0, m]) o += `<line x1="${l}" x2="${W - r}" y1="${R(t)}" y2="${R(t)}" stroke="var(--line)"/><text x="${l - 6}" y="${R(t) + 4}" text-anchor="end">${Math.round(t * 100)}%</text>`;
    let d = '', pen = 0; S.forEach((s, i) => { if (s.rate == null) pen = 0; else { d += (pen ? 'L' : 'M') + X(i) + ' ' + R(s.rate); pen = 1; } });
    o += `<path d="${d}" fill="none" stroke="var(--clay)" stroke-width="2" stroke-linejoin="round"/><line id="hair" y1="${top}" y2="${t0 + rh}" x1="${X(sel)}" x2="${X(sel)}" stroke="var(--mute)" stroke-dasharray="2 3"/>`;
    if (S[sel].rate != null) o += `<circle cx="${X(sel)}" cy="${R(S[sel].rate)}" r="5" fill="var(--clay)" stroke="var(--bg)" stroke-width="2"/>`;
    y = t0 + rh;
  }
  svg.setAttribute('height', y + 6); svg.innerHTML = o; return { l, step, X };
}
let ser = [];
function read(i) { const s = ser[i]; $('read').innerHTML = `<b>${esc(pers[i].t)}</b><span>${v.m === 'q' ? int(s.q) + '개' : int(s[v.m]) + '원'}</span><span>환입율 ${pct(s.rate)}</span>`; }
function draw() { const s = $('chart'); if (!s || !pers.length) return; ser = each(rows); geo = plot(s, ser, v.m, at, true); read(at); }
const ro = new ResizeObserver(() => { if ($('chart')) draw(); });
function wire() {
  const s = $('chart'), idx = e => Math.max(0, Math.min(pers.length - 1, Math.floor((e.clientX - s.getBoundingClientRect().left - geo.l) / geo.step)));
  s.onpointermove = e => { const i = idx(e); read(i); $('hair').setAttribute('x1', geo.X(i)); $('hair').setAttribute('x2', geo.X(i)); };
  s.onpointerleave = () => { read(at); $('hair').setAttribute('x1', geo.X(at)); $('hair').setAttribute('x2', geo.X(at)); };
  s.onclick = e => go(idx(e));
  s.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); go(at + k); $('chart')?.focus(); } };
}
function go(i) { if (i < 0 || i >= pers.length || i === at) return; at = i; render(); }

// ---- 시트(대화상자) ----
function sheet(t, html) { $('dt').textContent = t; $('db').innerHTML = html; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; }
const shut = () => $('dlg').close();
$('dx').onclick = shut; $('dlg').onclick = e => { if (e.target === $('dlg')) shut(); };

function product(id) {
  const my = rows.filter(r => r.id === id), g = L.sum(slice(at, my)), S = each(my), st = L.rank(L.group(slice(at, my), 'st'), 'q');
  sheet(my[0].name, `<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px">${photo(id)}<div><div>${esc(my[0].code)}</div><div class="sub">${esc(pers[at].t)}${v.cum ? '까지 누적' : ''}</div></div></div>
  <dl class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><dt>판매수량 (순)</dt><dd><b>${int(g.q)}개</b></dd></div><div><dt>실판가금액</dt><dd><b>${won(g.a)}원</b></dd></div><div><dt>할인율</dt><dd><b>${pct(g.disc)}</b></dd></div><div><dt>환입율</dt><dd><b>${pct(g.rate)}</b></dd></div></dl>
  <h3>${v.unit === 'w' ? '주차별' : '월별'} 순판매수량</h3><svg id="pc" role="img" aria-label="상품 판매수량 추이"></svg>
  <h3>매장별</h3>${st.map(s => `<div class="li"><span>${esc(s.k)}</span><b>${int(s.q)}개</b><span class="sub">${int(s.a)}원</span></div>`).join('')}
  ${dash.sample ? '' : '<div class="acts"><button id="pp">사진 바꾸기</button></div>'}`);
  plot($('pc'), S, 'q', at, false);
  if ($('pp')) $('pp').onclick = () => { one = id; $('pics').click(); };
}

function editor() {
  const y = dash.layout, lim = k => k === 'cat' && dash.map.col.cat < 0 || k === 'store' && dash.map.col.store < 0;
  sheet('대시보드 구성', `<div class="f"><label for="nm">이름</label><input class="sel" id="nm" maxlength="40" value="${esc(dash.name)}"></div>
  <h3>섹션</h3>${y.order.map((k, i) => `<div class="li"><label><input type="checkbox" data-sec="${k}" ${y.off.includes(k) || lim(k) ? '' : 'checked'} ${lim(k) ? 'disabled' : ''}>${SEC[k]}${lim(k) ? ' (열 지정 필요)' : ''}</label><button class="q" data-mv="${i},-1" aria-label="${SEC[k]} 위로" ${i ? '' : 'disabled'}>↑</button><button class="q" data-mv="${i},1" aria-label="${SEC[k]} 아래로" ${i < y.order.length - 1 ? '' : 'disabled'}>↓</button></div>`).join('')}
  <h3>핵심 지표</h3>${KPI.map(k => { const no = k.need && dash.map.col[k.need] < 0; return `<div class="li"><label><input type="checkbox" data-kpi="${k.k}" ${!no && y.kpi.includes(k.k) ? 'checked' : ''} ${no ? 'disabled' : ''}>${k.t}${no ? ' (정상가 열 필요)' : ''}</label></div>`; }).join('')}
  ${dash.sample ? '' : '<div class="acts"><button id="remap">열 다시 지정</button><button id="addp">상품 사진 추가</button></div><p class="sub" style="margin-top:8px">사진은 파일 이름에 품목코드가 들어 있으면 자동으로 연결됩니다.</p>'}`);
  const done = () => { save(dash); render(); };
  $('nm').onchange = e => { dash.name = e.target.value.trim() || dash.name; done(); };
  $('db').querySelectorAll('[data-sec]').forEach(c => c.onchange = () => { y.off = y.off.filter(k => k !== c.dataset.sec); if (!c.checked) y.off.push(c.dataset.sec); done(); });
  $('db').querySelectorAll('[data-kpi]').forEach(c => c.onchange = () => { y.kpi = y.kpi.filter(k => k !== c.dataset.kpi); if (c.checked) y.kpi.push(c.dataset.kpi); done(); });
  $('db').querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { const [i, d] = b.dataset.mv.split(',').map(Number), t = $('dlg').scrollTop; [y.order[i], y.order[i + d]] = [y.order[i + d], y.order[i]]; done(); editor(); $('dlg').scrollTop = t; });
  if ($('remap')) { $('remap').onclick = () => mapper({ sheets: [{ name: '', grid: dash.grid, pics: [] }], d1904: dash.d1904, file: dash.file }, dash); $('addp').onclick = () => { one = null; $('pics').click(); }; }
}

let mode = 'new', one = null, saver = null;
function picker() {
  sheet('내 대시보드', `${memo.map(d => `<div class="li"><button data-o="${esc(d.id)}"><b>${esc(d.name)}</b>${d.id === dash.id ? ' · 보는 중' : ''}<div class="sub">${esc(d.file)}</div></button><button class="txt w" data-d="${esc(d.id)}" style="color:var(--down)">삭제</button></div>`).join('')}
  <div class="li"><button data-o="sample"><b>예시 판매 실적</b>${dash.sample ? ' · 보는 중' : ''}<div class="sub">예시 데이터</div></button></div>
  <div class="acts"><button id="mk">새 대시보드</button>${dash.sample ? '' : '<button id="rp">데이터 교체</button>'}<button id="rs">백업 불러오기</button></div>
  ${saver ? `<div class="acts">${dash.sample ? '' : '<button id="bk">백업 파일 받기</button>'}<button id="cs">베스트 CSV 받기</button></div>` : ''}`);
  $('db').querySelectorAll('[data-o]').forEach(b => b.onclick = () => { use(b.dataset.o === 'sample' ? sampleDash() : memo.find(d => d.id === b.dataset.o)); shut(); });
  $('db').querySelectorAll('[data-d]').forEach(b => b.onclick = async () => {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '정말 삭제'; return; }
    memo = memo.filter(d => d.id !== b.dataset.d); try { await tx('readwrite', s => s.delete(b.dataset.d)); } catch {}
    if (dash.id === b.dataset.d) use(memo[0] || sampleDash()); picker();
  });
  $('mk').onclick = $('rs').onclick = () => ask('new'); if ($('rp')) $('rp').onclick = () => ask('swap');
  if ($('bk')) $('bk').onclick = () => give(dash.name + ' 백업.json', JSON.stringify({ app: 'sales-dash', v: 1, dash }), 'application/json');
  if ($('cs')) $('cs').onclick = csv;
}
const ask = m => { mode = m; $('file').value = ''; $('file').click(); };
async function give(filename, text, type) { try { await saver({ filename: filename.replace(/[\\/:*?"<>|]/g, '-'), data: new Blob([text], { type }) }); } catch { toast('파일을 저장하지 못했습니다.'); } }
function csv() {
  const f = r => !v.st || r.st === v.st, q = s => { s = String(s ?? ''); if (/^[=+@\t]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const l = L.rank(L.group(slice(at).filter(f), 'id'), v.by);
  give(`${dash.name} ${pers[at].t}.csv`, '\ufeff' + [['순위', '품목코드', '상품명', '순판매수량', '판매', '환입', '정상가금액', '실판가금액', '할인율', '환입율'], ...l.map(g => [g.rank, g.code, g.name, g.q, g.s, g.r, g.n, g.a, pct(g.disc), pct(g.rate)])].map(r => r.map(q).join(',')).join('\r\n'), 'text/csv');
}

// ---- 파일 열기 ----
const lib = {}; const load = u => lib[u] ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { delete lib[u]; no(Error('파일을 읽는 도구를 내려받지 못했습니다. 인터넷 연결을 확인하고 다시 올려 주세요.')); }; document.head.append(s); });
async function xls(data, type) {
  await load('lib/xlsx.js');
  const w = XLSX.read(data, { type, raw: type === 'string' });
  return { d1904: !!w.Workbook?.WBProps?.date1904, sheets: w.SheetNames.map(n => ({ name: n, pics: [], grid: XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1, raw: true, defval: '' }) })) };
}
async function parse(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0x50 && buf[1] === 0x4b) {
    await load('lib/fflate.js');
    const files = fflate.unzipSync(buf); return Object.assign(L.xlsx(files), { files });
  }
  if (buf[0] === 0xd0 && buf[1] === 0xcf) return xls(buf, 'array');
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('euc-kr').decode(buf); }
  return xls(t, 'string');
}
async function shrink(blob) {
  const u = URL.createObjectURL(blob);
  try { const i = new Image(); i.src = u; await i.decode(); const w = 240, h = Math.min(400, Math.round(w * i.naturalHeight / i.naturalWidth)) || 240, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); const k = Math.max(w / i.naturalWidth, h / i.naturalHeight); x.drawImage(i, (w - i.naturalWidth * k) / 2, (h - i.naturalHeight * k) / 2, i.naturalWidth * k, i.naturalHeight * k); return c.toDataURL('image/jpeg', .8); }
  catch { return null; } finally { URL.revokeObjectURL(u); }
}
async function pictures(bk, ids) {
  const out = {}, seen = {};
  for (const s of bk.sheets) for (const p of s.pics) {
    const id = (s.grid[p.row] || []).map(x => String(x).trim()).find(x => ids.has(x)); if (!id || out[id] || !bk.files?.[p.file]) continue;
    const ext = p.file.split('.').pop().toLowerCase(), im = seen[p.file] ??= await shrink(new Blob([bk.files[p.file]], { type: 'image/' + (ext === 'jpg' ? 'jpeg' : ext) }));
    if (im) out[id] = im;
  }
  return out;
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  sheet('파일 읽는 중', `<p class="empty">${esc(f.name)}</p>`);
  await new Promise(r => setTimeout(r, 40));
  try {
    if (/\.json$/i.test(f.name)) {
      let j; try { j = JSON.parse(await f.text()); } catch {}
      if (j?.app !== 'sales-dash' || !Array.isArray(j.dash?.grid) || !j.dash.map?.col) throw Error('이 앱에서 받은 백업 파일이 아닙니다.');
      const d = j.dash; d.id = uid(); delete d.sample; for (const k in d.imgs) if (!/^data:image\/jpeg;base64,/.test(d.imgs[k])) delete d.imgs[k];
      await save(d); use(d); shut(); return toast('백업을 불러왔습니다.');
    }
    const bk = await parse(f); bk.file = f.name; bk.sheets = bk.sheets.filter(s => s.grid.length > 1);
    if (!bk.sheets.length) throw Error('내용이 있는 시트를 찾지 못했습니다.');
    const old = mode === 'swap' && !dash.sample ? dash : null;
    if (old) { const s = bk.sheets.find(s => L.signature(s.grid, old.map) === L.signature(old.grid, old.map)); if (s && L.build(s.grid, old.map, bk.d1904).rows.length) return finish(bk, s, old.map, old); }
    mapper(bk, old);
  } catch (x) { sheet('파일을 열지 못했습니다', `<p class="err">${esc(x.message || x)}</p><div class="acts"><button id="re">다른 파일 고르기</button></div>`); $('re').onclick = () => ask(mode); }
};
async function finish(bk, s, map, old) {
  sheet('대시보드 만드는 중', '<p class="empty">상품 사진과 데이터를 정리하고 있습니다.</p>');
  const ids = new Set(L.build(s.grid, map, bk.d1904).rows.map(r => r.id)), imgs = Object.assign({}, old?.imgs, await pictures(bk, ids));
  const d = Object.assign(old || { id: uid(), name: bk.file.replace(/\.\w+$/, '').replace(/_/g, ' '), layout: LAY() }, { file: bk.file, grid: s.grid.map(r => [...r]), d1904: bk.d1904, map, imgs });
  await save(d); try { navigator.storage?.persist?.(); } catch {}
  use(d); shut(); toast(old ? '데이터를 바꿨습니다.' : '대시보드를 만들었습니다.');
}
function mapper(bk, old) {
  let si = 0, bs = -1; bk.sheets.forEach((s, i) => { const h = L.findHead(s.grid); if (h.score > bs) { bs = h.score; si = i; } });
  let map = old && bk.sheets[0].grid === old.grid ? structuredClone(old.map) : L.guess(bk.sheets[si].grid, L.findHead(bk.sheets[si].grid).row);
  const paint = () => {
    const S = bk.sheets[si], cols = S.grid[map.head] || [], ex = i => { for (let r = map.head + 1; r < S.grid.length && r < map.head + 30; r++) { const x = S.grid[r]?.[i]; if (x !== '' && x != null) return String(x).slice(0, 16); } return ''; };
    const op = L.FIELDS.map(f => `<div class="f"><label for="c-${f.k}">${f.t}${f.need ? ' <b class="w">필수</b>' : ''}</label><select class="sel" id="c-${f.k}"><option value="-1">없음</option>${Array.from(cols, (c, i) => `<option value="${i}" ${map.col[f.k] === i ? 'selected' : ''}>${esc(String(c ?? '').trim() || (i + 1) + '번째 열')}${ex(i) ? ` (예: ${esc(f.k === 'date' && L.day(ex(i), bk.d1904) != null ? L.full(L.day(ex(i), bk.d1904)) : ex(i))})` : ''}</option>`).join('')}</select>${f.k === 'normal' || f.k === 'sale' ? `<label class="chk"><input type="checkbox" id="u-${f.k}" ${map.unit[f.k] ? 'checked' : ''}>1개 가격입니다 (수량을 곱해 계산)</label>` : ''}</div>`).join('');
    const top = $('dlg').scrollTop;
    sheet('열 지정', `<p class="sub">엑셀의 어느 열이 무엇인지 확인해 주세요. 자동으로 찾은 값이 먼저 들어가 있습니다.</p>
    ${bk.sheets.length > 1 ? `<div class="f"><label for="sh">시트</label><select class="sel" id="sh">${bk.sheets.map((s, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>` : ''}
    <div class="f"><label for="hd">제목 행</label><select class="sel" id="hd">${S.grid.slice(0, 30).map((r, i) => `<option value="${i}" ${i === map.head ? 'selected' : ''}>${i + 1}행: ${esc(r.filter(x => x !== '').slice(0, 4).join(', ').slice(0, 40))}</option>`).join('')}</select></div>${op}<div class="pv" id="pv"></div><button class="cta" id="ok">대시보드 만들기</button>`);
    $('dlg').scrollTop = top; check();
    if ($('sh')) $('sh').onchange = e => { si = +e.target.value; map = L.guess(bk.sheets[si].grid, L.findHead(bk.sheets[si].grid).row); paint(); };
    $('hd').onchange = e => { map = L.guess(S.grid, +e.target.value); paint(); };
    L.FIELDS.forEach(f => $('c-' + f.k).onchange = e => { map.col[f.k] = +e.target.value; check(); });
    ['normal', 'sale'].forEach(k => $('u-' + k).onchange = e => { map.unit[k] = e.target.checked; check(); });
    $('ok').onclick = () => finish(bk, S, map, old);
  };
  const check = () => {
    const miss = L.FIELDS.filter(f => f.need && map.col[f.k] < 0).map(f => f.t), noP = map.col.code < 0 && map.col.name < 0; if (noP) miss.push('품목코드 또는 상품명');
    let h = '', ok = false;
    if (miss.length) h = `<span class="err">${miss.join(', ')} 열을 지정해 주세요.</span>`;
    else { const b = L.build(bk.sheets[si].grid, map, bk.d1904), t = L.sum(b.rows), p = L.periods(b.rows, 'm'); ok = b.rows.length > 0;
      h = ok ? `<b>이렇게 읽힙니다</b><br>기간 ${L.full(p.lo)}–${L.full(p.hi)} · ${int(b.rows.length)}건${b.skip ? ` (제외 ${int(b.skip)}행)` : ''}<br>판매 ${int(t.s)}개 · 환입 ${int(t.r)}개<br>${map.col.normal >= 0 ? `정상가금액 ${int(t.n)}원<br>` : ''}실판가금액 ${int(t.a)}원${map.col.normal >= 0 && (t.disc < 0 || t.disc > .8) ? '<br><span class="err">할인율이 ' + pct(t.disc) + '로 나옵니다. 가격 열과 1개 가격 표시를 확인해 주세요.</span>' : ''}` : '<span class="err">날짜를 읽을 수 있는 행이 없습니다. 판매일자 열과 제목 행을 확인해 주세요.</span>'; }
    $('pv').innerHTML = h; $('ok').disabled = !ok;
  };
  paint();
}
$('pics').onchange = async e => {
  const fs = [...e.target.files]; e.target.value = ''; if (!fs.length || dash.sample) return; let n = 0; const ids = [...new Set(rows.map(r => r.id))].sort((a, b) => b.length - a.length);
  for (const f of one ? fs.slice(0, 1) : fs) { const id = one || ids.find(i => f.name.toLowerCase().includes(i.toLowerCase())), im = id && await shrink(f); if (im) { dash.imgs[id] = im; n++; } }
  await save(dash); render(); if (one) product(one); toast(n ? `사진 ${n}장을 연결했습니다.` : '연결할 상품을 찾지 못했습니다. 파일 이름에 품목코드를 넣어 주세요.');
};

$('up').onclick = () => ask(dash.sample ? 'new' : 'swap'); $('pick').onclick = picker; $('edit').onclick = editor;
$('prev').onclick = () => go(at - 1); $('next').onclick = () => go(at + 1); $('per').onchange = e => go(+e.target.value);
document.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => { if (v.unit === b.dataset.unit || !pers.length) return; const k = Math.min(pers[at].b, pers.hi); v.unit = b.dataset.unit; periods(k); render(); });
document.querySelectorAll('[data-cum]').forEach(b => b.onclick = () => { v.cum = +b.dataset.cum; render(); });
const last = pref('last'); use(sampleDash());
(async () => {
  idb = await open(); if (idb) try { memo = await tx('readonly', s => s.getAll()); } catch {}
  const d = memo.find(x => x.id === last) || memo[0]; if (d && last !== 'sample' && dash.sample && !$('dlg').open) use(d); booted = true;
})();
// 아이폰에서는 공유 창으로 저장하고(파일에 저장, 카카오톡 등), 그 밖에서는 바로 내려받는다.
saver = async o => {
  const f = new File([o.data], o.filename, { type: o.data.type });
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [f] })) {
    try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(o.data); a.download = o.filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
};
}
