'use strict';
const C = Calc, KEY = 'partshift_sample_v1', $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const yen = n => Math.round(n).toLocaleString('ja-JP') + '円', DOW = '日月火水木金土';
const q = new URLSearchParams(location.search).get('today');            // 見た目の確認用：?today=2026-12-21
const now = new Date(), pad = n => String(n).padStart(2, '0');
const TODAY = /^\d{4}-\d\d-\d\d$/.test(q || '') ? q : now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
const jd = d => +d.slice(5, 7) + '/' + +d.slice(8, 10), jym = ym => +ym.slice(0, 4) + '年' + +ym.slice(5, 7) + '月';
const shiftText = s => s.start.replace(/^0/, '') + '–' + s.end.replace(/^0/, ''), jh = m => Math.floor(m / 60) + '時間' + (m % 60 ? m % 60 + '分' : '');
const sameShift = (a, b) => a && b && a.start === b.start && a.end === b.end && (+a.brk || 0) === (+b.brk || 0);

/* ui.me：本人の画面で見ている人（空なら作る人）。試作では選んで切り替える。本番ではログインで決まり、受付係が本人の分だけを返す */
let db, ui = { v: '', me: '', ym: TODAY.slice(0, 7), mode: 'plan', who: '', year: +TODAY.slice(0, 4), sel: null, unlock: false };
const load = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.v === 1) return x; } catch (e) { /* 読めなければ見本から */ } return sampleDb(C, TODAY); };
function save(msg) { try { localStorage.setItem(KEY, JSON.stringify(db)); if (msg) toast(msg); } catch (e) { toast('保存できませんでした。画面を閉じると、いまの入力は消えます'); } }
let tt; function toast(m) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 3200); }
const recKey = (p, d) => p.id + '__' + d, rec = (p, d) => db.days[recKey(p, d)] || {};
function setRec(p, d, r) { if (r.plan || r.act) db.days[recKey(p, d)] = r; else delete db.days[recKey(p, d)]; }
const outside = (p, d) => (p.start && d < p.start) || (p.end && d > p.end);
const isMade = (p, ym) => !!(db.made[ym] || db.made[recKey(p, ym)]);
const by = () => ui.me ? 'self' : 'maker';                              // 実績をだれが入れたか
const inMonth = (p, ym) => !(p.end && p.end < ym + '-01') && !(p.start && p.start > ym + '-31');
const wkText = l => ({ near: 'もうすぐ上限', full: '上限ぴったり', over: '▲ 上限を超え', ins: '■ ' + db.set.insH + '時間以上' })[l] || '';

