/* Günlük Takip - uygulama kodu. Veri: localStorage anahtarı "gunluk-takip-v1". */
(function () {
  var KEY = "gunluk-takip-v1";
  var S = emptyState();
  var mode = "loading"; // loading | cloud | local
  var ready = false;
  var docRef = null;
  var tab = "home";
  var kind = "task";
  var goalTab = "active";
  var studyTab = "work";
  var armed = null;          // iki adımlı silme için işaretli öğe
  var openHabit = null;
  var viewDay = "";
  var calOpen = false;
  var calMonth = "";
  var timerSubject = "";
  var studyRange = "day";
  var studyMsg = "";
  var homeDonut = "day";
  var CATS = ["Market", "Yemek", "Ulaşım", "Fatura", "Eğlence", "Sağlık", "Eğitim", "Giyim", "Diğer"];
  var finView = "";
  var spendBy = "store";
  var hDay = "";
  var healthTab = "today";
  var repRange = "month";
  var pendingRestore = null;
  var dlApi = null;
  var settingsMsg = "";
  var habMonth = "";
  var jDay = "";
  var month = "";
  var scope = "month";
  var dayStr = "";
  var loadTimer = null, saveTimer = null;
  var chain = Promise.resolve();
  var saveFailed = false;

  function $(id) { return document.getElementById(id); }
  function h(tag, props) {
    var e = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var kids = [].concat(arguments[i]);
      for (var j = 0; j < kids.length; j++) {
        var kid = kids[j];
        if (kid == null || kid === false) continue;
        e.append(typeof kid === "object" ? kid : document.createTextNode(String(kid)));
      }
    }
    return e;
  }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }

  /* Tarih yardımcıları (yerel saat) */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function today() { return iso(new Date()); }
  function parse(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function short(s) { return parse(s).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }); }
  function diffDays(a, b) { return Math.round((parse(a) - parse(b)) / 86400000); }
  function nowHM() { var n = new Date(); return pad(n.getHours()) + ":" + pad(n.getMinutes()); }
  function weekStart(s) { return addDays(s, -((parse(s).getDay() + 6) % 7)); }
  function rel(s) {
    var n = diffDays(s, today());
    return n === 0 ? "Bugün" : n === 1 ? "Yarın" : n > 1 ? n + " gün sonra" : n === -1 ? "Dün" : (-n) + " gün önce";
  }
  function fmtMin(m) { return m < 60 ? m + " dk" : Math.floor(m / 60) + " sa" + (m % 60 ? " " + (m % 60) + " dk" : ""); }
  function monthLabel(m) { var p = m.split("-"); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString("tr-TR", { month: "long", year: "numeric" }); }
  function monthOf(s) { return s.slice(0, 7); }
  function curMonth() { return today().slice(0, 7); }

  month = curMonth(); dayStr = today(); jDay = today(); habMonth = curMonth(); viewDay = today(); calMonth = curMonth();

  /* Veri */
  function arr(x) { return Array.isArray(x) ? x : []; }
  function defaultSettings() {
    return {
      studyGoalMin: 120, budgetCents: 0, theme: "dark",
      mods: { goals: true, habits: true, study: true, health: true, journal: true, reports: true },
      home: { week: true, donut: true, quick: true, note: true },
      health: { heightCm: 0, water: 2500, kcal: 2200, protein: 120, carb: 250, fat: 70, steps: 8000, sleep: 8 }
    };
  }
  function emptyState() {
    return { goals: [], tasks: [], expenses: [], habits: [], journal: [], sessions: [], books: [], events: [], incomes: [], debts: [], savings: [], trades: [], prices: {}, hlog: [], measures: [], workouts: [], plan: ["", "", "", "", "", "", ""], settings: defaultSettings(), timer: null };
  }
  function normalize(d) {
    d = d || {};
    var out = emptyState();
    out.goals = arr(d.goals).filter(function (g) { return g && g.id && g.title; }).map(function (g) {
      return { id: g.id, title: String(g.title), due: g.due || "", done: !!g.done, doneAt: g.doneAt || "" };
    });
    out.tasks = arr(d.tasks).filter(function (t) { return t && t.id && t.text; }).map(function (t) {
      return { id: t.id, text: String(t.text), goalId: t.goalId || "", date: t.date || today(), time: /^\d\d:\d\d$/.test(t.time || "") ? t.time : "", daily: !!t.daily, doneOn: arr(t.doneOn), pri: t.pri === "high" || t.pri === "low" ? t.pri : "mid", post: Math.max(0, parseInt(t.post, 10) || 0) };
    });
    out.expenses = arr(d.expenses).filter(function (e) {
      return e && e.id && e.store && typeof e.cents === "number" && /^\d{4}-\d\d-\d\d$/.test(e.date || "");
    }).map(function (e) {
      return { id: e.id, store: String(e.store), cents: Math.round(e.cents), date: e.date, time: "", note: e.note ? String(e.note) : "", cat: CATS.indexOf(e.cat) > -1 ? e.cat : "Diğer" };
    });
    out.habits = arr(d.habits).filter(function (x) { return x && x.id && x.name; }).map(function (x) {
      var per = x.per === "week" || x.per === "month" ? x.per : "day";
      var max = per === "week" ? 7 : 31;
      var dn = arr(x.doneOn);
      return { id: x.id, name: String(x.name), per: per, target: per === "day" ? 1 : Math.min(max, Math.max(1, parseInt(x.target, 10) || 1)), doneOn: dn, start: /^\d{4}-\d\d-\d\d$/.test(x.start || "") ? x.start : (dn.slice().sort()[0] || today()) };
    });
    out.journal = arr(d.journal).filter(function (j) { return j && /^\d{4}-\d\d-\d\d$/.test(j.date || ""); }).map(function (j) {
      return { date: j.date, mood: Math.min(5, Math.max(0, parseInt(j.mood, 10) || 0)), good: String(j.good || ""), bad: String(j.bad || ""), learned: String(j.learned || ""), note: String(j.note || "") };
    });
    out.sessions = arr(d.sessions).map(function (s) {
      if (!s) return null;
      var sec = s.sec > 0 ? Math.round(s.sec) : (s.min > 0 ? Math.round(s.min * 60) : 0);
      return s.id && s.date && sec > 0 ? { id: s.id, date: s.date, subject: String(s.subject || "Çalışma"), sec: sec } : null;
    }).filter(Boolean);
    out.books = arr(d.books).filter(function (b) { return b && b.id && b.title && b.total > 0; }).map(function (b) {
      return { id: b.id, title: String(b.title), total: Math.round(b.total), read: Math.min(Math.round(b.total), Math.max(0, Math.round(b.read || 0))), log: arr(b.log).filter(function (l) { return l && l.date && l.pages > 0; }) };
    });
    out.events = arr(d.events).filter(function (e) { return e && e.id && e.title && e.date; }).map(function (e) {
      return { id: e.id, kind: String(e.kind || "Diğer"), title: String(e.title), date: e.date, done: !!e.done };
    });
    var ds = d.settings || {}, st = out.settings;
    if (typeof ds.studyGoalMin === "number" && ds.studyGoalMin >= 0) st.studyGoalMin = Math.round(ds.studyGoalMin);
    if (typeof ds.budgetCents === "number" && ds.budgetCents >= 0) st.budgetCents = Math.round(ds.budgetCents);
    if (ds.theme === "light" || ds.theme === "dark") st.theme = ds.theme;
    Object.keys(st.mods).forEach(function (k) { if (ds.mods && typeof ds.mods[k] === "boolean") st.mods[k] = ds.mods[k]; });
    Object.keys(st.home).forEach(function (k) { if (ds.home && typeof ds.home[k] === "boolean") st.home[k] = ds.home[k]; });
    Object.keys(st.health).forEach(function (k) { var v = ds.health && ds.health[k]; if (typeof v === "number" && v >= 0) st.health[k] = v; });
    var iso0 = /^\d{4}-\d\d-\d\d$/;
    out.incomes = arr(d.incomes).filter(function (e) { return e && e.id && e.source && typeof e.cents === "number" && iso0.test(e.date || ""); }).map(function (e) {
      return { id: e.id, source: String(e.source), cents: Math.round(e.cents), date: e.date, note: e.note ? String(e.note) : "" };
    });
    out.debts = arr(d.debts).filter(function (x) { return x && x.id && x.who && typeof x.cents === "number"; }).map(function (x) {
      return { id: x.id, who: String(x.who), cents: Math.round(x.cents), dir: x.dir === "owed" ? "owed" : "owe", due: x.due || "", note: x.note ? String(x.note) : "", paid: !!x.paid, paidOn: x.paidOn || "" };
    });
    out.savings = arr(d.savings).filter(function (x) { return x && x.id && x.title && typeof x.target === "number" && x.target > 0; }).map(function (x) {
      return { id: x.id, title: String(x.title), target: Math.round(x.target), saved: Math.max(0, Math.round(x.saved || 0)), due: x.due || "", log: arr(x.log).filter(function (l) { return l && l.date && typeof l.cents === "number"; }) };
    });
    out.trades = arr(d.trades).filter(function (x) { return x && x.id && x.sym && x.qty > 0 && x.price >= 0 && x.date; }).map(function (x) {
      return { id: x.id, sym: String(x.sym).toUpperCase().slice(0, 12), side: x.side === "sell" ? "sell" : "buy", qty: +x.qty, price: +x.price, fee: Math.max(0, +x.fee || 0), date: x.date };
    });
    if (d.prices && typeof d.prices === "object") Object.keys(d.prices).forEach(function (k) { if (typeof d.prices[k] === "number" && d.prices[k] >= 0) out.prices[String(k).toUpperCase().slice(0, 12)] = d.prices[k]; });
    var HK = ["weight", "water", "kcal", "protein", "carb", "fat", "sleep", "steps"];
    out.hlog = arr(d.hlog).filter(function (x) { return x && iso0.test(x.date || ""); }).map(function (x) {
      var o = { date: x.date };
      HK.forEach(function (k) { o[k] = typeof x[k] === "number" && x[k] >= 0 ? x[k] : 0; });
      return o;
    });
    out.measures = arr(d.measures).filter(function (x) { return x && x.id && x.date; }).map(function (x) {
      var o = { id: x.id, date: x.date };
      ["waist", "chest", "hip", "arm", "thigh"].forEach(function (k) { o[k] = typeof x[k] === "number" && x[k] > 0 ? x[k] : 0; });
      return o;
    });
    out.workouts = arr(d.workouts).filter(function (x) { return x && x.id && x.date; }).map(function (x) {
      return { id: x.id, date: x.date, name: String(x.name || "Antrenman"), ex: arr(x.ex).filter(function (e) { return e && e.name; }).map(function (e) {
        return { name: String(e.name), sets: arr(e.sets).filter(function (z) { return z && z.reps > 0; }).map(function (z) { return { reps: Math.round(z.reps), kg: Math.max(0, +z.kg || 0) }; }) };
      }) };
    });
    out.plan = out.plan.map(function (_, i) { return d.plan && typeof d.plan[i] === "string" ? d.plan[i].slice(0, 40) : ""; });
    var tm = d.timer;
    if (tm && tm.subject && typeof tm.acc === "number") out.timer = { subject: String(tm.subject), acc: Math.max(0, tm.acc), since: typeof tm.since === "number" ? tm.since : 0, date: tm.date || today() };
    return out;
  }
  function isDone(t, d) { return t.daily ? t.doneOn.indexOf(d) > -1 : t.doneOn.length > 0; }

  function save() {
    if (mode === "local") { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} return; }
    if (mode !== "cloud" || !docRef) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      var snap = JSON.parse(JSON.stringify(Object.assign({ v: 6 }, S)));
      chain = chain.then(function () { return docRef.set(snap); }).then(function () {
        if (saveFailed) { saveFailed = false; renderNote(); }
      }).catch(function () { saveFailed = true; renderNote(); });
    }, 300);
  }
  function commit() { save(); render(); }

  /* Görev hesapları */
  function priRank(t) { return t.pri === "high" ? 0 : t.pri === "low" ? 2 : 1; }
  function byTime(a, b) {
    if (a.time && b.time) { if (a.time !== b.time) return a.time < b.time ? -1 : 1; return priRank(a) - priRank(b); }
    if (a.time) return -1;
    if (b.time) return 1;
    return priRank(a) - priRank(b);
  }
  function postpone(t, d) {
    var base = t.date > d ? t.date : d;
    t.date = addDays(base, 1);
    t.post = (t.post || 0) + 1;
    commit();
  }
  function lists() {
    var d = today();
    var todayList = S.tasks.filter(function (t) {
      return t.daily ? t.date <= d : (t.date === d || (t.date < d && t.doneOn.indexOf(d) > -1));
    }).sort(byTime);
    var overdue = S.tasks.filter(function (t) { return !t.daily && t.date < d && !isDone(t); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var upcoming = S.tasks.filter(function (t) { return !t.daily && t.date > d && !isDone(t); })
      .sort(function (a, b) { return a.date === b.date ? byTime(a, b) : (a.date < b.date ? -1 : 1); });
    return { todayList: todayList, overdue: overdue, upcoming: upcoming };
  }
  function dayList(D) {
    return S.tasks.filter(function (t) { return t.daily ? t.date <= D : t.date === D; }).sort(byTime);
  }
  function goalName(id) {
    for (var i = 0; i < S.goals.length; i++) if (S.goals[i].id === id) return S.goals[i].title;
    return "";
  }
  function toggle(t, day) {
    var d = day || today();
    if (t.daily) { var i = t.doneOn.indexOf(d); if (i > -1) t.doneOn.splice(i, 1); else t.doneOn.push(d); }
    else t.doneOn = t.doneOn.length ? [] : [d];
    commit();
  }
  function removeTask(t) { S.tasks = S.tasks.filter(function (x) { return x.id !== t.id; }); commit(); }

  /* Alışkanlık hesapları */
  function periodKey(x, s) { return x.per === "week" ? weekStart(s) : x.per === "month" ? s.slice(0, 7) : s; }
  function periodCount(x, s) { var k = periodKey(x, s); return x.doneOn.filter(function (d) { return periodKey(x, d) === k; }).length; }
  function targetOf(x) { return x.per === "day" ? 1 : x.target; }
  function met(x, s) { return periodCount(x, s) >= targetOf(x); }
  function prevPeriod(x, s) {
    if (x.per === "week") return addDays(weekStart(s), -7);
    if (x.per === "month") { var p = s.split("-"); return iso(new Date(+p[0], +p[1] - 2, 1)); }
    return addDays(s, -1);
  }
  function habitStreak(x) {
    var d = today(), n = 0;
    if (!met(x, d)) d = prevPeriod(x, d);
    while (met(x, d) && n < 5000) { n++; d = prevPeriod(x, d); }
    return n;
  }
  function unit(x) { return x.per === "week" ? "hafta" : x.per === "month" ? "ay" : "gün"; }
  function habitDue(x) { return x.per === "day" || !met(x, today()) || x.doneOn.indexOf(today()) > -1; }
  function habitLabel(x) { return x.per === "day" ? "Her gün" : x.per === "week" ? "Haftada " + x.target + " gün" : "Ayda " + x.target + " gün"; }
  function toggleHabitOn(x, d) { var i = x.doneOn.indexOf(d); if (i > -1) x.doneOn.splice(i, 1); else x.doneOn.push(d); commit(); }

  function dayStats() {
    var L = lists(), td = today();
    var tasks = L.todayList.concat(L.overdue);
    var tdone = L.todayList.filter(function (t) { return isDone(t, td); }).length;
    var hs = S.habits.filter(habitDue);
    var hdone = hs.filter(function (x) { return x.doneOn.indexOf(td) > -1; }).length;
    var total = tasks.length + hs.length, done = tdone + hdone;
    return { tasks: tasks.length, tdone: tdone, habits: hs.length, hdone: hdone, total: total, done: done, pct: total ? Math.round(done / total * 100) : 0 };
  }
  function doneOnCount(d) {
    return S.tasks.filter(function (t) { return t.doneOn.indexOf(d) > -1; }).length + S.habits.filter(function (x) { return x.doneOn.indexOf(d) > -1; }).length;
  }
  function overallStreak() {
    var set = {};
    S.tasks.forEach(function (t) { t.doneOn.forEach(function (x) { set[x] = 1; }); });
    S.habits.forEach(function (x) { x.doneOn.forEach(function (d) { set[d] = 1; }); });
    var d = today(), n = 0;
    if (!set[d]) d = addDays(d, -1);
    while (set[d]) { n++; d = addDays(d, -1); }
    return n;
  }
  function gstat(g) { return g.done ? "done" : (g.due && g.due < today()) ? "late" : "active"; }

  /* Eğitim hesapları */
  function secIn(from, to) { return S.sessions.filter(function (s) { return s.date >= from && s.date <= to; }).reduce(function (n, s) { return n + s.sec; }, 0); }
  function minutesIn(from, to) { return Math.round(secIn(from, to) / 60); }
  function fmtDur(sec) { sec = Math.round(sec); return sec < 60 ? sec + " sn" : fmtMin(Math.round(sec / 60)); }
  function clock(ms) { var t = Math.max(0, Math.floor(ms / 1000)); return pad(Math.floor(t / 3600)) + ":" + pad(Math.floor(t % 3600 / 60)) + ":" + pad(t % 60); }
  function timerElapsed() { var t = S.timer; return t ? t.acc + (t.since ? Date.now() - t.since : 0) : 0; }
  function timerStart(subject) { studyMsg = ""; S.timer = { subject: subject, acc: 0, since: Date.now(), date: today() }; commit(); }
  function timerPause() { var t = S.timer; if (!t || !t.since) return; t.acc += Date.now() - t.since; t.since = 0; commit(); }
  function timerResume() { var t = S.timer; if (!t || t.since) return; t.since = Date.now(); commit(); }
  function timerFinish() {
    var t = S.timer;
    if (!t) return;
    var sec = Math.round(timerElapsed() / 1000);
    S.timer = null;
    armed = null;
    if (sec < 60) { studyMsg = "1 dakikadan kısa süre kaydedilmedi."; commit(); return; }
    S.sessions.push({ id: uid(), date: t.date || today(), subject: t.subject, sec: sec });
    studyMsg = t.subject + " için " + fmtDur(sec) + " kaydedildi.";
    commit();
  }
  function timerDiscard() { S.timer = null; studyMsg = ""; commit(); }
  function pagesIn(from, to) {
    var n = 0;
    S.books.forEach(function (b) { b.log.forEach(function (l) { if (l.date >= from && l.date <= to) n += l.pages; }); });
    return n;
  }

  /* Günlük */
  function jEntry(d, create) {
    for (var i = 0; i < S.journal.length; i++) if (S.journal[i].date === d) return S.journal[i];
    if (!create) return null;
    var e = { date: d, mood: 0, good: "", bad: "", learned: "", note: "" };
    S.journal.push(e);
    return e;
  }
  function jHas(e) { return e && (e.mood || e.good || e.bad || e.learned || e.note); }

  /* Harcama hesapları */
  function money(c) { return (c / 100).toLocaleString("tr-TR", { style: "currency", currency: "TRY" }); }
  function parseAmount(s) {
    s = String(s || "").replace(/₺|TL|\s/gi, "");
    if (!s) return NaN;
    var lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
    if (lc > -1 && ld > -1) s = lc > ld ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
    else if (lc > -1) s = s.replace(",", ".");
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
    return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
  }
  function shiftMonth(n) {
    var p = month.split("-");
    var d = new Date(+p[0], +p[1] - 1 + n, 1);
    month = d.getFullYear() + "-" + pad(d.getMonth() + 1);
    render();
  }
  function monthExpenses() {
    return S.expenses.map(function (e, i) { return { e: e, i: i }; }).filter(function (x) {
      return scope === "day" ? x.e.date === dayStr : x.e.date.slice(0, 7) === month;
    }).sort(function (a, b) {
      return a.e.date === b.e.date ? b.i - a.i : (a.e.date < b.e.date ? 1 : -1);
    }).map(function (x) { return x.e; });
  }
  function sumC(list) { return list.reduce(function (n, e) { return n + e.cents; }, 0); }
  function removeExpense(e) { S.expenses = S.expenses.filter(function (x) { return x.id !== e.id; }); commit(); }

  /* Ortak çizim parçaları */
  var CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>';
  function checkBtn(on, label, fn, disabled) {
    var b = h("button", { class: "circle" + (on ? " on" : ""), type: "button", role: "checkbox", "aria-checked": String(!!on), "aria-label": label, disabled: !!disabled, onclick: fn });
    b.innerHTML = CHECK;
    return b;
  }
  function delBtn(fn) { return h("button", { class: "x", type: "button", "aria-label": "Sil", title: "Sil", text: "×", onclick: fn }); }
  function emptyBox(title, text, extra) { return h("div", { class: "empty" }, h("strong", { text: title }), h("div", { text: text }), extra || null); }
  function stat(v, l) { return h("div", { class: "stat" }, h("b", { text: v }), h("span", { text: l })); }
  function groupTitle(text, cls, action) {
    return h("div", { class: "group-title" + (cls ? " " + cls : "") }, h("span", { text: text }), action || null);
  }
  function armedBtn(id, label, fn, ask) {
    var on = armed === id;
    return h("button", { class: "link", type: "button", text: on ? (ask || "Silinsin mi?") : label, onclick: function () { if (on) { armed = null; fn(); } else { armed = id; render(); } } });
  }

  function taskRow(t, opts) {
    opts = opts || {};
    var d = opts.day || today();
    var done = isDone(t, d);
    var sub = [];
    if (t.daily) sub.push("Her gün");
    if (t.pri === "high") sub.push("Öncelik yüksek");
    if (t.pri === "low") sub.push("Düşük öncelik");
    if (t.post) sub.push(t.post + " kez ertelendi");
    if (!opts.hideGoal && t.goalId && goalName(t.goalId)) sub.push(goalName(t.goalId));
    if (opts.showDate && !t.daily) {
      if (t.date < d) sub.push(short(t.date) + (diffDays(d, t.date) === 1 ? " · dün" : " · " + diffDays(d, t.date) + " gün gecikti"));
      else sub.push(short(t.date));
    }
    var late = !done && t.time && ((!t.daily && t.date < d) || d < today() || (d === today() && t.time < nowHM()));
    return h("div", { class: "task" + (done ? " done" : "") },
      h("div", { class: "time" + (t.time ? "" : " none") + (late ? " late" : ""), text: t.time || "—" }),
      h("div", { class: "task-main" },
        h("div", { class: "task-title", text: t.text }),
        sub.length ? h("div", { class: "task-sub", text: sub.join(" · ") }) : null),
      checkBtn(done, t.text, function () { toggle(t, d); }, d > today()),
      (!t.daily && !done) ? h("button", { class: "x", type: "button", "aria-label": "Yarına ertele", title: "Yarına ertele", text: "↷", onclick: function () { postpone(t, d); } }) : null,
      delBtn(function () { removeTask(t); }));
  }

  /* Ana panel */
  var QUOTES = [
    "Bugün küçük bir adım at; yarın o adımın üstüne bir tane daha ekle.",
    "Mükemmel olmak zorunda değilsin, düzenli olmak yeterli.",
    "Listenin en zor maddesini önce bitir, gerisi kolaylaşır.",
    "Bir günü kaçırmak sorun değil; ikinci günü kaçırma.",
    "İlerleme yavaş görünür ama durmadığın sürece gerçektir.",
    "Bugünün işini yarına bırakmak yarının yükünü artırır.",
    "Sabah yaptığın tek bir iş gününün tonunu belirler.",
    "Düzen, motivasyon bittiğinde seni ayakta tutan şeydir.",
    "Kendine verdiğin küçük sözleri tutmak güveninin temelidir.",
    "Dinlenmek de planın bir parçasıdır.",
    "Bugün dünden bir tık daha iyi olmak yeter.",
    "Büyük hedefler her gün tamamlanan küçük görevlerden oluşur."
  ];
  function dayOfYear() { var n = new Date(); return Math.floor((n - new Date(n.getFullYear(), 0, 0)) / 86400000); }

  var ICON = {
    target: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
    flame: '<svg viewBox="0 0 24 24"><path d="M12 3c.6 3.2-3.4 5.2-3.4 9.2a4.4 4.4 0 0 0 8.8 0c0-2.2-1-3.4-1.8-4.8-.6 1.2-1.5 1.6-2.4 1.2.4-1.8 0-3.6-1.2-5.6z"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13 3L5.5 13.5H11L10 21l7.5-10.5H12z"/></svg>'
  };
  function iconBox(k) { var e = h("span", { class: "ic" }); e.innerHTML = ICON[k]; return e; }
  function tile(k, label, value, unit) {
    return h("div", { class: "tile" },
      h("div", { class: "tile-top" }, iconBox(k), h("span", { class: "tile-lbl", text: label })),
      h("div", { class: "tile-val" }, h("b", { text: String(value) }), unit ? h("small", { text: unit }) : null));
  }
  function topToggle(active) {
    return h("div", { class: "topseg" }, h("div", { class: "seg s2" },
      h("button", { type: "button", "aria-pressed": String(active === "list"), text: "Liste", onclick: function () { if (active !== "list") { viewDay = today(); calMonth = curMonth(); setTab("today"); } } }),
      h("button", { type: "button", "aria-pressed": String(active === "stats"), text: "İstatistik", onclick: function () { if (active !== "stats") setTab("home"); } })));
  }
  function polar(cx, cy, r, deg) { var a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }
  function arcD(cx, cy, r, a0, a1) {
    var p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a1);
    return "M" + p0[0].toFixed(2) + " " + p0[1].toFixed(2) + "A" + r + " " + r + " 0 " + (a1 - a0 > 180 ? 1 : 0) + " 1 " + p1[0].toFixed(2) + " " + p1[1].toFixed(2);
  }
  function donutSvg(segs, labels) {
    var n = segs.length, cx = 120, cy = 120, r = 64;
    var out = '<svg viewBox="0 0 240 240" role="img" aria-label="Verimlilik dağılımı">';
    if (!n) out += '<circle cx="120" cy="120" r="64" fill="none" style="stroke:var(--fill)" stroke-width="24"/>';
    else if (n === 1) out += '<circle cx="120" cy="120" r="64" fill="none" style="stroke:' + segs[0].c + '" stroke-opacity="' + (segs[0].o == null ? 1 : segs[0].o) + '" stroke-width="24"/>';
    else {
      var step = 360 / n, gap = n > 14 ? 1.5 : 4;
      segs.forEach(function (sg, i) {
        out += '<path d="' + arcD(cx, cy, r, i * step + gap / 2, (i + 1) * step - gap / 2) + '" fill="none" style="stroke:' + sg.c + '" stroke-opacity="' + (sg.o == null ? 1 : sg.o) + '" stroke-width="24"/>';
      });
    }
    if (labels) labels.forEach(function (lb, i) {
      var p = polar(cx, cy, r + 27, (i + .5) * 360 / n);
      out += '<text x="' + p[0].toFixed(1) + '" y="' + p[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="middle" font-size="11" style="fill:var(--ink-2)">' + lb + '</text>';
    });
    return out + '</svg>';
  }

  function renderHome() {
    var box = $("view-home");
    box.textContent = "";
    if (!ready) return;
    var st = dayStats(), td = today(), ws = weekStart(td);
    var wdShort = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"], wdLetter = ["P", "S", "Ç", "P", "C", "C", "P"];
    var days = [], counts = [], planned = [];
    for (var i = 0; i < 7; i++) { var dd = addDays(ws, i); days.push(dd); counts.push(doneOnCount(dd)); planned.push(dayList(dd).length); }
    var mx = Math.max.apply(null, counts.concat([1]));
    var weekTotal = counts.reduce(function (a, b) { return a + b; }, 0);
    var streakN = overallStreak();
    var L = lists();

    box.append(topToggle("stats"));
    box.append(h("div", { class: "tiles" },
      tile("target", "Verimlilik", st.pct, "/100"),
      tile("check", "Biten", st.done, "/ " + st.total),
      tile("flame", "Seri", streakN, "gün")));

    var curM = curMonth(), spentM = sumC(S.expenses.filter(function (e) { return e.date.slice(0, 7) === curM; })), bud = S.settings.budgetCents;
    function miniCard(lbl, val, sub, fn) {
      return h("button", { class: "card tilebtn", type: "button", onclick: fn },
        h("div", { class: "lbl2", text: lbl }), h("div", { style: "font-size:19px;font-weight:700;font-variant-numeric:tabular-nums;margin-top:4px", text: val }), h("div", { class: "task-sub", text: sub }));
    }
    var extra = [miniCard("Bu ay harcama", money(spentM), bud ? "bütçenin %" + Math.round(spentM / bud * 100) + "'i" : "bütçe belirlenmedi", function () { scope = "month"; month = curMonth(); setTab("spend"); })];
    if (modOn("health")) extra.push(miniCard("Bugün su", qtyFmt(hVal(td, "water")) + " ml", "hedef " + qtyFmt(S.settings.health.water) + " ml", function () { healthTab = "today"; hDay = today(); setTab("health"); }));
    box.append(h("div", { class: "grid2", style: "grid-template-columns:repeat(" + extra.length + ",minmax(0,1fr));margin:10px 0" }, extra));
    var ring = h("div", { class: "card" });
    var rw = h("div", { class: "ringwrap" });
    var C = 2 * Math.PI * 48;
    rw.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="rtrack" cx="60" cy="60" r="48"/><circle class="rbar" cx="60" cy="60" r="48" transform="rotate(-90 60 60)" stroke-dasharray="' + C.toFixed(2) + '" stroke-dashoffset="' + (C * (1 - st.pct / 100)).toFixed(2) + '"/></svg>';
    rw.append(h("div", { class: "rtxt" },
      h("b", { text: st.pct + "%" }),
      h("span", { text: parse(td).toLocaleDateString("tr-TR", { day: "numeric", month: "short" }) }),
      h("span", { text: parse(td).toLocaleDateString("tr-TR", { weekday: "short" }) })));
    ring.append(rw);
    var ss = secIn(td, td);
    var studyCard = h("button", { class: "card tilebtn", type: "button", onclick: function () { studyTab = "work"; setTab("study"); } },
      h("div", { class: "tile-top" }, iconBox("bolt"), h("span", { class: "tile-lbl", text: "Bugün çalışma" })),
      h("div", { class: "tile-val sm" }, h("b", { text: ss ? fmtDur(ss) : "0 dk" })));

    var bars = h("div", { class: "bars7" });
    days.forEach(function (d, k) {
      var cnt = counts[k], missed = d < td && planned[k] > 0 && cnt === 0;
      bars.append(h("div", { class: "b7" + (d === td ? " now" : "") + (cnt ? "" : (missed ? " missed" : " zero")), title: short(d) + ": " + cnt + " tamamlanan" },
        h("i", { style: "height:" + (cnt ? Math.max(10, Math.round(cnt / mx * 84)) : (missed ? 8 : 3)) + "px" }),
        h("span", { text: wdLetter[k] })));
    });
    var weekCard = h("div", { class: "card" },
      h("div", { class: "card-title", text: "Haftalık seri" }),
      h("div", { class: "task-sub", text: "Seri: " + streakN + " gün · bu hafta " + weekTotal }),
      bars,
      h("div", { class: "pills" }, h("span", { class: "pill", text: "Tamamlanan" }), h("span", { class: "pill o", text: "Kaçırılan" })));
    box.append(h("div", { class: "grid2" }, h("div", { class: "col" }, ring, studyCard), S.settings.home.week ? weekCard : null));

    var segs, center, labels = null;
    if (homeDonut === "day") {
      var items = [];
      L.overdue.forEach(function () { items.push(false); });
      L.todayList.forEach(function (t) { items.push(isDone(t, td)); });
      S.habits.filter(habitDue).forEach(function (x) { items.push(x.doneOn.indexOf(td) > -1); });
      var nDone = items.filter(Boolean).length;
      segs = items.slice().sort(function (a, b) { return (b ? 1 : 0) - (a ? 1 : 0); }).map(function (v) { return { c: v ? "var(--accent)" : "var(--warm)" }; });
      center = [nDone + "/" + items.length, "tamamlandı"];
    } else {
      segs = days.map(function (d, k) {
        if (counts[k] > 0) return { c: "var(--accent)", o: (0.45 + 0.55 * counts[k] / mx).toFixed(2) };
        if (d < td && planned[k] > 0) return { c: "var(--warm)" };
        return { c: "var(--fill)" };
      });
      labels = wdShort;
      center = [String(weekTotal), "bu hafta"];
    }
    var dbox = h("div", { class: "donutbox" });
    dbox.innerHTML = donutSvg(segs, labels);
    dbox.append(h("div", { class: "dctr" }, h("b", { text: center[0] }), h("span", { text: center[1] })));
    if (S.settings.home.donut) box.append(h("div", { class: "card", style: "margin-top:10px" },
      h("div", { class: "card-title" },
        h("span", { text: "Verimlilik dağılımı" }),
        h("div", { class: "seg s2 mini" }, [["day", "Günlük"], ["week", "Haftalık"]].map(function (x) {
          return h("button", { type: "button", "aria-pressed": String(homeDonut === x[0]), text: x[1], onclick: function () { homeDonut = x[0]; render(); } });
        }))),
      dbox,
      h("div", { class: "pills", style: "justify-content:center" }, h("span", { class: "pill", text: "Tamamlanan" }), h("span", { class: "pill o", text: homeDonut === "day" ? "Bekleyen" : "Kaçırılan" }))));

    if (S.timer) {
      box.append(h("div", { class: "task", style: "cursor:pointer;margin-top:14px", onclick: function () { studyTab = "work"; setTab("study"); } },
        h("div", { class: "task-main" }, h("div", { class: "task-title", text: "Kronometre: " + S.timer.subject }), h("div", { class: "task-sub", text: S.timer.since ? "Çalışıyor" : "Duraklatıldı" })),
        h("div", { class: "amt", "data-tm": "1", text: clock(timerElapsed()) })));
    }

    if (S.settings.home.quick) box.append(groupTitle("Hızlı ekle"));
    var quick = h("div", { class: "quick" });
    [["task", "Görev"], ["habit", "Alışkanlık"], ["spend", "Harcama"], ["study", "Çalışma"]].filter(function (q) { return modOn(kindDef(q[0]).mod); }).forEach(function (q) {
      quick.append(h("button", { class: "link", type: "button", text: "+ " + q[1], onclick: function () { openSheet(q[0]); } }));
    });
    if (modOn("journal")) quick.append(h("button", { class: "link", type: "button", text: "Günlüğe yaz", onclick: function () { jDay = td; setTab("journal"); } }));
    if (S.settings.home.quick) box.append(quick);

    var habs = S.habits.filter(habitDue);
    var todayTasks = L.overdue.concat(L.todayList.slice().sort(function (a, b) { return (isDone(a, td) ? 1 : 0) - (isDone(b, td) ? 1 : 0); }));
    if (habs.length || todayTasks.length) {
      box.append(groupTitle("Bugünkü hedefler", "", h("button", { type: "button", text: "Tümü", onclick: function () { viewDay = today(); calMonth = curMonth(); setTab("today"); } })));
      habs.slice(0, 5).forEach(function (x) { box.append(habitMini(x)); });
      todayTasks.slice(0, 6).forEach(function (t) { box.append(taskRow(t, { showDate: true })); });
    }

    var up = [];
    L.upcoming.forEach(function (t) { if (diffDays(t.date, td) <= 7) up.push({ date: t.date, title: t.text, tag: "Görev" }); });
    S.events.forEach(function (e) { if (!e.done && e.date >= td && diffDays(e.date, td) <= 30) up.push({ date: e.date, title: e.title, tag: e.kind }); });
    S.goals.forEach(function (g) { if (!g.done && g.due && g.due >= td && diffDays(g.due, td) <= 30) up.push({ date: g.due, title: g.title, tag: "Hedef bitişi" }); });
    up.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    box.append(groupTitle("Yaklaşan"));
    if (!up.length) box.append(h("div", { class: "task-sub", style: "padding:6px 2px 10px", text: "Önümüzdeki günlerde etkinlik, sınav ya da hedef bitişi yok." }));
    up.slice(0, 5).forEach(function (u) {
      box.append(h("div", { class: "task" },
        h("div", { class: "task-main" }, h("div", { class: "task-title", text: u.title }), h("div", { class: "task-sub", text: u.tag + " · " + short(u.date) })),
        h("span", { class: "chip", text: rel(u.date) })));
    });

    var noteOn = S.settings.home.note;
    if (noteOn) box.append(groupTitle("Günün notu"));
    if (noteOn) box.append(h("div", { class: "quote", text: QUOTES[dayOfYear() % QUOTES.length] }));
    var je = jEntry(td, false);
    var line = je ? (je.note || je.good || je.learned || je.bad) : "";
    if (line && noteOn) box.append(h("div", { class: "jprev", text: "Bugünkü günlüğün: " + (line.length > 120 ? line.slice(0, 120) + "…" : line) }));
  }

  function habitMini(x) {
    var td = today();
    var on = x.doneOn.indexOf(td) > -1;
    var c = periodCount(x, td);
    return h("div", { class: "task" + (on ? " done" : "") },
      h("div", { class: "task-main" },
        h("div", { class: "task-title", text: x.name }),
        h("div", { class: "task-sub", text: x.per === "day" ? "Alışkanlık · her gün" : "Alışkanlık · " + c + " / " + x.target + (x.per === "week" ? " bu hafta" : " bu ay") })),
      checkBtn(on, x.name, function () { toggleHabitOn(x, td); }));
  }

  /* Bugün */
  function taskCalendar(td) {
    var wrap = h("div", { style: "margin:8px 0 12px" });
    var p = calMonth.split("-");
    var first = new Date(+p[0], +p[1] - 1, 1);
    var dim = new Date(+p[0], +p[1], 0).getDate();
    wrap.append(h("div", { class: "calnav" },
      h("button", { type: "button", "aria-label": "Önceki ay", text: "‹", onclick: function () { var d = new Date(+p[0], +p[1] - 2, 1); calMonth = d.getFullYear() + "-" + pad(d.getMonth() + 1); render(); } }),
      h("span", { text: monthLabel(calMonth) }),
      h("button", { type: "button", "aria-label": "Sonraki ay", text: "›", onclick: function () { var d = new Date(+p[0], +p[1], 1); calMonth = d.getFullYear() + "-" + pad(d.getMonth() + 1); render(); } })));
    var grid = h("div", { class: "cal" });
    ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].forEach(function (w) { grid.append(h("div", { class: "wd", text: w })); });
    for (var g = 0; g < (first.getDay() + 6) % 7; g++) grid.append(h("div", { class: "gap" }));
    for (var d = 1; d <= dim; d++) {
      (function (day) {
        var ds = calMonth + "-" + pad(day);
        var list = dayList(ds);
        var done = list.filter(function (t) { return isDone(t, ds); }).length;
        var cls = (list.length ? (done === list.length ? "full " : (ds < td ? "miss " : "has ")) : "") + (ds === viewDay ? "sel " : "") + (ds === td ? "tdy" : "");
        grid.append(h("button", { type: "button", class: cls, text: String(day), "aria-pressed": String(ds === viewDay),
          "aria-label": short(ds) + (list.length ? ", " + done + " / " + list.length + " görev" : ", görev yok"),
          onclick: function () { viewDay = ds; render(); } }));
      })(d);
    }
    wrap.append(grid, h("div", { class: "legend", text: "Yeşil: o günün tüm görevleri tamam. Kırmızı: geçmiş günde tamamlanmayan görev kaldı. Soluk: görev var. Bir güne dokunup görevlerini işaretleyebilirsin." }));
    return wrap;
  }
  function renderToday() {
    var box = $("view-today");
    box.textContent = "";
    if (!ready) return;
    var td = today();
    var isToday = viewDay === td;
    box.append(topToggle("list"));
    var mid = h("div", { class: "mid" },
      h("button", { class: "link", type: "button", "aria-expanded": String(calOpen), text: calOpen ? "Takvimi kapat" : "Takvim", onclick: function () { calOpen = !calOpen; calMonth = monthOf(viewDay); render(); } }),
      isToday ? null : h("button", { class: "link", type: "button", text: "Bugüne dön", onclick: function () { viewDay = td; calMonth = curMonth(); render(); } }));
    box.append(h("div", { class: "daybar" },
      h("button", { class: "arrow", type: "button", "aria-label": "Önceki gün", text: "‹", onclick: function () { viewDay = addDays(viewDay, -1); calMonth = monthOf(viewDay); render(); } }),
      mid,
      h("button", { class: "arrow", type: "button", "aria-label": "Sonraki gün", text: "›", onclick: function () { viewDay = addDays(viewDay, 1); calMonth = monthOf(viewDay); render(); } })));
    if (calOpen) box.append(taskCalendar(td));

    if (!isToday) {
      var dl = dayList(viewDay);
      var dn = dl.filter(function (t) { return isDone(t, viewDay); }).length;
      if (!dl.length) { box.append(emptyBox(viewDay < td ? "Bu gün görev yok" : "Bu güne görev yok", "+ düğmesine dokun, görevi bu güne ekle.")); return; }
      box.append(groupTitle(rel(viewDay), "", h("span", { text: dn + " / " + dl.length })));
      dl.forEach(function (t) { box.append(taskRow(t, { day: viewDay })); });
      return;
    }

    var L = lists();
    if (!L.todayList.length && !L.overdue.length && !L.upcoming.length) {
      box.append(emptyBox("Bugün boş", "Alttaki + düğmesine dokun, saatiyle birlikte ilk görevini ekle.", S.goals.length === 0 && S.tasks.length === 0 ? h("button", { class: "link", type: "button", text: "Örnek ekle", onclick: addSamples }) : null));
      return;
    }
    if (L.overdue.length) {
      box.append(groupTitle("Geciken", "late"));
      L.overdue.forEach(function (t) { box.append(taskRow(t, { showDate: true })); });
    }
    if (L.todayList.length) {
      box.append(groupTitle("Bugün"));
      L.todayList.forEach(function (t) { box.append(taskRow(t)); });
    }
    if (L.upcoming.length) {
      box.append(groupTitle("Yaklaşan"));
      L.upcoming.slice(0, 8).forEach(function (t) { box.append(taskRow(t, { showDate: true })); });
    }
  }

  /* Daha fazla menüsü */
  function renderMore() {
    var box = $("view-more");
    box.textContent = "";
    if (!ready) return;
    var activeGoals = S.goals.filter(function (g) { return gstat(g) === "active"; }).length;
    var hs = S.habits.filter(habitDue), hdone = hs.filter(function (x) { return x.doneOn.indexOf(today()) > -1; }).length;
    var td = today();
    var items = [
      ["goals", "Hedefler", activeGoals + " aktif hedef", "goals"],
      ["habits", "Alışkanlıklar", S.habits.length ? "Bugün " + hdone + " / " + hs.length : "Henüz alışkanlık yok", "habits"],
      ["study", "Eğitim", "Bugün " + fmtMin(minutesIn(td, td)) + " çalışma · " + pagesIn(td, td) + " sayfa okuma", "study"],
      ["health", "Sağlık ve spor", "Su " + qtyFmt(hVal(td, "water")) + " ml · adım " + qtyFmt(hVal(td, "steps")), "health"],
      ["journal", "Günlük", jHas(jEntry(td, false)) ? "Bugün yazıldı" : "Bugün henüz yazılmadı", "journal"],
      ["reports", "Raporlar", "Günlük, haftalık, aylık analiz", "reports"],
      ["archive", "Arşiv ve zaman", "Tamamlanan, ertelenen, zaman analizi", ""],
      ["settings", "Ayarlar", "Tema, modüller, yedek, dışa aktarma", ""]
    ].filter(function (it) { return modOn(it[3]); });
    var menu = h("div", { class: "menu" });
    items.forEach(function (it) {
      var b = h("button", { type: "button", onclick: function () { if (it[0] === "journal") jDay = td; if (it[0] === "health") hDay = td; setTab(it[0]); } },
        h("div", { class: "mi" }, h("b", { text: it[1] }), h("span", { text: it[2] })));
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      var p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", "M9 6l6 6-6 6");
      svg.append(p);
      b.append(svg);
      menu.append(b);
    });
    box.append(menu);
  }

  /* Hedefler */
  function renderGoals() {
    var box = $("view-goals");
    box.textContent = "";
    if (!ready) return;
    var cnt = { active: 0, done: 0, late: 0 };
    S.goals.forEach(function (g) { cnt[gstat(g)]++; });
    box.append(h("div", { class: "seg", style: "margin-bottom:6px" },
      [["active", "Aktif"], ["done", "Tamamlanan"], ["late", "Yarım kalan"]].map(function (x) {
        return h("button", { type: "button", "aria-pressed": String(goalTab === x[0]), text: x[1] + " " + cnt[x[0]], onclick: function () { goalTab = x[0]; render(); } });
      })));
    var list = S.goals.filter(function (g) { return gstat(g) === goalTab; });
    if (goalTab === "done") list.sort(function (a, b) { return (a.doneAt || "") < (b.doneAt || "") ? 1 : -1; });
    if (!list.length) {
      var msg = goalTab === "active" ? ["Aktif hedef yok", "+ düğmesine dokun, Hedef'i seç ve büyük bir hedef yaz."] :
        goalTab === "done" ? ["Tamamlanan hedef yok", "Bir hedefi bitirince Tamamla'ya dokun; burada geçmişin olarak kalır."] :
        ["Yarım kalan hedef yok", "Bitiş tarihi geçip tamamlanmayan hedefler burada görünür."];
      box.append(emptyBox(msg[0], msg[1]));
      return;
    }
    var d = today();
    list.forEach(function (g) {
      var linked = S.tasks.filter(function (t) { return t.goalId === g.id; }).sort(function (a, b) { return a.date === b.date ? byTime(a, b) : (a.date < b.date ? -1 : 1); });
      var once = linked.filter(function (t) { return !t.daily; });
      var onceDone = once.filter(function (t) { return isDone(t); }).length;
      var dailyDays = linked.filter(function (t) { return t.daily; }).reduce(function (n, t) { return n + t.doneOn.length; }, 0);
      var pct = g.done ? 100 : once.length ? Math.round(onceDone / once.length * 100) : 0;
      var left = "";
      if (g.done) left = g.doneAt ? short(g.doneAt) + " tarihinde tamamlandı" : "Tamamlandı";
      else if (g.due) { var n = diffDays(g.due, d); left = n > 0 ? short(g.due) + " · " + n + " gün kaldı" : n === 0 ? "Bugün son gün" : short(g.due) + " · süre doldu"; }
      var summary = once.length ? onceDone + " / " + once.length + " görev" : (dailyDays ? dailyDays + " gün tamamlandı" : "Henüz görev yok");
      box.append(h("div", { class: "goal" },
        h("div", { class: "goal-top" }, h("h3", { text: g.title }), h("span", { class: "chip" + (g.done ? " green" : ""), text: "%" + pct })),
        h("div", { class: "meter" }, h("i", { style: "width:" + pct + "%" })),
        h("div", { class: "sub" }, h("span", { text: summary }), h("span", { text: left })),
        h("div", { class: "goal-actions" },
          g.done
            ? h("button", { class: "link", type: "button", text: "Geri al", onclick: function () { g.done = false; g.doneAt = ""; commit(); } })
            : h("button", { class: "link", type: "button", text: "Tamamla", onclick: function () { g.done = true; g.doneAt = today(); commit(); } }),
          armedBtn("g" + g.id, "Sil", function () {
            S.goals = S.goals.filter(function (x) { return x.id !== g.id; });
            S.tasks.forEach(function (t) { if (t.goalId === g.id) t.goalId = ""; });
            commit();
          })),
        linked.map(function (t) { return taskRow(t, { hideGoal: true, showDate: true }); })));
    });
  }

  /* Alışkanlıklar */
  function renderHabits() {
    var box = $("view-habits");
    box.textContent = "";
    if (!ready) return;
    if (!S.habits.length) {
      box.append(emptyBox("Henüz alışkanlık yok", "+ düğmesine dokun, Alışkanlık'ı seç. Örneğin her gün 30 dakika kitap, haftada 4 gün spor.",
        h("button", { class: "link", type: "button", text: "Örnek alışkanlıklar ekle", onclick: addHabitSamples })));
      return;
    }
    var td = today();
    S.habits.forEach(function (x) {
      var on = x.doneOn.indexOf(td) > -1;
      var c = periodCount(x, td), tg = targetOf(x);
      var pct = Math.min(100, Math.round(c / tg * 100));
      var st = habitStreak(x);
      var open = openHabit === x.id;
      var el = h("div", { class: "habit" },
        h("div", { class: "hrow" },
          h("div", { class: "task-main", onclick: function () { openHabit = open ? null : x.id; habMonth = curMonth(); render(); } },
            h("div", { class: "task-title", text: x.name }),
            h("div", { class: "task-sub", text: habitLabel(x) + (x.per === "day" ? "" : " · " + c + " / " + tg + (x.per === "week" ? " bu hafta" : " bu ay")) })),
          st ? h("span", { class: "chip green", text: st + " " + unit(x) + " seri" }) : null,
          checkBtn(on, x.name, function () { toggleHabitOn(x, td); })),
        x.per === "day" ? null : h("div", { class: "meter" }, h("i", { style: "width:" + pct + "%" })));
      el.append(habitStrip(x));
      if (open) el.append(habitCalendar(x));
      box.append(el);
    });
  }
  function habitStrip(x) {
    var td = today(), p = curMonth().split("-"), dim = new Date(+p[0], +p[1], 0).getDate(), st = x.start || td;
    var g = h("div", { class: "strip", role: "group", "aria-label": x.name + " bu ay" });
    for (var d = 1; d <= dim; d++) {
      (function (day) {
        var ds = curMonth() + "-" + pad(day), on = x.doneOn.indexOf(ds) > -1;
        var cls = "sq" + (on ? " ok" : (x.per === "day" && ds < td && ds >= st ? " miss" : "")) + (ds === td ? " now" : "");
        g.append(h("button", { type: "button", class: cls, text: String(day), disabled: ds > td, "aria-pressed": String(on),
          "aria-label": short(ds) + (on ? ", yapıldı" : ds < td && x.per === "day" && ds >= st ? ", pas geçildi" : ""), onclick: function () { toggleHabitOn(x, ds); } }));
      })(d);
    }
    return g;
  }
  function habitCalendar(x) {
    var wrap = h("div", {});
    var p = habMonth.split("-");
    var first = new Date(+p[0], +p[1] - 1, 1);
    var dim = new Date(+p[0], +p[1], 0).getDate();
    var td = today();
    var doneCount = x.doneOn.filter(function (d) { return d.slice(0, 7) === habMonth; }).length;
    wrap.append(h("div", { class: "calnav" },
      h("button", { type: "button", "aria-label": "Önceki ay", text: "‹", onclick: function () { var d = new Date(+p[0], +p[1] - 2, 1); habMonth = d.getFullYear() + "-" + pad(d.getMonth() + 1); render(); } }),
      h("span", { text: monthLabel(habMonth) + " · " + doneCount + " gün" }),
      h("button", { type: "button", "aria-label": "Sonraki ay", text: "›", disabled: habMonth >= curMonth(), onclick: function () { var d = new Date(+p[0], +p[1], 1); habMonth = d.getFullYear() + "-" + pad(d.getMonth() + 1); render(); } })));
    var grid = h("div", { class: "cal" });
    ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"].forEach(function (w) { grid.append(h("div", { class: "wd", text: w })); });
    for (var g = 0; g < (first.getDay() + 6) % 7; g++) grid.append(h("div", { class: "gap" }));
    for (var d = 1; d <= dim; d++) {
      (function (day) {
        var ds = habMonth + "-" + pad(day);
        var on = x.doneOn.indexOf(ds) > -1;
        grid.append(h("button", { type: "button", class: (on ? "on " : "") + (ds === td ? "today" : ""), text: String(day), disabled: ds > td, "aria-label": short(ds) + (on ? ", tamamlandı" : ""), "aria-pressed": String(on), onclick: function () { toggleHabitOn(x, ds); } }));
      })(d);
    }
    wrap.append(grid);
    wrap.append(h("div", { class: "goal-actions" }, armedBtn("h" + x.id, "Alışkanlığı sil", function () { S.habits = S.habits.filter(function (y) { return y.id !== x.id; }); openHabit = null; commit(); })));
    return wrap;
  }

  /* Eğitim */
  function subjectKey(s) { return String(s).trim().toLocaleLowerCase("tr-TR"); }
  function recentSubjects() {
    var seen = {}, out = [];
    S.sessions.slice().reverse().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).forEach(function (s) {
      var k = subjectKey(s.subject);
      if (!seen[k] && out.length < 8) { seen[k] = 1; out.push(s.subject); }
    });
    return out;
  }
  function renderWork(box, td) {
    var tm = S.timer;
    var card = h("div", { class: "timer" });
    if (tm) {
      var running = !!tm.since;
      card.append(
        h("div", { class: "lbl", text: running ? "Çalışıyorsun" : "Duraklatıldı" }),
        h("div", { class: "tm-subject", text: tm.subject }),
        h("div", { class: "tm", "data-tm": "1", text: clock(timerElapsed()) }),
        h("div", { class: "tm-actions" },
          running ? h("button", { class: "btn2", type: "button", text: "Duraklat", onclick: timerPause }) : h("button", { class: "btn2", type: "button", text: "Devam et", onclick: timerResume }),
          h("button", { class: "btn2 main", type: "button", text: "Bitir ve kaydet", onclick: timerFinish }),
          armedBtn("tmx", "Vazgeç", timerDiscard, "Süre silinsin mi?")));
    } else {
      var inp = h("input", { class: "field big", id: "tm-subject", type: "text", maxlength: "60", placeholder: "Ne çalışacaksın? Örneğin Matematik", "aria-label": "Çalışma konusu", value: timerSubject });
      inp.addEventListener("input", function () { timerSubject = inp.value; inp.setCustomValidity(""); });
      var start = function () {
        var sj = inp.value.trim();
        if (!sj) { inp.setCustomValidity("Önce konuyu yaz"); inp.reportValidity(); return; }
        inp.blur();
        timerSubject = "";
        timerStart(sj);
      };
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); start(); } });
      card.append(h("div", { class: "tm", text: "00:00:00" }), inp);
      var rec = recentSubjects();
      if (rec.length) card.append(h("div", { class: "chips-row" }, rec.map(function (nm) {
        return h("button", { class: "link", type: "button", text: nm, onclick: function () { inp.value = nm; timerSubject = nm; inp.setCustomValidity(""); } });
      })));
      card.append(h("button", { class: "btn2 main wide", type: "button", text: "Başlat", onclick: start }));
    }
    if (studyMsg) card.append(h("div", { class: "task-sub", text: studyMsg }));
    box.append(card);

    var goal = S.settings.studyGoalMin || 0;
    var todaySec = secIn(td, td);
    var pct = goal ? Math.min(100, Math.round(todaySec / 60 / goal * 100)) : 0;
    var gin = h("input", { class: "field", id: "goal-h", type: "number", min: "0", max: "24", step: "0.5", value: String(goal / 60), "aria-label": "Günlük hedef (saat)" });
    gin.addEventListener("change", function () {
      var v = gin.valueAsNumber;
      S.settings.studyGoalMin = v > 0 ? Math.round(Math.min(24, v) * 60) : 0;
      gin.blur();
      commit();
    });
    box.append(h("div", { class: "gbox" },
      h("div", { class: "top" }, h("b", { text: fmtDur(todaySec) }), h("span", { text: goal ? "Günlük hedef " + fmtMin(goal) + " · %" + pct : "Günlük hedef yok" })),
      goal ? h("div", { class: "meter" }, h("i", { style: "width:" + pct + "%" })) : null,
      goal ? h("div", { class: "sub" }, h("span", { text: todaySec >= goal * 60 ? "Hedefe ulaştın" : "Kalan " + fmtDur(goal * 60 - todaySec) }), h("span", { text: "" })) : null,
      h("label", { class: "ginp" }, h("span", { text: "Günlük hedef (saat)" }), gin)));

    var ws = weekStart(td);
    var from = studyRange === "week" ? ws : studyRange === "month" ? curMonth() + "-01" : td;
    box.append(h("div", { class: "seg", style: "margin:18px 0 4px" },
      [["day", "Bugün"], ["week", "Bu hafta"], ["month", "Bu ay"]].map(function (x) {
        return h("button", { type: "button", "aria-pressed": String(studyRange === x[0]), text: x[1], onclick: function () { studyRange = x[0]; render(); } });
      })));
    var inRange = S.sessions.map(function (s, i) { return { s: s, i: i }; }).filter(function (x) { return x.s.date >= from && x.s.date <= td; })
      .sort(function (a, b) { return a.s.date === b.s.date ? b.i - a.i : (a.s.date < b.s.date ? 1 : -1); }).map(function (x) { return x.s; });
    if (!inRange.length) { box.append(emptyBox("Bu aralıkta çalışma yok", "Kronometreyi başlat ya da + düğmesiyle süre ekle.")); return; }
    var total = inRange.reduce(function (n, s) { return n + s.sec; }, 0);
    var map = {}, order = [];
    inRange.forEach(function (s) {
      var k = subjectKey(s.subject);
      if (!map[k]) { map[k] = { name: s.subject, sec: 0, n: 0 }; order.push(k); }
      map[k].sec += s.sec; map[k].n++;
    });
    var rows = order.map(function (k) { return map[k]; }).sort(function (a, b) { return b.sec - a.sec; });
    var daysN = studyRange === "week" ? diffDays(td, ws) + 1 : parse(td).getDate();
    box.append(h("div", { class: "stats", style: "margin:14px 0 4px" },
      stat(fmtDur(total), "toplam"),
      studyRange === "day" ? stat(String(inRange.length), "kayıt") : stat(fmtDur(total / daysN), "günlük ortalama"),
      stat(String(rows.length), "konu")));

    if (studyRange === "week") {
      var wd = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"], vals = [];
      for (var i = 0; i < 7; i++) vals.push(secIn(addDays(ws, i), addDays(ws, i)));
      var mx = Math.max.apply(null, vals.concat([1]));
      var wk = h("div", { class: "week" });
      vals.forEach(function (v, k) {
        var ds = addDays(ws, k);
        wk.append(h("div", { class: "wcol" + (v ? " has" : "") + (ds === td ? " now" : ""), title: short(ds) + ": " + fmtDur(v) },
          h("span", { text: v ? (v / 3600).toFixed(1).replace(".", ",") : "" }),
          h("div", { class: "bar1", style: "height:" + (v ? Math.max(8, Math.round(v / mx * 70)) : 3) + "px" }),
          h("span", { text: wd[k] })));
      });
      box.append(groupTitle("Günlere göre", "", h("span", { text: "saat" })), wk);
    } else if (studyRange === "month") {
      var dim = new Date(+td.slice(0, 4), +td.slice(5, 7), 0).getDate(), per = [];
      for (var q = 0; q < dim; q++) per.push(0);
      inRange.forEach(function (s) { per[+s.date.slice(8, 10) - 1] += s.sec; });
      var mx2 = Math.max.apply(null, per.concat([1]));
      var cols = h("div", { class: "days" }), labs = h("div", { class: "dlabels" });
      per.forEach(function (v, idx) {
        var day = idx + 1;
        cols.append(h("div", { class: "dcol" + (v ? "" : " zero"), title: day + ": " + fmtDur(v) }, h("i", { style: "height:" + (v ? Math.max(4, Math.round(v / mx2 * 100)) + "%" : "2px") })));
        labs.append(h("span", { text: (day === 1 || day % 5 === 0 || day === dim) ? String(day) : "" }));
      });
      box.append(groupTitle("Günlere göre"), cols, labs);
    }

    box.append(groupTitle("Konulara göre"));
    rows.forEach(function (r) {
      box.append(h("div", { class: "bars-row" },
        h("div", { class: "top" }, h("span", { text: r.name + " · " + r.n + " kez · %" + Math.round(r.sec / total * 100) }), h("b", { text: fmtDur(r.sec) })),
        h("div", { class: "m" }, h("i", { style: "width:" + Math.max(2, Math.round(r.sec / rows[0].sec * 100)) + "%" }))));
    });

    box.append(groupTitle("Kayıtlar"));
    var cur = "";
    inRange.slice(0, 80).forEach(function (s) {
      if (s.date !== cur) {
        cur = s.date;
        var day = cur;
        box.append(h("div", { class: "day-row" },
          h("div", { class: "group-title", text: parse(day).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" }) }),
          h("div", { class: "day-total", text: fmtDur(secIn(day, day)) })));
      }
      box.append(h("div", { class: "task" }, h("div", { class: "task-main" }, h("div", { class: "task-title", text: s.subject })), h("div", { class: "amt", text: fmtDur(s.sec) }),
        delBtn(function () { S.sessions = S.sessions.filter(function (x) { return x.id !== s.id; }); commit(); })));
    });
  }
  function renderStudy() {
    var box = $("view-study");
    box.textContent = "";
    if (!ready) return;
    box.append(h("div", { class: "seg", style: "margin-bottom:6px" },
      [["work", "Çalışma"], ["read", "Okuma"], ["cal", "Takvim"]].map(function (x) {
        return h("button", { type: "button", "aria-pressed": String(studyTab === x[0]), text: x[1], onclick: function () { studyTab = x[0]; render(); } });
      })));
    var td = today(), ws = weekStart(td), ms = td.slice(0, 7) + "-01";
    if (studyTab === "work") {
      renderWork(box, td);
    } else if (studyTab === "read") {
      box.append(h("div", { class: "stats", style: "margin:16px 0 4px" },
        stat(pagesIn(td, td) + " sf", "bugün"), stat(pagesIn(ws, td) + " sf", "bu hafta"), stat(pagesIn(ms, td) + " sf", "bu ay")));
      if (!S.books.length) { box.append(emptyBox("Henüz kitap yok", "+ düğmesine dokun, Kitap'ı seç; adını ve toplam sayfasını yaz.")); return; }
      S.books.forEach(function (b) {
        var pct = Math.round(b.read / b.total * 100);
        var inp = h("input", { class: "field", type: "number", min: "1", inputmode: "numeric", placeholder: "Bugün kaç sayfa okudun?", "aria-label": b.title + " için okunan sayfa" });
        box.append(h("div", { class: "goal" },
          h("div", { class: "goal-top" }, h("h3", { text: b.title }), delBtn(function () { S.books = S.books.filter(function (x) { return x.id !== b.id; }); commit(); })),
          h("div", { class: "meter" }, h("i", { style: "width:" + pct + "%" })),
          h("div", { class: "sub" }, h("span", { text: b.read + " / " + b.total + " sayfa" }), h("span", { text: b.read >= b.total ? "Bitti" : "%" + pct })),
          b.read >= b.total ? null : h("form", { class: "inl", onsubmit: function (e) {
            e.preventDefault();
            var n = parseInt(inp.value, 10);
            if (!(n > 0)) return;
            n = Math.min(n, b.total - b.read);
            b.read += n;
            b.log.push({ date: today(), pages: n });
            commit();
          } }, inp, h("button", { class: "link", type: "submit", text: "Ekle" }))));
      });
    } else {
      var open = S.events.filter(function (e) { return !e.done; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
      var done = S.events.filter(function (e) { return e.done; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      if (!S.events.length) { box.append(emptyBox("Takvim boş", "+ düğmesine dokun, Etkinlik'i seç; sınav, ödev ya da proje tarihini ekle.")); return; }
      var late = open.filter(function (e) { return e.date < td; });
      var next = open.filter(function (e) { return e.date >= td; });
      if (late.length) { box.append(groupTitle("Geçmiş, bitmemiş", "late")); late.forEach(function (e) { box.append(eventRow(e)); }); }
      if (next.length) { box.append(groupTitle("Yaklaşan")); next.forEach(function (e) { box.append(eventRow(e)); }); }
      if (done.length) { box.append(groupTitle("Tamamlanan")); done.slice(0, 10).forEach(function (e) { box.append(eventRow(e)); }); }
    }
  }
  function eventRow(e) {
    return h("div", { class: "task" + (e.done ? " done" : "") },
      h("div", { class: "task-main" }, h("div", { class: "task-title", text: e.title }), h("div", { class: "task-sub", text: e.kind + " · " + short(e.date) })),
      e.done ? null : h("span", { class: "chip", text: rel(e.date) }),
      checkBtn(e.done, e.title, function () { e.done = !e.done; commit(); }),
      delBtn(function () { S.events = S.events.filter(function (x) { return x.id !== e.id; }); commit(); }));
  }

  /* Günlük */
  function renderJournal() {
    var box = $("view-journal");
    box.textContent = "";
    if (!ready) return;
    var td = today();
    var e = jEntry(jDay, false) || { mood: 0, good: "", bad: "", learned: "", note: "" };
    box.append(h("div", { class: "mrow", style: "margin-bottom:6px" },
      h("button", { type: "button", "aria-label": "Önceki gün", text: "‹", onclick: function () { jDay = addDays(jDay, -1); render(); } }),
      h("input", { class: "field", type: "date", value: jDay, max: td, "aria-label": "Gün seç", style: "text-align:center;max-width:220px", onchange: function () { if (this.value) { jDay = this.value; render(); } } }),
      h("button", { type: "button", "aria-label": "Sonraki gün", text: "›", disabled: jDay >= td, onclick: function () { jDay = addDays(jDay, 1); render(); } })));

    box.append(h("span", { class: "jlabel", text: "Bugün nasıl geçti?" }));
    var labels = ["Kötü", "Düşük", "Orta", "İyi", "Harika"];
    box.append(h("div", { class: "mood" }, labels.map(function (l, i) {
      return h("button", { type: "button", "aria-pressed": String(e.mood === i + 1), onclick: function () { var en = jEntry(jDay, true); en.mood = en.mood === i + 1 ? 0 : i + 1; commit(); } }, String(i + 1), h("small", { text: l }));
    })));
    [["good", "Günün olumlu yönleri"], ["bad", "Günün olumsuz yönleri"], ["learned", "Öğrendiğim yeni bilgiler"], ["note", "Düşünce, fikir ya da önemli olay"]].forEach(function (f) {
      var id = "j-" + f[0];
      var ta = h("textarea", { class: "field", id: id, rows: "3", maxlength: "2000", "aria-label": f[1] });
      ta.value = e[f[0]];
      ta.addEventListener("input", function () { var en = jEntry(jDay, true); en[f[0]] = ta.value; save(); });
      box.append(h("label", { class: "jlabel", for: id, text: f[1] }), ta);
    });

    var past = S.journal.filter(function (x) { return jHas(x) && x.date !== jDay; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (past.length) {
      box.append(groupTitle("Önceki günler"));
      var lst = h("div", { class: "jlist" });
      past.slice(0, 30).forEach(function (x) {
        var line = x.note || x.good || x.learned || x.bad || "";
        lst.append(h("div", { class: "task", onclick: function () { jDay = x.date; render(); window.scrollTo(0, 0); } },
          h("div", { class: "task-main" },
            h("div", { class: "task-title", text: parse(x.date).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" }) }),
            line ? h("div", { class: "task-sub", text: line.length > 90 ? line.slice(0, 90) + "…" : line }) : null),
          x.mood ? h("span", { class: "chip", text: "Ruh hâli " + x.mood + "/5" }) : null));
      });
      box.append(lst);
    }
  }

  /* Harcamalar */
  function renderMonths() {
    var box = $("months");
    box.textContent = "";
    box.append(h("div", { class: "kinds" }, FIN.map(function (x) {
      return h("button", { type: "button", "aria-pressed": String(tab === x[0]), text: x[1], onclick: function () { setTab(x[0]); } });
    })));
    if (!(tab === "spend" || tab === "income" || tab === "summary")) return;
    box.append(h("div", { class: "seg s2" },
      h("button", { type: "button", "aria-pressed": String(scope === "month"), text: "Ay", onclick: function () { scope = "month"; render(); } }),
      h("button", { type: "button", "aria-pressed": String(scope === "day"), text: "Gün", onclick: function () { scope = "day"; render(); } })));
    var row;
    if (scope === "month") {
      row = h("div", { class: "mrow" },
        h("button", { type: "button", "aria-label": "Önceki ay", text: "‹", onclick: function () { shiftMonth(-1); } }),
        h("span", { text: monthLabel(month) }),
        h("button", { type: "button", "aria-label": "Sonraki ay", text: "›", disabled: month >= curMonth(), onclick: function () { shiftMonth(1); } }));
    } else {
      row = h("div", { class: "mrow" },
        h("button", { type: "button", "aria-label": "Önceki gün", text: "‹", onclick: function () { dayStr = addDays(dayStr, -1); month = monthOf(dayStr); render(); } }),
        h("input", { class: "field", type: "date", value: dayStr, max: today(), "aria-label": "Gün seç", style: "text-align:center;max-width:220px", onchange: function () { if (this.value) { dayStr = this.value; month = monthOf(dayStr); render(); } } }),
        h("button", { type: "button", "aria-label": "Sonraki gün", text: "›", disabled: dayStr >= today(), onclick: function () { dayStr = addDays(dayStr, 1); month = monthOf(dayStr); render(); } }));
    }
    box.append(row);
  }

  function renderSpend() {
    var box = $("view-spend");
    box.textContent = "";
    if (!ready) return;
    var list = monthExpenses();
    if (!list.length) { box.append(emptyBox(scope === "day" ? "Bu gün harcama yok" : "Bu ay harcama yok", "+ düğmesine dokun, Harcama'yı seç; mağazayı ve tutarı yaz.")); return; }
    var cur = "";
    list.forEach(function (e) {
      if (e.date !== cur) {
        cur = e.date;
        var day = cur;
        box.append(h("div", { class: "day-row" },
          h("div", { class: "group-title", text: parse(day).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long" }) }),
          h("div", { class: "day-total", text: money(sumC(list.filter(function (x) { return x.date === day; }))) })));
      }
      box.append(h("div", { class: "task" },
        h("div", { class: "task-main" }, h("div", { class: "task-title", text: e.store }), h("div", { class: "task-sub", text: e.cat + (e.note ? " · " + e.note : "") })),
        h("div", { class: "amt", text: money(e.cents) }),
        delBtn(function () { removeExpense(e); })));
    });
  }

  function renderSummary() {
    var box = $("view-summary");
    box.textContent = "";
    if (!ready) return;
    var list = monthExpenses(), inc = monthIncomes();
    var p = month.split("-");
    var dim = new Date(+p[0], +p[1], 0).getDate();
    var days = month === curMonth() ? new Date().getDate() : dim;
    var spent = sumC(list), earned = sumC(inc), net = earned - spent;
    var title = scope === "day" ? parse(dayStr).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" }) : monthLabel(month);
    box.append(h("div", { class: "prod" },
      h("div", { class: "lbl", text: title + " · gider" }),
      h("div", { class: "big", style: "font-size:40px", text: money(spent) }),
      h("div", { class: "stats" },
        stat("+" + money(earned), "gelir"),
        stat((net >= 0 ? "+" : "−") + money(Math.abs(net)), net >= 0 ? "kalan" : "açık"),
        stat(String(list.length), "harcama"))));

    if (scope === "month") {
      var bud = S.settings.budgetCents;
      var binp = h("input", { class: "field", type: "text", inputmode: "decimal", placeholder: "Aylık bütçe ₺", value: bud ? String(bud / 100).replace(".", ",") : "", "aria-label": "Aylık bütçe" });
      var bc = h("div", { class: "card", style: "margin-top:14px" }, h("div", { class: "card-title", text: "Aylık bütçe" }));
      if (bud > 0) {
        var pct = Math.round(spent / bud * 100), over = spent > bud;
        bc.append(h("div", { class: "task-sub", text: over ? money(spent - bud) + " aşıldı" : money(bud - spent) + " kaldı · günlük " + money(Math.round((bud - spent) / Math.max(1, (month === curMonth() ? dim - days + 1 : 1)))) }),
          h("div", { class: "bars-row", style: "border:0;padding:8px 0 0" }, h("div", { class: "m" }, h("i", { style: "width:" + Math.min(100, Math.max(2, pct)) + "%;background:" + (over ? "var(--warm)" : "var(--accent)") }))),
          h("div", { class: "task-sub", text: "%" + pct + " kullanıldı · bütçe " + money(bud) }));
      }
      bc.append(h("div", { class: "inrow" }, binp, h("button", { class: "link", type: "button", text: "Kaydet", onclick: function () {
        var v = binp.value.trim() === "" ? 0 : parseAmount(binp.value);
        if (!(v >= 0)) { binp.setCustomValidity("Geçerli tutar yaz"); binp.reportValidity(); return; }
        S.settings.budgetCents = Math.round(v * 100); blurAct(); commit();
      } })));
      box.append(bc);
    }

    if (!list.length) { box.append(emptyBox(scope === "day" ? "Bu gün harcama yok" : "Bu ay harcama yok", "Harcama ekledikçe kategori, mağaza ve günlük dağılım burada oluşur.")); return; }

    var cats = catTotals(list);
    var db = h("div", { class: "donutbox", style: "max-width:200px" });
    db.innerHTML = ringSvg(cats, "Kategorilere göre harcama");
    db.append(h("div", { class: "dctr" }, h("b", { text: String(cats.length) }), h("span", { text: "kategori" })));
    box.append(groupTitle("Kategorilere göre"), db);
    legendRows(box, cats, money);

    var map = {}, order = [];
    list.forEach(function (e) {
      var k = e.store.trim().toLocaleLowerCase("tr-TR");
      if (!map[k]) { map[k] = { name: e.store, c: 0, n: 0 }; order.push(k); }
      map[k].c += e.cents;
      map[k].n++;
    });
    var rows = order.map(function (k) { return map[k]; }).sort(function (a, b) { return b.c - a.c; });
    box.append(groupTitle("Mağazalara göre"));
    rows.forEach(function (r) {
      box.append(h("div", { class: "bars-row" },
        h("div", { class: "top" }, h("span", { text: r.name + " · " + r.n + " kez · %" + Math.round(r.c / spent * 100) }), h("b", { text: money(r.c) })),
        h("div", { class: "m" }, h("i", { style: "width:" + Math.max(2, Math.round(r.c / rows[0].c * 100)) + "%" }))));
    });
    if (scope === "day") return;
    var per = [];
    for (var i = 0; i < dim; i++) per.push(0);
    list.forEach(function (e) { per[+e.date.slice(8, 10) - 1] += e.cents; });
    var mx = Math.max.apply(null, per);
    var cols = h("div", { class: "days" }), labs = h("div", { class: "dlabels" });
    per.forEach(function (c, idx) {
      var day = idx + 1;
      cols.append(h("div", { class: "dcol" + (c ? "" : " zero"), title: day + " " + monthLabel(month) + ": " + money(c) },
        h("i", { style: "height:" + (c ? Math.max(4, Math.round(c / mx * 100)) + "%" : "2px") })));
      labs.append(h("span", { text: (day === 1 || day % 5 === 0 || day === dim) ? String(day) : "" }));
    });
    box.append(groupTitle("Günlere göre"), cols, labs);
    box.append(stat(money(Math.round(spent / days)), "günlük ortalama"));
  }


  /* ===== Finans genişletme ===== */
  var FIN = [["spend", "Harcama"], ["income", "Gelir"], ["summary", "Özet"], ["savings", "Birikim"], ["debts", "Borç"], ["invest", "Yatırım"]];
  var PAL = ["#2f6df6", "#f5a524", "#22b8a0", "#e5527a", "#8b6cf0", "#6bbf4e", "#d9d14a", "#4fb3e8", "#9aa3b2"];
  function isFin(t) { return FIN.some(function (x) { return x[0] === t; }); }
  function blurAct() { var a = document.activeElement; if (a && a.blur) a.blur(); }
  function monthIncomes() {
    return S.incomes.filter(function (e) { return scope === "day" ? e.date === dayStr : e.date.slice(0, 7) === month; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }
  function ringSvg(parts, label) {
    var tot = parts.reduce(function (n, p) { return n + p.v; }, 0);
    var out = '<svg viewBox="0 0 240 240" role="img" aria-label="' + label + '">';
    if (!(tot > 0)) out += '<circle cx="120" cy="120" r="76" fill="none" style="stroke:var(--fill)" stroke-width="30"/>';
    else if (parts.length === 1) out += '<circle cx="120" cy="120" r="76" fill="none" stroke="' + parts[0].c + '" stroke-width="30"/>';
    else {
      var a = 0;
      parts.forEach(function (p) {
        var sw = p.v / tot * 360;
        if (sw > 0.5) out += '<path d="' + arcD(120, 120, 76, a + 0.8, a + sw - 0.8) + '" fill="none" stroke="' + p.c + '" stroke-width="30"/>';
        a += sw;
      });
    }
    return out + '</svg>';
  }
  function legendRows(box, parts, fmt) {
    var tot = parts.reduce(function (n, p) { return n + p.v; }, 0);
    parts.forEach(function (p) {
      var r = h("div", { class: "legend-row" }, h("i", { style: "background:" + p.c }), h("span", { text: p.name + (tot ? " · %" + Math.round(p.v / tot * 100) : "") }), h("b", { text: fmt(p.v) }));
      box.append(r);
    });
  }

  function renderIncome() {
    var box = $("view-income");
    box.textContent = "";
    if (!ready) return;
    var list = monthIncomes();
    if (!list.length) { box.append(emptyBox(scope === "day" ? "Bu gün gelir yok" : "Bu ay gelir yok", "+ düğmesine dokun, Gelir'i seç; kaynağı ve tutarı yaz.")); return; }
    box.append(h("div", { class: "prod" }, h("div", { class: "lbl", text: "Toplam gelir" }), h("div", { class: "big", style: "font-size:36px", text: money(sumC(list)) })));
    list.forEach(function (e) {
      box.append(h("div", { class: "task" },
        h("div", { class: "task-main" }, h("div", { class: "task-title", text: e.source }), h("div", { class: "task-sub", text: short(e.date) + (e.note ? " · " + e.note : "") })),
        h("div", { class: "amt in", text: "+" + money(e.cents) }),
        delBtn(function () { S.incomes = S.incomes.filter(function (x) { return x.id !== e.id; }); commit(); })));
    });
  }

  function catTotals(list) {
    var m = {};
    list.forEach(function (e) { var k = e.cat || "Diğer"; m[k] = (m[k] || 0) + e.cents; });
    return Object.keys(m).map(function (k) { return { name: k, v: m[k] }; }).sort(function (a, b) { return b.v - a.v; }).map(function (p, i) { p.c = PAL[i % PAL.length]; return p; });
  }

  function renderSavings() {
    var box = $("view-savings");
    box.textContent = "";
    if (!ready) return;
    if (!S.savings.length) { box.append(emptyBox("Birikim hedefi yok", "+ düğmesine dokun, Birikim'i seç; hedef tutarı yaz.")); return; }
    var tot = S.savings.reduce(function (n, x) { return n + x.saved; }, 0);
    box.append(h("div", { class: "prod" }, h("div", { class: "lbl", text: "Toplam birikim" }), h("div", { class: "big", style: "font-size:36px", text: money(tot) })));
    S.savings.forEach(function (x) {
      var pct = Math.min(100, Math.round(x.saved / x.target * 100));
      var inp = h("input", { class: "field", type: "text", inputmode: "decimal", placeholder: "Tutar ₺", "aria-label": x.title + " tutar" });
      function apply(sign) {
        var v = parseAmount(inp.value);
        if (!(v > 0)) { inp.setCustomValidity("Geçerli tutar yaz"); inp.reportValidity(); return; }
        var c = Math.round(v * 100) * sign;
        x.saved = Math.max(0, x.saved + c);
        x.log.push({ date: today(), cents: c });
        blurAct(); commit();
      }
      var sub = [money(x.saved) + " / " + money(x.target)];
      if (x.due) sub.push(short(x.due) + " · " + rel(x.due));
      if (x.due && x.saved < x.target && x.due >= today()) {
        var left = Math.max(1, Math.ceil(diffDays(x.due, today()) / 30));
        sub.push("ayda " + money(Math.ceil((x.target - x.saved) / left)) + " gerekir");
      }
      box.append(h("div", { class: "card", style: "margin-top:10px" },
        h("div", { class: "cardrow" }, h("b", { text: x.title }), h("span", { class: "chip" + (pct >= 100 ? " green" : ""), text: "%" + pct })),
        h("div", { class: "task-sub", text: sub.join(" · ") }),
        h("div", { class: "bars-row", style: "border:0;padding:8px 0 0" }, h("div", { class: "m" }, h("i", { style: "width:" + Math.max(2, pct) + "%" }))),
        h("div", { class: "inrow" }, inp,
          h("button", { class: "link", type: "button", text: "+ Ekle", onclick: function () { apply(1); } }),
          h("button", { class: "link", type: "button", text: "− Çek", onclick: function () { apply(-1); } }),
          armedBtn("sv" + x.id, "Sil", function () { S.savings = S.savings.filter(function (z) { return z.id !== x.id; }); commit(); }))));
    });
  }

  function debtRow(x) {
    var late = !x.paid && x.due && x.due < today();
    return h("div", { class: "task" + (x.paid ? " done" : "") },
      h("div", { class: "task-main" }, h("div", { class: "task-title", text: x.who }),
        h("div", { class: "task-sub", text: [x.due ? "Vade " + short(x.due) : "", x.note].filter(Boolean).join(" · ") || (x.dir === "owe" ? "Borcum" : "Alacağım") })),
      late ? h("span", { class: "chip red", text: "Gecikti" }) : null,
      h("div", { class: "amt " + (x.dir === "owed" ? "in" : ""), text: money(x.cents) }),
      checkBtn(x.paid, x.who + " kapandı", function () { x.paid = !x.paid; x.paidOn = x.paid ? today() : ""; commit(); }),
      delBtn(function () { S.debts = S.debts.filter(function (z) { return z.id !== x.id; }); commit(); }));
  }
  function renderDebts() {
    var box = $("view-debts");
    box.textContent = "";
    if (!ready) return;
    if (!S.debts.length) { box.append(emptyBox("Borç ya da alacak yok", "+ düğmesine dokun, Borç / alacak'ı seç.")); return; }
    var owe = S.debts.filter(function (x) { return x.dir === "owe" && !x.paid; }), owed = S.debts.filter(function (x) { return x.dir === "owed" && !x.paid; });
    box.append(h("div", { class: "grid3", style: "grid-template-columns:1fr 1fr" },
      h("div", { class: "card" }, h("div", { class: "lbl2", text: "Borcum" }), h("b", { class: "neg", style: "font-size:20px", text: money(sumC(owe)) })),
      h("div", { class: "card" }, h("div", { class: "lbl2", text: "Alacağım" }), h("b", { class: "pos", style: "font-size:20px", text: money(sumC(owed)) }))));
    function grp(title, arr0) {
      if (!arr0.length) return;
      box.append(groupTitle(title));
      arr0.slice().sort(function (a, b) { return (a.due || "9") < (b.due || "9") ? -1 : 1; }).forEach(function (x) { box.append(debtRow(x)); });
    }
    grp("Borçlarım", owe);
    grp("Alacaklarım", owed);
    grp("Kapananlar", S.debts.filter(function (x) { return x.paid; }));
  }

  /* Yatırım portföyü (ortalama maliyet yöntemi) */
  function portfolio() {
    var by = {}, order = [];
    var tr = S.trades.map(function (t, i) { return { t: t, i: i }; }).sort(function (a, b) { return a.t.date === b.t.date ? a.i - b.i : (a.t.date < b.t.date ? -1 : 1); });
    tr.forEach(function (x) {
      var t = x.t, p = by[t.sym];
      if (!p) { p = by[t.sym] = { sym: t.sym, qty: 0, cost: 0, realized: 0 }; order.push(t.sym); }
      if (t.side === "buy") { p.qty += t.qty; p.cost += t.qty * t.price + t.fee; }
      else {
        var q = Math.min(t.qty, p.qty), avg = p.qty > 0 ? p.cost / p.qty : 0;
        p.realized += q * t.price - t.fee - avg * q;
        p.cost -= avg * q; p.qty -= q;
        if (p.qty < 1e-9) { p.qty = 0; p.cost = 0; }
      }
    });
    var tot = { cost: 0, value: 0, unreal: 0, real: 0, priced: true };
    order.forEach(function (k) {
      var p = by[k];
      p.avg = p.qty > 0 ? p.cost / p.qty : 0;
      p.price = typeof S.prices[k] === "number" ? S.prices[k] : null;
      p.value = p.qty > 0 ? (p.price != null ? p.qty * p.price : p.cost) : 0;
      p.unreal = p.qty > 0 && p.price != null ? p.value - p.cost : 0;
      if (p.qty > 0 && p.price == null) tot.priced = false;
      tot.cost += p.cost; tot.value += p.value; tot.unreal += p.unreal; tot.real += p.realized;
    });
    return { by: by, order: order, totals: tot };
  }
  function tl(x) { return money(Math.round(x * 100)); }
  function signTl(x) { return (x > 0 ? "+" : "") + tl(x); }
  function qtyFmt(q) { return q.toLocaleString("tr-TR", { maximumFractionDigits: 4 }); }

  function renderInvest() {
    var box = $("view-invest");
    box.textContent = "";
    if (!ready) return;
    if (!S.trades.length) { box.append(emptyBox("Henüz işlem yok", "+ düğmesine dokun, Yatırım'ı seç; alış ya da satışı kaydet.")); return; }
    var P = portfolio(), T = P.totals;
    box.append(h("div", { class: "prod" },
      h("div", { class: "lbl", text: "Portföy değeri" + (T.priced ? "" : " (fiyatı girilmeyenler maliyetle)") }),
      h("div", { class: "big", style: "font-size:36px", text: tl(T.value) }),
      h("div", { class: "stats" },
        stat(tl(T.cost), "maliyet"),
        stat(signTl(T.unreal), "gerçekleşmemiş"),
        stat(signTl(T.real), "gerçekleşmiş"))));
    var held = P.order.filter(function (k) { return P.by[k].qty > 0; });
    if (held.length) {
      box.append(groupTitle("Pozisyonlar"));
      held.forEach(function (k) {
        var p = P.by[k];
        var inp = h("input", { class: "field", type: "text", inputmode: "decimal", placeholder: "Güncel fiyat ₺", value: p.price != null ? String(p.price).replace(".", ",") : "", "aria-label": k + " güncel fiyat" });
        var pl = p.price != null ? (p.unreal >= 0 ? "+" : "") + Math.round(p.unreal / p.cost * 1000) / 10 + "%" : "";
        box.append(h("div", { class: "card", style: "margin-top:10px" },
          h("div", { class: "cardrow" }, h("b", { text: k }), h("span", { class: "chip " + (p.unreal < 0 ? "warm" : "green"), text: p.price != null ? signTl(p.unreal) + " · " + pl : "Fiyat gir" })),
          h("div", { class: "task-sub", text: qtyFmt(p.qty) + " adet · ort. maliyet " + tl(p.avg) + " · maliyet " + tl(p.cost) + (p.realized ? " · gerçekleşmiş " + signTl(p.realized) : "") }),
          h("div", { class: "inrow" }, inp, h("button", { class: "link", type: "button", text: "Fiyatı kaydet", onclick: function () {
            var v = parseAmount(inp.value);
            if (!(v >= 0)) { inp.setCustomValidity("Geçerli fiyat yaz"); inp.reportValidity(); return; }
            S.prices[k] = v; blurAct(); commit();
          } }))));
      });
      var parts = held.map(function (k, i) { return { name: k, v: P.by[k].value, c: PAL[i % PAL.length] }; }).sort(function (a, b) { return b.v - a.v; });
      parts.forEach(function (p, i) { p.c = PAL[i % PAL.length]; });
      var db = h("div", { class: "donutbox", style: "max-width:200px" });
      db.innerHTML = ringSvg(parts, "Portföy dağılımı");
      box.append(groupTitle("Portföy dağılımı"), db);
      legendRows(box, parts, tl);
    }
    var closed = P.order.filter(function (k) { return P.by[k].qty === 0 && P.by[k].realized; });
    if (closed.length) {
      box.append(groupTitle("Kapanan pozisyonlar"));
      closed.forEach(function (k) { box.append(h("div", { class: "task" }, h("div", { class: "task-main" }, h("div", { class: "task-title", text: k })), h("div", { class: "amt " + (P.by[k].realized >= 0 ? "in" : "neg"), text: signTl(P.by[k].realized) }))); });
    }
    box.append(groupTitle("İşlemler"));
    S.trades.map(function (t, i) { return { t: t, i: i }; }).sort(function (a, b) { return a.t.date === b.t.date ? b.i - a.i : (a.t.date < b.t.date ? 1 : -1); }).slice(0, 40).forEach(function (x) {
      var t = x.t;
      box.append(h("div", { class: "task" },
        h("div", { class: "task-main" }, h("div", { class: "task-title", text: (t.side === "buy" ? "Alış " : "Satış ") + t.sym }), h("div", { class: "task-sub", text: short(t.date) + " · " + qtyFmt(t.qty) + " × " + tl(t.price) + (t.fee ? " · komisyon " + tl(t.fee) : "") })),
        h("div", { class: "amt", text: tl(t.qty * t.price) }),
        delBtn(function () { S.trades = S.trades.filter(function (z) { return z.id !== t.id; }); commit(); })));
    });
  }

  /* ===== Sağlık ve spor ===== */
  var HG = function () { return S.settings.health; };
  function hEntry(d, create) {
    for (var i = 0; i < S.hlog.length; i++) if (S.hlog[i].date === d) return S.hlog[i];
    if (!create) return null;
    var e = { date: d, weight: 0, water: 0, kcal: 0, protein: 0, carb: 0, fat: 0, sleep: 0, steps: 0 };
    S.hlog.push(e);
    return e;
  }
  function hVal(d, k) { var e = hEntry(d, false); return e ? e[k] : 0; }
  function numIn(placeholder, label) { return h("input", { class: "field", type: "text", inputmode: "decimal", placeholder: placeholder, "aria-label": label }); }
  function lineSvg(pts, unit) {
    if (pts.length < 2) return '';
    var W = 320, H = 130, pl = 8, pr = 8, pt = 14, pb = 18;
    var ys = pts.map(function (p) { return p.y; }), mn = Math.min.apply(null, ys), mx = Math.max.apply(null, ys);
    if (mx - mn < 0.4) { mx += 0.2; mn -= 0.2; }
    var x0 = pts[0].t, x1 = pts[pts.length - 1].t, span = Math.max(1, x1 - x0);
    function X(t) { return pl + (t - x0) / span * (W - pl - pr); }
    function Y(v) { return pt + (1 - (v - mn) / (mx - mn)) * (H - pt - pb); }
    var d = pts.map(function (p, i) { return (i ? "L" : "M") + X(p.t).toFixed(1) + " " + Y(p.y).toFixed(1); }).join("");
    var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Değişim grafiği">';
    out += '<path d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>';
    var last = pts[pts.length - 1];
    out += '<circle cx="' + X(last.t).toFixed(1) + '" cy="' + Y(last.y).toFixed(1) + '" r="4" fill="var(--accent)"/>';
    out += '<text x="' + pl + '" y="10" font-size="10" style="fill:var(--ink-2)">' + mx.toFixed(1) + ' ' + unit + '</text>';
    out += '<text x="' + pl + '" y="' + (H - 4) + '" font-size="10" style="fill:var(--ink-2)">' + mn.toFixed(1) + ' ' + unit + '</text>';
    return out + '</svg>';
  }
  function dayBars(key, goal, fmt, n) {
    n = n || 7;
    var td = today(), vals = [], labs = [];
    for (var i = n - 1; i >= 0; i--) { var d = addDays(td, -i); vals.push(hVal(d, key)); labs.push(["P", "S", "Ç", "P", "C", "C", "P"][(parse(d).getDay() + 6) % 7]); }
    var mx = Math.max.apply(null, vals.concat([goal || 1]));
    var bars = h("div", { class: "bars7" });
    vals.forEach(function (v, i) {
      var hit = goal && v >= goal;
      bars.append(h("div", { class: "b7" + (i === n - 1 ? " now" : "") + (v ? "" : " zero"), title: fmt(v) }, h("i", { style: "height:" + (v ? Math.max(6, Math.round(v / mx * 84)) : 3) + "px" + (v && !hit && goal ? ";opacity:.6" : "") }), h("span", { text: labs[i] })));
    });
    return bars;
  }
  function meter(label, val, goal, unitTxt) {
    var pct = goal ? Math.min(100, Math.round(val / goal * 100)) : 0;
    return h("div", { class: "bars-row" },
      h("div", { class: "top" }, h("span", { text: label }), h("b", { text: qtyFmt(val) + (goal ? " / " + qtyFmt(goal) : "") + " " + unitTxt })),
      h("div", { class: "m" }, h("i", { style: "width:" + Math.max(val ? 2 : 0, pct) + "%" })));
  }

  function setRow(label, key, unitTxt, d, stepNote) {
    var inp = numIn(stepNote || unitTxt, label);
    var cur = hVal(d, key);
    return h("div", { class: "card", style: "margin-top:10px" },
      h("div", { class: "cardrow" }, h("b", { text: label }), h("span", { class: "lbl2", text: cur ? qtyFmt(cur) + " " + unitTxt : "kayıt yok" })),
      h("div", { class: "inrow" }, inp, h("button", { class: "link", type: "button", text: "Kaydet", onclick: function () {
        var v = parseAmount(inp.value);
        if (!(v > 0)) { inp.setCustomValidity("Geçerli sayı yaz"); inp.reportValidity(); return; }
        hEntry(d, true)[key] = v; blurAct(); commit();
      } })));
  }

  function renderHealth() {
    var box = $("view-health");
    box.textContent = "";
    if (!ready) return;
    box.append(h("div", { class: "seg", style: "margin-bottom:10px" }, [["today", "Gün"], ["train", "Antrenman"], ["charts", "Grafik"]].map(function (x) {
      return h("button", { type: "button", "aria-pressed": String(healthTab === x[0]), text: x[1], onclick: function () { healthTab = x[0]; render(); } });
    })));
    if (healthTab === "today") healthDay(box);
    else if (healthTab === "train") healthTrain(box);
    else healthCharts(box);
  }

  function healthDay(box) {
    var d = hDay || today(), G = HG(), e = hEntry(d, false) || { weight: 0, water: 0, kcal: 0, protein: 0, carb: 0, fat: 0, sleep: 0, steps: 0 };
    box.append(h("div", { class: "mrow", style: "margin-bottom:6px" },
      h("button", { type: "button", "aria-label": "Önceki gün", text: "‹", onclick: function () { hDay = addDays(d, -1); render(); } }),
      h("span", { text: d === today() ? "Bugün" : parse(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long" }) }),
      h("button", { type: "button", "aria-label": "Sonraki gün", text: "›", disabled: d >= today(), onclick: function () { hDay = addDays(d, 1); render(); } })));

    var water = h("div", { class: "card" }, meter("Su", e.water, G.water, "ml"));
    var wb = h("div", { class: "inrow" });
    [250, 500].forEach(function (n) { wb.append(h("button", { class: "link", type: "button", text: "+" + n + " ml", onclick: function () { hEntry(d, true).water += n; commit(); } })); });
    wb.append(h("button", { class: "link", type: "button", text: "−250", onclick: function () { var x = hEntry(d, true); x.water = Math.max(0, x.water - 250); commit(); } }));
    water.append(wb);
    box.append(water);

    var kc = h("div", { class: "card", style: "margin-top:10px" },
      meter("Kalori", e.kcal, G.kcal, "kcal"), meter("Protein", e.protein, G.protein, "g"), meter("Karbonhidrat", e.carb, G.carb, "g"), meter("Yağ", e.fat, G.fat, "g"));
    var fk = numIn("kcal", "Kalori"), fp = numIn("P g", "Protein"), fc = numIn("K g", "Karbonhidrat"), ff = numIn("Y g", "Yağ");
    kc.append(h("div", { class: "inrow" }, fk, fp, fc, ff, h("button", { class: "link", type: "button", text: "Öğün ekle", onclick: function () {
      var a = parseAmount(fk.value) || 0, b = parseAmount(fp.value) || 0, c = parseAmount(fc.value) || 0, f = parseAmount(ff.value) || 0;
      if (!(a > 0 || b > 0 || c > 0 || f > 0)) { fk.setCustomValidity("En az bir değer yaz"); fk.reportValidity(); return; }
      var x = hEntry(d, true); x.kcal += a; x.protein += b; x.carb += c; x.fat += f; blurAct(); commit();
    } }), h("button", { class: "link", type: "button", text: "Sıfırla", onclick: function () { var x = hEntry(d, true); x.kcal = x.protein = x.carb = x.fat = 0; commit(); } })));
    box.append(kc);

    box.append(setRow("Kilo", "weight", "kg", d, "72,5"));
    box.append(setRow("Uyku", "sleep", "saat", d, "7,5"));
    box.append(setRow("Adım", "steps", "adım", d, "8500"));
    if (e.sleep || e.steps) box.append(h("div", { class: "card", style: "margin-top:10px" }, meter("Uyku", e.sleep, G.sleep, "saat"), meter("Adım", e.steps, G.steps, "adım")));

    var ms = S.measures.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var last = ms[0], prev = ms[1];
    var bmi = G.heightCm > 0 && (e.weight || lastWeight()) ? (e.weight || lastWeight()) / Math.pow(G.heightCm / 100, 2) : 0;
    box.append(groupTitle("Vücut ölçüleri"));
    if (bmi) box.append(h("div", { class: "task-sub", text: "Boy " + G.heightCm + " cm · VKİ " + bmi.toFixed(1) }));
    else box.append(h("div", { class: "task-sub", text: "VKİ için Ayarlar'dan boyunu gir." }));
    var NM = [["waist", "Bel"], ["chest", "Göğüs"], ["hip", "Kalça"], ["arm", "Kol"], ["thigh", "Bacak"]];
    if (last) NM.forEach(function (n) {
      if (!last[n[0]]) return;
      var dl = prev && prev[n[0]] ? last[n[0]] - prev[n[0]] : null;
      box.append(h("div", { class: "task" }, h("div", { class: "task-main" }, h("div", { class: "task-title", text: n[1] }), h("div", { class: "task-sub", text: short(last.date) })),
        dl != null && dl !== 0 ? h("span", { class: "chip", text: (dl > 0 ? "+" : "") + dl.toFixed(1) }) : null, h("div", { class: "amt", text: last[n[0]] + " cm" })));
    });
    var ins = NM.map(function (n) { return numIn(n[1] + " cm", n[1]); });
    box.append(h("div", { class: "inrow" }, ins, h("button", { class: "link", type: "button", text: "Ölçü kaydet", onclick: function () {
      var o = { id: uid(), date: today() }, any = false;
      NM.forEach(function (n, i) { var v = parseAmount(ins[i].value); o[n[0]] = v > 0 ? v : 0; if (v > 0) any = true; });
      if (!any) { ins[0].setCustomValidity("En az bir ölçü yaz"); ins[0].reportValidity(); return; }
      S.measures = S.measures.filter(function (m) { return m.date !== o.date; }); S.measures.push(o); blurAct(); commit();
    } })));
  }
  function lastWeight() {
    var l = S.hlog.filter(function (x) { return x.weight > 0; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
    return l ? l.weight : 0;
  }

  function exBest(name) {
    var best = 0;
    S.workouts.forEach(function (w) { w.ex.forEach(function (e) { if (e.name.toLowerCase() === name.toLowerCase()) e.sets.forEach(function (z) { if (z.kg > best) best = z.kg; }); }); });
    return best;
  }
  function healthTrain(box) {
    var td = today(), wi = (parse(td).getDay() + 6) % 7;
    box.append(groupTitle("Haftalık program"));
    var names = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
    names.forEach(function (n, i) {
      var inp = h("input", { class: "field", type: "text", maxlength: "40", value: S.plan[i] || "", placeholder: "Dinlenme", "aria-label": n + " program", onchange: function () { S.plan[i] = this.value.trim().slice(0, 40); save(); } });
      box.append(h("div", { class: "wk-row" + (i === wi ? " today" : "") }, h("span", { text: n }), inp));
    });
    box.append(groupTitle("Antrenman kayıtları"));
    var nm = h("input", { class: "field", type: "text", maxlength: "40", placeholder: S.plan[wi] || "Antrenman adı", "aria-label": "Antrenman adı" });
    box.append(h("div", { class: "inrow" }, nm, h("button", { class: "link", type: "button", text: "Antrenman başlat", onclick: function () {
      S.workouts.push({ id: uid(), date: today(), name: nm.value.trim() || S.plan[wi] || "Antrenman", ex: [] }); blurAct(); commit();
    } })));
    var dl = h("datalist", { id: "exlist" });
    var seen = {};
    S.workouts.forEach(function (w) { w.ex.forEach(function (e) { if (!seen[e.name.toLowerCase()]) { seen[e.name.toLowerCase()] = 1; dl.append(h("option", { value: e.name })); } }); });
    box.append(dl);
    if (!S.workouts.length) { box.append(h("div", { class: "task-sub", style: "padding:10px 2px", text: "Henüz antrenman yok. Başlat'a dokunup hareket ve set ekle." })); return; }
    S.workouts.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).slice(0, 12).forEach(function (w) {
      var vol = 0;
      w.ex.forEach(function (e) { e.sets.forEach(function (z) { vol += z.reps * z.kg; }); });
      var card = h("div", { class: "card", style: "margin-top:10px" },
        h("div", { class: "cardrow" }, h("b", { text: w.name }), h("span", { class: "lbl2", text: short(w.date) + (vol ? " · " + qtyFmt(Math.round(vol)) + " kg hacim" : "") })));
      w.ex.forEach(function (e) {
        var sets = h("div", { class: "sets" });
        e.sets.forEach(function (z, zi) {
          sets.append(h("button", { class: "chip", type: "button", title: "Sil", "aria-label": "Seti sil", text: z.reps + "×" + (z.kg ? z.kg + " kg" : "vücut") + " ×", onclick: function () { e.sets.splice(zi, 1); commit(); } }));
        });
        var bst = exBest(e.name);
        card.append(h("div", { class: "task-sub", style: "margin-top:10px", text: e.name + (bst ? " · rekor " + bst + " kg" : "") }), sets);
      });
      var en = h("input", { class: "field", type: "text", maxlength: "40", placeholder: "Hareket", list: "exlist", "aria-label": "Hareket" });
      var er = numIn("Tekrar", "Tekrar"), ek = numIn("kg", "Ağırlık");
      card.append(h("div", { class: "inrow" }, en, er, ek, h("button", { class: "link", type: "button", text: "Set ekle", onclick: function () {
        var name = en.value.trim(), reps = Math.round(parseAmount(er.value)), kg = parseAmount(ek.value) || 0;
        if (!name) { en.setCustomValidity("Hareket adı yaz"); en.reportValidity(); return; }
        if (!(reps > 0)) { er.setCustomValidity("Tekrar sayısı yaz"); er.reportValidity(); return; }
        var ex = w.ex.filter(function (x) { return x.name.toLowerCase() === name.toLowerCase(); })[0];
        if (!ex) { ex = { name: name, sets: [] }; w.ex.push(ex); }
        ex.sets.push({ reps: reps, kg: kg }); blurAct(); commit();
      } }), armedBtn("w" + w.id, "Sil", function () { S.workouts = S.workouts.filter(function (x) { return x.id !== w.id; }); commit(); })));
      box.append(card);
    });
  }

  function healthCharts(box) {
    var G = HG(), td = today();
    var wp = S.hlog.filter(function (x) { return x.weight > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(-60).map(function (x) { return { t: parse(x.date).getTime(), y: x.weight }; });
    var wc = h("div", { class: "card" }, h("div", { class: "card-title", text: "Kilo değişimi" }));
    if (wp.length >= 2) {
      var wd = h("div", { class: "chart" }); wd.innerHTML = lineSvg(wp, "kg");
      var diff = wp[wp.length - 1].y - wp[0].y;
      wc.append(wd, h("div", { class: "task-sub", text: "Son: " + wp[wp.length - 1].y + " kg · değişim " + (diff > 0 ? "+" : "") + diff.toFixed(1) + " kg" }));
    } else wc.append(h("div", { class: "task-sub", text: "Grafik için en az iki farklı günün kilosunu kaydet." }));
    box.append(wc);
    [["water", "Su (ml)", G.water], ["steps", "Adım", G.steps], ["sleep", "Uyku (saat)", G.sleep], ["kcal", "Kalori", G.kcal], ["protein", "Protein (g)", G.protein]].forEach(function (x) {
      var sum = 0, n = 0;
      for (var i = 0; i < 7; i++) { var v = hVal(addDays(td, -i), x[0]); if (v) { sum += v; n++; } }
      box.append(h("div", { class: "card", style: "margin-top:10px" },
        h("div", { class: "card-title" }, h("span", { text: x[1] + " · son 7 gün" }), h("span", { class: "lbl2", text: n ? "ort. " + qtyFmt(Math.round(sum / n * 10) / 10) : "" })),
        dayBars(x[0], x[2], function (v) { return qtyFmt(v); })));
    });
    var ms = S.measures.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (ms.length >= 2) {
      var f = ms[0], l = ms[ms.length - 1];
      var cm = h("div", { class: "card", style: "margin-top:10px" }, h("div", { class: "card-title", text: "Ölçü gelişimi" }),
        h("div", { class: "cmp h" }, h("span", { text: "Ölçü" }), h("span", { text: short(f.date) }), h("span", { text: short(l.date) })));
      [["waist", "Bel"], ["chest", "Göğüs"], ["hip", "Kalça"], ["arm", "Kol"], ["thigh", "Bacak"]].forEach(function (n) {
        if (f[n[0]] && l[n[0]]) cm.append(h("div", { class: "cmp" }, h("span", { text: n[1] }), h("span", { text: f[n[0]] + " cm" }), h("span", { text: l[n[0]] + " cm" })));
      });
      box.append(cm);
    }
  }

  /* ===== Raporlar ===== */
  function daysBetween(a, b) { var o = [], d = a; while (d <= b && o.length < 400) { o.push(d); d = addDays(d, 1); } return o; }
  function periodRanges(r) {
    var td = today();
    if (r === "day") return { cur: [td, td], prev: [addDays(td, -1), addDays(td, -1)], label: "Dün" };
    if (r === "week") { var ws = weekStart(td), n = diffDays(td, ws); return { cur: [ws, td], prev: [addDays(ws, -7), addDays(ws, -7 + n)], label: "Geçen hafta" }; }
    var ms = td.slice(0, 7) + "-01", pp = td.split("-"), pm = iso(new Date(+pp[0], +pp[1] - 2, 1)), nn = +td.slice(8, 10);
    var pe = addDays(pm, nn - 1), pend = iso(new Date(+pp[0], +pp[1] - 1, 0));
    return { cur: [ms, td], prev: [pm, pe > pend ? pend : pe], label: "Geçen ay" };
  }
  function repStats(from, to) {
    var days = daysBetween(from, to), o = { days: days.length, tp: 0, td: 0, hd: 0, hp: 0, study: 0, goalDays: 0, spent: 0, earned: 0, subj: {}, hv: {}, jn: 0 };
    var daily = S.habits.filter(function (x) { return x.per === "day"; });
    days.forEach(function (d) {
      var dl = dayList(d);
      o.tp += dl.length; o.td += dl.filter(function (t) { return isDone(t, d); }).length;
      daily.forEach(function (x) { o.hp++; if (x.doneOn.indexOf(d) > -1) o.hd++; });
      var sec = secIn(d, d); o.study += sec;
      if (S.settings.studyGoalMin && sec / 60 >= S.settings.studyGoalMin) o.goalDays++;
    });
    S.sessions.forEach(function (s) { if (s.date >= from && s.date <= to) o.subj[s.subject] = (o.subj[s.subject] || 0) + s.sec; });
    o.spent = sumC(S.expenses.filter(function (e) { return e.date >= from && e.date <= to; }));
    o.earned = sumC(S.incomes.filter(function (e) { return e.date >= from && e.date <= to; }));
    ["sleep", "water", "steps", "kcal"].forEach(function (k) {
      var s = 0, n = 0;
      days.forEach(function (d) { var v = hVal(d, k); if (v) { s += v; n++; } });
      o.hv[k] = n ? s / n : 0;
    });
    var wl = S.hlog.filter(function (x) { return x.weight > 0 && x.date >= from && x.date <= to; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    o.w0 = wl.length ? wl[0].weight : 0; o.w1 = wl.length ? wl[wl.length - 1].weight : 0;
    o.jn = S.journal.filter(function (j) { return j.date >= from && j.date <= to && jHas(j); }).length;
    o.trate = o.tp ? Math.round(o.td / o.tp * 100) : null;
    o.hrate = o.hp ? Math.round(o.hd / o.hp * 100) : null;
    return o;
  }
  function pctTxt(v) { return v == null ? "—" : "%" + v; }
  function numTxt(v, suf) { return v ? qtyFmt(Math.round(v * 10) / 10) + (suf ? " " + suf : "") : "—"; }

  function renderReports() {
    var box = $("view-reports");
    box.textContent = "";
    if (!ready) return;
    box.append(h("div", { class: "seg", style: "margin-bottom:10px" }, [["day", "Günlük"], ["week", "Haftalık"], ["month", "Aylık"]].map(function (x) {
      return h("button", { type: "button", "aria-pressed": String(repRange === x[0]), text: x[1], onclick: function () { repRange = x[0]; render(); } });
    })));
    var R = periodRanges(repRange), c = repStats(R.cur[0], R.cur[1]), p = repStats(R.prev[0], R.prev[1]);
    var G = HG();

    var t = h("div", { class: "card" }, h("div", { class: "card-title", text: "Önceki dönemle karşılaştırma" }),
      h("div", { class: "cmp h" }, h("span", { text: "" }), h("span", { text: repRange === "day" ? "Bugün" : "Şimdi" }), h("span", { text: R.label })));
    function row(l, a, b) { t.append(h("div", { class: "cmp" }, h("span", { text: l }), h("span", { text: a }), h("span", { text: b }))); }
    row("Görev başarısı", pctTxt(c.trate) + (c.tp ? " (" + c.td + "/" + c.tp + ")" : ""), pctTxt(p.trate));
    row("Alışkanlık", pctTxt(c.hrate), pctTxt(p.hrate));
    row("Çalışma", c.study ? fmtDur(c.study) : "—", p.study ? fmtDur(p.study) : "—");
    row("Gelir", money(c.earned), money(p.earned));
    row("Gider", money(c.spent), money(p.spent));
    row("Net", (c.earned - c.spent >= 0 ? "" : "−") + money(Math.abs(c.earned - c.spent)), (p.earned - p.spent >= 0 ? "" : "−") + money(Math.abs(p.earned - p.spent)));
    row("Uyku (ort.)", numTxt(c.hv.sleep, "sa"), numTxt(p.hv.sleep, "sa"));
    row("Su (ort.)", numTxt(c.hv.water, "ml"), numTxt(p.hv.water, "ml"));
    row("Adım (ort.)", numTxt(c.hv.steps), numTxt(p.hv.steps));
    row("Günlük yazılan", c.jn + " gün", p.jn + " gün");
    box.append(t);

    var gs = S.goals, gd = gs.filter(function (g) { return g.done; }), onTime = gd.filter(function (g) { return !g.due || !g.doneAt || g.doneAt <= g.due; }).length;
    var gc = h("div", { class: "card", style: "margin-top:10px" }, h("div", { class: "card-title", text: "Hedef başarı oranı" }));
    if (gs.length) {
      var gp = Math.round(gd.length / gs.length * 100);
      gc.append(h("div", { class: "task-sub", text: gd.length + " / " + gs.length + " hedef tamamlandı (%" + gp + ") · " + onTime + " tanesi zamanında" }),
        h("div", { class: "bars-row", style: "border:0;padding:8px 0 0" }, h("div", { class: "m" }, h("i", { style: "width:" + Math.max(2, gp) + "%" }))));
    } else gc.append(h("div", { class: "task-sub", text: "Henüz hedef yok." }));
    box.append(gc);

    if (S.habits.length) {
      var hc = h("div", { class: "card", style: "margin-top:10px" }, h("div", { class: "card-title", text: "Alışkanlık devamlılığı" }));
      S.habits.forEach(function (x) {
        var last30 = 0; for (var i = 0; i < 30; i++) if (x.doneOn.indexOf(addDays(today(), -i)) > -1) last30++;
        hc.append(h("div", { class: "cmp", style: "grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)" }, h("span", { text: x.name }), h("span", { text: "seri " + habitStreak(x) + " " + unit(x) + " · 30 gün: " + last30 })));
      });
      box.append(hc);
    }

    var subj = Object.keys(c.subj).sort(function (a, b) { return c.subj[b] - c.subj[a]; });
    if (subj.length) {
      var sc = h("div", { class: "card", style: "margin-top:10px" }, h("div", { class: "card-title", text: "Çalışma süresi analizi" }),
        h("div", { class: "task-sub", text: c.goalDays + " / " + c.days + " gün günlük hedefe ulaşıldı" }));
      subj.slice(0, 6).forEach(function (k) {
        sc.append(h("div", { class: "bars-row" }, h("div", { class: "top" }, h("span", { text: k }), h("b", { text: fmtDur(c.subj[k]) })), h("div", { class: "m" }, h("i", { style: "width:" + Math.max(2, Math.round(c.subj[k] / c.subj[subj[0]] * 100)) + "%" }))));
      });
      box.append(sc);
    }

    var wp = S.hlog.filter(function (x) { return x.weight > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(-60).map(function (x) { return { t: parse(x.date).getTime(), y: x.weight }; });
    if (wp.length >= 2) {
      var wd = h("div", { class: "chart" }); wd.innerHTML = lineSvg(wp, "kg");
      box.append(h("div", { class: "card", style: "margin-top:10px" }, h("div", { class: "card-title", text: "Kilo değişim grafiği" }), wd));
    }

    var good = [], weak = [];
    if (c.trate != null) (c.trate >= 70 ? good : weak).push("Görevlerin %" + c.trate + "'i tamamlandı" + (c.trate < 70 ? "; hedefin %70 üzeri." : "."));
    if (c.hrate != null) (c.hrate >= 70 ? good : weak).push("Günlük alışkanlıkların %" + c.hrate + "'i yapıldı" + (c.hrate < 70 ? "; sık kaçırılanları sabit bir saate bağla." : "."));
    if (S.settings.studyGoalMin && c.days > 0) (c.goalDays >= c.days * 0.6 ? good : weak).push("Çalışma hedefine " + c.goalDays + " / " + c.days + " gün ulaşıldı.");
    if (S.settings.budgetCents > 0 && repRange === "month") (c.spent <= S.settings.budgetCents ? good : weak).push(c.spent <= S.settings.budgetCents ? "Harcama bütçenin içinde (" + money(c.spent) + ")." : "Harcama bütçeyi " + money(c.spent - S.settings.budgetCents) + " aştı.");
    if (p.spent > 0 && c.spent > p.spent * 1.2) weak.push("Gider önceki döneme göre %" + Math.round((c.spent / p.spent - 1) * 100) + " arttı.");
    if (c.earned > 0 && c.spent > c.earned) weak.push("Gider geliri aştı; net " + money(c.spent - c.earned) + " açık.");
    if (c.hv.sleep && c.hv.sleep < G.sleep - 1) weak.push("Uyku ortalaması " + c.hv.sleep.toFixed(1) + " saat; hedef " + G.sleep + ".");
    else if (c.hv.sleep) good.push("Uyku ortalaması " + c.hv.sleep.toFixed(1) + " saat.");
    if (c.hv.water && c.hv.water < G.water * 0.7) weak.push("Su tüketimi hedefin altında (" + Math.round(c.hv.water) + " / " + G.water + " ml).");
    var late = S.tasks.filter(function (x) { return !x.daily && x.date < today() && !isDone(x); }).length;
    if (late) weak.push(late + " görev gecikmiş durumda.");
    var posts = S.tasks.filter(function (x) { return x.post >= 3 && !isDone(x); });
    if (posts.length) weak.push("3 kereden fazla ertelenen görev var: " + posts.slice(0, 2).map(function (x) { return x.text; }).join(", ") + ".");
    var lg = S.goals.filter(function (g) { return gstat(g) === "late"; }).length;
    if (lg) weak.push(lg + " hedefin süresi geçti.");
    if (c.jn === 0 && repRange !== "day") weak.push("Bu dönemde günlük yazılmadı.");
    box.append(groupTitle("Geliştirilmesi gereken alanlar"));
    if (!weak.length) box.append(h("div", { class: "task-sub", style: "padding:6px 2px", text: c.tp || c.hp || c.study || c.spent ? "Belirgin bir sorun görünmüyor." : "Veri girdikçe burada öneriler oluşur." }));
    weak.slice(0, 6).forEach(function (w) { box.append(h("div", { class: "tip", text: w })); });
    if (good.length) { box.append(groupTitle("İyi gidenler")); good.slice(0, 5).forEach(function (w) { box.append(h("div", { class: "tip", text: w })); }); }
  }

  /* ===== Arşiv ve zaman analizi ===== */
  var archTab = "done";
  function renderArchive() {
    var box = $("view-archive");
    box.textContent = "";
    if (!ready) return;
    box.append(h("div", { class: "seg", style: "margin-bottom:10px" }, [["done", "Tamamlanan"], ["post", "Ertelenen"], ["time", "Zaman"]].map(function (x) {
      return h("button", { type: "button", "aria-pressed": String(archTab === x[0]), text: x[1], onclick: function () { archTab = x[0]; render(); } });
    })));
    if (archTab === "done") {
      var items = S.tasks.filter(function (t) { return !t.daily && t.doneOn.length; }).sort(function (a, b) { return a.doneOn[0] < b.doneOn[0] ? 1 : -1; });
      var dcount = S.tasks.filter(function (t) { return t.daily; }).reduce(function (n, t) { return n + t.doneOn.length; }, 0);
      box.append(h("div", { class: "task-sub", text: items.length + " görev arşivde · her gün tekrarlananlardan " + dcount + " tamamlama" }));
      if (!items.length) { box.append(emptyBox("Arşiv boş", "Tamamladığın görevler burada birikir.")); return; }
      var cur = "";
      items.slice(0, 80).forEach(function (t) {
        if (t.doneOn[0] !== cur) { cur = t.doneOn[0]; box.append(groupTitle(short(cur) + " · " + rel(cur))); }
        box.append(taskRow(t, { day: cur, hideGoal: false }));
      });
    } else if (archTab === "post") {
      var ps = S.tasks.filter(function (t) { return t.post > 0; }).sort(function (a, b) { return b.post - a.post; });
      if (!ps.length) { box.append(emptyBox("Ertelenen görev yok", "Görevdeki ↷ düğmesi görevi yarına erteler; burada sayılır.")); return; }
      ps.forEach(function (t) { box.append(taskRow(t, { showDate: true })); });
    } else {
      var td = today(), tk = { Sabah: 0, Öğle: 0, Akşam: 0, Gece: 0 }, tot = 0;
      S.tasks.forEach(function (t) {
        if (!t.time || !t.doneOn.length) return;
        var hr = +t.time.slice(0, 2), k = hr < 5 ? "Gece" : hr < 12 ? "Sabah" : hr < 18 ? "Öğle" : hr < 23 ? "Akşam" : "Gece";
        tk[k] += t.doneOn.length; tot += t.doneOn.length;
      });
      box.append(groupTitle("Saatli görevlerin tamamlanma dağılımı"));
      if (!tot) box.append(h("div", { class: "task-sub", text: "Saatli görev tamamladıkça dağılım görünür." }));
      Object.keys(tk).forEach(function (k) {
        if (!tot) return;
        box.append(h("div", { class: "bars-row" }, h("div", { class: "top" }, h("span", { text: k }), h("b", { text: tk[k] + " · %" + Math.round(tk[k] / tot * 100) })), h("div", { class: "m" }, h("i", { style: "width:" + Math.max(2, Math.round(tk[k] / tot * 100)) + "%" }))));
      });
      var from = addDays(td, -29), subj = {}, all = 0;
      S.sessions.forEach(function (s) { if (s.date >= from) { subj[s.subject] = (subj[s.subject] || 0) + s.sec; all += s.sec; } });
      box.append(groupTitle("Son 30 gün çalışma süresi"));
      var ks = Object.keys(subj).sort(function (a, b) { return subj[b] - subj[a]; });
      if (!ks.length) box.append(h("div", { class: "task-sub", text: "Henüz çalışma kaydı yok." }));
      else box.append(h("div", { class: "task-sub", text: "Toplam " + fmtDur(all) + " · günlük ortalama " + fmtDur(all / 30) }));
      ks.forEach(function (k) { box.append(h("div", { class: "bars-row" }, h("div", { class: "top" }, h("span", { text: k }), h("b", { text: fmtDur(subj[k]) })), h("div", { class: "m" }, h("i", { style: "width:" + Math.max(2, Math.round(subj[k] / subj[ks[0]] * 100)) + "%" })))); });
    }
  }

  /* ===== Ayarlar, dışa aktarma, yedek ===== */
  function applyTheme() {
    try { document.documentElement.setAttribute("data-theme", S.settings.theme === "light" ? "light" : "dark"); } catch (e) {}
  }
  function csvCell(v) { v = v == null ? "" : String(v); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function toCsv(head, rows) { return "﻿" + [head].concat(rows).map(function (r) { return r.map(csvCell).join(";"); }).join("\r\n"); }
  function cents(c) { return (c / 100).toFixed(2).replace(".", ","); }
  async function saveFile(filename, data) {
    try {
      if (dlApi === null) dlApi = (window.claude && window.claude.use) ? await window.claude.use("downloads") : false;
      if (dlApi) await dlApi.save({ filename: filename, data: data });
      else {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
        a.download = filename;
        document.body.append(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      }
      settingsMsg = filename + " kaydedildi.";
    } catch (e) {
      settingsMsg = e && e.code === "declined" ? "İndirme iptal edildi." : "Dosya kaydedilemedi.";
    }
    renderSettings();
  }
  function icsEsc(t) { return String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, " "); }
  function icsDT(d, hm) { return d.replace(/-/g, "") + "T" + hm.replace(":", "") + "00"; }
  function exportIcs() {
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Gunluk Takip//TR", "CALSCALE:GREGORIAN"], n = 0, td = today();
    var stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    S.tasks.forEach(function (t) {
      if (!t.time) return;
      if (!t.daily && (t.date < td || isDone(t))) return;
      var d = t.daily ? (t.date > td ? t.date : td) : t.date;
      var m = Math.min(1439, +t.time.slice(0, 2) * 60 + +t.time.slice(3, 5) + 15), end = pad(Math.floor(m / 60)) + ":" + pad(m % 60);
      L.push("BEGIN:VEVENT", "UID:" + t.id + "@gunluk-takip", "DTSTAMP:" + stamp, "DTSTART:" + icsDT(d, t.time), "DTEND:" + icsDT(d, end), "SUMMARY:" + icsEsc(t.text));
      if (t.daily) L.push("RRULE:FREQ=DAILY");
      L.push("BEGIN:VALARM", "TRIGGER:PT0S", "ACTION:DISPLAY", "DESCRIPTION:" + icsEsc(t.text), "END:VALARM", "END:VEVENT");
      n++;
    });
    L.push("END:VCALENDAR");
    if (!n) { settingsMsg = "Saatli ve açık görev yok. Göreve saat ekleyince buradan aktarabilirsin."; renderSettings(); return; }
    saveFile("hatirlaticilar.ics", L.join("\r\n") + "\r\n");
  }
  var EXPORTS = [
    ["Harcamalar", "harcamalar.csv", function () { return toCsv(["Tarih", "Yer", "Kategori", "Tutar", "Not"], S.expenses.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (e) { return [e.date, e.store, e.cat, cents(e.cents), e.note]; })); }],
    ["Gelirler", "gelirler.csv", function () { return toCsv(["Tarih", "Kaynak", "Tutar", "Not"], S.incomes.map(function (e) { return [e.date, e.source, cents(e.cents), e.note]; })); }],
    ["Yatırım işlemleri", "yatirim-islemleri.csv", function () { return toCsv(["Tarih", "İşlem", "Sembol", "Adet", "Fiyat", "Komisyon"], S.trades.map(function (t) { return [t.date, t.side === "buy" ? "Alış" : "Satış", t.sym, t.qty, String(t.price).replace(".", ","), String(t.fee).replace(".", ",")]; })); }],
    ["Görevler", "gorevler.csv", function () { return toCsv(["Görev", "Tarih", "Saat", "Her gün", "Öncelik", "Tamamlanma günleri"], S.tasks.map(function (t) { return [t.text, t.date, t.time, t.daily ? "evet" : "", t.pri, t.doneOn.join(" ")]; })); }],
    ["Çalışma", "calisma.csv", function () { return toCsv(["Tarih", "Konu", "Dakika"], S.sessions.map(function (s) { return [s.date, s.subject, Math.round(s.sec / 60)]; })); }],
    ["Sağlık", "saglik.csv", function () { return toCsv(["Tarih", "Kilo", "Su ml", "Kalori", "Protein", "Karbonhidrat", "Yağ", "Uyku saat", "Adım"], S.hlog.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (x) { return [x.date, x.weight, x.water, x.kcal, x.protein, x.carb, x.fat, x.sleep, x.steps]; })); }]
  ];

  function setSwitch(label, sub, on, fn) {
    var cb = h("input", { type: "checkbox", "aria-label": label, onchange: function () { fn(this.checked); } });
    cb.checked = !!on;
    return h("label", { class: "setrow" }, h("span", {}, h("b", { text: label, style: "font-weight:600" }), sub ? h("div", { class: "task-sub", text: sub }) : null), cb);
  }
  function numSet(label, getv, setv, suffix) {
    var inp = h("input", { class: "field", type: "text", inputmode: "decimal", value: getv() ? String(getv()).replace(".", ",") : "", style: "max-width:110px;text-align:right", "aria-label": label, onchange: function () {
      var v = this.value.trim() === "" ? 0 : parseAmount(this.value);
      if (v >= 0) { setv(v); save(); } else { this.value = getv() ? String(getv()).replace(".", ",") : ""; }
    } });
    return h("div", { class: "setrow" }, h("span", { text: label + (suffix ? " (" + suffix + ")" : "") }), inp);
  }

  function renderSettings() {
    var box = $("view-settings");
    if (!box) return;
    box.textContent = "";
    if (!ready) return;
    var st = S.settings, G = st.health;
    box.append(groupTitle("Görünüm"));
    box.append(h("div", { class: "seg s2" }, [["dark", "Koyu"], ["light", "Açık"]].map(function (x) {
      return h("button", { type: "button", "aria-pressed": String(st.theme === x[0]), text: x[1], onclick: function () { st.theme = x[0]; applyTheme(); commit(); } });
    })));

    box.append(groupTitle("Modüller"));
    [["goals", "Hedefler"], ["habits", "Alışkanlıklar"], ["study", "Eğitim"], ["health", "Sağlık ve spor"], ["journal", "Günlük"], ["reports", "Raporlar"]].forEach(function (m) {
      box.append(setSwitch(m[1], "", st.mods[m[0]], function (v) { st.mods[m[0]] = v; commit(); }));
    });
    box.append(groupTitle("Ana ekran"));
    [["week", "Haftalık seri"], ["donut", "Verimlilik dağılımı"], ["quick", "Hızlı ekle"], ["note", "Günün notu"]].forEach(function (m) {
      box.append(setSwitch(m[1], "", st.home[m[0]], function (v) { st.home[m[0]] = v; commit(); }));
    });

    box.append(groupTitle("Hedefler"));
    box.append(numSet("Aylık bütçe", function () { return st.budgetCents / 100; }, function (v) { st.budgetCents = Math.round(v * 100); }, "₺"));
    box.append(numSet("Günlük çalışma hedefi", function () { return st.studyGoalMin; }, function (v) { st.studyGoalMin = Math.round(v); }, "dk"));
    [["heightCm", "Boy", "cm"], ["water", "Günlük su", "ml"], ["kcal", "Kalori", "kcal"], ["protein", "Protein", "g"], ["carb", "Karbonhidrat", "g"], ["fat", "Yağ", "g"], ["steps", "Adım", "adım"], ["sleep", "Uyku", "saat"]].forEach(function (x) {
      box.append(numSet(x[1], function () { return G[x[0]]; }, function (v) { G[x[0]] = v; }, x[2]));
    });

    box.append(groupTitle("Telefon hatırlatıcıları"));
    box.append(h("div", { class: "task-sub", text: "Uygulama telefona kendi bildirim gönderemez. Saatli görevlerini takvim dosyası olarak indirip telefonunun takvimine eklersen, her gün tekrarlananlar dahil saati gelince takvim uygulaması bildirim verir. Görev ekledikçe dosyayı yeniden aktar." }));
    box.append(h("div", { class: "quick" }, h("button", { class: "link", type: "button", text: "Hatırlatıcıları takvime aktar (.ics)", onclick: exportIcs })));
    box.append(groupTitle("Veri ve yedek"));
    var bytes = 0; try { bytes = new Blob([JSON.stringify(S)]).size; } catch (e) {}
    var kb = Math.round(bytes / 1024);
    box.append(h("div", { class: "card" },
      h("div", { class: "task-sub", text: mode === "cloud" ? "Kayıtlar Claude hesabında tutuluyor; aynı hesapla açtığın cihazlarda görünür." : "Kayıtlar yalnızca bu tarayıcıda tutuluyor; başka cihazla eşitlenmez." }),
      h("div", { class: "task-sub", style: "margin-top:6px" + (kb > 200 ? ";color:var(--warm)" : ""), text: "Kayıt boyutu " + kb + " KB / 256 KB" + (kb > 200 ? " · sınıra yaklaşıyorsun, eski kayıtları yedekleyip sil." : "") })));
    box.append(h("div", { class: "quick" }, EXPORTS.map(function (x) {
      return h("button", { class: "link", type: "button", text: x[0] + " (CSV)", onclick: function () { saveFile(x[1], x[2]()); } });
    }), h("button", { class: "link", type: "button", text: "Tüm veri (JSON yedek)", onclick: function () { saveFile("gunluk-takip-yedek.json", JSON.stringify(Object.assign({ v: 6 }, S))); } })));
    var fi = h("input", { type: "file", accept: ".json,application/json", "aria-label": "Yedek dosyası seç", onchange: function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try { pendingRestore = normalize(JSON.parse(String(r.result))); settingsMsg = ""; } catch (e) { pendingRestore = null; settingsMsg = "Bu dosya geçerli bir yedek değil."; }
        renderSettings();
      };
      r.readAsText(f);
    } });
    box.append(h("div", { class: "task-sub", style: "margin:14px 0 6px", text: "Yedekten geri yükle" }), fi);
    if (pendingRestore) {
      var q = pendingRestore;
      box.append(h("div", { class: "card", style: "margin-top:10px" },
        h("div", { class: "task-sub", text: "Yedekte " + q.tasks.length + " görev, " + q.expenses.length + " harcama, " + q.sessions.length + " çalışma, " + q.trades.length + " işlem var. Yüklersen şu anki verinin yerini alır." }),
        h("div", { class: "inrow" },
          h("button", { class: "link", type: "button", text: "Yedeği yükle", onclick: function () { S = q; pendingRestore = null; settingsMsg = "Yedek yüklendi."; applyTheme(); commit(); } }),
          h("button", { class: "link", type: "button", text: "Vazgeç", onclick: function () { pendingRestore = null; renderSettings(); } }))));
    }
    if (settingsMsg) box.append(h("div", { class: "task-sub", style: "margin-top:10px", role: "status", text: settingsMsg }));

    box.append(groupTitle("Gizlilik ve bildirim"));
    box.append(h("div", { class: "task-sub", text: "Kayıtlarını yalnızca sen görürsün; paylaşsan bile başkalarının verisi sende, seninki onlarda görünmez. Şifreli not özelliği yok: hassas bilgileri (kart numarası, parola) buraya yazma. Telefona bildirim gönderilmez; saatler yalnızca uygulama açıkken kırmızıyla uyarır." }));
  }

  /* Başlık ve not */
  function greeting() { var hr = new Date().getHours(); return hr < 5 ? "İyi geceler" : hr < 12 ? "Günaydın" : hr < 18 ? "İyi günler" : "İyi akşamlar"; }
  function renderHead() {
    var n = new Date();
    var y = $("d-year"), t = $("d-title"), c = $("d-count");
    $("back").hidden = ["goals", "habits", "study", "journal", "health", "reports", "archive", "settings"].indexOf(tab) < 0;
    if (tab === "home") {
      y.textContent = n.toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
      t.textContent = greeting();
      c.textContent = nowHM();
    } else if (tab === "today") {
      var vd = parse(viewDay);
      y.textContent = vd.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
      t.textContent = vd.toLocaleDateString("tr-TR", { weekday: "long" });
      var all, done;
      if (viewDay === today()) {
        var L = lists();
        all = L.todayList.length + L.overdue.length;
        done = L.todayList.filter(function (x) { return isDone(x, today()); }).length;
      } else {
        var dl0 = dayList(viewDay);
        all = dl0.length;
        done = dl0.filter(function (x) { return isDone(x, viewDay); }).length;
      }
      c.textContent = !ready ? "Yükleniyor…" : all ? done + " / " + all + " tamamlandı" : "";
    } else if (isFin(tab)) {
      var ml = monthExpenses(), il = monthIncomes();
      y.textContent = "Finans";
      var HT = { spend: "Harcamalar", income: "Gelirler", summary: "Özet", savings: "Birikim", debts: "Borç ve alacak", invest: "Yatırım" };
      t.textContent = HT[tab];
      c.textContent = !ready ? "Yükleniyor…" : tab === "spend" ? (ml.length ? money(sumC(ml)) + " · " + ml.length + " harcama" : "") : tab === "income" ? (il.length ? money(sumC(il)) : "") : tab === "summary" ? (ml.length || il.length ? "Net " + money(sumC(il) - sumC(ml)) : "") : tab === "savings" ? (S.savings.length ? S.savings.length + " hedef" : "") : tab === "debts" ? S.debts.filter(function (x) { return !x.paid; }).length + " açık kayıt" : (S.trades.length ? S.trades.length + " işlem" : "");
    } else if (tab === "more") {
      y.textContent = "Modüller"; t.textContent = "Daha fazla"; c.textContent = "";
    } else if (tab === "goals") {
      y.textContent = "Uzun vadeli"; t.textContent = "Hedefler"; c.textContent = S.goals.length ? S.goals.length + " hedef" : "";
    } else if (tab === "habits") {
      var hs = S.habits.filter(habitDue), hd = hs.filter(function (x) { return x.doneOn.indexOf(today()) > -1; }).length;
      y.textContent = "Düzenli tekrar"; t.textContent = "Alışkanlıklar"; c.textContent = hs.length ? "Bugün " + hd + " / " + hs.length : "";
    } else if (tab === "study") {
      y.textContent = "Öğrenme"; t.textContent = "Eğitim"; c.textContent = "Bugün " + fmtMin(minutesIn(today(), today())) + " çalışma";
    } else if (tab === "journal") {
      y.textContent = parse(jDay).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
      t.textContent = "Günlük"; c.textContent = jDay === today() ? "Bugün" : "";
    } else if (tab === "health") {
      y.textContent = "Beden"; t.textContent = "Sağlık ve spor"; c.textContent = "";
    } else if (tab === "reports") {
      y.textContent = "Analiz"; t.textContent = "Raporlar"; c.textContent = "";
    } else if (tab === "archive") {
      y.textContent = "Görevler"; t.textContent = "Arşiv ve zaman"; c.textContent = "";
    } else if (tab === "settings") {
      y.textContent = "Kişiselleştirme"; t.textContent = "Ayarlar"; c.textContent = "";
    }
  }
  function renderNote() {
    var n = $("note");
    n.textContent = "";
    n.className = "note";
    if (mode === "loading") n.textContent = "Kayıtların yükleniyor…";
    else if (saveFailed) { n.className = "note warn"; n.textContent = "Son değişiklik kaydedilemedi. Bağlantını kontrol edip bir şeyi yeniden işaretle."; }
    else if (mode === "local") n.textContent = "Bu görünümde kayıtlar yalnızca bu tarayıcıda tutulur.";
  }

  function typingIn(id) {
    var a = document.activeElement;
    return a && $(id).contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  }
  function render() {
    renderHead();
    if (!typingIn("view-home")) renderHome();
    if (!typingIn("view-today")) renderToday();
    if (!typingIn("view-more")) renderMore();
    if (!typingIn("view-goals")) renderGoals();
    if (!typingIn("view-habits")) renderHabits();
    if (!typingIn("view-study")) renderStudy();
    if (!typingIn("view-journal")) renderJournal();
    if (!typingIn("months")) renderMonths();
    applyTheme();
    renderSpend();
    renderSummary();
    if (!typingIn("view-income")) renderIncome();
    if (!typingIn("view-savings")) renderSavings();
    if (!typingIn("view-debts")) renderDebts();
    if (!typingIn("view-invest")) renderInvest();
    if (!typingIn("view-health")) renderHealth();
    if (!typingIn("view-reports")) renderReports();
    if (!typingIn("view-archive")) renderArchive();
    if (!typingIn("view-settings")) renderSettings();
    renderNote();
    $("open-add").disabled = !ready;
  }

  /* Gezinme */
  var VIEWS = { home: "view-home", today: "view-today", spend: "view-spend", summary: "view-summary", more: "view-more", goals: "view-goals", habits: "view-habits", study: "view-study", journal: "view-journal", income: "view-income", savings: "view-savings", debts: "view-debts", invest: "view-invest", health: "view-health", reports: "view-reports", archive: "view-archive", settings: "view-settings" };
  var NAVOF = { home: "nav-home", today: "nav-today", spend: "nav-spend", summary: "nav-spend", more: "nav-more", goals: "nav-more", habits: "nav-more", study: "nav-more", journal: "nav-more", income: "nav-spend", savings: "nav-spend", debts: "nav-spend", invest: "nav-spend", health: "nav-more", reports: "nav-more", archive: "nav-more", settings: "nav-more" };
  function setTab(t) {
    tab = t;
    Object.keys(VIEWS).forEach(function (k) { $(VIEWS[k]).hidden = k !== t; });
    ["nav-home", "nav-today", "nav-spend", "nav-more"].forEach(function (id) {
      if (id === NAVOF[t]) $(id).setAttribute("aria-current", "page"); else $(id).removeAttribute("aria-current");
    });
    $("months").hidden = !isFin(t);
    armed = null;
    render();
    window.scrollTo(0, 0);
  }
  $("nav-home").addEventListener("click", function () { setTab("home"); });
  $("nav-today").addEventListener("click", function () { viewDay = today(); calMonth = curMonth(); setTab("today"); });
  $("nav-spend").addEventListener("click", function () { setTab(isFin(tab) ? tab : "spend"); });
  $("nav-more").addEventListener("click", function () { setTab("more"); });
  $("back").addEventListener("click", function () { setTab("more"); });

  /* Ekleme paneli */
  var KINDS = [
    { k: "task", label: "Görev", ph: "Su iç", submit: "Görevi ekle", f: "task" },
    { k: "habit", label: "Alışkanlık", ph: "Her gün 30 dk kitap oku", submit: "Alışkanlığı ekle", f: "habit", mod: "habits" },
    { k: "spend", label: "Harcama", ph: "Mağaza, örneğin Migros", submit: "Harcamayı ekle", f: "spend" },
    { k: "income", label: "Gelir", ph: "Kaynak, örneğin Maaş", submit: "Geliri ekle", f: "spend" },
    { k: "goal", label: "Hedef", ph: "Haziranda 10 kitap bitir", submit: "Hedefi ekle", f: "goal", mod: "goals" },
    { k: "study", label: "Çalışma", ph: "Konu, örneğin Matematik", submit: "Çalışmayı ekle", f: "study", mod: "study" },
    { k: "book", label: "Kitap", ph: "Kitap adı", submit: "Kitabı ekle", f: "book", mod: "study" },
    { k: "event", label: "Etkinlik", ph: "Örneğin Fizik sınavı", submit: "Etkinliği ekle", f: "event", mod: "study" },
    { k: "saving", label: "Birikim", ph: "Örneğin Tatil fonu", submit: "Birikimi ekle", f: "saving" },
    { k: "debt", label: "Borç / alacak", ph: "Kişi veya kurum", submit: "Kaydı ekle", f: "debt" },
    { k: "trade", label: "Yatırım", ph: "Sembol, örneğin THYAO", submit: "İşlemi ekle", f: "trade" }
  ];
  (function buildKinds() {
    var box = $("kinds");
    KINDS.forEach(function (x) {
      box.append(h("button", { type: "button", id: "kind-" + x.k, text: x.label, "aria-pressed": "false", onclick: function () { setKind(x.k); $("f-text").focus(); showStores(x.k === "spend" && !$("f-text").value); } }));
    });
  })();
  function kindDef(k) { return KINDS.filter(function (x) { return x.k === k; })[0] || KINDS[0]; }
  function modOn(m) { return !m || S.settings.mods[m] !== false; }
  function setKind(k) {
    var cur = kindDef(k);
    kind = cur.k;
    KINDS.forEach(function (x) {
      $("kind-" + x.k).setAttribute("aria-pressed", String(x.k === kind));
      $("kind-" + x.k).hidden = !modOn(x.mod);
    });
    ["task", "goal", "habit", "spend", "study", "book", "event", "saving", "debt", "trade"].forEach(function (p) { $("fields-" + p).hidden = p !== cur.f; });
    $("f-text").placeholder = cur.ph;
    $("f-submit").textContent = cur.submit;
    $("f-text").setAttribute("aria-label", cur.label);
    $("store-toggle").hidden = kind !== "spend";
    $("f-text").classList.toggle("withchev", kind === "spend");
    $("cat-wrap").hidden = kind !== "spend";
    showStores(false);
  }
  function fillGoalSelect() {
    var sel = $("f-goal");
    sel.textContent = "";
    sel.append(h("option", { value: "", text: "Hedefe bağlama" }));
    S.goals.filter(function (g) { return !g.done; }).forEach(function (g) { sel.append(h("option", { value: g.id, text: g.title })); });
    $("goal-pick").hidden = sel.options.length < 2;
  }
  function contextKind() {
    var m = { spend: "spend", summary: "spend", income: "income", savings: "saving", debts: "debt", invest: "trade", goals: "goal", habits: "habit" };
    if (m[tab]) return m[tab];
    if (tab === "study") return studyTab === "read" ? "book" : studyTab === "cal" ? "event" : "study";
    return "task";
  }
  function fillCats() {
    var sel = $("f-cat");
    sel.textContent = "";
    CATS.forEach(function (c) { sel.append(h("option", { value: c, text: c })); });
    sel.value = "Diğer";
  }
  function openSheet(force) {
    if (!ready) return;
    fillGoalSelect();
    fillCats();
    var k = force || contextKind();
    if (!modOn(kindDef(k).mod)) k = "task";
    setKind(k);
    var finDay = (tab === "spend" || tab === "income" || tab === "summary") && scope === "day" ? dayStr : today();
    $("f-text").value = "";
    $("f-time").value = "";
    $("f-date").value = tab === "today" ? viewDay : today();
    $("f-pri").value = "mid";
    $("f-due").value = "";
    $("f-daily").checked = false;
    $("h-per").value = "day";
    $("h-target-wrap").hidden = true;
    $("f-amount").value = "";
    $("f-note").value = "";
    $("e-date").value = finDay;
    $("s-min").value = "";
    $("s-date").value = today();
    $("b-total").value = "";
    $("ev-date").value = today();
    $("ev-kind").selectedIndex = 0;
    ["sv-target", "sv-saved", "sv-due", "d-amount", "d-due", "d-note", "t-qty", "t-price", "t-fee"].forEach(function (id) { $(id).value = ""; });
    $("d-dir").value = "owe";
    $("t-side").value = "buy";
    $("t-date").value = today();
    $("scrim").hidden = false;
    setTimeout(function () { $("f-text").focus(); }, 30);
  }
  function closeSheet() { $("scrim").hidden = true; $("open-add").focus(); }
  $("open-add").addEventListener("click", function () { openSheet(); });
  $("scrim").addEventListener("mousedown", function (e) { if (e.target === $("scrim")) closeSheet(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !$("scrim").hidden) closeSheet(); });
  $("sheet").addEventListener("input", function (e) { if (e.target.setCustomValidity) e.target.setCustomValidity(""); });
  $("h-per").addEventListener("change", function () {
    $("h-target-wrap").hidden = this.value === "day";
    $("h-target").max = this.value === "week" ? "7" : "31";
    $("h-target").value = this.value === "week" ? "4" : "12";
  });

  /* Daha önce harcama yapılan yerler */
  function storeStats() {
    var map = {}, order = [];
    S.expenses.forEach(function (e, i) {
      var k = e.store.trim().toLocaleLowerCase("tr-TR");
      if (!map[k]) { map[k] = { name: e.store, n: 0, last: -1 }; order.push(k); }
      map[k].n++;
      map[k].last = i;
      map[k].cat = e.cat || "Diğer";
      map[k].name = e.store;
    });
    return order.map(function (k) { return map[k]; }).sort(function (a, b) { return b.last - a.last; });
  }
  function showStores(open) {
    var list = $("store-list"), tg = $("store-toggle");
    list.textContent = "";
    var all = storeStats();
    var q = $("f-text").value.trim().toLocaleLowerCase("tr-TR");
    var items = all.filter(function (s) { return !q || s.name.toLocaleLowerCase("tr-TR").indexOf(q) > -1; });
    var show = open && kind === "spend" && (items.length || (!q && !all.length));
    if (!show) { list.hidden = true; tg.setAttribute("aria-expanded", "false"); return; }
    if (!items.length) list.append(h("div", { class: "none", text: "Henüz kayıtlı yer yok. İlk harcamandan sonra burada görünür." }));
    items.slice(0, 40).forEach(function (s) {
      list.append(h("button", { type: "button", onclick: function () { $("f-text").value = s.name; if (s.cat) $("f-cat").value = s.cat; showStores(false); $("f-amount").focus(); } },
        h("span", { text: s.name }), h("small", { text: s.n + " kez" })));
    });
    list.hidden = false;
    tg.setAttribute("aria-expanded", "true");
  }
  $("store-toggle").addEventListener("click", function () { showStores($("store-list").hidden); });
  $("f-text").addEventListener("focus", function () { if (kind === "spend" && !this.value) showStores(true); });
  $("f-text").addEventListener("input", function () { if (kind === "spend") showStores(true); });

  function bad(id, msg) { var el = $(id); el.setCustomValidity(msg); el.reportValidity(); }

  $("sheet").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = $("f-text").value.trim();
    if (!text || !ready) return;
    if (kind === "task") {
      S.tasks.push({ id: uid(), text: text, goalId: $("f-goal").value, date: $("f-date").value || today(), time: $("f-time").value || "", daily: $("f-daily").checked, doneOn: [], pri: $("f-pri").value, post: 0 });
      viewDay = $("f-date").value || today();
      calMonth = monthOf(viewDay);
      setTab("today");
    } else if (kind === "goal") {
      S.goals.push({ id: uid(), title: text, due: $("f-due").value || "", done: false, doneAt: "" });
      goalTab = "active";
      setTab("goals");
    } else if (kind === "habit") {
      var per = $("h-per").value;
      var target = per === "day" ? 1 : Math.min(per === "week" ? 7 : 31, Math.max(1, parseInt($("h-target").value, 10) || 1));
      S.habits.push({ id: uid(), name: text, per: per, target: target, doneOn: [], start: today() });
      setTab("habits");
    } else if (kind === "spend" || kind === "income") {
      var amt = parseAmount($("f-amount").value);
      if (!(amt > 0)) { bad("f-amount", "Geçerli bir tutar yaz"); return; }
      var ed = $("e-date").value || today();
      if (kind === "spend") S.expenses.push({ id: uid(), store: text, cents: Math.round(amt * 100), date: ed, time: "", note: $("f-note").value.trim(), cat: $("f-cat").value || "Diğer" });
      else S.incomes.push({ id: uid(), source: text, cents: Math.round(amt * 100), date: ed, note: $("f-note").value.trim() });
      month = monthOf(ed);
      dayStr = ed;
      setTab(kind === "spend" ? "spend" : "income");
    } else if (kind === "study") {
      var min = parseInt($("s-min").value, 10);
      if (!(min > 0)) { bad("s-min", "Dakikayı yaz"); return; }
      S.sessions.push({ id: uid(), date: $("s-date").value || today(), subject: text, sec: min * 60 });
      studyTab = "work";
      setTab("study");
    } else if (kind === "book") {
      var total = parseInt($("b-total").value, 10);
      if (!(total > 0)) { bad("b-total", "Toplam sayfayı yaz"); return; }
      S.books.push({ id: uid(), title: text, total: total, read: 0, log: [] });
      studyTab = "read";
      setTab("study");
    } else if (kind === "event") {
      S.events.push({ id: uid(), kind: $("ev-kind").value, title: text, date: $("ev-date").value || today(), done: false });
      studyTab = "cal";
      setTab("study");
    } else if (kind === "saving") {
      var tg = parseAmount($("sv-target").value);
      if (!(tg > 0)) { bad("sv-target", "Hedef tutarı yaz"); return; }
      var sv0 = parseAmount($("sv-saved").value);
      S.savings.push({ id: uid(), title: text, target: Math.round(tg * 100), saved: sv0 > 0 ? Math.round(sv0 * 100) : 0, due: $("sv-due").value || "", log: [] });
      setTab("savings");
    } else if (kind === "debt") {
      var da = parseAmount($("d-amount").value);
      if (!(da > 0)) { bad("d-amount", "Geçerli bir tutar yaz"); return; }
      S.debts.push({ id: uid(), who: text, cents: Math.round(da * 100), dir: $("d-dir").value === "owed" ? "owed" : "owe", due: $("d-due").value || "", note: $("d-note").value.trim(), paid: false, paidOn: "" });
      setTab("debts");
    } else if (kind === "trade") {
      var sym = text.toUpperCase().replace(/\s+/g, "").slice(0, 12);
      var q = parseAmount($("t-qty").value), pr = parseAmount($("t-price").value), fe = parseAmount($("t-fee").value);
      if (!sym) { bad("f-text", "Sembol yaz"); return; }
      if (!(q > 0)) { bad("t-qty", "Adedi yaz"); return; }
      if (!(pr > 0)) { bad("t-price", "Birim fiyatı yaz"); return; }
      var side = $("t-side").value === "sell" ? "sell" : "buy";
      if (side === "sell") {
        var hold = portfolio().by[sym];
        if (!hold || hold.qty + 1e-9 < q) { bad("t-qty", "Elindeki adetten fazlasını satamazsın (" + (hold ? hold.qty : 0) + ")"); return; }
      }
      S.trades.push({ id: uid(), sym: sym, side: side, qty: q, price: pr, fee: fe > 0 ? fe : 0, date: $("t-date").value || today() });
      setTab("invest");
    }
    $("scrim").hidden = true;
    commit();
  });

  function addSamples() {
    var g1 = uid(), d = today();
    S.goals.push({ id: g1, title: "Örnek: Daha sağlıklı bir gün düzeni", due: addDays(d, 30), done: false, doneAt: "" });
    S.tasks.push({ id: uid(), text: "Su iç", goalId: g1, date: d, time: "06:00", daily: true, doneOn: [] });
    S.tasks.push({ id: uid(), text: "Duş al", goalId: "", date: d, time: "07:00", daily: false, doneOn: [] });
    S.tasks.push({ id: uid(), text: "20 dakika yürüyüş", goalId: g1, date: d, time: "18:30", daily: false, doneOn: [] });
    S.tasks.push({ id: uid(), text: "Kitap oku", goalId: "", date: d, time: "", daily: false, doneOn: [] });
    commit();
  }
  function addHabitSamples() {
    S.habits.push({ id: uid(), name: "Her gün 30 dakika kitap oku", per: "day", target: 1, doneOn: [] });
    S.habits.push({ id: uid(), name: "Haftada 4 gün spor yap", per: "week", target: 4, doneOn: [] });
    S.habits.push({ id: uid(), name: "Her gün 1 saat ders çalış", per: "day", target: 1, doneOn: [] });
    commit();
  }

  /* Başlangıç */
  function startLocal() {
    clearTimeout(loadTimer);
    mode = "local";
    try { S = normalize(JSON.parse(localStorage.getItem(KEY) || "null")); } catch (e) { S = normalize(null); }
    ready = true;
    render();
  }

  setTab("home");

  (async function init() {
    var db = null, user = null;
    try {
      if (window.claude && window.claude.use) {
        db = await window.claude.use("db");
        user = await window.claude.use("user");
      }
    } catch (e) {}
    var id = null;
    try { id = user ? await user.id() : null; } catch (e) {}
    if (!db || !id) { startLocal(); return; }

    mode = "cloud";
    docRef = db.doc("data/users/" + id + "/state");
    renderNote();
    loadTimer = setTimeout(function () {
      if (ready) return;
      var n = $("note");
      n.textContent = "";
      n.className = "note warn";
      n.append(h("span", { text: "Kayıtlara henüz ulaşılamadı." }), h("button", { class: "link", type: "button", text: "Bu cihazda devam et", onclick: startLocal }));
    }, 10000);

    docRef.onSnapshot(function (snap) {
      if (mode !== "cloud") return;
      if (snap.metadata && snap.metadata.hasPendingWrites) return;
      if (snap.metadata && snap.metadata.fromCache && !snap.exists && !ready) return;
      clearTimeout(loadTimer);
      S = normalize(snap.exists ? snap.data() : null);
      ready = true;
      render();
    }, function () {
      if (!ready) startLocal();
      else { saveFailed = true; renderNote(); }
    });
  })();

  setInterval(function () {
    if (!S.timer) return;
    var els = document.querySelectorAll("[data-tm]");
    if (!els.length) return;
    var c = clock(timerElapsed());
    for (var i = 0; i < els.length; i++) els[i].textContent = c;
  }, 1000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) render(); });
  setInterval(function () {
    var a = document.activeElement;
    var typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    if (!document.hidden && ready && $("scrim").hidden && !typing) render();
    else if (!document.hidden && tab === "home") renderHead();
  }, 30000);
})();
