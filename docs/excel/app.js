{
const C = Core, $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let docs = [], doc = null, tab = 'body', idb = null, tt;
const toast = m => { ($('dlg').open ? $('dlg') : document.body).append($('toast')); $('toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('toast').textContent = '', 2800); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---- 저장 ----
const open = () => new Promise(r => { try { const q = indexedDB.open('easy-sheet', 1); q.onupgradeneeded = () => q.result.createObjectStore('doc', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => r(null); } catch { r(null); } });
const tx = (m, f) => new Promise((ok, no) => { const t = idb.transaction('doc', m), q = f(t.objectStore('doc')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); });
let warned = 0;
async function save(d = doc) {
  d.at = Date.now(); if (!docs.includes(d)) docs.push(d);
  try { if (!idb) throw 0; await tx('readwrite', s => s.put(d)); } catch { if (!warned++) toast('이 기기에 저장하지 못했습니다. 엑셀로 저장해 두세요.'); }
}
const ready = (async () => { idb = await open(); if (idb) try { docs = await tx('readonly', s => s.getAll()); } catch {} })();

// ---- 창 ----
let closing = null;
function sheet(title, html, done) { $('dt').textContent = title; $('db').innerHTML = html; closing = done || null; $('dx').textContent = '닫기'; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; }
const shut = () => { closing = null; $('dlg').close(); };
$('dx').onclick = () => $('dlg').close(); $('dlg').onclick = e => { if (e.target === $('dlg')) $('dlg').close(); };
$('dlg').onclose = () => { document.body.append($('toast')); const f = closing; closing = null; f?.(); };
const on = (sel, f) => $('db').querySelectorAll(sel).forEach(b => b.onclick = () => f(b.dataset, b));
const sure = (t, m, yes, f) => { sheet(t, `<p>${esc(m)}</p><div class="row foot"><button class="bt" data-n>취소</button><button class="bt red" data-y>${yes}</button></div>`); on('[data-n]', shut); on('[data-y]', () => { shut(); f(); }); };

// ---- 첫 화면 ----
const hex = d => C.COLOR[d.color || d.c] || C.COLOR.gray;
function mini(t) { const d = C.make(t.id); d.rows = C.samples(t.id); const q = C.compute(d), cs = d.cols.filter(c => !(c.calc && c.calc.k === 'no')).slice(0, 5); return `<div class="mini" aria-hidden="true"><table><tr>${cs.map(c => `<th style="background:#${hex(d)[1]}">${c.t}</th>`).join('')}</tr>${q.cells.map(r => `<tr>${cs.map(c => `<td class="${C.isNum(c) ? 'n' : ''}">${esc(C.show(c, r[c.id])).slice(0, 12) || '&nbsp;'}</td>`).join('')}</tr>`).join('')}</table></div>`; }
function home() {
  const gs = [...new Set(C.TPL.map(t => t.g))], app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, ios = /iPhone|iPad|iPod/.test(navigator.userAgent), L = [...docs].sort((a, b) => b.at - a.at);
  $('home').innerHTML = `<h1>서식 뚝딱</h1><p class="sub">서식을 고르고 내용만 채우면 엑셀 파일이 됩니다.</p>
  ${!app && ios ? '<div class="tip"><b>홈 화면에 넣고 쓰세요</b><ol><li>Safari 메뉴에서 공유를 누릅니다.</li><li>‘홈 화면에 추가’를 누릅니다.</li><li>홈 화면의 아이콘으로 열어서 시작합니다.</li></ol>여기서 만든 표는 홈 화면 앱으로 옮겨지지 않습니다.</div>' : ''}
  ${L.length ? `<h2>내가 만든 표</h2><div class="list">${L.map(d => `<div class="file"><button data-o="${d.id}"><i style="background:#${hex(d)[1]}"></i><span><b>${esc(d.title || '제목 없음')}</b><span class="sub">${d.rows.length}줄 · ${new Date(d.at).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })} 수정</span></span></button><button class="dots" data-m="${d.id}" aria-label="${esc(d.title)} 더 보기">⋯</button></div>`).join('')}</div>` : ''}
  ${gs.map(g => `<h2>${g}</h2><div class="tp">${C.TPL.filter(t => t.g === g).map(t => `<button data-t="${t.id}">${mini(t)}<b>${t.t}</b><small>${t.d}</small></button>`).join('')}</div>`).join('')}
  <h2>백업</h2><p class="sub">만든 표는 이 아이폰에만 저장됩니다. 앱을 지우면 함께 사라지니 가끔 백업해 두세요.</p><div class="row" style="margin-top:10px">${L.length ? '<button class="bt" id="bk">전체 백업 받기</button>' : ''}<button class="bt" id="rs">백업 불러오기</button></div>`;
  $('home').querySelectorAll('[data-t]').forEach(b => b.onclick = () => start(C.make(b.dataset.t)));
  $('home').querySelectorAll('[data-o]').forEach(b => b.onclick = () => { location.hash = b.dataset.o; });
  $('home').querySelectorAll('[data-m]').forEach(b => b.onclick = () => menu(docs.find(d => d.id === b.dataset.m)));
  if ($('bk')) $('bk').onclick = () => give(`서식 뚝딱 백업 ${C.today()}.json`, JSON.stringify({ app: 'easy-sheet', v: 1, docs }), 'application/json');
  $('rs').onclick = () => { $('bf').value = ''; $('bf').click(); };
}
async function start(d) { d.id = uid(); await save(d); navigator.storage?.persist?.().catch?.(() => {}); tab = 'body'; location.hash = d.id; }
function menu(d) {
  sheet(d.title || '제목 없음', `<div class="menu"><button data-k="empty">이 서식으로 새 표 만들기</button><button data-k="copy">내용까지 복사하기</button><button data-k="del" class="red">삭제</button></div>`);
  on('[data-k]', async ({ k }) => {
    if (k === 'del') return sure('표를 삭제할까요?', `‘${d.title}’와 그 안의 내용 ${d.rows.length}줄이 이 아이폰에서 지워집니다.`, '삭제', async () => { docs = docs.filter(x => x !== d); if (idb) await tx('readwrite', s => s.delete(d.id)).catch(() => {}); if (doc === d) leave(); else home(); toast('삭제했습니다.'); });
    const n = structuredClone(d); if (k === 'empty') n.rows = []; else n.title += ' 복사본'; shut(); await start(n); toast(k === 'empty' ? '같은 서식의 빈 표입니다.' : '복사했습니다.');
  });
}
$('bf').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; let j; try { j = JSON.parse(await f.text()); } catch {}
  const ok = d => d && typeof d.title === 'string' && Array.isArray(d.cols) && d.cols.length && Array.isArray(d.rows) && Array.isArray(d.info) && d.cols.every(c => c && /^[\w-]+$/.test(c.id) && typeof c.t === 'string' && (c.type !== 'calc' || c.calc?.k));
  if (j?.app !== 'easy-sheet' || !Array.isArray(j.docs) || !j.docs.every(ok)) return toast('이 앱에서 받은 백업 파일이 아닙니다.');
  let n = 0; for (const d of j.docs) { const had = docs.find(x => x.id === d.id); if (had && had.at >= d.at) continue; if (had) docs = docs.filter(x => x !== had); const at = d.at; d.id = /^[\w]+$/.test(d.id) ? d.id : uid(); await save(d); d.at = at || d.at; n++; }
  home(); toast(n ? `표 ${n}개를 불러왔습니다.` : '이미 모두 있는 표입니다.');
};

// ---- 화면 이동 ----
function route() {
  const id = location.hash.slice(1); if ($('dlg').open) shut(); doc = docs.find(d => d.id === id) || null;
  $('home').hidden = !!doc; $('edit').hidden = !doc; if (doc) draw(); else home(); scrollTo(0, 0);
}
const leave = () => { location.hash = ''; };
addEventListener('hashchange', route); $('back').onclick = leave; $('more').onclick = () => menu(doc);
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; draw(); });

// ---- 표 화면 ----
const cls = (c, v) => (C.isNum(c) && c.calc?.k !== 'no' ? 'n' : c.type === 'text' ? '' : 'c') + (c.calc?.k === 'low' && v === '부족' ? ' low' : '') + (c.calc?.k === 'dow' ? (v === '일' ? ' sun' : v === '토' ? ' sat' : '') : '') + (v === '휴무' ? ' off' : '') + (typeof v === 'number' && v < 0 ? ' neg' : '');
function draw() {
  $('nm').textContent = doc.title || '제목 없음'; document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); $('add').hidden = tab !== 'body';
  tab === 'body' ? paper() : form();
}
function paper() {
  const old = $('view').querySelector('.scroll')?.scrollLeft || 0, q = C.compute(doc), tot = Object.values(q.total).some(x => x != null), tl = doc.cols.findIndex(c => q.total[c.id] == null), [, dk, pl] = hex(doc), hc = doc.cols.find(c => c.id === doc.head && q.total[c.id] != null), dc = doc.cols.find(c => c.type === 'date');
  const nn = doc.cols.some(c => c.calc?.k === 'no'), rn = i => `<td class="rn c"><button aria-label="${i + 1}번째 줄 고치기">${i + 1}</button></td>`;
  const inf = doc.info.filter(x => x.k || x.v);
  $('view').innerHTML = `<div class="in"><div class="paper" style="--dk:#${dk};--pl:#${pl}">
  <button class="pt" id="pt">${esc(doc.title || '제목 없음')}</button>
  ${inf.length ? `<button class="pi" id="pi" aria-label="기본 정보 입력">${inf.map(x => `<span>${esc(x.k)}</span><span>${esc(x.v) || '&nbsp;'}</span>`).join('')}</button>` : ''}
  ${hc ? `<div class="ph"><b>총 ${esc(hc.t)}</b><span>${C.show(hc, q.total[hc.id])}${C.fmtOf(hc) === 'won' ? '원' : ''}</span></div>` : ''}
  <div class="scroll"><table class="pg"><thead><tr>${nn ? '' : '<th>줄</th>'}${doc.cols.map(c => `<th>${esc(c.t)}</th>`).join('')}</tr></thead>
  <tbody>${q.cells.map((r, i) => `<tr data-r="${i}">${nn ? '' : rn(i)}${doc.cols.map(c => c.calc?.k === 'no' ? rn(i) : `<td class="${cls(c, r[c.id])}">${esc(C.show(c, r[c.id]))}</td>`).join('')}</tr>`).join('')}</tbody>
  ${tot && q.rows.length ? `<tfoot><tr>${nn ? '' : '<td></td>'}${doc.cols.map((c, j) => `<td class="${q.total[c.id] != null ? 'n' : 'c'}">${q.total[c.id] != null ? C.show(c, q.total[c.id]) : j === tl ? '합계' : ''}</td>`).join('')}</tr></tfoot>` : ''}</table></div>
  ${doc.note.trim() ? `<button class="nt" id="nt">${esc(doc.note)}</button>` : ''}</div></div>
  <div class="in">${doc.rows.length ? `<p class="sub" style="padding-top:8px">줄을 누르면 고칠 수 있습니다. 표는 옆으로 밀어서 보세요.</p>` : `<div class="em"><p>아직 내용이 없습니다.<br>아래 ‘한 줄 추가’를 눌러 시작하세요.</p></div>`}
  <div class="row" style="margin-top:10px">${dc ? '<button class="bt" id="mon">한 달 날짜 채우기</button>' : ''}${doc.rows.length ? '' : '<button class="bt" id="smp">예시로 채워 보기</button>'}</div></div>`;
  $('view').querySelector('.scroll').scrollLeft = old;
  $('pt').onclick = basics; if ($('pi')) $('pi').onclick = basics; if ($('nt')) $('nt').onclick = basics;
  $('view').querySelectorAll('[data-r]').forEach(t => t.onclick = () => row(+t.dataset.r));
  if ($('mon')) $('mon').onclick = () => month(dc);
  if ($('smp')) $('smp').onclick = () => { const ids = new Set(doc.cols.map(c => c.id)); doc.rows = C.samples(doc.tpl).map(r => Object.fromEntries(Object.entries(r).filter(([k]) => ids.has(k)))); save(); draw(); toast('예시입니다. 줄을 눌러 고치거나 지우세요.'); };
}
function basics() {
  sheet('제목과 기본 정보', `<label class="l" for="ti">제목</label><input class="fd" id="ti" value="${esc(doc.title)}" maxlength="80">
  ${doc.info.map((x, i) => `<label class="l" for="i${i}">${esc(x.k || '항목')}</label><input class="fd" id="i${i}" value="${esc(x.v)}">`).join('')}
  <label class="l" for="no">아래쪽 안내 문구</label><textarea class="fd" id="no">${esc(doc.note)}</textarea><button class="cta foot" style="width:100%" id="ok">완료</button>`, () => draw());
  $('ti').oninput = e => { doc.title = e.target.value; save(); }; $('no').oninput = e => { doc.note = e.target.value; save(); };
  doc.info.forEach((x, i) => $('i' + i).oninput = e => { x.v = e.target.value; save(); }); $('ok').onclick = () => $('dlg').close();
}
function month(dc) {
  sheet('한 달 날짜 채우기', `<p class="sub">고른 달의 모든 날짜를 한 줄씩 만듭니다. 이미 있는 날짜는 건너뜁니다.</p><label class="l" for="mo">달</label><input class="fd" type="month" id="mo" value="${C.today().slice(0, 7)}"><button class="cta foot" style="width:100%" id="ok">채우기</button>`);
  $('ok').onclick = () => { const m = /^(\d{4})-(\d\d)$/.exec($('mo').value); if (!m) return toast('달을 골라 주세요.'); const n = new Date(Date.UTC(+m[1], +m[2], 0)).getUTCDate(), had = new Set(doc.rows.map(r => r[dc.id])); let k = 0;
    for (let i = 1; i <= n; i++) { const s = `${m[0]}-${String(i).padStart(2, '0')}`; if (!had.has(s)) { doc.rows.push({ [dc.id]: s }); k++; } }
    doc.rows = doc.rows.map((r, i) => [r, i]).sort((a, b) => (a[0][dc.id] || '9').localeCompare(b[0][dc.id] || '9') || a[1] - b[1]).map(x => x[0]);
    save(); shut(); draw(); toast(k ? `날짜 ${k}줄을 넣었습니다.` : '이미 모두 있는 날짜입니다.'); };
}

