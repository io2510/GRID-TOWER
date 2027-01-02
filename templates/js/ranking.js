// ============================================================
// [Web版] ランキング
//   ・NORMAL: 100Fを1Fから普通に遊んでクリアしたときだけ登録できる(ショートカット・裏コマンドは不可)
//   ・HARD: タイトルの「100F BOSS HARD」で勝ったとき(勝つまでの時間と、100Fの盤面のスコア)
//   ・認証の前に名前を入力 → エンドレス解禁の後に「ランキングに名前を刻みますか? YES / NO」
//   ・タイトルの右側の「ランキング」から、だれでも見られる(タイム / スコアの2つのタブ)
//   ・記録は Google スプレッドシート + Apps Script(ranking_gas.js)に保存する。RANKING_URL にその公開URLを入れる
// ゲームの処理は変えない(画面の上に重ねる HTML の箱だけ)。
// ============================================================
const RANKING_URL = "https://script.google.com/macros/s/AKfycbxVqdAE1o6rag3CIWuSs2UfhgdESAlT38J1qBTIP4H8kh5OHka7p9m-QXSh2aNT3YK6bA/exec";   // Apps Script(ranking_gas.js)の公開URL
const RANKING_NAME_MAX = 10;

(function () {
  "use strict";
  const NAME_KEY = "gridtower_rank_name";
  const css = document.createElement("style");
  css.textContent = `
  .rkBack{display:none;position:fixed;inset:0;z-index:60;background:rgba(0,0,10,0.72);align-items:center;justify-content:center;font-family:'DotGothic16',sans-serif;color:#fff;}
  .rkBox{background:#111122;border:2px solid #00eeff;border-radius:8px;padding:22px 26px;text-align:center;max-width:min(560px,92vw);box-sizing:border-box;}
  .rkTitle{font-size:24px;color:#00eeff;margin-bottom:14px;}
  .rkSub{font-size:14px;color:#aab;margin-bottom:14px;line-height:1.5;}
  .rkBox input{font-family:'DotGothic16',sans-serif;font-size:22px;width:min(320px,70vw);text-align:center;background:#000;color:#fff;border:1px solid #00eeff;border-radius:4px;padding:6px;}
  .rkBtns{display:flex;gap:14px;justify-content:center;margin-top:18px;}
  .rkBtn{font-family:'DotGothic16',sans-serif;font-size:18px;min-width:110px;min-height:44px;padding:8px 16px;color:#fff;background:#1d2a55;border:1px solid #5a7cff;border-radius:6px;cursor:pointer;}
  .rkBtn.yes{background:#22aa55;border-color:#88ffaa;} .rkBtn:disabled{opacity:0.4;cursor:default;}
  .rkTabs{display:flex;gap:8px;margin-bottom:10px;}
  .rkTab{flex:1;font-family:'DotGothic16',sans-serif;font-size:17px;min-height:40px;color:#aab;background:#14141f;border:1px solid #4a4a66;border-radius:6px;cursor:pointer;}
  .rkTab.on{color:#111122;background:#00eeff;border-color:#00eeff;}
  .rkModes .rkTab{font-size:19px;min-height:44px;}
  .rkModes .rkTab.hard.on{background:#ff3355;border-color:#ff3355;color:#fff;}
  /* 画面の中央3分の1にランキング、その右に説明と勝率 */
  .rkScreen{width:100vw;height:100vh;display:grid;grid-template-columns:1fr minmax(300px,34vw) 1fr;column-gap:16px;padding:2vh 0;box-sizing:border-box;}
  .rkBoard{grid-column:2;width:100%;max-width:none;height:96vh;display:flex;flex-direction:column;padding:14px 16px;}
  .rkList{overflow-y:auto;flex:1;min-height:0;border:1px solid #33335a;border-radius:6px;}
  .rkRow{display:grid;grid-template-columns:38px 1fr 46px 86px 76px;gap:6px;padding:7px 10px;font-size:16px;border-bottom:1px solid #222238;text-align:left;}
  .rkRow.head{position:sticky;top:0;background:#1a1a30;color:#8890c0;font-size:13px;}
  .rkRow .r{color:#ffcc33;} .rkRow .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;} .rkRow .v{text-align:right;} .rkRow .d{color:#8cf;font-size:13px;align-self:center;}
  .rkRow.top1 .r{color:#ffdd00;} .rkMsg{padding:30px;color:#aab;font-size:16px;}
  .rkSide{grid-column:3;justify-self:start;align-self:center;display:flex;flex-direction:column;gap:14px;width:min(260px,100%);max-height:96vh;overflow-y:auto;}
  .rkNote{box-sizing:border-box;background:#111122;border:2px solid #ffcc33;border-radius:8px;padding:16px;color:#ffeeaa;font-size:15px;line-height:1.7;text-align:left;}
  .rkNote b{display:block;color:#ffcc33;font-size:18px;margin-bottom:8px;}
  .rkWin{background:#111122;border:2px solid #00eeff;border-radius:8px;padding:16px;color:#dfe;font-size:15px;line-height:1.6;text-align:left;}
  .rkWin b{display:block;color:#00eeff;font-size:18px;margin-bottom:6px;}
  .rkWin .big{font-size:26px;color:#fff;} .rkWin .sm{font-size:13px;color:#99a;} .rkWin .md{margin-top:8px;color:#ffcc33;}
  .rkWin .dim{opacity:0.45;}
  @media (max-height:520px){
    .rkScreen{grid-template-columns:1fr minmax(280px,38vw) 1fr;column-gap:10px;}
    .rkBoard{padding:8px 10px;} .rkTitle{font-size:17px;margin-bottom:4px;}
    .rkTabs{margin-bottom:5px;gap:6px;} .rkTab,.rkModes .rkTab{min-height:30px;font-size:14px;}
    .rkRow{padding:4px 6px;font-size:13px;grid-template-columns:30px 1fr 38px 72px 62px;} .rkRow.head{font-size:11px;}
    .rkBtns{margin-top:6px;} .rkBtn{min-height:32px;padding:2px 14px;font-size:15px;}
    .rkSide{gap:8px;width:min(230px,100%);}
    .rkNote{padding:8px 10px;font-size:12px;line-height:1.5;} .rkNote b,.rkWin b{font-size:14px;margin-bottom:3px;}
    .rkWin{padding:8px 10px;font-size:12px;line-height:1.35;} .rkWin .big{font-size:19px;} .rkWin .md{margin-top:3px;}
  }
  `;
  document.head.appendChild(css);
  const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; (parent || document.body).appendChild(e); return e; };
  const stopKeys = (e) => e.stopPropagation();   // ゲームのキー操作に渡さない
  const back = el("div", "rkBack");
  ["keydown", "keyup", "keypress"].forEach(t => back.addEventListener(t, stopKeys));
  ["mousedown", "pointerdown", "touchstart", "click"].forEach(t => back.addEventListener(t, (e) => e.stopPropagation()));
  const show = (box) => { back.innerHTML = ""; back.appendChild(box); back.style.display = "flex"; };
  const hide = () => { back.style.display = "none"; back.innerHTML = ""; };

  const fmtTime = (sec) => {
    sec = Math.max(0, +sec || 0);
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    const ss = s.toFixed(1).padStart(4, "0");
    return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
  };
  const cleanName = (s) => String(s || "").replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, RANKING_NAME_MAX);

  // 名前の入力(認証の前)。cb(name)
  function askName(cb) {
    const box = el("div", "rkBox", null);
    el("div", "rkTitle", box, "名前を入力してください");
    el("div", "rkSub", box, `ランキングに使う名前(${RANKING_NAME_MAX}文字まで)`);
    const input = el("input", null, box);
    Object.assign(input, { type: "text", maxLength: RANKING_NAME_MAX, autocomplete: "off" });
    try { input.value = localStorage.getItem(NAME_KEY) || ""; } catch (e) {}
    const btns = el("div", "rkBtns", box), ok = el("button", "rkBtn yes", btns, "OK");
    const refresh = () => { ok.disabled = !cleanName(input.value); };
    const done = () => {
      const n = cleanName(input.value); if (!n) return;
      try { localStorage.setItem(NAME_KEY, n); } catch (e) {}
      hide(); cb(n);
    };
    input.addEventListener("input", refresh);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) done(); });
    ok.addEventListener("click", done);
    show(box); refresh();
    setTimeout(() => { try { input.focus(); } catch (e) {} }, 50);
  }

  // 「ランキングに名前を刻みますか?」 cb(true/false)。YES なら送って結果を見せてから cb
  function askSubmit(record, cb) {
    const box = el("div", "rkBox", null);
    el("div", "rkTitle", box, `${record.kind === "hard" ? "HARD" : "NORMAL"}ランキングに名前を刻みますか?`);
    el("div", "rkSub", box, `${record.name}  /  タイム ${fmtTime(record.time)}  /  スコア ${record.score}`);
    const btns = el("div", "rkBtns", box);
    const yes = el("button", "rkBtn yes", btns, "YES"), no = el("button", "rkBtn", btns, "NO");
    const status = el("div", "rkSub", box, ""); status.style.marginTop = "12px";
    no.addEventListener("click", () => { hide(); cb(false); });
    yes.addEventListener("click", () => {
      if (!RANKING_URL) { status.textContent = "ランキングはまだ準備中です"; yes.disabled = true; no.textContent = "とじる"; return; }
      yes.disabled = no.disabled = true; status.textContent = "送信中…";
      submit(record).then((r) => {
        status.textContent = r && r.ok ? `刻みました! (タイム ${r.timeRank || "-"}位 / スコア ${r.scoreRank || "-"}位)` : "送れませんでした";
      }).catch(() => { status.textContent = "送れませんでした(通信エラー)"; })
        .finally(() => { no.disabled = false; no.textContent = "とじる"; no.onclick = () => { hide(); cb(true); }; });
    });
    show(box);
    setTimeout(() => { try { yes.focus(); } catch (e) {} }, 50);
  }

  function submit(record) {
    // Apps Script はプリフライト(OPTIONS)に答えないので、text/plain で送る
    return fetch(RANKING_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ kind: record.kind === "hard" ? "hard" : "normal", name: cleanName(record.name), time: Math.round(record.time * 10) / 10, score: Math.round(record.score), mobile: !!record.mobile }) })
      .then(r => r.json());
  }

  // タイトルの「ランキング」: NORMAL / HARD の2つのランキング。それぞれタイム / スコアのタブ
  //   画面の中央3分の1にランキング、右に「載せる条件」と「100Fの勝率」
  const NOTES = {
    normal: "通常モードで1Fから100Fまでクリアすると、NORMALランキングに記録を掲載することが出来ます。",
    hard: "100Fをクリアすると出る「100F BOSS HARD」で勝つと、HARDランキングに記録を掲載することが出来ます。タイムは勝つまでの時間、スコアは100Fの盤面のスコアです。",
  };
  function openBoard() {
    const screen = document.createElement("div"); screen.className = "rkScreen";
    const box = el("div", "rkBox rkBoard", screen);
    el("div", "rkTitle", box, "RANKING");
    const modes = el("div", "rkTabs rkModes", box);
    const mNormal = el("button", "rkTab on", modes, "NORMAL"), mHard = el("button", "rkTab hard", modes, "HARD");
    const tabs = el("div", "rkTabs", box);
    const tTime = el("button", "rkTab on", tabs, "タイム(短い順)"), tScore = el("button", "rkTab", tabs, "スコア(高い順)");
    const list = el("div", "rkList", box);
    const btns = el("div", "rkBtns", box), close = el("button", "rkBtn", btns, "とじる");
    close.addEventListener("click", hide);
    let data = null, tab = "time", mode = "normal";
    const rowsOf = () => {
      if (!data) return [];
      const d = mode === "hard" ? (data.hard || {}) : (data.normal || { time: data.time, score: data.score });
      return (tab === "time" ? d.time : d.score) || [];
    };
    const render = () => {
      list.innerHTML = "";
      if (!RANKING_URL) { el("div", "rkMsg", list, "ランキングはまだ準備中です"); return; }
      if (data === null) { el("div", "rkMsg", list, "読み込み中…"); return; }
      if (data === false) { el("div", "rkMsg", list, "読み込めませんでした"); return; }
      const rows = rowsOf();
      const head = el("div", "rkRow head", list);
      ["順位", "名前", "機種", "タイム", "スコア"].forEach((h, i) => el("div", i >= 3 ? "v" : "", head, h));
      if (!rows.length) { el("div", "rkMsg", list, "まだ記録がありません"); return; }
      rows.forEach((r, i) => {
        const row = el("div", "rkRow" + (i === 0 ? " top1" : ""), list);
        el("div", "r", row, `${i + 1}`); el("div", "n", row, cleanName(r.name) || "?");
        el("div", "d", row, r.mobile ? "スマホ" : "PC");
        el("div", "v", row, fmtTime(r.time)); el("div", "v", row, String(r.score | 0));
      });
    };
    const side = el("div", "rkSide", screen);
    const note = el("div", "rkNote", side);
    const win = el("div", "rkWin", side);
    const renderSide = () => {
      note.innerHTML = "";
      el("b", null, note, mode === "hard" ? "HARDランキング" : "NORMALランキング");
      el("div", null, note, NOTES[mode]);
      win.innerHTML = "";
      el("b", null, win, "100FのAIとの勝率");
      const st = data && data.stats;
      if (!st) { el("div", "sm", win, data === false ? "読み込めませんでした" : "読み込み中…"); return; }
      const pct = (o) => o.n ? `${Math.round(o.w / o.n * 100)}%` : "-";
      [["normal", "NORMAL", "1Fから遊んだ100F"], ["hard", "HARD", "100F BOSS HARD"]].forEach(([k, lab, sub]) => {
        const o = st[k]; if (!o) return;
        const g = el("div", k === mode ? "" : "dim", win);
        el("div", "md", g, `${lab}(${sub})`);
        el("div", "big", g, pct(o));
        el("div", "sm", g, `${o.w}勝 / ${o.n}戦`);
        el("div", "sm", g, `PC ${pct(o.pc)}(${o.pc.n}戦)　スマホ ${pct(o.mobile)}(${o.mobile.n}戦)`);
      });
    };
    const setOn = (on, off) => { on.classList.add("on"); off.classList.remove("on"); };
    tTime.addEventListener("click", () => { tab = "time"; setOn(tTime, tScore); render(); });
    tScore.addEventListener("click", () => { tab = "score"; setOn(tScore, tTime); render(); });
    mNormal.addEventListener("click", () => { mode = "normal"; setOn(mNormal, mHard); render(); renderSide(); });
    mHard.addEventListener("click", () => { mode = "hard"; setOn(mHard, mNormal); render(); renderSide(); });
    show(screen); render(); renderSide();
    if (RANKING_URL) fetch(RANKING_URL + "?action=list").then(r => r.json()).then(j => { data = j && j.ok ? j : false; render(); renderSide(); }).catch(() => { data = false; render(); renderSide(); });
  }

  // [Web版] 100Fの1試合の記録を送る(勝率の表示・CPUの速さの調整用)。失敗しても何もしない。手元にも最新200件を残す
  const LOG_KEY = "gridtower_b100_log";
  function reportMatch(rec) {
    try { const a = JSON.parse(localStorage.getItem(LOG_KEY) || "[]"); a.push(Object.assign({ t: new Date().toISOString() }, rec)); localStorage.setItem(LOG_KEY, JSON.stringify(a.slice(-200))); } catch (e) {}
    if (!RANKING_URL) return;
    try { fetch(RANKING_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(rec), keepalive: true }).catch(() => {}); } catch (e) {}
  }

  window.RANKING = { askName, askSubmit, openBoard, reportMatch, isOpen: () => back.style.display === "flex", fmtTime };
})();
