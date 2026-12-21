/* パートさんの予定と収入：計算だけの部品（画面から切り離してテストできるようにしてある）
   時間はすべて「分」、日付は 'YYYY-MM-DD'。日付の計算は UTC で行い、パソコンの時差に左右されない。 */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const p2 = n => String(n).padStart(2, '0');
  const toMs = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const toYmd = ms => new Date(ms).toISOString().slice(0, 10);
  const addDays = (d, n) => toYmd(toMs(d) + n * DAY);
  const dow = d => new Date(toMs(d)).getUTCDay();
  const lastDay = ym => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate();
  const addMonths = (ym, n) => { const t = +ym.slice(0, 4) * 12 + (+ym.slice(5, 7) - 1) + n; return Math.floor(t / 12) + '-' + p2(t % 12 + 1); };
  const daysOf = ym => Array.from({ length: lastDay(ym) }, (_, i) => ym + '-' + p2(i + 1));
  const range = (a, b) => { const r = []; for (let d = a; d <= b; d = addDays(d, 1)) r.push(d); return r; };
  const weekStartOf = (d, ws) => addDays(d, -((dow(d) - ws + 7) % 7));

  const hm = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };

  /* 1回の勤務。終わりが始まり以前なら翌日まで。まるごと「始まった日」の勤務として数える。 */
  function shiftMinutes(s) {
    const a = hm(s && s.start), e = hm(s && s.end);
    if (a === null || e === null || a === e) return { work: 0, night: 0, over8: 0, span: 0, ok: false };
    const b = e > a ? e : e + 1440, br = Math.max(0, +s.brk || 0), span = b - a, work = span - br;
    if (work <= 0) return { work: 0, night: 0, over8: 0, span, ok: false };
    let night = 0;                                             // 22時〜翌5時
    for (const [x, y] of [[0, 300], [1320, 1740], [2760, 2880]]) night += Math.max(0, Math.min(b, y) - Math.max(a, x));
    night = Math.min(night, work);                             // 休憩は、まず深夜でない時間から引く
    return { work, night, over8: Math.max(0, work - 480), span, ok: true };
  }
  /* 法律で決まっている休憩の最低（6時間を超えたら45分、8時間を超えたら60分） */
  const needBreak = work => work > 480 ? 60 : work > 360 ? 45 : 0;

  /* 働く条件（時給・週の約束時間・通勤手当）は「いつから」つき。その日に効いている条件を使う。 */
  function termAt(person, date) {
    let t = null;
    for (const x of person.terms || []) if (x.from <= date && (!t || x.from >= t.from)) t = x;
    return t;
  }

  /* その日の中身。実績 → 予定 → まだ作っていない月は基本の曜日、の順に使う。 */
  function dayOf(db, person, date, planOnly) {                  // planOnly：予定表用。実績を見ずに、予定だけで数える
    const r = (db.days || {})[person.id + '__' + date] || {};
    if (person.start && date < person.start) return { src: 'none' };
    if (person.end && date > person.end) return { src: 'none' };
    if (r.act && !planOnly) {
      if (r.act.type === 'off') return { src: 'act', type: 'off' };
      return { src: 'act', type: r.act.type, shift: r.act };
    }
    if (r.plan) return { src: 'plan', type: 'work', shift: r.plan };
    const ym = date.slice(0, 7), made = db.made || {};         // 月ごと（全員）または、人ごとに「作った」
    if (made[ym] || made[person.id + '__' + ym]) return { src: 'none' };
    const b = (person.base || {})[dow(date)];
    return b ? { src: 'base', type: 'work', shift: b } : { src: 'none' };
  }
  const isWork = x => !!x.shift && x.type === 'work';

  /* その日の賃金（丸める前）。有休は、入れてある時間ぶんの時給（割増なし）。 */
  function payOf(set, person, date, x) {
    if (!x.shift) return { min: 0, wage: 0, noTerm: false };
    const m = shiftMinutes(x.shift), t = termAt(person, date);
    if (!t) return { min: x.type === 'work' ? m.work : 0, wage: 0, noTerm: m.work > 0 };
    let w = m.work * t.wage / 60;
    if (x.type === 'work') w += (m.over8 * (set.overPct || 0) + m.night * (set.nightPct || 0)) / 100 * t.wage / 60;
    return { min: x.type === 'work' ? m.work : 0, wage: w, noTerm: false };
  }

  function week(db, person, date, planOnly) {
    const s = weekStartOf(date, db.set.weekStart || 0), days = range(s, addDays(s, 6));
    let min = 0;
    for (const d of days) {
      const x = dayOf(db, person, d, planOnly); if (isWork(x)) min += shiftMinutes(x.shift).work;
    }
    return { start: s, end: days[6], min, level: weekLevel(db.set, person, min) };
  }
  /* ok：余裕あり／near：もうすぐ／full：ぴったり／over：本人の上限を超えた／ins：法律の目安（週20時間）以上 */
  function weekLevel(set, person, min) {
    const lim = Math.round((person.limitH || 0) * 60), ins = Math.round((set.insH || 20) * 60);
    if (min >= ins) return 'ins';
    if (!lim) return 'ok';
    if (min > lim) return 'over';
    if (min === lim) return 'full';
    return lim - min <= (set.nearMin || 0) ? 'near' : 'ok';
  }

  /* 勤務した日 → 給料の月（しめ日で決まる）→ 支払う日 */
  const periodOf = (set, date) => { const c = set.close || 31, ym = date.slice(0, 7); return +date.slice(8, 10) <= Math.min(c, lastDay(ym)) ? ym : addMonths(ym, 1); };
  const payDate = (set, period) => { const ym = addMonths(period, set.payOffset == null ? 1 : set.payOffset); return ym + '-' + p2(Math.min(set.payDay || 31, lastDay(ym))); };
  function periodDays(set, period) {
    const c = set.close || 31, prev = addMonths(period, -1);
    const a = c >= lastDay(prev) ? period + '-01' : prev + '-' + p2(c + 1);
    return range(a, period + '-' + p2(Math.min(c, lastDay(period))));
  }

  /* 給料1か月ぶん。賃金は月の合計で四捨五入（1円未満）。 */
  function payroll(db, person, period) {
    const o = { period, payDate: payDate(db.set, period), min: 0, wage: 0, commute: 0, act: 0, plan: 0, base: 0, days: 0, noTerm: false };
    let last = null;
    for (const d of periodDays(db.set, period)) {
      const x = dayOf(db, person, d); if (!x.shift) continue;
      const p = payOf(db.set, person, d, x); if (p.noTerm) o.noTerm = true;
      o.min += p.min; o.wage += p.wage; o[x.src] += p.wage;
      if (x.type === 'work' && p.min > 0) { o.days++; const t = termAt(person, d); if (t && t.commuteType === 'day') o.commute += +t.commute || 0; if (t) last = t; }
    }
    if (last && last.commuteType === 'month') o.commute += +last.commute || 0;
    o.wage = Math.round(o.wage);
    return o;
  }

  /* その年の1月〜12月に「支払われる」分。ほかの収入（賞与・ほかの勤め先など）も支払日で足す。 */
  function year(db, person, y) {
    const off = db.set.payOffset == null ? 1 : db.set.payOffset, months = [];
    for (let i = 1; i <= 12; i++) months.push(payroll(db, person, addMonths(y + '-' + p2(i), -off)));
    const extras = (person.extras || []).filter(e => (e.date || '').slice(0, 4) === String(y));
    const sum = k => months.reduce((s, m) => s + m[k], 0), extra = extras.reduce((s, e) => s + (+e.yen || 0), 0);
    return { year: y, months, extra, wage: sum('wage'), commute: sum('commute'), min: sum('min'),
      act: Math.round(sum('act')), plan: Math.round(sum('plan')), base: Math.round(sum('base')),
      noTerm: months.some(m => m.noTerm), tax: sum('wage') + extra, all: sum('wage') + sum('commute') + extra };
  }

  /* 約束どおりに1年働いたら（扶養に入れるかは、契約の内容から見こむのが基本）。週の約束時間×52週。 */
  function contractYear(person, date) {
    const t = termAt(person, date); if (!t || !(t.weekH > 0)) return null;
    const wd = Object.values(person.base || {}).filter(Boolean).length;
    const commute = t.commuteType === 'month' ? (+t.commute || 0) * 12 : t.commuteType === 'day' ? (+t.commute || 0) * wd * 52 : 0;
    const bonus = +person.bonusYear || 0, wage = Math.round(t.weekH * 52 * t.wage);
    return { wage, commute, bonus, total: wage + commute + bonus, term: t };
  }

  /* line.op：'le'＝以下、'lt'＝未満。line.kind：'tax'＝税（通勤手当を入れない）、'ins'＝健康保険の扶養（入れる） */
  function lineLevel(set, line, yen) {
    if (line.op === 'lt' ? yen >= line.yen : yen > line.yen) return 'over';
    return yen >= line.yen * (set.nearPct || 90) / 100 ? 'near' : 'ok';
  }
  function checkLine(db, person, line, y, date) {
    const yr = year(db, person, y), room = v => line.op === 'lt' ? line.yen - 1 - v : line.yen - v;
    const cal = line.kind === 'ins' ? yr.all : yr.tax, con = line.kind === 'ins' ? contractYear(person, date) : null;
    const rank = { ok: 0, near: 1, over: 2 };
    const a = lineLevel(db.set, line, cal), b = con ? lineLevel(db.set, line, con.total) : 'ok';
    return { calendar: cal, calendarLevel: a, contract: con ? con.total : null, contractLevel: con ? b : null, level: rank[a] >= rank[b] ? a : b,
      room: room(cal), stale: !!(line.years && line.years.length && !line.years.includes(+y)) };
  }

  /* 実際の時間が、2か月続けて週平均20時間以上になっていないか（月の時間 × 12 ÷ 52） */
  const monthMin = (db, person, ym) => daysOf(ym).reduce((s, d) => { const x = dayOf(db, person, d); return s + (isWork(x) ? shiftMinutes(x.shift).work : 0); }, 0);
  const monthAvgWeek = (db, person, ym) => monthMin(db, person, ym) * 12 / 52;
  const twoMonthsOver = (db, person, ym) => { const lim = (db.set.insH || 20) * 60; return monthAvgWeek(db, person, ym) >= lim && monthAvgWeek(db, person, addMonths(ym, -1)) >= lim; };

  const minWageAt = (set, date) => (set.minWages || []).filter(x => x.from <= date).sort((a, b) => a.from < b.from ? 1 : -1)[0] || null;
  const fmtMin = m => Math.floor(m / 60) + ':' + p2(Math.round(m % 60));

  const api = { addDays, dow, lastDay, addMonths, daysOf, range, weekStartOf, hm, shiftMinutes, needBreak, termAt, dayOf, isWork, payOf, week, weekLevel, periodOf, payDate, periodDays, payroll, year, contractYear, lineLevel, checkLine, monthMin, monthAvgWeek, twoMonthsOver, minWageAt, fmtMin };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(typeof self !== 'undefined' ? self : this);
