// 계산과 파일 읽기. 화면과 무관한 순수 로직.
const Logic = (() => {
  const RET = /환입|반품|취소|환불|회수|return|refund/i;
  const FIELDS = [
    { k: 'date', t: '판매일자', need: 1, w: ['판매일자', '판매일', '매출일', '주문일', '일자', '날짜', 'date'] },
    { k: 'store', t: '매장', w: ['매장명', '판매처명', '거래처명', '채널명', '매장', '판매처', '채널', '쇼핑몰', '거래처', 'store', 'channel'], not: /코드|code/i },
    { k: 'code', t: '품목코드', w: ['품목코드', '스타일코드', '상품코드', '제품코드', '품번', 'style no', 'sku', '바코드', '코드', 'code'], not: /매장|거래처|판매처|채널|store/i },
    { k: 'name', t: '상품명', w: ['스타일명', '상품명', '제품명', '품목명', '품명', 'style name', 'product', 'name'], not: /매장|거래처|판매처|코드/i },
    { k: 'cat', t: '분류', w: ['카테고리', '복종', '품종', '대분류', '분류', '아이템', 'category'], not: /코드/ },
    { k: 'ret', t: '환입수량', w: ['환입수량', '반품수량', '환입', '반품'], not: /금액|일|율|률|사유/ },
    { k: 'qty', t: '판매수량', need: 1, w: ['판매수량', '주문수량', '수량', 'qty', 'quantity'], not: /금액|환입|반품/ },
    { k: 'normal', t: '정상가', w: ['정상가금액', '정상금액', '정상판매금액', '정상가', '정가', '소비자가', '택가', 'tag'], not: /율|률/ },
    { k: 'sale', t: '실판가', need: 1, w: ['실판가금액', '실판매금액', '실판금액', '실판매가', '실판가', '실매출', '결제금액', '판매금액', '매출금액', '매출액', '판매가', '매출', 'sales', 'amount'], not: /율|률|일|정상/ },
    { k: 'type', t: '판매/환입 구분', w: ['판매구분', '매출구분', '거래구분', '구분', '유형', '상태', 'type'] },
  ];
  const nrm = s => String(s ?? '').replace(/[\s_()\[\]\/·.-]/g, '').toLowerCase();

  function num(v) {
    if (typeof v === 'number') return v;
    let s = String(v ?? '').trim(); if (!s) return 0;
    const neg = /^\(.*\)$|^[-−△▲]/.test(s);
    const n = parseFloat(s.replace(/[^\d.]/g, ''));
    return isNaN(n) ? 0 : neg ? -n : n;
  }
  const ymd = (y, m, d) => {
    y = +y; m = +m; d = +d; if (y < 100) y += 2000;
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
    return Date.UTC(y, m - 1, d) / 864e5;
  };
  // 날짜는 모두 '1970-01-01 이후 일수'로 다룬다.
  function day(v, d1904) {
    if (v === '' || v == null) return null;
    const s = String(v).trim();
    let m = s.match(/^(\d{4})(\d{2})(\d{2})$/); if (m) return ymd(m[1], m[2], m[3]);
    if (/^\d+(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) return Math.floor(+s) - 25569 + (d1904 ? 1462 : 0);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return ymd(m[3], m[1], m[2]);
    m = s.match(/^(\d{4}|\d{2})\s*[.\-\/년]\s*(\d{1,2})\s*[.\-\/월]\s*(\d{1,2})/); if (m) return ymd(m[1], m[2], m[3]);
    return null;
  }

  function findHead(grid) {
    let best = 0, bs = -1;
    grid.slice(0, 30).forEach((r, i) => {
      const s = FIELDS.filter(f => (r || []).some(c => f.w.some(w => w.length > 1 && nrm(c).includes(nrm(w)) && nrm(c).length < 20))).length;
      if (s > bs) { bs = s; best = i; }
    });
    return { row: best, score: bs };
  }
  function guess(grid, head) {
    const h = (grid[head] || []).map(nrm), used = new Set(), col = {};
    const body = grid.slice(head + 1, head + 400);
    for (const f of FIELDS) {
      col[f.k] = -1;
      search: for (const exact of [true, false]) for (const w of f.w) {
        const i = h.findIndex((x, j) => x && !used.has(j) && (exact ? x === nrm(w) : x.includes(nrm(w))) && !(f.not && f.not.test(x)));
        if (i < 0) continue;
        if (f.k === 'type' && !body.some(r => RET.test(r[i] ?? ''))) continue;
        col[f.k] = i; used.add(i); break search;
      }
    }
    // 정상가를 지정하지 않으면 할인율은 계산하지 않는다. '금액'이 아닌 이름은 단가로 추정한다.
    const unit = k => col[k] >= 0 && !/금액|매출|액$|amount|sales|합계|총/.test(h[col[k]]);
    return { head, col, unit: { normal: unit('normal'), sale: unit('sale') } };
  }
  const signature = (grid, map) => (grid[map.head] || []).map(nrm).join('|');

  function build(grid, map, d1904) {
    const c = map.col, out = []; let skip = 0;
    const get = (r, k) => c[k] >= 0 ? r[c[k]] : '';
    const txt = (r, k) => String(get(r, k) ?? '').trim();
    for (let i = map.head + 1; i < grid.length; i++) {
      const r = grid[i]; if (!r || !r.some(x => x !== '' && x != null)) continue;
      const d = day(get(r, 'date'), d1904);
      if (d == null) { skip++; continue; }
      let q = num(get(r, 'qty')), n = num(get(r, 'normal')), a = num(get(r, 'sale')), s, x;
      if (c.ret >= 0) {
        s = q; x = Math.abs(num(get(r, 'ret')));
        if (map.unit.normal) n *= s - x; if (map.unit.sale) a *= s - x;
      } else {
        const back = RET.test(txt(r, 'type')) || q < 0;
        const aq = Math.abs(q);
        if (map.unit.normal) n = Math.abs(n) * aq; if (map.unit.sale) a = Math.abs(a) * aq;
        s = back ? 0 : q; x = back ? aq : 0;
        if (back) { n = -Math.abs(n); a = -Math.abs(a); }
      }
      if (!s && !x && !n && !a) { skip++; continue; }
      const code = txt(r, 'code'), name = txt(r, 'name');
      out.push({ d, st: txt(r, 'store') || '매장 미지정', id: code || name || '상품 미지정', code, name: name || code || '상품 미지정', cat: txt(r, 'cat') || '미분류', s, r: x, n, a });
    }
    return { rows: out, skip };
  }

  const D = d => new Date(d * 864e5);
  const md = d => (D(d).getUTCMonth() + 1) + '.' + D(d).getUTCDate();
  const full = d => D(d).getUTCFullYear() + '.' + String(D(d).getUTCMonth() + 1).padStart(2, '0') + '.' + String(D(d).getUTCDate()).padStart(2, '0');
  const monday = d => d - (D(d).getUTCDay() + 6) % 7;
  function isoWeek(mon) { const thu = mon + 3, y = D(thu).getUTCFullYear(); return { y, w: Math.floor((thu - Date.UTC(y, 0, 1) / 864e5) / 7) + 1 }; }

  function periods(rows, unit) {
    if (!rows.length) return [];
    let lo = Infinity, hi = -Infinity; for (const r of rows) { if (r.d < lo) lo = r.d; if (r.d > hi) hi = r.d; }
    const out = [];
    if (unit === 'w') for (let m = monday(lo); m <= hi; m += 7) { const k = isoWeek(m); out.push({ a: m, b: m + 6, y: k.y, s: k.w + '주', t: `${k.w}주차 (${md(m)}–${md(m + 6)})` }); }
    else for (let y = D(lo).getUTCFullYear(), m = D(lo).getUTCMonth(); ;) {
      const a = Date.UTC(y, m, 1) / 864e5; if (a > hi) break;
      out.push({ a, b: Date.UTC(y, m + 1, 1) / 864e5 - 1, y, s: (m + 1) + '월', t: `${y}년 ${m + 1}월` }); if (++m > 11) { m = 0; y++; }
    }
    if (unit === 'w' && out[0].y !== out[out.length - 1].y) out.forEach(p => p.t = `${p.y}년 ` + p.t);
    out.lo = lo; out.hi = hi; return out;
  }

  const zero = () => ({ s: 0, r: 0, n: 0, a: 0, c: 0 });
  const add = (t, x) => { t.s += x.s; t.r += x.r; t.n += x.n; t.a += x.a; t.c++; return t; };
  const sum = rows => fin(rows.reduce(add, zero()));
  function fin(t) { t.q = t.s - t.r; t.disc = t.n ? 1 - t.a / t.n : null; t.rate = t.s ? t.r / t.s : null; t.avg = t.q > 0 ? t.a / t.q : null; return t; }
  function group(rows, key) { const m = new Map(); for (const r of rows) { const k = r[key]; let g = m.get(k); if (!g) m.set(k, g = Object.assign(zero(), { k, name: r.name, code: r.code, cat: r.cat })); add(g, r); } m.forEach(fin); return m; }
  const change = (c, p) => p ? (c - p) / Math.abs(p) : null;
  function rank(m, by) {
    const l = [...m.values()].sort((x, y) => y[by] - x[by] || y.a - x.a || (x.k < y.k ? -1 : 1));
    l.forEach((g, i) => g.rank = i + 1); return l;
  }

  // ---- xlsx 읽기 (압축 해제 함수는 밖에서 받는다) ----
  function xlsx(files) {
    const dec = new TextDecoder(), T = (n, t) => [...n.getElementsByTagNameNS('*', t)];
    const xml = p => files[p] ? new DOMParser().parseFromString(dec.decode(files[p]), 'application/xml') : null;
    const att = (e, n) => e.getAttribute(n) ?? [...e.attributes].find(a => a.localName === n)?.value;
    const rid = e => [...e.attributes].find(a => a.localName === 'id' && a.name.includes(':'))?.value || e.getAttribute('id');
    const abs = (from, to) => { if (to[0] === '/') return to.slice(1); const s = from.split('/').slice(0, -1); for (const x of to.split('/')) x === '..' ? s.pop() : x !== '.' && s.push(x); return s.join('/'); };
    const rels = p => { const i = p.lastIndexOf('/'), x = xml(p.slice(0, i) + '/_rels' + p.slice(i) + '.rels'), o = {}; if (x) T(x, 'Relationship').forEach(r => o[r.getAttribute('Id')] = { t: r.getAttribute('Type'), p: r.getAttribute('TargetMode') === 'External' ? '' : abs(p, r.getAttribute('Target')) }); return o; };
    const str = n => T(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
    const wb = xml('xl/workbook.xml'); if (!wb) throw Error('엑셀 파일 구조를 읽을 수 없습니다.');
    const wr = rels('xl/workbook.xml'), ss = xml('xl/sharedStrings.xml'), sst = ss ? T(ss, 'si').map(str) : [];
    const pr = T(wb, 'workbookPr')[0], d1904 = /^(1|true)$/.test(pr?.getAttribute('date1904') || '');
    const colOf = ref => { let n = 0; for (const ch of ref) { const c = ch.charCodeAt(0); if (c < 65) break; n = n * 26 + c - 64; } return n - 1; };
    // 셀 안에 넣은 이미지(Excel 365)
    let cellImg = () => null;
    const meta = xml('xl/metadata.xml'), rv = xml('xl/richData/rdrichvalue.xml'), rr = xml('xl/richData/richValueRel.xml');
    if (meta && rv && rr) {
      const vm = T(T(meta, 'valueMetadata')[0] || meta, 'rc').map(x => +x.getAttribute('v')), fut = T(meta, 'rvb').map(x => +x.getAttribute('i'));
      const vals = T(rv, 'rv').map(x => +(T(x, 'v')[0]?.textContent)), rl = T(rr, 'rel').map(rid), rx = rels('xl/richData/richValueRel.xml');
      cellImg = v => rx[rl[vals[fut[vm[v - 1]]]]]?.p || null;
    }
    const sheets = T(wb, 'sheet').map(s => {
      const p = wr[rid(s)]?.p, x = p && xml(p), grid = [], pics = [];
      if (x) {
        let ri = -1;
        for (const row of T(x, 'row')) {
          ri = row.getAttribute('r') ? +row.getAttribute('r') - 1 : ri + 1; const out = grid[ri] = []; let ci = -1;
          for (const c of row.children) {
            ci = c.getAttribute('r') ? colOf(c.getAttribute('r')) : ci + 1;
            const t = c.getAttribute('t'), v = [...c.children].find(e => e.localName === 'v')?.textContent, vm = c.getAttribute('vm');
            if (vm) { const f = cellImg(+vm); if (f) { pics.push({ row: ri, file: f }); continue; } }
            out[ci] = t === 's' ? sst[+v] ?? '' : t === 'inlineStr' ? str(c) : v == null ? '' : t === 'str' || t === 'd' ? v : t === 'e' ? '' : t === 'b' ? v === '1' : +v;
          }
          for (let i = 0; i < out.length; i++) out[i] ??= '';
        }
        for (let i = 0; i < grid.length; i++) grid[i] ??= [];
        for (const r of Object.values(rels(p))) if (/\/drawing$/.test(r.t)) {
          const dx = xml(r.p), dr = rels(r.p); if (!dx) continue;
          for (const an of [...T(dx, 'twoCellAnchor'), ...T(dx, 'oneCellAnchor')]) {
            const rw = T(an, 'row').map(e => +e.textContent), b = T(an, 'blip')[0], f = b && dr[att(b, 'embed')]?.p;
            if (f) pics.push({ row: rw.length > 1 ? Math.floor((rw[0] + rw[1]) / 2) : rw[0], file: f });
          }
        }
      }
      return { name: s.getAttribute('name'), grid, pics };
    });
    return { sheets, d1904 };
  }

  // ---- 예시 데이터 ----
  function sample() {
    let z = 7; const R = () => (z = (z * 16807) % 2147483647) / 2147483647;
    const P = [['TS', '상의', '풋볼 긴팔 티', 89000, '#24408a'], ['TS', '상의', '박스 로고 티', 59000, '#7d8a86'], ['TS', '상의', '페인트 로고 긴팔 티', 99000, '#d79aa5'], ['TS', '상의', '아치 로고 티', 59000, '#c33d35'], ['PT', '하의', '루즈핏 데님 팬츠', 189000, '#3b5470'], ['KN', '니트', '램스울 카디건', 109000, '#a9a384'], ['CP', '모자', '로고 캡', 59000, '#5a7ea8'], ['PT', '하의', '카고 팬츠', 169000, '#75704f'], ['KN', '니트', '케이블 니트 베스트', 129000, '#8d4a3c'], ['TS', '상의', '스트라이프 피케', 79000, '#2f7a63'], ['CP', '모자', '울 비니', 45000, '#363b40'], ['PT', '하의', '트랙 쇼츠', 69000, '#6d5a9a'], ['TS', '상의', '워시드 후디', 139000, '#9a9ea1'], ['TS', '상의', '크루 스웨트셔츠', 119000, '#d2b25a']];
    const S = [['온라인몰 A', .48], ['온라인몰 B', .7], ['편집숍 C', .85], ['성수점', .94], ['한남점', 1]];
    const g = [['판매일자', '매장명', '품목코드', '스타일명', '카테고리', '판매구분', '수량', '정상가금액', '실판가금액']];
    const d0 = Date.UTC(2026, 3, 10) / 864e5, d1 = Date.UTC(2026, 9, 20) / 864e5;
    for (let d = d0; d <= d1; d++) {
      const n = Math.floor((4 + 4 * Math.sin((d - d0) / 26) ** 2 + ((D(d).getUTCDay() % 6) ? 0 : 3)) * (.5 + R()));
      for (let i = 0; i < n; i++) {
        const j = Math.floor(P.length * R() ** 1.5), p = P[(j + Math.floor((d - d0) / 50)) % P.length], u = R(), st = S.find(s => u < s[1])[0];
        const q = R() < .12 ? 2 : 1, off = [0, 0, 0, .05, .1, .15][Math.floor(R() * 6)], code = p[0] + '26-' + (101 + P.indexOf(p));
        const line = (dd, t) => g.push([full(dd), st, code, p[2], p[1], t, q, p[3] * q, Math.round(p[3] * q * (1 - off) / 100) * 100]);
        line(d, '판매'); if (R() < .13) { const b = d + 3 + Math.floor(R() * 8); if (b <= d1) line(b, '환입'); }
      }
    }
    const art = {}; P.forEach((p, i) => art[p[0] + '26-' + (101 + i)] = [p[0], p[4]]);
    return { grid: g, art };
  }
  return { FIELDS, RET, num, day, findHead, guess, signature, build, periods, sum, group, change, rank, xlsx, sample, md, full, isoWeek, monday };
})();
if (typeof module !== 'undefined') module.exports = Logic;
