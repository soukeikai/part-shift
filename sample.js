/* 見本のデータ。名前・時給・勤務はすべて架空。実在の人の情報は入れない。
   「収入の線」は公式ページで確かめた金額（出典は rules.html）。設定の画面で変えられる。 */
(function (root) {
  'use strict';
  root.defaultSet = () => ({
    weekStart: 0, insH: 20, nearMin: 60, nearPct: 90, close: 31, payOffset: 1, payDay: 25, overPct: 25, nightPct: 25,
    minWages: [{ from: '2025-12-01', yen: 1052 }, { from: '2026-11-01', yen: 1113 }],
    lines: [
      { id: 'i130', kind: 'ins', name: '健康保険の扶養', who: '下の2つに当てはまらない人', yen: 1300000, op: 'lt', years: [], checked: '2026-12-21' },
      { id: 'i150', kind: 'ins', name: '健康保険の扶養（19〜22歳）', who: '19歳以上23歳未満。配偶者はのぞく', yen: 1500000, op: 'lt', years: [], checked: '2026-12-21' },
      { id: 'i180', kind: 'ins', name: '健康保険の扶養（60歳以上など）', who: '60歳以上、または一定の障害がある人', yen: 1800000, op: 'lt', years: [], checked: '2026-12-21' },
      { id: 't112', kind: 'tax', name: '本人の住民税がかからない目安', who: '南アルプス市・扶養する家族なし。条例からの計算なので市に確認', yen: 1120000, op: 'le', years: [2026, 2027], checked: '2026-12-21' },
      { id: 't136', kind: 'tax', name: '家族が配偶者控除・扶養控除を使える', who: '家族の税金の扶養に入る人', yen: 1360000, op: 'le', years: [2026, 2027], checked: '2026-12-21' },
      { id: 't178', kind: 'tax', name: '本人の所得税がかからない目安', who: '収入が給与だけの人', yen: 1780000, op: 'le', years: [2026, 2027], checked: '2026-12-21' }
    ]
  });
  root.sampleDb = function (C, today) {
    const Y = +today.slice(0, 4), ym = today.slice(0, 7), S = (start, end, brk) => ({ start, end, brk });
    const same = (ds, s) => Object.fromEntries(ds.map(d => [d, { ...s }]));
    const T = (from, wage, weekH, commuteType, commute) => ({ from, wage, weekH, commuteType, commute });
    const first = (Y - 2) + '-04-01', nov = (+today.slice(5, 7) >= 11 ? Y : Y - 1) + '-11-01';
    const P = o => ({ start: '', end: '', limitH: 19, bonusYear: 0, extras: [], ...o });
    const people = [
      P({ id: 'a', name: '見本 あおば', lines: ['i130', 't112', 't136'], base: same([1, 2, 4, 5], S('09:00', '14:00', 15)), terms: [T(first, 1130, 19, 'day', 200), T(nov, 1180, 19, 'day', 200)] }),
      P({ id: 'b', name: '見本 こはる', lines: ['i130', 't136'], base: same([1, 3, 4, 5], S('09:30', '13:30', 0)), terms: [T(first, 1100, 16, 'none', 0), T(nov, 1150, 16, 'none', 0)] }),
      P({ id: 'c', name: '見本 みなと', lines: ['i150', 't136'], base: { 2: S('16:00', '20:00', 0), 4: S('16:00', '20:00', 0), 6: S('09:00', '17:00', 60) }, terms: [T(first, 1150, 15, 'month', 3000)] }),
      P({ id: 'd', name: '見本 なぎさ', lines: ['i180', 't136'], bonusYear: 20000, extras: [{ date: Y + '-12-10', name: '賞与', yen: 20000 }], base: same([1, 3, 5], S('08:30', '15:15', 45)), terms: [T(first, 1350, 18, 'day', 300), T(nov, 1400, 18, 'day', 300)] })
    ];
    const db = { v: 1, set: root.defaultSet(), people, days: {}, made: {} };
    for (let m = C.addMonths(ym, -13); m <= ym; m = C.addMonths(m, 1)) {
      db.made[m] = true;
      for (const p of people) for (const d of C.daysOf(m)) {
        const b = p.base[C.dow(d)]; if (!b) continue;
        const r = db.days[p.id + '__' + d] = { plan: { ...b } };
        if (d < C.addDays(today, -1)) r.act = { type: 'work', ...b };
      }
    }
    /* 2週目・3週目に、予定と変わった日をいくつか入れておく（すぎた日は実績、まだの日は予定に） */
    const w = C.weekStartOf(C.addDays(ym + '-01', 7), 0);
    const put = (id, d, act) => {
      const k = id + '__' + d, r = db.days[k] = db.days[k] || {};
      if (d < today) r.act = act; else if (act.type === 'work') r.plan = S(act.start, act.end, act.brk);
    };
    put('a', C.addDays(w, 2), { type: 'work', ...S('09:00', '14:30', 15) });
    put('b', C.addDays(w, 3), { type: 'off' });
    put('b', C.addDays(w, 5), { type: 'leave', ...S('09:30', '13:30', 0) });
    put('c', C.addDays(w, 3), { type: 'work', ...S('16:00', '21:00', 0) });
    put('c', C.addDays(w, 12), { type: 'work', ...S('15:00', '20:00', 0) });
    return db;
  };
})(typeof self !== 'undefined' ? self : this);
