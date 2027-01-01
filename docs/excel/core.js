// 서식 정의, 계산, 엑셀 파일 만들기. 화면과 무관한 순수 로직.
const Core = (() => {
  // ---- 열 도우미 ----
  const T = (id, t, w = 14, o) => ({ id, t, type: 'text', w, ...o });
  const N = (id, t, w = 10, o) => ({ id, t, type: 'num', w, tot: 'sum', ...o });
  const W = (id, t, w = 14, o) => ({ id, t, type: 'won', w, tot: 'sum', ...o });
  const D = (id = 'date', t = '날짜', o) => ({ id, t, type: 'date', w: 13, ...o });
  const P = (id, t, opts, w = 11, o) => ({ id, t, type: 'pick', w, opts, ...o });
  const C = (id, t, x, fmt = 'won', w = 14, o) => ({ id, t, type: 'calc', w, fmt, tot: fmt === 'pct' ? 'expr' : 'sum', calc: { k: 'expr', x }, ...o });
  const DOW = { id: 'dow', t: '요일', type: 'calc', w: 7, fmt: 'text', calc: { k: 'dow', a: 'date' } };
  const SHIFT = ['오전', '오후', '종일', '휴무'];

  const TPL = [
    { id: 'daily', g: '매출·판매', t: '일일 매출표', d: '날짜별 매출과 목표 달성률', c: 'green', by: 'store', blank: 0,
      info: [['매장', ''], ['기간', '']],
      cols: [D(), DOW, W('goal', '목표매출'), W('sale', '실제매출'), C('rate', '달성률', '{sale}/{goal}', 'pct', 10), N('cnt', '판매건수'), C('avg', '건당금액', '{sale}/{cnt}', 'won', 13, { tot: 'expr' }), T('memo', '메모', 18)],
      s: [['date', 'goal', 'sale', 'cnt', 'memo'], [0, 800000, 920000, 23, '주말 행사'], [1, 500000, 430000, 11, ''], [2, 500000, 515000, 14, '']] },
    { id: 'store', g: '매출·판매', t: '매장별 매출 비교', d: '지난 기간과 비교한 증감률', c: 'green', blank: 3,
      info: [['기간', ''], ['작성자', '']],
      cols: [T('store', '매장', 18), N('qty', '판매수량'), W('now', '이번 매출'), W('last', '지난 매출'), C('diff', '증감액', '{now}-{last}'), C('rate', '증감률', '({now}-{last})/{last}', 'pct', 10), T('memo', '메모', 18)],
      s: [['store', 'qty', 'now', 'last', 'memo'], ['본점', 124, 6820000, 5900000, '신상품 입고'], ['온라인몰', 210, 9450000, 9980000, ''], ['2호점', 58, 3120000, 2400000, '']] },
    { id: 'item', g: '매출·판매', t: '상품별 판매 실적', d: '판매, 반품, 할인율 정리', c: 'green', by: 'cat', blank: 5,
      info: [['기간', ''], ['매장', '']],
      cols: [T('code', '품목코드', 14), T('name', '상품명', 22), P('cat', '분류', ['상의', '하의', '아우터', '잡화']), N('out', '판매수량'), N('ret', '반품수량'), C('net', '순판매', '{out}-{ret}', 'num', 9), W('norm', '정상가금액'), W('sale', '실판가금액'), C('disc', '할인율', '({norm}-{sale})/{norm}', 'pct', 10)],
      s: [['code', 'name', 'cat', 'out', 'ret', 'norm', 'sale'], ['TS-101', '기본 반팔 티셔츠', '상의', 42, 2, 1560000, 1248000], ['PT-204', '와이드 슬랙스', '하의', 18, 1, 1003000, 902700]] },
    { id: 'stock', g: '재고·발주', t: '재고 관리표', d: '남은 수량 계산, 부족하면 빨갛게', c: 'orange', by: 'cat', blank: 10,
      info: [['창고', ''], ['기준일', '']],
      cols: [T('name', '상품명', 22), P('cat', '분류', ['상의', '하의', '아우터', '잡화']), N('base', '기초재고'), N('in', '입고'), N('out', '출고'), C('left', '현재고', '{base}+{in}-{out}', 'num', 10), N('min', '최소재고', 10, { tot: '' }), { id: 'state', t: '상태', type: 'calc', w: 9, fmt: 'text', calc: { k: 'low', a: 'left', b: 'min' } }, W('cost', '단가', 12, { tot: '' }), C('amt', '재고금액', '{left}*{cost}')],
      s: [['name', 'cat', 'base', 'in', 'out', 'min', 'cost'], ['기본 반팔 티셔츠', '상의', 50, 30, 62, 20, 12000], ['와이드 슬랙스', '하의', 40, 0, 12, 15, 23000]] },
    { id: 'inout', g: '재고·발주', t: '입출고 기록', d: '날짜별 들어오고 나간 수량', c: 'orange', by: 'name', blank: 10,
      info: [['창고', ''], ['담당자', '']],
      cols: [D(), T('name', '상품명', 22), P('kind', '구분', ['입고', '출고', '반품', '조정']), N('in', '들어온 수량', 12), N('out', '나간 수량', 12), T('who', '거래처', 16), T('memo', '메모', 18)],
      s: [['date', 'name', 'kind', 'in', 'out', 'who', 'memo'], [0, '기본 반팔 티셔츠', '입고', 30, '', '한빛상사', ''], [0, '와이드 슬랙스', '출고', '', 12, '본점', '']] },
    { id: 'order', g: '재고·발주', t: '발주서', d: '거래처에 보내는 주문서', c: 'orange', blank: 8, head: 'sum',
      info: [['받는 곳', ''], ['발주일', '@today'], ['담당자', ''], ['연락처', ''], ['납기일', ''], ['납품 장소', '']],
      cols: [{ id: 'no', t: '번호', type: 'calc', w: 9, fmt: 'num', calc: { k: 'no', a: 'name' } }, T('name', '품목', 24), T('spec', '규격', 14), N('qty', '수량', 9), W('price', '단가', 12, { tot: '' }), C('sup', '공급가액', '{qty}*{price}'), C('tax', '부가세', 'round({qty}*{price}*0.1)', 'won', 12), C('sum', '합계', '{sup}+{tax}')],
      note: '위와 같이 발주합니다.',
      s: [['name', 'spec', 'qty', 'price'], ['기본 반팔 티셔츠', '화이트 / M', 30, 12000], ['와이드 슬랙스', '블랙 / 28', 20, 23000]] },
    { id: 'quote', g: '견적·거래', t: '견적서', d: '부가세까지 자동 계산', c: 'blue', blank: 8, head: 'sum',
      info: [['받는 분', ''], ['견적일', '@today'], ['상호', ''], ['사업자번호', ''], ['대표자', ''], ['연락처', ''], ['주소', ''], ['유효기간', '견적일로부터 30일']],
      cols: [{ id: 'no', t: '번호', type: 'calc', w: 9, fmt: 'num', calc: { k: 'no', a: 'name' } }, T('name', '품목', 24), T('spec', '규격', 14), N('qty', '수량', 9), W('price', '단가', 12, { tot: '' }), C('sup', '공급가액', '{qty}*{price}'), C('tax', '부가세', 'round({qty}*{price}*0.1)', 'won', 12), C('sum', '합계', '{sup}+{tax}')],
      note: '위와 같이 견적합니다.\n입금 계좌: ',
      s: [['name', 'spec', 'qty', 'price'], ['로고 디자인', '시안 3종', 1, 450000], ['명함 인쇄', '200매', 5, 18000]] },
    { id: 'deal', g: '견적·거래', t: '거래명세서', d: '납품한 품목과 금액', c: 'blue', blank: 8, head: 'sum',
      info: [['공급받는 자', ''], ['거래일', '@today'], ['공급자', ''], ['사업자번호', ''], ['대표자', ''], ['연락처', '']],
      cols: [D('date', '날짜'), T('name', '품목', 24), T('spec', '규격', 14), N('qty', '수량', 9), W('price', '단가', 12, { tot: '' }), C('sup', '공급가액', '{qty}*{price}'), C('tax', '부가세', 'round({qty}*{price}*0.1)', 'won', 12), C('sum', '합계', '{sup}+{tax}'), T('memo', '비고', 12)],
      note: '위 금액을 영수(청구)합니다.\n인수자: ',
      s: [['date', 'name', 'spec', 'qty', 'price', 'memo'], [0, '기본 반팔 티셔츠', '화이트 / M', 30, 12000, ''], [0, '와이드 슬랙스', '블랙 / 28', 20, 23000, '']] },
    { id: 'shift', g: '근무·일정·가계부', t: '주간 근무표', d: '오전, 오후, 휴무를 눌러서 입력', c: 'purple', blank: 2,
      info: [['매장', ''], ['기간', '']],
      cols: [T('name', '이름', 13), ...['월', '화', '수', '목', '금', '토', '일'].map((t, i) => P('d' + i, t, SHIFT, 9)), { id: 'days', t: '근무일수', type: 'calc', w: 10, fmt: 'num', tot: 'sum', calc: { k: 'cnt', cols: ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'], not: '휴무' } }, T('memo', '메모', 14)],
      s: [['name', 'd0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'], ['김하나', '오전', '오전', '휴무', '오후', '오후', '종일', '휴무'], ['이두리', '오후', '오후', '오전', '휴무', '오전', '휴무', '종일']] },
    { id: 'plan', g: '근무·일정·가계부', t: '월간 일정표', d: '한 달 날짜를 한 번에 채우기', c: 'purple', blank: 0,
      info: [['이름', ''], ['기간', '']],
      cols: [D(), DOW, T('time', '시간', 10), T('what', '일정', 26), T('where', '장소', 16), P('done', '상태', ['예정', '완료', '취소'], 9), T('memo', '메모', 18)],
      s: [['date', 'time', 'what', 'where', 'done'], [0, '10:00', '거래처 미팅', '사무실', '예정'], [1, '14:00', '신상품 촬영', '스튜디오', '예정']] },
    { id: 'money', g: '근무·일정·가계부', t: '가계부', d: '잔액과 분류별 합계 자동', c: 'purple', by: 'cat', sumSheet: true, blank: 10,
      info: [['기간', ''], ['이름', '']],
      cols: [D(), P('cat', '분류', ['급여', '식비', '교통', '주거', '쇼핑', '의료', '기타']), T('what', '내용', 22), W('in', '수입'), W('out', '지출'), { id: 'left', t: '잔액', type: 'calc', w: 14, fmt: 'won', tot: 'expr', calc: { k: 'run', p: 'in', m: 'out' } }, P('pay', '결제', ['카드', '현금', '이체'], 9), T('memo', '메모', 16)],
      s: [['date', 'cat', 'what', 'in', 'out', 'pay'], [0, '급여', '월급', 2800000, '', '이체'], [1, '식비', '장보기', '', 64300, '카드'], [1, '교통', '교통카드 충전', '', 50000, '카드']] },
    { id: 'free', g: '직접 만들기', t: '빈 표', d: '열을 마음대로 정하기', c: 'gray', blank: 5, info: [],
      cols: [T('a', '항목', 20), N('b', '수량'), T('c', '메모', 20)], s: [['a', 'b', 'c'], ['첫 번째 항목', 3, ''], ['두 번째 항목', 5, '']] },
  ];
  const COLOR = { green: ['초록', '1F6B4E', 'E6F2EC'], blue: ['파랑', '2447A8', 'E8EDFA'], orange: ['주황', 'A8501A', 'FBEFE5'], purple: ['보라', '5B3F99', 'EFEAF8'], pink: ['분홍', 'A83262', 'FBE9F0'], gray: ['검정', '33383F', 'EEF0F2'] };

  // ---- 날짜: 1970-01-01 이후 일수 ----
  const iso = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const day = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 : null; };
  const today = () => { const d = new Date(); return iso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  const dow = n => '일월화수목금토'[(((n + 4) % 7) + 7) % 7];

  const num = v => { if (typeof v === 'number') return isFinite(v) ? v : ''; const s = String(v ?? '').replace(/[^\d.\-]/g, ''); if (!/\d/.test(s)) return ''; const n = parseFloat(s); return isFinite(n) ? n : ''; };
  const isNum = c => ['num', 'won', 'pct'].includes(c.type) || (c.type === 'calc' && c.fmt !== 'text');
  const fmtOf = c => c.type === 'calc' ? c.fmt : c.type;

  function make(id) {
    const t = TPL.find(x => x.id === id);
    return { v: 1, tpl: id, title: id === 'free' ? '새 표' : t.t, color: t.c, info: t.info.map(([k, v]) => ({ k, v: v === '@today' ? today() : v })), cols: structuredClone(t.cols), rows: [], note: t.note || '', blank: t.blank, head: t.head || '', by: t.cols.some(c => c.id === t.by) ? t.by : '', sumSheet: !!t.sumSheet };
  }
  function samples(id, from = today()) {
    const [k, ...r] = TPL.find(x => x.id === id).s;
    return r.map(a => Object.fromEntries(a.map((v, i) => [k[i], k[i] === 'date' ? iso(day(from) + v) : v])));
  }

  // ---- 계산식: {열} + - * / ( ) round() ----
  const toks = x => x.match(/\{[^}]+\}|round|[\d.]+|[-+*/()]/g) || [];
  const refs = c => { const k = c.calc; if (!k) return []; return k.k === 'expr' ? [...new Set(toks(k.x).filter(t => t[0] === '{').map(t => t.slice(1, -1)))] : k.k === 'cnt' ? k.cols : k.k === 'run' ? [k.p, k.m] : k.k === 'low' ? [k.a, k.b] : [k.a]; };
  const round = x => { const r = Math.round(Math.abs(x) + 1e-9); return x < 0 ? -r || 0 : r; };
  function run(x, get) {
    const t = toks(x); let i = 0;
    const sum = () => { let a = mul(); while (t[i] === '+' || t[i] === '-') a = t[i++] === '+' ? a + mul() : a - mul(); return a; };
    const mul = () => { let a = one(); while (t[i] === '*' || t[i] === '/') a = t[i++] === '*' ? a * one() : a / one(); return a; };
    const one = () => { const k = t[i++]; if (k === '-') return -one(); if (k === '(') { const a = sum(); i++; return a; } if (k === 'round') { i++; const a = sum(); i++; return round(a); } return k[0] === '{' ? get(k.slice(1, -1)) : +k; };
    const r = sum(); return Number.isFinite(r) ? r : '';
  }
  // 모든 줄과 합계를 계산한다. cells[줄][열 id], total[열 id]
  function compute(d, blank = 0) {
    const by = Object.fromEntries(d.cols.map(c => [c.id, c])), rows = [...d.rows, ...Array.from({ length: blank }, () => ({}))], cells = [], n0 = v => typeof v === 'number' ? v : 0, acc = {};
    rows.forEach((r, i) => {
      const o = {}, get = id => {
        if (id in o) return o[id]; const c = by[id]; if (!c) return ''; o[id] = '';
        if (!c.calc) return o[id] = isNum(c) ? num(r[id]) : String(r[id] ?? '');
        const k = c.calc, v = refs(c).map(get), some = v.some(x => typeof x === 'number');
        if (k.k === 'expr') return o[id] = some ? run(k.x, a => n0(get(a))) : '';
        if (k.k === 'low') return o[id] = some ? (n0(v[0]) <= n0(v[1]) ? '부족' : '충분') : '';
        if (k.k === 'run') { acc[id] = (acc[id] || 0) + n0(v[0]) - n0(v[1]); return o[id] = some ? acc[id] : ''; }
        if (k.k === 'dow') { const n = day(v[0]); return o[id] = n == null ? '' : dow(n); }
        if (k.k === 'no') return o[id] = v[0] === '' ? '' : i + 1;
        if (k.k === 'cnt') return o[id] = v.every(x => x === '') ? '' : v.filter(x => x !== '' && x !== k.not).length;
      };
      d.cols.forEach(c => get(c.id)); cells.push(o);
    });
    const total = {};
    d.cols.forEach(c => { if (!isNum(c)) return; const v = cells.map(r => r[c.id]).filter(x => typeof x === 'number');
      if (c.tot === 'sum') total[c.id] = v.reduce((a, b) => a + b, 0); else if (c.tot === 'avg') total[c.id] = v.length ? v.reduce((a, b) => a + b, 0) / v.length : ''; });
    d.cols.forEach(c => { if (c.tot === 'expr' && isNum(c) && canTotal(d, c)) total[c.id] = c.calc.k === 'run' ? total[c.calc.p] - total[c.calc.m] : run(c.calc.x, a => n0(total[a])); });
    return { rows, cells, total };
  }
  // 비율의 합계 칸은 합계끼리 다시 계산한다. 재료가 되는 열에 모두 합계가 있어야 한다.
  const canTotal = (d, c) => !!c.calc && ['expr', 'run'].includes(c.calc.k) && refs(c).every(id => ['sum', 'avg'].includes(d.cols.find(x => x.id === id)?.tot));
  const groups = (d, comp) => { const m = new Map(); comp.cells.forEach(r => { const k = String(r[d.by] ?? ''); if (k !== '') m.set(k.toLowerCase(), m.get(k.toLowerCase()) ?? k); }); return [...m.values()]; };

  const show = (c, v) => {
    if (v === '' || v == null) return ''; const f = fmtOf(c);
    if (typeof v !== 'number') return String(v);
    return f === 'pct' ? (v * 100).toFixed(1) + '%' : f === 'won' ? Math.round(v).toLocaleString('ko-KR') : (+v.toFixed(2)).toLocaleString('ko-KR');
  };
  const words = (d, c) => { const nm = id => d.cols.find(x => x.id === id)?.t || '?', k = c.calc; return k.k === 'expr' ? k.x.replace(/round/g, '반올림').replace(/\{([^}]+)\}/g, (_, a) => nm(a)).replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ').replace(/-/g, ' − ') : k.k === 'low' ? `${nm(k.a)}가 ${nm(k.b)} 이하이면 부족` : k.k === 'run' ? `앞 잔액 + ${nm(k.p)} − ${nm(k.m)}` : k.k === 'dow' ? `${nm(k.a)}의 요일` : k.k === 'no' ? '1부터 차례로' : `${k.not}가 아닌 날의 수`; };

  // ---- 엑셀 파일 ----
  const L = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const esc = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const sheetName = s => String(s).replace(/[\[\]:*?\/\\\x00-\x1f]/g, ' ').replace(/^['\s]+|['\s]+$/g, '').slice(0, 31).trim() || '표';
  const FM = { num: '#,##0.##', int: '#,##0', won: '#,##0', pct: '0.0%', date: 'yyyy-mm-dd', text: '' };

  function book(d, zip, enc) {
    const main = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    const [, dark, pale] = COLOR[d.color] || COLOR.gray, comp = compute(d, d.blank || 0), n = d.cols.length, at = Object.fromEntries(d.cols.map((c, i) => [c.id, L(i)]));
    // 모양 목록
    const fonts = [], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'], fmts = [], xfs = [];
    const idx = (a, x) => { const i = a.indexOf(x); return i < 0 ? a.push(x) - 1 : i; };
    const style = (o = {}) => {
      const f = idx(fonts, `<font>${o.b ? '<b/>' : ''}<sz val="${o.sz || 11}"/><color rgb="FF${o.color || '222222'}"/><name val="맑은 고딕"/><family val="2"/></font>`);
      const g = o.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${o.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
      const e = (s, k) => `<${k} style="${s}"><color rgb="FF${o.line || 'C9CED4'}"/></${k}>`, b = o.box ? idx(borders, `<border>${e('thin', 'left')}${e('thin', 'right')}${e(o.top || 'thin', 'top')}${e('thin', 'bottom')}<diagonal/></border>`) : 0;
      let m = 0; if (o.fmt) { const i = idx(fmts, o.fmt); m = 164 + i; }
      return idx(xfs, `<xf numFmtId="${m}" fontId="${f}" fillId="${g}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${o.h || 'left'}" vertical="${o.v || 'center'}"${o.wrap ? ' wrapText="1"' : ''}${o.ind ? ' indent="1"' : ''}/></xf>`);
    };
    style();
    const str = [], si = s => idx(str, String(s));
    const cell = (ref, s, v, f) => {
      const F = f ? `<f>${esc(f)}</f>` : '';
      if (v === '' || v == null) return f ? `<c r="${ref}" s="${s}" t="str">${F}<v></v></c>` : `<c r="${ref}" s="${s}"/>`;
      if (typeof v === 'number') return `<c r="${ref}" s="${s}">${F}<v>${v}</v></c>`;
      return f ? `<c r="${ref}" s="${s}" t="str">${F}<v>${esc(v)}</v></c>` : `<c r="${ref}" s="${s}" t="s"><v>${si(v)}</v></c>`;
    };
    const rows = [], merges = []; let r = 0;
    const row = (cs, h) => { r++; rows.push(`<row r="${r}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cs.join('')}</row>`); };
    const span = (a, b, s, v, f) => { const o = []; for (let i = a; i <= b; i++) o.push(i === a ? cell(L(i) + (r + 1), s, v, f) : `<c r="${L(i)}${r + 1}" s="${s}"/>`); if (b > a) merges.push(`${L(a)}${r + 1}:${L(b)}${r + 1}`); return o; };

    row(span(0, n - 1, style({ b: 1, sz: 18, color: dark, h: 'center' }), d.title || '표'), 36);
    row([], 8);
    // 기본 정보
    const info = d.info.filter(x => x.k || x.v), lb = style({ b: 1, fill: pale, box: 1, h: 'center' }), vl = style({ box: 1, ind: 1, wrap: 1 });
    const lines = (s, w) => String(s).split('\n').reduce((a, p) => a + Math.max(1, Math.ceil([...p].reduce((x, c) => x + (c.charCodeAt(0) > 255 ? 2 : 1), 0) / Math.max(4, w))), 0);
    const wsum = (a, b) => d.cols.slice(a, b + 1).reduce((s, c) => s + c.w, 0);
    if (n >= 4) {
      const h = Math.ceil(n / 2);
      for (let i = 0; i < info.length; i += 2) { const a = info[i], b = info[i + 1], tall = Math.max(lines(a.v, wsum(1, h - 1)), b ? lines(b.v, wsum(h + 1, n - 1)) : 1);
        row([...span(0, 0, lb, a.k), ...span(1, b ? h - 1 : n - 1, vl, a.v), ...(b ? [...span(h, h, lb, b.k), ...span(h + 1, n - 1, vl, b.v)] : [])], 6 + 17 * tall); }
    } else for (const x of info) row(n === 1 ? span(0, 0, vl, `${x.k}: ${x.v}`) : [...span(0, 0, lb, x.k), ...span(1, n - 1, vl, x.v)], 6 + 17 * lines(x.v, wsum(1, n - 1)));
    if (info.length) row([], 8);
    // 위쪽 합계금액. 합계 줄의 위치를 미리 계산해 연결한다.
    const hc = d.cols.find(c => c.id === d.head && comp.total[c.id] != null), hasTot = d.cols.some(c => comp.total[c.id] != null);
    const hr = r + (hc ? 2 : 0) + 1, a0 = hr + 1, a1 = hr + comp.rows.length, tr = a1 + 1;
    if (hc) {
      const ls = style({ b: 1, sz: 13, fill: dark, color: 'FFFFFF', h: 'center', box: 1, line: dark }), vs = style({ b: 1, sz: 14, fill: pale, color: dark, h: 'right', ind: 1, box: 1, line: dark, fmt: fmtOf(hc) === 'pct' ? FM.pct : '#,##0"원"' });
      const k = Math.min(1, n - 1); row(n > 1 ? [...span(0, k > 0 && n > 2 ? 1 : 0, ls, `총 ${hc.t}`), ...span(n > 2 ? 2 : 1, n - 1, vs, comp.total[hc.id], `${at[hc.id]}${tr}`)] : span(0, 0, vs, comp.total[hc.id], `${at[hc.id]}${tr}`), 28);
      row([], 8);
    }
    const hs = style({ b: 1, fill: dark, color: 'FFFFFF', h: 'center', box: 1, wrap: 1, line: dark });
    row(d.cols.map((c, i) => cell(L(i) + hr, hs, c.t || ' ')), 26);
    // 내용
    const nf = (c, v) => { const f = fmtOf(c); return f === 'num' ? (typeof v === 'number' && !Number.isInteger(v) ? FM.num : FM.int) : FM[f]; };
    const fx = (c, R, tot) => {
      const k = c.calc, A = id => at[id] + R, list = refs(c).map(A);
      const x = s => toks(s).map(t => t[0] === '{' ? `N(${A(t.slice(1, -1))})` : t === 'round' ? 'ROUND' : t).join('');
      const ex = s => { const t = toks(s); let o = '', dep = 0; const st = []; for (const q of t) { if (q === 'round') { o += 'ROUND'; st.push(dep); } else if (q === '(') { dep++; o += q; } else if (q === ')') { dep--; if (st.length && st[st.length - 1] === dep) { st.pop(); o += ',0)'; } else o += q; } else o += x(q); } return o; };
      if (k.k === 'expr') { const e = ex(k.x), g = k.x.includes('/') ? `IFERROR(${e},"")` : e; return tot ? g : `IF(COUNT(${list.join(',')})=0,"",${g})`; }
      if (k.k === 'low') return `IF(COUNT(${list.join(',')})=0,"",IF(N(${list[0]})<=N(${list[1]}),"부족","충분"))`;
      if (k.k === 'run') return tot ? `${list[0]}-${list[1]}` : `IF(COUNT(${list.join(',')})=0,"",SUM(${at[k.p]}$${a0}:${list[0]})-SUM(${at[k.m]}$${a0}:${list[1]}))`;
      if (k.k === 'dow') return `IF(${list[0]}="","",MID("일월화수목금토",WEEKDAY(${list[0]}),1))`;
      if (k.k === 'no') return `IF(${list[0]}="","",ROW()-${hr})`;
      return `IF(COUNTA(${list.join(',')})=0,"",${list.map(a => `(${a}<>"")*(${a}<>"${k.not}")`).join('+')})`;
    };
    comp.rows.forEach((_, i) => {
      const R = a0 + i; let tall = 1;
      row(d.cols.map((c, j) => {
        let v = comp.cells[i][c.id]; const f = fmtOf(c), h = isNum(c) && c.calc?.k !== 'no' ? 'right' : ['date', 'pick'].includes(f) || (c.calc && (f === 'text' || c.calc.k === 'no')) ? 'center' : 'left';
        if (c.type === 'text' && v) tall = Math.max(tall, lines(v, c.w - 1));
        const s = style({ box: 1, h, fmt: nf(c, v), wrap: c.type === 'text', ind: h === 'right' || c.type === 'text' });
        if (c.type === 'date') { const q = day(v); if (q != null) v = q + 25569; }
        return cell(L(j) + R, s, v, c.calc ? fx(c, R) : '');
      }), 5 + 17 * tall);
    });
    if (hasTot) {
      const tl = d.cols.findIndex(c => comp.total[c.id] == null), G = (c, v) => style({ b: 1, fill: pale, box: 1, top: 'medium', h: c && comp.total[c.id] != null ? 'right' : 'center', ind: c && comp.total[c.id] != null, fmt: c && comp.total[c.id] != null ? nf(c, v) : '' });
      row(d.cols.map((c, j) => { const v = comp.total[c.id], rg = `${L(j)}${a0}:${L(j)}${a1}`;
        if (v == null) return cell(L(j) + tr, G(c), j === tl ? '합계' : '');
        return cell(L(j) + tr, G(c, v), v, comp.rows.length === 0 ? '' : c.tot === 'expr' ? fx(c, tr, 1) : c.tot === 'avg' ? `IFERROR(AVERAGE(${rg}),"")` : `SUM(${rg})`); }), 25);
    }
    if (d.note.trim()) { row([], 8); row(span(0, n - 1, style({ wrap: 1, v: 'top', ind: 1 }), d.note), 8 + 17 * lines(d.note, wsum(0, n - 1) - 2)); }

    // 목록 선택, 조건부 색
    const dv = d.cols.filter(c => c.type === 'pick' && c.opts?.length && c.opts.join(',').length < 250 && !c.opts.some(o => /[",]/.test(o))).map(c => `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${at[c.id]}${a0}:${at[c.id]}${a1}"><formula1>"${esc(c.opts.join(','))}"</formula1></dataValidation>`);
    let pr = 1; const cf = []; d.cols.forEach(c => { const q = at[c.id], rg = `${q}${a0}:${q}${a1}`, rule = (t, x) => `<cfRule type="expression" dxfId="${x}" priority="${pr++}"><formula>${q}${a0}="${t}"</formula></cfRule>`;
      const body = c.calc?.k === 'low' ? rule('부족', 0) : c.calc?.k === 'dow' ? rule('일', 1) + rule('토', 2) : c.type === 'pick' && c.opts?.includes('휴무') ? rule('휴무', 3) : isNum(c) && /차|증감|잔액/.test(c.t) ? `<cfRule type="expression" dxfId="1" priority="${pr++}"><formula>AND(ISNUMBER(${q}${a0}),${q}${a0}&lt;0)</formula></cfRule>` : '';
      if (body && comp.rows.length) cf.push(`<conditionalFormatting sqref="${rg}">${body}</conditionalFormatting>`); });
    const width = wsum(0, n - 1), land = width > 95;
    const page = (o, p) => `<printOptions horizontalCentered="1"/><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${o}" fitToWidth="1" fitToHeight="0"/>${p ? '<headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter>' : ''}`;
    const sheets = [{ name: sheetName(d.title), xml: `${main}<worksheet ${NS}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"${''} tabSelected="1"><pane ySplit="${hr}" topLeftCell="A${a0}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${a0}" sqref="A${a0}"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${d.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w + .7}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${cf.join('')}${dv.length && comp.rows.length ? `<dataValidations count="${dv.length}">${dv.join('')}</dataValidations>` : ''}${page(land ? 'landscape' : 'portrait', 1)}</worksheet>` }];
    const names = [`<definedName name="_xlnm.Print_Titles" localSheetId="0">'${esc(sheets[0].name.replace(/'/g, "''"))}'!$${hr}:$${hr}</definedName>`];

    // 항목별 요약 시트
    const sc = d.cols.filter(c => isNum(c) && c.tot === 'sum' && c.calc?.k !== 'no'), bc = d.cols.find(c => c.id === d.by), gs = d.sumSheet && bc && sc.length ? groups(d, comp) : [];
    if (gs.length) {
      rows.length = merges.length = 0; r = 0; const m = sc.length, sn = `'${sheets[0].name.replace(/'/g, "''")}'!`;
      row(span(0, m, style({ b: 1, sz: 16, color: dark, h: 'center' }), `${bc.t}별 합계`), 32); row([], 8);
      row([bc, ...sc].map((c, i) => cell(L(i) + 3, hs, c.t)), 26);
      const vals = gs.map(g => sc.map(c => comp.cells.reduce((s, x) => s + (String(x[bc.id]).toLowerCase() === g.toLowerCase() && typeof x[c.id] === 'number' ? x[c.id] : 0), 0)));
      gs.forEach((g, i) => row([cell('A' + (4 + i), style({ box: 1, ind: 1 }), g), ...sc.map((c, j) => cell(L(j + 1) + (4 + i), style({ box: 1, h: 'right', fmt: nf(c, vals[i][j]) }), vals[i][j], `SUMPRODUCT((${sn}$${at[bc.id]}$${a0}:$${at[bc.id]}$${a1}=$A${4 + i})*1,${sn}${at[c.id]}$${a0}:${at[c.id]}$${a1})`))], 22));
      const e = 4 + gs.length, G = (o, f) => style({ b: 1, fill: pale, box: 1, top: 'medium', h: o, fmt: f });
      row([cell('A' + e, G('center'), '합계'), ...sc.map((c, j) => { const v = vals.reduce((s, x) => s + x[j], 0); return cell(L(j + 1) + e, G('right', nf(c, v)), v, `SUM(${L(j + 1)}4:${L(j + 1)}${e - 1})`); })], 25);
      let nm = '요약'; while (nm === sheets[0].name) nm += ' ';
      if (sheets[0].name === '요약') nm = '항목별 요약';
      sheets.push({ name: nm, xml: `${main}<worksheet ${NS}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols><col min="1" max="1" width="20" customWidth="1"/><col min="2" max="${m + 1}" width="16" customWidth="1"/></cols><sheetData>${rows.join('')}</sheetData>${m ? `<mergeCells count="1"><mergeCell ref="${merges[0]}"/></mergeCells>` : ''}${page('portrait')}</worksheet>` });
    }
    const dxf = (c, f) => `<dxf><font><b/><color rgb="FF${c}"/></font>${f ? `<fill><patternFill patternType="solid"><fgColor rgb="FF${f}"/><bgColor rgb="FF${f}"/></patternFill></fill>` : ''}</dxf>`;
    const styles = `${main}<styleSheet ${NS}>${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`).join('')}</numFmts>` : ''}<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="${borders.length}">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="4">${dxf('B3261E', 'FBE3E0')}${dxf('C62828')}${dxf('1F5FBF')}${dxf('7A828B', 'EEF0F2')}</dxfs></styleSheet>`;
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PK = 'http://schemas.openxmlformats.org/package/2006', CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', k = sheets.length;
    const f = {
      '[Content_Types].xml': `${main}<Types xmlns="${PK}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${CT}sharedStrings+xml"/></Types>`,
      '_rels/.rels': `${main}<Relationships xmlns="${PK}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `${main}<workbook ${NS} xmlns:r="${R}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${names.join('')}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`,
      'xl/_rels/workbook.xml.rels': `${main}<Relationships xmlns="${PK}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${k + 1}" Type="${R}/styles" Target="styles.xml"/><Relationship Id="rId${k + 2}" Type="${R}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
      'xl/styles.xml': styles,
      'xl/sharedStrings.xml': `${main}<sst ${NS} count="${str.length}" uniqueCount="${str.length}">${str.map(s => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`,
    };
    sheets.forEach((s, i) => { f[`xl/worksheets/sheet${i + 1}.xml`] = s.xml; });
    return zip(Object.fromEntries(Object.entries(f).map(([a, b]) => [a, enc(b)])));
  }
  return { TPL, COLOR, make, samples, compute, canTotal, groups, refs, toks, show, words, book, num, isNum, fmtOf, iso, day, today, dow };
})();
if (typeof module !== 'undefined') module.exports = Core;