/* ───────── 予定表 ───────── */
function cellHtml(p, d, act) {
  const r = rec(p, d), made = isMade(p, d.slice(0, 7));
  if (outside(p, d)) return '<div class="cell"></div>';
  if (!made && !act) { const x = C.dayOf(db, p, d); return `<div class="cell guess num">${x.shift ? shiftText(x.shift) : ''}</div>`; }
  const plus = '<span class="plus" aria-hidden="true">＋</span>';
  let s;
  if (!act) s = r.plan ? shiftText(r.plan) : plus;
  else if (r.act) {
    if (r.act.type === 'off') s = '<small class="chg">お休み</small>';
    else if (r.act.type === 'leave') s = C.fmtMin(C.shiftMinutes(r.act).work) + '<small class="chg">有休</small>';
    else s = shiftText(r.act) + (sameShift(r.plan, r.act) ? '<small class="ok">✓ 予定どおり</small>' : `<small class="chg">${r.plan ? '時間を変更' : '予定になかった日'}</small>`);
  } else if (r.plan) s = shiftText(r.plan) + (d <= TODAY ? '<small class="todo">実績がまだ</small>' : '<small class="fut">予定</small>');
  else s = plus;
  if (ui.me && !act && d < TODAY) return `<div class="cell num">${s === plus ? '' : s}</div>`;   // 本人は、すぎた日の予定は変えない（実績で直す）
  if (act && d > TODAY) return `<div class="cell num">${r.plan ? s : ''}</div>`;
  return `<button class="cell num" data-p="${esc(p.id)}" data-d="${d}" title="${esc(p.name)} ${jd(d)}">${s}</button>`;
}
function vPlan() {
  const me = ui.me, ym = ui.ym, act = ui.mode === 'act', all = db.people.filter(p => inMonth(p, ym) && (!me || p.id === me)), ps = all.filter(p => !ui.who || p.id === ui.who), un = ps.filter(p => !isMade(p, ym)), made = !un.length;
  if (!ps.length && ui.who) { ui.who = ''; return vPlan(); }
  const days = C.daysOf(ym), ws = db.set.weekStart, warn = []; let rows = '', todo = 0;
  for (const d of days) {
    const w = C.dow(d), need = act && d <= TODAY ? ps.filter(p => rec(p, d).plan && !rec(p, d).act && !outside(p, d)).length : 0; todo += need;
    rows += `<tr class="${d === TODAY ? 'today' : ''} ${w === 0 ? 'sun' : w === 6 ? 'sat' : ''}"><th class="d" scope="row">${+d.slice(8)}<small>${DOW[w]}</small></th>${ps.map(p => `<td>${cellHtml(p, d, act)}</td>`).join('')}${act ? `<td class="act">${need ? `<button class="allok" data-all="${d}">予定どおり</button>` : ''}</td>` : ''}</tr>`;
    const s = C.weekStartOf(d, ws), end = C.addDays(s, 6);
    if (d !== end && d !== days.at(-1)) continue;
    rows += `<tr class="wk"><th class="d" scope="row">週の合計<br>${jd(s)}〜${jd(end)}</th>${ps.map(p => {
      const k = C.week(db, p, d, !act); if (k.level === 'over' || k.level === 'ins') warn.push({ p, k });
      const t = wkText(k.level) + (k.level === 'over' ? ' +' + C.fmtMin(k.min - p.limitH * 60) : '');
      return `<td class="num"><b>${C.fmtMin(k.min)}</b><span class="noprint"> / ${C.fmtMin(p.limitH * 60)}</span>${t ? `<br> <span class="st ${k.level}">${t}</span>` : ''}</td>`;
    }).join('')}${act ? '<td class="act"></td>' : ''}</tr>`;
  }
  const two = ps.filter(p => C.twoMonthsOver(db, p, ym)), brk = [];
  for (const p of ps) for (const d of days) { const x = C.dayOf(db, p, d, !act); if (!C.isWork(x)) continue; const n = C.needBreak(C.shiftMinutes(x.shift).work); if (n > (+x.shift.brk || 0)) brk.push(`<li><b>${esc(p.name)}さん</b>　${jd(d)}は、休憩が${n}分以上必要です</li>`); }
  const li = [...warn.map(({ p, k }) => `<li><b>${esc(p.name)}さん</b>　${jd(k.start)}〜${jd(k.end)}の週は ${C.fmtMin(k.min)}（${k.level === 'ins' ? '保険の目安の' + db.set.insH + '時間以上' : '決めた上限より ' + C.fmtMin(k.min - p.limitH * 60) + ' 多い'}）</li>`),
    ...two.map(p => `<li><b>${esc(p.name)}さん</b>　2か月続けて、週の平均が${db.set.insH}時間以上です。社会保険の対象になるか、年金事務所・社労士に確認してください</li>`), ...brk];
  const bad = two.length || warn.some(x => x.k.level === 'ins');
  return `${me && all.length && ym === TODAY.slice(0, 7) ? todayBox(all[0]) : ''}<div class="ponly"><h1>${jym(ym)}　パートさん予定表</h1></div>
  <div class="bar"><div class="month"><button class="arrow" data-mv="-1" aria-label="前の月">◀</button><h1>${jym(ym)}</h1><button class="arrow" data-mv="1" aria-label="次の月">▶</button></div>
    <div class="seg" role="group" aria-label="表示の切り替え"><button data-mode="plan" aria-pressed="${!act}">予定</button><button data-mode="act" aria-pressed="${act}">実績</button></div>
    ${me ? '' : `<select id="who" aria-label="表示する人"><option value="">全員</option>${all.map(p => `<option value="${esc(p.id)}" ${ui.who === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`}
    <span class="sp"></span>${made && !act ? '<button class="btn" id="print">印刷する</button>' : ''}</div>
  ${!all.length ? `<div class="notes">${me ? 'この月の勤務はありません。' : 'この月に働く人がいません。「設定」で人を足してください。'}</div>` : ''}
  ${!made ? `<div class="notes"><b>${jym(ym)}の予定は、まだ作っていません。</b>${un.length < ps.length ? '（' + un.map(p => esc(p.name) + 'さん').join('・') + '）' : ''}${act ? '「予定」で作ってください。' : `<br>${me ? '下のうすい字は、いつもの曜日から見こんだものです。作ったあとで、日ごとに直せます。' : '下のうすい字は、設定の「基本の曜日」から見こんだものです。'}<div style="margin-top:8px"><button class="btn main" id="make">この内容で予定を作る</button></div>`}</div>` : ''}
  ${li.length ? `<div class="notes ${bad ? 'bad' : ''}"><ul>${li.join('')}</ul></div>` : made && all.length ? `<div class="notes fine">${me ? '週の上限を超える週はありません。' : '週の上限を超える人はいません。'}</div>` : ''}
  ${todo ? `<p class="hint" style="margin-bottom:8px">今日までで、実績がまだの勤務が ${todo} 回あります。予定と同じ日は、日ごとの「予定どおり」（表の右はし）で入ります。</p>${!me && ym === TODAY.slice(0, 7) && ps.some(p => rec(p, TODAY).plan && !rec(p, TODAY).act && !outside(p, TODAY)) ? `<button class="btn main" data-all="${TODAY}" style="margin-bottom:12px">今日（${jd(TODAY)}）は全員予定どおり</button>` : ''}` : ''}
  ${ps.length ? `<div class="wrap"><table class="plan"><thead><tr><th class="d">日</th>${ps.map(p => `<th scope="col">${esc(p.name)}</th>`).join('')}${act ? `<th class="act"><span class="hint">${me ? '' : 'その日の全員'}</span></th>` : ''}</tr></thead><tbody>${rows}</tbody></table></div>
  <p class="hint" style="margin-top:8px">週は${DOW[ws]}曜日から数え、月をまたぐ週は、となりの月の日も足しています。合計は休憩を引いた時間です。</p>` : ''}`;
}
/* 本人の画面のいちばん上：今日の分は1回押せば終わり。入れ忘れた日もここから */
function todayBox(p) {
  if (outside(p, TODAY)) return '';
  const r = rec(p, TODAY), k = C.week(db, p, TODAY), miss = [], x = C.dayOf(db, p, TODAY);
  for (let d = C.addDays(TODAY, -45); d < TODAY; d = C.addDays(d, 1)) { const y = rec(p, d); if (y.plan && !y.act && !outside(p, d)) miss.push(d); }
  const done = r.act && (r.act.type === 'off' ? 'お休み' : r.act.type === 'leave' ? '有休 ' + C.fmtMin(C.shiftMinutes(r.act).work) : shiftText(r.act)), b = (a, t, c = '') => `<button class="btn ${c}" data-q="${a}">${t}</button>`;
  return `<section class="tdy"><h2>今日　${+TODAY.slice(5, 7)}月${+TODAY.slice(8)}日（${DOW[C.dow(TODAY)]}）</h2>
    <p class="big num">${done ? `<span class="okk">✓ 入力ずみ</span>　${done}` : r.plan ? '予定　' + shiftText(r.plan) + (+r.plan.brk ? `<small>（休憩${r.plan.brk}分）</small>` : '') : x.shift ? '予定はまだ作っていません' : '今日の予定はありません'}</p>
    <div class="qs">${done ? b('edit', '直す') : r.plan ? b('same', '予定どおり働いた', 'main') + b('edit', '時間がちがう・休んだ') : b('edit', '働いたので入れる')}</div>
    <p class="num">この週の合計 <b>${C.fmtMin(k.min)}</b> / ${C.fmtMin(p.limitH * 60)} ${wkText(k.level) ? `<span class="st ${k.level}">${wkText(k.level)}</span>` : ''}</p>
    ${miss.length ? `<div class="miss"><b>実績がまだの日</b><div class="chips">${miss.map(d => `<button data-miss="${d}" class="num">${jd(d)}（${DOW[C.dow(d)]}）</button>`).join('')}</div></div>` : ''}</section>`;
}
function openDay(p, d, mode = ui.mode) {
  const act = mode === 'act', r = rec(p, d), dlg = $('#dlg');
  const src = (act && r.act && r.act.type !== 'off' ? r.act : r.plan) || { start: '', end: '', brk: 0 };
  const type = !act ? 'work' : r.act ? (r.act.type === 'work' && sameShift(r.plan, r.act) ? 'same' : r.act.type) : r.plan ? 'same' : 'work';
  const chips = [...new Map(Object.values(p.base).filter(Boolean).map(s => [shiftText(s) + s.brk, s])).values()];
  dlg.innerHTML = `<form method="dialog"><h2>${+d.slice(5, 7)}月${+d.slice(8)}日（${DOW[C.dow(d)]}）</h2><p class="lead">${esc(p.name)}さんの${act ? '実績' : '予定'}${act && r.plan ? `　<span class="hint num">予定 ${shiftText(r.plan)}</span>` : ''}${act && r.act?.by ? `<br><span class="hint">いまの記録：${r.act.by === 'self' ? '本人' : '予定を作る人'}が入力</span>` : ''}</p>
    ${act ? `<div class="opts">${[r.plan && ['same', '予定どおり'], ['work', r.plan ? '時間が変わった' : '働いた'], ['off', '休んだ'], ['leave', '有休']].filter(Boolean).map(([v, t]) => `<label><input type="radio" name="ty" value="${v}" ${type === v ? 'checked' : ''}>${t}</label>`).join('')}</div>` : ''}
    ${!act && chips.length ? `<div class="chips">${chips.map((s, i) => `<button type="button" data-chip="${i}" class="num">${shiftText(s)}${+s.brk ? '（休憩' + s.brk + '分）' : ''}</button>`).join('')}</div>` : ''}
    <div class="times" id="tm"><label class="lb">始まり<input type="time" name="s" value="${esc(src.start)}"></label><label class="lb">終わり<input type="time" name="e" value="${esc(src.end)}"></label><label class="lb">休憩（分）<input type="number" name="b" min="0" step="1" inputmode="numeric" value="${+src.brk || 0}"></label></div>
    <div class="live" id="live" aria-live="polite"></div>
    <div class="foot" style="margin-top:8px"><button class="btn main" id="ok" value="ok">決める</button><button class="btn quiet" value="no" formnovalidate>やめる</button><span style="flex:1"></span>${(act ? r.act : r.plan) ? `<button type="button" class="btn quiet" id="del">${act ? '実績を取り消す' : 'お休みにする'}</button>` : ''}</div></form>`;
  const f = $('form', dlg), ty = () => act ? f.elements.ty.value || 'work' : 'work', cur = () => ({ start: f.elements.s.value, end: f.elements.e.value, brk: Math.max(0, +f.elements.b.value || 0) });
  const next = () => { const t = ty(), n = { ...r }; if (!act) n.plan = cur(); else n.act = { ...(t === 'off' ? { type: 'off' } : { type: t === 'same' ? 'work' : t, ...(t === 'same' ? r.plan : cur()) }), by: by() }; return n; };
  const live = () => {
    const t = ty(), s = t === 'same' ? r.plan : cur(), m = C.shiftMinutes(s), ok = t === 'off' || m.ok;
    $('#tm').hidden = t === 'off' || t === 'same'; $('#ok').disabled = !ok;
    if (!ok) { $('#live').innerHTML = '<span class="hint">始まりと終わりを入れてください。終わりのほうが早い時刻なら、翌日までの勤務になります。</span>'; return; }
    const k = C.week({ ...db, days: { ...db.days, [recKey(p, d)]: next() } }, p, d, !act), nb = t === 'off' || t === 'leave' ? 0 : C.needBreak(m.work);
    $('#live').innerHTML = (t === 'off' ? 'この日は0時間' : `<b class="num">${jh(m.work)}</b>${t === 'leave' ? '（有休：賃金に入れ、働いた時間には入れません）' : ''}${C.hm(s.end) < C.hm(s.start) ? '　翌日まで' : ''}${m.night && t !== 'leave' ? '　うち深夜 ' + C.fmtMin(m.night) : ''}`)
      + `<br><span class="num">この週の合計 <b>${C.fmtMin(k.min)}</b> / ${C.fmtMin(p.limitH * 60)}</span> ${wkText(k.level) ? `<span class="st ${k.level}">${wkText(k.level)}</span>` : ''}`
      + (nb > s.brk ? `<br><span class="warn">この長さなら、休憩が${nb}分以上必要です</span>` : '') + (!C.termAt(p, d) ? '<br><span class="warn">この日の時給がまだ決まっていません（設定）</span>' : '');
  };
  f.oninput = f.onchange = live;
  $$('[data-chip]', dlg).forEach(b => b.onclick = () => { const s = chips[b.dataset.chip]; f.elements.s.value = s.start; f.elements.e.value = s.end; f.elements.b.value = +s.brk || 0; live(); });
  const del = $('#del'); if (del) del.onclick = () => { const n = { ...r }; delete n[act ? 'act' : 'plan']; setRec(p, d, n); dlg.close('no'); save(act ? '実績を取り消しました' : 'お休みにしました'); render(); };
  let done; dlg.onclose = () => { if (dlg.returnValue === 'ok' && done) { setRec(p, d, done); save('保存しました'); render(); $(`[data-p="${CSS.escape(p.id)}"][data-d="${d}"]`)?.focus({ preventScroll: true }); } };
  f.onsubmit = e => { done = e.submitter?.value === 'no' ? null : next(); };
  dlg.returnValue = ''; live(); dlg.showModal();
}
function fillMonth(p, ym, from) {
  for (const d of C.daysOf(ym)) { if ((from && d < from) || outside(p, d)) continue; const b = p.base[C.dow(d)], r = rec(p, d); if (b && !r.plan) setRec(p, d, { ...r, plan: { ...b } }); }
}

/* ───────── 年間の見込み ───────── */
const LV = { ok: '余裕あり', near: 'もうすぐ', over: '▲ 超える見込み' };
function vYear() {
  const y = ui.year, off = db.set.payOffset, ps = db.people.filter(p => (!ui.me || p.id === ui.me) && !(p.end && p.end < (y - 1) + '-10-01') && !(p.start && p.start > y + '-12-31'));
  const at = y === +TODAY.slice(0, 4) ? TODAY : y < +TODAY.slice(0, 4) ? y + '-12-31' : y + '-01-01', Yword = y === +TODAY.slice(0, 4) ? '今年' : y + '年';
  return `<div class="bar"><div class="month"><button class="arrow" data-yr="-1" aria-label="前の年">◀</button><h1>${y}年の見込み</h1><button class="arrow" data-yr="1" aria-label="次の年">▶</button></div></div>
  <p class="lead">${y}年1月〜12月に<b>支払われる</b>給料の合計です${off ? `（${off === 1 ? '翌月' : '翌々月'}払いなので、${y - 1}年${13 - off}月分〜${y}年${12 - off}月分）` : ''}。実績のある日は実績、ない日は予定、まだ予定を作っていない月は「基本の曜日」で計算しています。</p>
  <p class="hint" style="margin-bottom:16px">目安です。最終の判断は、社労士・税理士・年金事務所・加入先の健康保険に確認してください。</p>
  ${ps.map(p => {
    const yr = C.year(db, p, y), t = C.termAt(p, at), ls = db.set.lines.filter(l => p.lines.includes(l.id));
    return `<section class="who"><h2>${esc(p.name)}さん</h2><p class="sum num">賃金の見込み <b>${yen(yr.tax)}</b>${yr.extra ? `（賞与など ${yen(yr.extra)} をふくむ）` : ''}${yr.commute ? '　通勤手当 ' + yen(yr.commute) : ''}<br>${t ? `時給 ${yen(t.wage)}　約束の時間 週${t.weekH}時間` : '時給がまだ決まっていません'}</p>
    ${yr.noTerm ? '<p class="warn">時給が決まっていない日の勤務があり、その分は0円で計算しています。</p>' : ''}
    ${ls.map(l => {
      const c = C.checkLine(db, p, l, y, at), top = Math.max(c.calendar, c.contract || 0), h = t && t.wage ? Math.floor(Math.abs(c.room) / t.wage) : 0;
      return `<div class="ln"><div class="top"><b>${esc(l.name)}</b><span class="num">${yen(l.yen)}${l.op === 'lt' ? '未満' : '以下'}</span><span class="st ${c.level}">${LV[c.level]}</span></div>
      <div class="meter ${c.level}"><i style="width:${Math.min(100, top / l.yen * 100)}%"></i></div>
      ${l.kind === 'ins' ? `<p class="fig num">約束どおりに1年働くと ${c.contract == null ? '計算できません（約束の時間が未設定）' : `<b>${yen(c.contract)}</b>　${LV[c.contractLevel]}`}　<span class="hint">扶養に入れるかは、契約からの見込みで見るのが基本</span></p>` : ''}
      <p class="fig num">${Yword}の合計（${l.kind === 'ins' ? '通勤手当こみ' : '通勤手当は入れない'}） <b>${yen(c.calendar)}</b>　${c.room >= 0 ? `あと ${yen(c.room)}（いまの時給で約${h}時間）` : `${yen(-c.room)} 多い`}</p>
      ${c.stale ? `<p class="warn">この金額は${l.years.join('・')}年の分です。${ui.me ? y + '年の金額は、変わることがあります。' : y + '年の金額を確かめて、設定を直してください。'}</p>` : ''}</div>`;
    }).join('') || `<p class="hint" style="padding:0 0 10px">見守る収入の線が選ばれていません${ui.me ? '' : '（設定で選べます）'}。</p>`}
    <details><summary>月ごとの内訳</summary><div class="scroll"><table class="t num"><thead><tr><th>支払日</th><th>働いた分</th><th class="r">時間</th><th class="r">賃金</th><th class="r">通勤手当</th><th>もとの数字</th></tr></thead><tbody>${yr.months.map(m => `<tr><td>${jd(m.payDate)}</td><td>${+m.period.slice(5)}月分</td><td class="r">${C.fmtMin(m.min)}</td><td class="r">${yen(m.wage)}</td><td class="r">${yen(m.commute)}</td><td>${[m.act && '実績', m.plan && '予定', m.base && '基本の曜日'].filter(Boolean).join('＋') || '–'}</td></tr>`).join('')}</tbody></table></div></details></section>`;
  }).join('') || `<div class="notes">${ui.me ? 'この年の勤務はありません。' : 'この年に働く人がいません。'}</div>`}`;
}

/* ───────── 設定（直した分は「保存する」まで下書き） ───────── */
let draft = null, dirty = false;
const blank = () => ({ id: 'p' + Date.now().toString(36), name: '', start: '', end: '', limitH: 19, bonusYear: 0, extras: [], lines: [], base: {}, terms: [{ from: TODAY, wage: '', weekH: '', commuteType: 'none', commute: 0 }], isNew: true });
const I = (path, v, type = 'text', at = '') => `<input data-k="${path}" type="${type}" value="${esc(v)}" ${type === 'number' ? 'inputmode="decimal" min="0"' : ''} ${at}>`;
const O = (path, v, opts, at = '') => `<select data-k="${path}" ${at}>${opts.map(([a, b]) => `<option value="${a}" ${String(v) === String(a) ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
function vSet() {
  if (!ui.sel) ui.sel = db.people[0]?.id || 'common';
  if (!draft) { draft = structuredClone(ui.sel === 'common' ? db.set : ui.sel === 'new' ? blank() : db.people.find(p => p.id === ui.sel)); dirty = false; ui.unlock = false; }
  return `<div class="set"><div class="side">${db.people.map(p => `<button data-sel="${esc(p.id)}" aria-current="${ui.sel === p.id}">${esc(p.name)}</button>`).join('')}<button data-sel="new" aria-current="${ui.sel === 'new'}">＋ 人を足す</button><hr><button data-sel="common" aria-current="${ui.sel === 'common'}">共通の設定</button></div>
  <form class="form" id="fm" novalidate>${ui.sel === 'common' ? fCommon(draft) : fPerson(draft)}<p class="warn" id="err" role="alert" style="margin-top:18px"></p><div class="foot" style="margin-top:8px"><button class="btn main">保存する</button><button type="button" class="btn quiet" id="undo">直す前にもどす</button></div></form></div>`;
}
function termRow(p, t, i) {
  const lock = !p.isNew && !t.fresh && t.from <= TODAY && !ui.unlock ? 'disabled' : '', mw = C.minWageAt(db.set, t.from > TODAY ? t.from : TODAY), now = t === C.termAt(p, TODAY) || t.from > TODAY;
  return `<tr><td>${I(`terms.${i}.from`, t.from, 'date', lock)}</td><td>${I(`terms.${i}.wage`, t.wage, 'number', lock)}</td><td>${I(`terms.${i}.weekH`, t.weekH, 'number', 'step="0.25" ' + lock)}</td><td>${O(`terms.${i}.commuteType`, t.commuteType, [['none', 'なし'], ['day', '1日ごと'], ['month', '1か月ごと']], 'style="min-width:7.4em" ' + lock)}</td><td>${I(`terms.${i}.commute`, t.commute, 'number', lock)}</td><td>${lock || p.terms.length < 2 ? '' : `<button type="button" class="btn quiet" data-rm="terms.${i}">消す</button>`}</td></tr>
  ${now && mw && t.wage && +t.wage < mw.yen ? `<tr><td colspan="6" class="warn">山梨県の最低賃金 ${yen(mw.yen)}（${mw.from}から）を下回っています</td></tr>` : ''}
  ${now && +t.weekH >= db.set.insH ? `<tr><td colspan="6" class="warn">約束の時間が週${db.set.insH}時間以上です。雇用保険・社会保険の対象になるか確認してください</td></tr>` : ''}`;
}
function fPerson(p) {
  return `<h2>${p.isNew ? '人を足す' : esc(p.name) + 'さん'}</h2><div class="f"><label>名前${I('name', p.name)}</label><label>働きはじめた日（空でもよい）${I('start', p.start, 'date')}</label><label>やめた日（空＝続いている）${I('end', p.end, 'date')}</label></div>
  <h3>働く条件</h3><p class="hint">時給や約束の時間が変わったら「新しい条件を足す」を使ってください。始まる日より前の計算は変わりません。</p>
  <div class="scroll"><table class="t"><thead><tr><th>いつから</th><th>時給（円）</th><th>約束の時間（週）</th><th>通勤手当</th><th>金額（円）</th><th></th></tr></thead><tbody>${p.terms.map((t, i) => termRow(p, t, i)).join('')}</tbody></table></div>
  <div class="foot" style="margin-top:8px"><button type="button" class="btn" id="addTerm">新しい条件を足す</button>${!p.isNew && !ui.unlock ? '<button type="button" class="btn quiet" id="unlock">入れまちがいを直す</button>' : ''}</div>${ui.unlock ? '<p class="warn">過去の条件を直すと、これまでの計算も変わります。</p>' : ''}
  <h3>週の上限</h3><div class="f"><label>この時間を超えたら知らせる（時間）${I('limitH', p.limitH, 'number', 'step="0.25"')}</label></div>
  <h3>基本の曜日</h3><p class="hint">月間予定表のもとになります。変えても、もう作った月の予定は変わりません。</p><div class="scroll"><table class="t" style="max-width:480px"><thead><tr><th></th><th>始まり</th><th>終わり</th><th>休憩（分）</th></tr></thead><tbody>${[1, 2, 3, 4, 5, 6, 0].map(w => { const b = p.base[w] || {}; return `<tr><td>${DOW[w]}</td><td>${I(`base.${w}.start`, b.start || '', 'time')}</td><td>${I(`base.${w}.end`, b.end || '', 'time')}</td><td>${I(`base.${w}.brk`, b.brk ?? '', 'number')}</td></tr>`; }).join('')}</tbody></table></div><p class="hint num" id="baseSum"></p>
  <h3>見守る収入の線</h3><p class="hint">どれに当てはまるかは、本人と家族の勤め先に確かめて選びます。</p>${db.set.lines.map(l => `<label class="ck"><input type="checkbox" data-line="${esc(l.id)}" ${p.lines.includes(l.id) ? 'checked' : ''}><span>${esc(l.name)}　<span class="num">${yen(l.yen)}${l.op === 'lt' ? '未満' : '以下'}</span><small>${l.kind === 'tax' ? '税' : '健康保険'}｜${esc(l.who)}</small></span></label>`).join('')}
  <h3>給料のほかに足す収入</h3><p class="hint">賞与、ほかの勤め先の給料、このアプリを使う前に支払われた分など。支払日の年に入ります。</p><div class="scroll"><table class="t"><tbody>${p.extras.map((e, i) => `<tr><td>${I(`extras.${i}.date`, e.date, 'date', 'aria-label="支払日"')}</td><td class="w">${I(`extras.${i}.name`, e.name, 'text', 'placeholder="賞与 など" aria-label="内容"')}</td><td>${I(`extras.${i}.yen`, e.yen, 'number', 'placeholder="金額" aria-label="金額"')}</td><td><button type="button" class="btn quiet" data-rm="extras.${i}">消す</button></td></tr>`).join('')}</tbody></table></div><button type="button" class="btn" id="addExtra" style="margin-top:8px">足す</button>
  <div class="f" style="margin-top:14px"><label>契約で決まっている賞与（1年分・円）${I('bonusYear', p.bonusYear, 'number')}</label></div>`;
}
function fCommon(s) {
  return `<h2>共通の設定</h2><h3>給料の支払い</h3><div class="f"><label>しめ日${O('close', s.close, [[10, '10日'], [15, '15日'], [20, '20日'], [25, '25日'], [31, '月末']])}</label><label>支払う月${O('payOffset', s.payOffset, [[0, 'しめ日と同じ月'], [1, '翌月'], [2, '翌々月']])}</label><label>支払う日${I('payDay', s.payDay, 'number')}</label></div>
  <h3>週の数え方と知らせ</h3><div class="f"><label>週の始まり${O('weekStart', s.weekStart, [...DOW].map((d, i) => [i, d + '曜日']))}</label><label>上限まであと何分で知らせるか${I('nearMin', s.nearMin, 'number')}</label><label>保険の目安（週・時間）${I('insH', s.insH, 'number')}</label><label>収入の線の何％で知らせるか${I('nearPct', s.nearPct, 'number')}</label></div>
  <h3>割増（％）</h3><div class="f"><label>1日8時間を超えた分${I('overPct', s.overPct, 'number')}</label><label>深夜（22時〜翌5時）${I('nightPct', s.nightPct, 'number')}</label></div>
  <h3>収入の線</h3><p class="hint">制度が変わったら、ここの金額を直します。根拠は「<a href="rules.html">制度のルール</a>」にあります。「税」は通勤手当を入れず、「健康保険」は入れて計算します。</p><div class="scroll"><table class="t"><thead><tr><th>名前</th><th>種類</th><th>金額（円）</th><th></th><th>確かめた日</th><th></th></tr></thead><tbody>${s.lines.map((l, i) => `<tr><td class="w">${I(`lines.${i}.name`, l.name)}</td><td>${O(`lines.${i}.kind`, l.kind, [['tax', '税'], ['ins', '健康保険']], 'style="min-width:7.5em"')}</td><td>${I(`lines.${i}.yen`, l.yen, 'number', 'style="min-width:7em"')}</td><td>${O(`lines.${i}.op`, l.op, [['le', '以下'], ['lt', '未満']], 'style="min-width:5.4em"')}</td><td>${I(`lines.${i}.checked`, l.checked, 'date')}</td><td>${db.people.some(p => p.lines.includes(l.id)) ? '<span class="hint" style="white-space:nowrap">使用中</span>' : `<button type="button" class="btn quiet" data-rm="lines.${i}">消す</button>`}</td></tr>`).join('')}</tbody></table></div><button type="button" class="btn" id="addLine" style="margin-top:8px">線を足す</button>
  <h3>山梨県の最低賃金</h3><div class="scroll"><table class="t" style="max-width:420px"><tbody>${s.minWages.map((m, i) => `<tr><td>${I(`minWages.${i}.from`, m.from, 'date', 'aria-label="いつから"')}</td><td>${I(`minWages.${i}.yen`, m.yen, 'number', 'aria-label="金額"')}</td></tr>`).join('')}</tbody></table></div><button type="button" class="btn" id="addMin" style="margin-top:8px">新しい金額を足す</button>`;
}
function setP(o, path, v) { const k = path.split('.'), l = k.pop(); let a = o; for (const x of k) a = a[x] ??= {}; a[l] = v; }
const NUM = /(wage|weekH|commute|limitH|bonusYear|yen|payDay|payOffset|close|weekStart|nearMin|insH|nearPct|overPct|nightPct|brk)$/;
function baseSum() {
  const e = $('#baseSum'); if (!e) return;
  const m = Object.values(draft.base).reduce((s, b) => s + (b ? C.shiftMinutes(b).work : 0), 0), t = C.termAt(draft, TODAY) || draft.terms[0];
  e.innerHTML = `基本の曜日の合計は 週 <b>${C.fmtMin(m)}</b>${t && +t.weekH && m !== t.weekH * 60 ? `　<span class="warn">約束の時間（週${t.weekH}時間）と違います</span>` : ''}`;
}
function checkPerson(p) {
  if (!p.name.trim()) return '名前を入れてください。';
  if (p.start && p.end && p.end < p.start) return 'やめた日が、働きはじめた日より前です。';
  const fr = p.terms.map(t => t.from);
  if (fr.some(x => !x)) return '働く条件の「いつから」を入れてください。';
  if (new Set(fr).size < fr.length) return '同じ日から始まる条件が2つあります。';
  if (p.terms.some(t => !(t.wage > 0))) return '時給を入れてください。';
  if (p.terms.some(t => !(t.weekH > 0) || t.weekH > 40)) return '約束の時間は、0より多く40時間までで入れてください。';
  if (!(p.limitH > 0)) return '週の上限を入れてください。';
  for (const w in p.base) { const b = p.base[w]; if (!b || (!b.start && !b.end)) { delete p.base[w]; continue; } if (!C.shiftMinutes(b).ok) return DOW[w] + '曜日の時間が正しくありません。'; }
  if (p.extras.some(e => !e.date || !(e.yen > 0))) return '「給料のほかに足す収入」の日付と金額を入れてください。';
}
function checkCommon(s) {
  if (!(s.payDay >= 1 && s.payDay <= 31)) return '支払う日は1〜31で入れてください。';
  if (!(s.insH > 0)) return '保険の目安の時間を入れてください。';
  if (!(s.nearPct > 0 && s.nearPct <= 100)) return '収入の線の知らせは1〜100％で入れてください。';
  if ([s.nearMin, s.overPct, s.nightPct].some(v => v === '' || !(v >= 0))) return '知らせと割増は0以上で入れてください。';
  if (s.lines.some(l => !l.name.trim() || !(l.yen > 0))) return '収入の線の名前と金額を入れてください。';
  if (s.minWages.some(m => !m.from || !(m.yen > 0))) return '最低賃金の日付と金額を入れてください。';
}
function saveSet(e) {
  e.preventDefault();
  const common = ui.sel === 'common', er = common ? checkCommon(draft) : checkPerson(draft);
  if (er) { $('#err').textContent = er; return; }
  if (common) db.set = draft;
  else {
    const isNew = draft.isNew, i = db.people.findIndex(p => p.id === draft.id); delete draft.isNew;
    draft.terms.forEach(t => delete t.fresh); draft.terms.sort((a, b) => a.from < b.from ? -1 : 1);
    if (i < 0) db.people.push(draft); else db.people[i] = draft;
    if (isNew) { const from = draft.start || TODAY; for (const m of new Set(Object.keys(db.made).map(k => k.slice(-7)))) if (m >= from.slice(0, 7)) { fillMonth(draft, m, from); db.made[recKey(draft, m)] = true; } ui.sel = draft.id; }   // もう作ってある月にも、その日から予定を入れる
  }
  draft = null; dirty = false; save('保存しました'); render();
}
function bindSet() {
  const fm = $('#fm'), re = () => { const y = scrollY; render(); scrollTo(0, y); };
  baseSum();
  fm.oninput = e => {
    const k = e.target.dataset.k, l = e.target.dataset.line, v = e.target.value; dirty = true; $('#err').textContent = '';
    if (l) draft.lines = e.target.checked ? [...draft.lines, l] : draft.lines.filter(x => x !== l);
    if (k) { setP(draft, k, NUM.test(k) ? (v === '' ? '' : +v) : v); if (/^lines\.\d+\.yen$/.test(k)) draft.lines[k.split('.')[1]].years = []; baseSum(); }
  };
  fm.onchange = e => { if (/^terms\.\d+\.(wage|weekH|from)$/.test(e.target.dataset.k || '')) setTimeout(() => { if (!draft || !$('#fm')) return; const k = document.activeElement?.dataset?.k; re(); if (k) $(`[data-k="${k}"]`)?.focus({ preventScroll: true }); }); };
  fm.onsubmit = saveSet;
  $('#undo').onclick = () => { draft = null; dirty = false; if (ui.sel === 'new') ui.sel = null; render(); };
  $$('[data-sel]').forEach(b => b.onclick = () => { if (dirty && !confirm(LEAVE)) return; ui.sel = b.dataset.sel; draft = null; render(); });
  $$('[data-rm]').forEach(b => b.onclick = () => { const [a, i] = b.dataset.rm.split('.'); draft[a].splice(+i, 1); dirty = true; re(); });
  const add = (id, f) => { const e = $(id); if (e) e.onclick = () => { f(); re(); }; };
  add('#addTerm', () => { draft.terms.push({ ...draft.terms.at(-1), from: '', fresh: true }); dirty = true; });
  add('#unlock', () => ui.unlock = true);
  add('#addExtra', () => { draft.extras.push({ date: '', name: '', yen: '' }); dirty = true; });
  add('#addLine', () => { draft.lines.push({ id: 'l' + Date.now().toString(36), kind: 'tax', name: '', who: '自分で足した線（家族の会社の家族手当など）', yen: '', op: 'le', years: [], checked: TODAY }); dirty = true; });
  add('#addMin', () => { draft.minWages.push({ from: '', yen: '' }); dirty = true; });
}

/* ───────── 全体 ───────── */
const LEAVE = 'まだ保存していない変更があります。捨てて移りますか？';
function render() {
  const h = location.hash.slice(1); ui.v = (ui.me ? ['plan', 'year'] : ['plan', 'year', 'set']).includes(h) ? h : 'plan';
  $('#navSet').hidden = !!ui.me;
  $('#me').innerHTML = '<option value="">予定を作る人</option>' + db.people.map(p => `<option value="${esc(p.id)}" ${ui.me === p.id ? 'selected' : ''}>${esc(p.name)}さん本人</option>`).join('');
  $$('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + ui.v));
  $('#app').innerHTML = ui.v === 'plan' ? vPlan() : ui.v === 'year' ? vYear() : vSet(); if (ui.v === 'set') bindSet();
}
$('#app').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || ui.v === 'set') return; const s = b.dataset;
  if (ui.me && s.d && s.p !== ui.me) return;
  const own = ui.me && db.people.find(p => p.id === ui.me);
  if (s.miss) return openDay(own, s.miss, 'act');
  if (s.q === 'edit') return openDay(own, TODAY, 'act');
  if (s.q === 'same') { const r = rec(own, TODAY); setRec(own, TODAY, { ...r, act: { type: 'work', ...r.plan, by: 'self' } }); save('今日の分を入れました。おつかれさまでした'); return render(); }
  if (s.d) openDay(db.people.find(p => p.id === s.p), s.d);
  else if (s.mv) { ui.ym = C.addMonths(ui.ym, +s.mv); render(); $(`[data-mv="${s.mv}"]`).focus(); }
  else if (s.yr) { ui.year += +s.yr; render(); $(`[data-yr="${s.yr}"]`).focus(); }
  else if (s.mode) { ui.mode = s.mode; render(); if (s.mode === 'act') $('tr.today')?.scrollIntoView({ block: 'center' }); }
  else if (s.all) { for (const p of db.people) { if ((ui.me && p.id !== ui.me) || (ui.who && p.id !== ui.who) || outside(p, s.all)) continue; const r = rec(p, s.all); if (r.plan && !r.act) setRec(p, s.all, { ...r, act: { type: 'work', ...r.plan, by: by() } }); } save(jd(s.all) + ' を予定どおりにしました'); render(); }
  else if (b.id === 'make') { for (const p of db.people) { if ((ui.me && p.id !== ui.me) || (ui.who && p.id !== ui.who) || isMade(p, ui.ym)) continue; fillMonth(p, ui.ym); db.made[recKey(p, ui.ym)] = true; } save(jym(ui.ym) + 'の予定を作りました'); render(); }
  else if (b.id === 'print') print();
});
$('#app').addEventListener('change', e => { if (e.target.id === 'who') { ui.who = e.target.value; render(); } });
addEventListener('hashchange', () => {
  if (ui.v === 'set' && dirty && location.hash !== '#set') { if (!confirm(LEAVE)) { history.replaceState(null, '', '#set'); return; } }
  draft = null; dirty = false; render(); scrollTo(0, 0);
});
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });
$('#me').onchange = e => { if (dirty && !confirm(LEAVE)) { render(); return; } draft = null; dirty = false; ui.me = e.target.value; ui.who = ''; ui.mode = 'plan'; if (ui.me && location.hash === '#set') history.replaceState(null, '', '#plan'); render(); };
$('#reset').onclick = () => { if (confirm('試しに入れた内容を消して、はじめの見本にもどします。')) { db = sampleDb(C, TODAY); draft = null; dirty = false; ui.sel = null; ui.me = ''; save('見本にもどしました'); render(); } };
db = load(); render();