// ---- 한 줄 입력 ----
const comma = v => { const n = C.num(v); return n === '' ? '' : n.toLocaleString('ko-KR', { maximumFractionDigits: 6 }); };
const full = r => doc.cols.some(c => !c.calc && c.type !== 'date' && String(r[c.id] ?? '').trim() !== '');
function row(i) {
  const fresh = i == null; let r = fresh ? {} : doc.rows[i], put = !fresh;
  if (fresh) for (const c of doc.cols) if (c.type === 'date') r[c.id] = doc.rows.at(-1)?.[c.id] || C.today();
  const keep = () => { if (!put && full(r)) { doc.rows.push(r); put = true; i = doc.rows.length - 1; } if (put) save(); };
  const small = doc.cols.filter(c => c.type === 'pick').length > 4 ? ' s' : '';
  const field = c => {
    const id = 'f-' + c.id, v = r[c.id] ?? '', l = `<label class="l" for="${id}">${esc(c.t)}${c.type === 'won' ? ' <small>원</small>' : c.type === 'pct' ? ' <small>%</small>' : ''}</label>`;
    if (c.calc) return '';
    if (c.type === 'pick') { const o = c.opts || []; return `<div class="l">${esc(c.t)}</div><div class="chips${small}" role="group" aria-label="${esc(c.t)}">${(v && !o.includes(v) ? [...o, v] : o).map(x => `<button data-c="${c.id}" data-v="${esc(x)}" aria-pressed="${x === v}">${esc(x)}</button>`).join('')}</div>`; }
    if (c.type === 'date') return `${l}<input class="fd" type="date" id="${id}" value="${esc(v)}">`;
    if (C.isNum(c)) return `${l}<div class="num"><input class="fd" id="${id}" inputmode="decimal" autocomplete="off" value="${esc(comma(c.type === 'pct' && v !== '' ? +(C.num(v) * 100).toFixed(6) : v))}"><button class="bt" data-pm="${c.id}" aria-label="${esc(c.t)} 더하기 빼기 바꾸기">＋/−</button></div>`;
    return `${l}<input class="fd" id="${id}" autocomplete="off" value="${esc(v)}" list="l-${c.id}"><datalist id="l-${c.id}">${[...new Set(doc.rows.map(x => x[c.id]).filter(Boolean))].slice(0, 30).map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
  };
  const calc = doc.cols.filter(c => c.calc && c.calc.k !== 'no');
  sheet(fresh ? '새 줄' : `${i + 1}번째 줄`, `${doc.cols.map(field).join('')}<div class="auto" id="au" ${calc.length ? '' : 'hidden'}></div>
  <div class="row foot">${fresh ? '' : '<button class="bt red" id="rd">이 줄 삭제</button><button class="bt" id="ru">위로</button><button class="bt" id="rn">아래로</button>'}<button class="cta" id="nx">${fresh ? '저장하고 다음 줄' : '완료'}</button></div>`, () => draw());
  if (fresh) $('dx').textContent = '완료';
  const live = () => { const t = { ...doc, rows: put ? doc.rows : [...doc.rows, r] }, o = C.compute(t).cells[put ? i : t.rows.length - 1]; $('au').innerHTML = calc.map(c => `<div><span>${esc(c.t)}</span><b>${esc(C.show(c, o[c.id])) || '–'}</b></div>`).join(''); };
  const set = (c, v) => { r[c.id] = v; keep(); live(); };
  for (const c of doc.cols) { const el = $('f-' + c.id); if (!el) continue;
    if (C.isNum(c)) { const rd = () => { const n = C.num(el.value); set(c, c.type === 'pct' && n !== '' ? +(n / 100).toFixed(8) : n); }; el.oninput = rd; el.onblur = () => { el.value = comma(el.value); }; el.onfocus = () => { el.value = el.value.replace(/,/g, ''); setTimeout(() => el.select?.(), 0); }; on(`[data-pm="${c.id}"]`, () => { const n = C.num(el.value); if (n !== '') { el.value = comma(-n); rd(); } }); }
    else el.oninput = () => set(c, el.value); }
  on('[data-v]', ({ c, v }, b) => { const o = r[c] === v ? '' : v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b && o !== '')); set(doc.cols.find(x => x.id === c), o); });
  $('db').onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); const a = [...$('db').querySelectorAll('input')], n = a[a.indexOf(e.target) + 1]; n ? n.focus() : e.target.blur(); } };
  $('nx').onclick = () => { if (!fresh) return $('dlg').close(); if (!put) { if (!doc.cols.some(c => !c.calc && r[c.id])) return toast('내용을 입력해 주세요.'); if (!full(r)) { if (!doc.cols.every(c => c.calc || c.type === 'date')) return toast('내용을 입력해 주세요.'); doc.rows.push(r); save(); } } draw(); row(); toast('저장했습니다. 다음 줄을 입력하세요.'); };
  if (!fresh) {
    const mv = k => { const j = i + k; if (j < 0 || j >= doc.rows.length) return; [doc.rows[i], doc.rows[j]] = [doc.rows[j], doc.rows[i]]; i = j; save(); $('dt').textContent = `${i + 1}번째 줄`; live(); draw(); };
    $('ru').onclick = () => mv(-1); $('rn').onclick = () => mv(1);
    $('rd').onclick = () => { doc.rows.splice(i, 1); save(); shut(); draw(); toast('줄을 지웠습니다.'); };
  }
  live();
}
$('add').onclick = () => row();

// ---- 서식 바꾸기 ----
const KIND = { text: '글자', num: '숫자', won: '금액', pct: '퍼센트', date: '날짜', pick: '고르기', calc: '자동 계산' };
const users = id => doc.cols.filter(c => C.refs(c).includes(id));
function form() {
  const grp = doc.cols.filter(c => ['text', 'pick'].includes(c.type)), nums = doc.cols.filter(c => C.isNum(c) && ['sum', 'expr', 'avg'].includes(c.tot) && c.calc?.k !== 'no');
  $('view').innerHTML = `<div class="in"><h3>색</h3><div class="box"><div class="sw">${Object.entries(C.COLOR).map(([k, v]) => `<button data-k="${k}" aria-pressed="${doc.color === k}"><i style="background:#${v[1]}"></i>${v[0]}</button>`).join('')}</div></div>
  <h3>열 <span class="sub">누르면 이름과 종류를 바꿀 수 있습니다</span></h3><div class="box">${doc.cols.map((c, i) => `<div class="cl"><button data-e="${i}"><b>${esc(c.t)}</b><span class="sub">${c.calc ? '자동 계산: ' + esc(C.words(doc, c)) : KIND[c.type] + (c.opts ? ': ' + esc(c.opts.join(', ')) : '')}</span></button><button class="mv" data-m="${i},-1" aria-label="${esc(c.t)} 앞으로" ${i ? '' : 'disabled'}>▲</button><button class="mv" data-m="${i},1" aria-label="${esc(c.t)} 뒤로" ${i < doc.cols.length - 1 ? '' : 'disabled'}>▼</button></div>`).join('')}</div>
  <button class="bt" id="ca" style="width:100%;margin:-10px 0 22px">+ 열 추가</button>
  <h3>위쪽 기본 정보</h3><div class="box">${doc.info.map((x, i) => `<div class="cl"><button data-i="${i}"><b>${esc(x.k || '이름 없음')}</b></button><button class="mv red" data-x="${i}" aria-label="${esc(x.k)} 지우기">✕</button></div>`).join('') || '<p class="sub" style="padding:10px 0">없음</p>'}</div>
  <button class="bt" id="ia" style="width:100%;margin:-10px 0 22px">+ 기본 정보 추가</button>
  <h3>엑셀 파일 설정</h3><div class="box">
  <div class="op"><label for="bl">빈 줄 더 넣기</label><select class="fd" id="bl">${[...new Set([0, 3, 5, 8, 10, 20, 50, doc.blank])].sort((a, b) => a - b).map(n => `<option value="${n}" ${n === doc.blank ? 'selected' : ''}>${n ? n + '줄' : '안 넣기'}</option>`).join('')}</select></div>
  ${nums.length ? `<div class="op"><label for="hd">위쪽에 크게 보여 줄 합계</label><select class="fd" id="hd"><option value="">없음</option>${nums.map(c => `<option value="${c.id}" ${c.id === doc.head ? 'selected' : ''}>${esc(c.t)}</option>`).join('')}</select></div>` : ''}
  ${grp.length && nums.length ? `<div class="op"><label for="by">항목별 합계 시트</label><select class="fd" id="by"><option value="">없음</option>${grp.map(c => `<option value="${c.id}" ${doc.sumSheet && c.id === doc.by ? 'selected' : ''}>${esc(c.t)}별</option>`).join('')}</select></div>` : ''}</div></div>`;
  const V = (s, f) => $('view').querySelectorAll(s).forEach(b => b.onclick = () => f(b.dataset));
  V('[data-k]', ({ k }) => { doc.color = k; save(); draw(); }); V('[data-e]', ({ e }) => column(+e)); V('[data-m]', ({ m }) => { const [i, k] = m.split(',').map(Number), [c] = doc.cols.splice(i, 1); doc.cols.splice(i + k, 0, c); save(); draw(); });
  V('[data-i]', ({ i }) => label(+i)); V('[data-x]', ({ x }) => { const q = doc.info[x], go = () => { doc.info.splice(doc.info.indexOf(q), 1); save(); draw(); }; q.v ? sure('기본 정보를 지울까요?', `‘${q.k}’에 적은 내용 ‘${q.v}’도 함께 지워집니다.`, '지우기', go) : go(); });
  $('ca').onclick = () => column(); $('ia').onclick = () => label();
  $('bl').onchange = e => { doc.blank = +e.target.value; save(); }; if ($('hd')) $('hd').onchange = e => { doc.head = e.target.value; save(); }; if ($('by')) $('by').onchange = e => { doc.sumSheet = !!e.target.value; if (e.target.value) doc.by = e.target.value; save(); };
}
function label(i) {
  sheet(i == null ? '기본 정보 추가' : '이름 바꾸기', `<label class="l" for="lk">이름</label><input class="fd" id="lk" maxlength="30" placeholder="예: 담당자" value="${esc(i == null ? '' : doc.info[i].k)}"><button class="cta foot" style="width:100%" id="ok">저장</button>`);
  $('ok').onclick = () => { const k = $('lk').value.trim(); if (!k) return toast('이름을 입력해 주세요.'); i == null ? doc.info.push({ k, v: '' }) : doc.info[i].k = k; save(); shut(); draw(); };
}
const simple = c => c.calc?.k === 'expr' && /^\{([^}]+)\}([-+*/])(?:\{([^}]+)\}|(\d+(?:\.\d+)?))$/.exec(c.calc.x);
function column(i) {
  const c = i == null ? { id: 'c' + uid(), t: '', type: 'text', w: 14, tot: 'sum' } : structuredClone(doc.cols[i]), m = simple(c), locked = !!c.calc && !m;
  const q = { a: m?.[1] || '', op: m?.[2] || '*', b: m?.[3] || (m?.[4] ? '#' : ''), n: m?.[4] || '', fmt: c.fmt && c.fmt !== 'text' ? c.fmt : 'won' };
  const uses = (x, id) => x.id === id || C.refs(x).some(y => { const z = doc.cols.find(k => k.id === y); return z && uses(z, id); }), ns = doc.cols.filter(x => C.isNum(x) && !uses(x, c.id) && x.calc?.k !== 'no');
  const sel = (id, v, o) => `<select class="fd" id="${id}">${o.map(([a, b]) => `<option value="${a}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`;
  const paint = () => {
    const nm = $('cn')?.value ?? c.t, isN = ['num', 'won', 'pct', 'calc'].includes(c.type) && !(locked && c.fmt === 'text') && c.calc?.k !== 'no';
    sheet(i == null ? '열 추가' : '열 고치기', `<label class="l" for="cn">이름</label><input class="fd" id="cn" maxlength="30" placeholder="예: 담당자" value="${esc(nm)}">
    ${locked ? `<div class="auto">자동으로 계산되는 열입니다.<br><b>${esc(C.words(doc, c))}</b></div>` : `<div class="l">종류</div><div class="chips">${Object.entries(KIND).filter(([k]) => k !== 'calc' || ns.length).map(([k, t]) => `<button data-k="${k}" aria-pressed="${c.type === k}">${t}</button>`).join('')}</div>`}
    ${c.type === 'pick' ? `<label class="l" for="co">고를 항목 <small>쉼표로 나눠 적으세요</small></label><input class="fd" id="co" placeholder="예: 대기, 진행, 완료" value="${esc((c.opts || []).join(', '))}">` : ''}
    ${c.type === 'calc' && !locked ? `<label class="l" for="qa">계산</label><div style="display:grid;gap:8px">${sel('qa', q.a, [['', '열 고르기'], ...ns.map(x => [x.id, x.t])])}${sel('qo', q.op, [['+', '더하기 ＋'], ['-', '빼기 −'], ['*', '곱하기 ×'], ['/', '나누기 ÷']])}${sel('qb', q.b, [['', '열 고르기'], ...ns.map(x => [x.id, x.t]), ['#', '숫자 직접 입력']])}${q.b === '#' ? `<input class="fd" id="qn" inputmode="decimal" aria-label="계산할 숫자" placeholder="예: 1.1" value="${esc(q.n)}">` : ''}</div><label class="l" for="qf">결과 모양</label>${sel('qf', q.fmt, [['won', '금액 (1,000)'], ['num', '숫자 (1,000.5)'], ['pct', '퍼센트 (10.0%)']])}` : ''}
    ${isN ? `<label class="l" for="ct">맨 아래 합계 줄</label>${sel('ct', c.tot || '', [['sum', '모두 더하기'], ['avg', '평균'], ...(locked || (c.type === 'calc') ? [['expr', '합계끼리 다시 계산']] : []), ['', '비워 두기']])}` : ''}
    <label class="l" for="cw">너비</label>${sel('cw', [9, 14, 20, 28].reduce((a, b) => Math.abs(b - c.w) < Math.abs(a - c.w) ? b : a), [[9, '좁게'], [14, '보통'], [20, '넓게'], [28, '아주 넓게']])}
    <div class="row foot">${i == null ? '' : '<button class="bt red" id="cd">열 삭제</button>'}<button class="cta" id="ok">저장</button></div>`);
    const w0 = $('cw').value; read = () => { c.t = $('cn').value.trim(); if ($('co')) c.opts = [...new Set($('co').value.split(/[,，\n]/).map(s => s.trim()).filter(Boolean))]; if ($('qa')) { q.a = $('qa').value; q.op = $('qo').value; q.b = $('qb').value; q.fmt = $('qf').value; if ($('qn')) q.n = $('qn').value; } if ($('ct')) c.tot = $('ct').value; if ($('cw').value !== w0) c.w = +$('cw').value; };
    on('[data-k]', ({ k }) => { read(); if (k === 'calc' && c.type !== 'calc') c.tot = 'sum'; c.type = k; c.tot ??= 'sum'; paint(); });
    if ($('qb')) $('qb').onchange = () => { read(); paint(); }; if ($('qf')) $('qf').onchange = () => { read(); c.tot = q.fmt === 'pct' ? 'expr' : c.tot === 'expr' ? 'sum' : c.tot; paint(); };
    $('ok').onclick = done; if ($('cd')) $('cd').onclick = drop;
  };
  let read;
  const done = () => {
    read(); if (!c.t) return toast('열 이름을 입력해 주세요.');
    if (c.type === 'pick' && !c.opts?.length) return toast('고를 항목을 하나 이상 적어 주세요.');
    if (c.type !== 'pick') delete c.opts;
    if (!locked) { if (c.type === 'calc') { const n = C.num(q.n); if (!q.a || !q.b || (q.b === '#' && (n === '' || n < 0))) return toast('계산할 열이나 숫자를 모두 골라 주세요.'); c.fmt = q.fmt; c.calc = { k: 'expr', x: `{${q.a}}${q.op}${q.b === '#' ? n : `{${q.b}}`}` }; } else { delete c.calc; delete c.fmt; } }
    const o = i == null ? null : doc.cols[i], u = o ? users(c.id) : [];
    if (o && C.isNum(o) && !C.isNum(c) && u.length) return toast(`‘${u[0].t}’ 계산에 쓰이는 열이라 숫자여야 합니다.`);
    if (o && o.type === 'date' && c.type !== 'date' && u.length) return toast(`‘${u[0].t}’ 계산에 쓰이는 열이라 날짜여야 합니다.`);
    if (o && o.type !== c.type && !c.calc) for (const r of doc.rows) { const v = r[c.id]; if (v == null || v === '') continue; r[c.id] = c.type === 'date' ? (C.day(String(v)) != null ? v : '') : C.isNum(c) ? C.num(v) : String(v); }
    if (c.type === 'calc' && c.tot === 'expr' && !C.canTotal({ cols: doc.cols }, c)) c.tot = '', toast('재료가 되는 열에 합계가 없어 합계 칸은 비워 둡니다.');
    o ? doc.cols[i] = c : doc.cols.push(c); save(); shut(); draw();
  };
  const drop = () => {
    const u = users(c.id).filter(x => x.calc.k !== 'cnt'); if (u.length) return toast(`‘${u[0].t}’ 계산에 쓰이는 열입니다. 그 열을 먼저 지워 주세요.`);
    if (doc.cols.length === 1) return toast('열은 하나 이상 있어야 합니다.');
    const go = () => { doc.cols.splice(i, 1); for (const x of doc.cols) if (x.calc?.k === 'cnt') x.calc.cols = x.calc.cols.filter(y => y !== c.id); doc.cols = doc.cols.filter(x => x.calc?.k !== 'cnt' || x.calc.cols.length); doc.rows.forEach(r => delete r[c.id]); if (doc.head === c.id) doc.head = ''; if (doc.by === c.id) { doc.by = ''; doc.sumSheet = false; } save(); if ($('dlg').open) shut(); draw(); };
    const n = doc.cols[i].calc ? 0 : doc.rows.filter(r => r[c.id] != null && r[c.id] !== '').length; n ? sure('열을 삭제할까요?', `‘${doc.cols[i].t}’ 열에 적은 내용 ${n}칸도 함께 지워집니다.`, '삭제', go) : go();
  };
  paint();
}

// ---- 내보내기: 아이폰에서는 공유 창, 그 밖에서는 내려받기 ----
async function give(name, data, type) {
  name = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '-'); const f = new File([data], name, { type });
  if (navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3);
}
$('out').onclick = () => { let b; try { b = C.book(doc, fflate.zipSync, fflate.strToU8); } catch (e) { console.error(e); return toast('엑셀 파일을 만들지 못했습니다.'); } give(`${doc.title.trim() || '표'} ${C.today()}.xlsx`, b, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); };

ready.then(route);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
