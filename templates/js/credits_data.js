// ============================================================
// エンドロールに流す文章(中身だけ)― 本家 credits_data.py の移植。動きは fx/credits100f.js。
// 文章を変えたいときは、このファイルだけ書き換えればよい(本家の credits_data.py と同じ内容にしてある)。
//   CREDIT_NAME   … 制作者の名前
//   MUSIC         … 使った曲 [曲名, 作者, サイト]。作者・サイトが空 "" のところは表示しない
//   SOUND_EFFECTS … 効果音の表記 / TOOLS … 使ったツール
//   CREDITS_SECONDS … エンドロールの長さ(秒)。null なら credits の曲の長さに自動で合わせる
// ============================================================
const CREDITS = (function () {
  "use strict";
  const GAME_TITLE = "GRID TOWER";
  const CREDIT_NAME = "RUI";
  // ※DOVA-SYNDROME は 2026年9月15日から「OpenTracks」に名前が変わる予定と案内されていた。曲ページの表記に合わせて直す。
  const MUSIC = [
    ["子猫のもんたのクッキー屋さん", "", "魔王魂"],          // ホーム(タイトル)
    ["イッツ・ア・ヘンテコワールド", "", "DOVA-SYNDROME"],   // メインステージ
    ["バーダックマン", "", "魔王魂"],                        // ボス戦
    ["Time Left", "", "DOVA-SYNDROME"],                     // エンドロール
  ];
  const SOUND_EFFECTS = ["オリジナル(Pythonで合成)"];
  const TOOLS = ["Python", "tkinter", "pymunk", "pygame-ce", "numpy", "Anaconda / Spyder"];
  const THANKS_TEXT = "THANK YOU FOR PLAYING";
  const CREDITS_SECONDS = null;
  const CREDITS_DEFAULT_SECONDS = 120;
  const CREDITS_END_HOLD_SEC = 8;   // 最後の「THANK YOU FOR PLAYING」が真ん中に止まってから曲が終わるまで
  // ボスの撃破タイムの文字の色(エンドロール専用の色)
  const BOSS_RECORD_COLORS = { 10: "#66ccff", 20: "#99ff66", 30: "#ff9966", 40: "#ffee55", 50: "#ff77cc", 60: "#33ddff", 70: "#cc99ff", 80: "#ff5555", 90: "#eeeeee", 100: "#ffcc33" };

  function fmtTime(sec) {
    if (sec === null || sec === undefined) return "--:--";
    const s = Math.trunc(sec), p2 = (n) => String(n).padStart(2, "0");
    if (s >= 3600) return `${Math.floor(s / 3600)}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`;
    return `${Math.floor(s / 60)}:${p2(s % 60)}`;
  }

  // 流す行の並びを作る。record は本体が渡すプレイ情報(無い項目は "--")
  //   ["title", 文字] / ["head", 文字] / ["text", 文字, 色?] / ["sub", 文字] / ["pair", 左, 右, 色?] / ["gap", px] / ["end", 文字]
  function buildLines(record) {
    const r = record || {};
    const val = (key, fmt = String) => (r[key] === null || r[key] === undefined ? "--" : fmt(r[key]));
    const L = [["title", GAME_TITLE], ["gap", 220],
      ["head", "CREATED BY"], ["text", CREDIT_NAME], ["gap", 220],
      ["head", "YOUR RECORD"],
      ["pair", "最終スコア", val("score")],
      ["pair", "プレイ時間", val("time", fmtTime)],
      ["pair", "被弾回数", val("hits")],
      ["pair", "コンティニュー回数", val("continues")],
      ["pair", "消したライン数", val("lines")],
      ["pair", "置いたブロック数", val("blocks")],
      ["pair", "最大コンボ", val("max_combo")],
      ["pair", "ジャンプ回数", val("jumps")],
      ["gap", 70], ["head", "BOSS TIME"]];
    const times = r.boss_times || {};
    for (let f = 10; f < 100; f += 10) L.push(["pair", `${f}F ボス`, fmtTime(times[f]), BOSS_RECORD_COLORS[f]]);
    L.push(["gap", 70], ["head", "100F BATTLE"],
      ["pair", "スコア", val("b100_score"), BOSS_RECORD_COLORS[100]],
      ["pair", "勝つまでの時間", val("b100_time", fmtTime), BOSS_RECORD_COLORS[100]],
      ["gap", 220], ["head", "MUSIC"]);
    for (const [title, author, site] of MUSIC) {
      L.push(["text", title]);
      const sub = [author, site].filter(s => s).join(" / ");
      if (sub) L.push(["sub", sub]);
      L.push(["gap", 30]);
    }
    L.push(["gap", 190], ["head", "SOUND EFFECTS"]);
    for (const s of SOUND_EFFECTS) L.push(["text", s]);
    L.push(["gap", 220], ["head", "TOOLS"]);
    for (const s of TOOLS) L.push(["text", s]);
    L.push(["gap", 380], ["end", THANKS_TEXT]);
    return L;
  }

  return { buildLines, BOSS_RECORD_COLORS, CREDITS_SECONDS, CREDITS_DEFAULT_SECONDS, CREDITS_END_HOLD_SEC };
})();
