// ============================================================
// GRID TOWER 演出(エフェクト)の土台 ― 本家 effects.py の「共通」部分の移植
//
// 守っていること(本家と同じ):
//   - ゲームのロジック(state, player 等)は「読むだけ」で、書き換えない。
//   - 乱数が必要な演出は、演出専用の FX.rng を使う(ゲームの Math.random を消費しない)。
//   - 寿命のある演出は上限数を設ける。
//   - 時間は「ゲームのステップ数」で数える(本家のフレーム数と同じ数値がそのまま使える)。
//     描くときは FX.alpha(次のステップまでの進み具合 0〜1)で補って、なめらかに見せる。
//
// Web版での描き方:
//   本家は tkinter の canvas.create_* で描いている。移植しやすいように、同じ引数で描ける
//   小さな道具 TK(TK.rect / TK.oval / TK.line / TK.polygon / TK.text)を用意した。
//   stipple(網かけ)は、同じくらいの濃さの半透明で表す。
//
// 本体からの呼び出し口(このファイルの分):
//   FX.reset()                     ゲーム開始・ロード時
//   FX.update(args)                プレイ中シーンでゲームのステップごとに1回
//   FX.isFrozen() / FX.slowmoSkip()  true の間、本体はゲームの更新を止める(描画は続ける)
//   FX.computeView(active)         ステップの最後(画面の揺れの量を決める)
//   FX.beginRender(ctx, alpha) / FX.endRender(ctx)   描画の最初と最後(揺れのずらし)
//   FX.cue(name) / FX.popCues()    音の合図(鳴らすのは本体)
// ============================================================
(function () {
  "use strict";

  const FX = {};
  window.FX = FX;

  // ---------------- 共通 ----------------
  FX.BG_COLOR = "#111122";   // キャンバスの背景色(半透明の計算に使う)

  // ---------------- 演出専用の乱数(本家 _rng = random.Random()) ----------------
  // ゲーム用の Math.random とは独立(xorshift128+ 相当の簡単なもの)。
  class FxRng {
    constructor(seed) { this.s = (seed >>> 0) || 0x9e3779b9; }
    random() {   // 0 <= x < 1
      let x = this.s;
      x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
      this.s = x;
      return x / 4294967296;
    }
    uniform(a, b) { return a + (b - a) * this.random(); }
    randint(a, b) { return a + Math.floor(this.random() * (b - a + 1)); }   // a <= n <= b(本家と同じ)
    choice(arr) { return arr[Math.floor(this.random() * arr.length)]; }
  }
  FX.rng = new FxRng((Date.now() ^ 0x5bd1e995) >>> 0);
  FX.pick = (arr) => FX.rng.choice(arr);   // 本家 pick(): 演出専用の乱数で1つ選ぶ

  // ---------------- 音の合図(本家 [95] cue / pop_cues) ----------------
  const CUE_MAX = 32;
  const _cues = [];
  FX.cue = function (name) { if (name && _cues.length < CUE_MAX) _cues.push(name); };
  FX.popCues = function () { const out = _cues.slice(); _cues.length = 0; return out; };

  // ---------------- 色(本家 _to_rgb / mix_color / brighten_color / scale_color / hsla_on_bg) ----------------
  const _rgbCache = new Map();
  const _probe = document.createElement("canvas").getContext("2d");
  function toRgb(color) {
    if (_rgbCache.has(color)) return _rgbCache.get(color);
    let rgb = [0, 0, 0];
    if (typeof color === "string") {
      let m;
      if (/^#[0-9a-f]{6}$/i.test(color)) rgb = [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
      else if (/^#[0-9a-f]{3}$/i.test(color)) rgb = [1, 2, 3].map(i => parseInt(color[i] + color[i], 16));
      else if ((m = /^gr[ae]y(\d{1,3})$/i.exec(color))) { const v = Math.round(255 * Math.min(100, +m[1]) / 100); rgb = [v, v, v]; }   // tk の gray25 など
      else { _probe.fillStyle = "#000000"; _probe.fillStyle = color; const c = _probe.fillStyle; if (/^#[0-9a-f]{6}$/i.test(c)) rgb = toRgb(c); }
    }
    _rgbCache.set(color, rgb);
    return rgb;
  }
  const hex2 = (n) => Math.max(0, Math.min(255, n | 0)).toString(16).padStart(2, "0");
  const rgbHex = (r, g, b) => "#" + hex2(r) + hex2(g) + hex2(b);
  FX.toRgb = toRgb;
  FX.rgbHex = rgbHex;

  const _mixCache = new Map();
  // c1 と c2 を t(0〜1)で混ぜた "#rrggbb"。t は 0.02 刻みに丸める(本家と同じ)
  FX.mixColor = function (c1, c2, t) {
    t = Math.max(0, Math.min(1, t));
    const q = Math.round(t * 50);
    const key = c1 + "|" + c2 + "|" + q;
    const cached = _mixCache.get(key);
    if (cached !== undefined) return cached;
    const tq = q / 50;
    const [r1, g1, b1] = toRgb(c1), [r2, g2, b2] = toRgb(c2);
    const out = rgbHex(Math.trunc(r1 + (r2 - r1) * tq), Math.trunc(g1 + (g2 - g1) * tq), Math.trunc(b1 + (b2 - b1) * tq));
    if (_mixCache.size > 20000) _mixCache.clear();
    _mixCache.set(key, out);
    return out;
  };
  // 色相を保ったまま、一番明るい色にする
  FX.brightenColor = function (color) {
    const [r, g, b] = toRgb(color);
    const m = Math.max(r, g, b);
    if (m === 0) return "#808080";
    const k = 255 / m;
    return rgbHex(Math.trunc(r * k), Math.trunc(g * k), Math.trunc(b * k));
  };
  FX.scaleColor = (color, k) => FX.mixColor("#000000", color, k);
  function hslToRgb(h, s, l) {
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs((h / 60) % 2 - 1));
    const m = l - c / 2;
    let r, g, b;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    return [Math.trunc((r + m) * 255), Math.trunc((g + m) * 255), Math.trunc((b + m) * 255)];
  }
  FX.hslToRgb = hslToRgb;
  // HSLの色を濃さ a で背景色に重ねたときの色(本体の hsla_to_hex と同じ結果)
  FX.hslaOnBg = function (h, s, l, a, bg = FX.BG_COLOR) {
    const [r, g, b] = hslToRgb(h, s, l);
    return FX.mixColor(bg, rgbHex(r, g, b), a);
  };
  FX.easeOut = (t) => 1 - (1 - t) * (1 - t);
  FX.easeInOut = (t) => t * t * (3 - 2 * t);   // 本家 _ease_in_out(なめらかな S 字)

  // ============================================================
  // TK: tkinter の canvas.create_* と同じ引数で Canvas2D に描く道具
  //   座標は本家と同じ(1920×1080 の画面座標)。opts は tkinter のキーワード引数と同じ名前。
  // ============================================================
  const TK = {};
  window.TK = TK;
  TK.ctx = null;   // FX.beginRender で設定
  const STIPPLE_ALPHA = { gray12: 0.125, gray25: 0.25, gray50: 0.5, gray75: 0.75 };
  const TK_PT_PX = 96 / 72;   // tkinter のフォントの大きさ(正の数 = ポイント)をピクセルに直す係数
  TK.fontCss = function (font) {
    // font: ["Arial", -px, "bold"] / ["Arial", pt] / CSS文字列
    if (!font) return "16px Arial, sans-serif";
    if (typeof font === "string") return font;
    const [family, size, ...styles] = font;
    const px = size < 0 ? -size : size * TK_PT_PX;
    const st = styles.join(" ").replace("roman", "").trim();
    return `${st ? st + " " : ""}${px}px "${family}", "Meiryo", "Hiragino Sans", "Noto Sans JP", sans-serif`;
  };
  function withStyle(opts, fn) {
    const c = TK.ctx;
    const a = opts.stipple ? (STIPPLE_ALPHA[opts.stipple] ?? 0.5) : 1;
    const prevA = c.globalAlpha;
    if (a !== 1) c.globalAlpha = prevA * a;
    fn(c);
    c.globalAlpha = prevA;
  }
  function strokeWith(c, opts, defaultWidth) {
    const col = opts.outline !== undefined ? opts.outline : "#000000";
    if (!col) return;
    const w = opts.width !== undefined ? opts.width : defaultWidth;
    if (w <= 0) return;
    c.strokeStyle = col; c.lineWidth = w;
    if (opts.dash) c.setLineDash(Array.isArray(opts.dash) ? opts.dash : [opts.dash]);
    c.stroke();
    if (opts.dash) c.setLineDash([]);
  }
  TK.rect = function (x0, y0, x1, y1, opts = {}) {
    withStyle(opts, (c) => {
      const x = Math.min(x0, x1), y = Math.min(y0, y1), w = Math.abs(x1 - x0), h = Math.abs(y1 - y0);
      if (opts.fill) { c.fillStyle = opts.fill; c.fillRect(x, y, w, h); }
      c.beginPath(); c.rect(x, y, w, h);
      strokeWith(c, opts, 1);
    });
  };
  TK.oval = function (x0, y0, x1, y1, opts = {}) {
    withStyle(opts, (c) => {
      const rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2;
      if (rx <= 0 || ry <= 0) return;
      c.beginPath(); c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, rx, ry, 0, 0, Math.PI * 2);
      if (opts.fill) { c.fillStyle = opts.fill; c.fill(); }
      strokeWith(c, opts, 1);
    });
  };
  TK.polygon = function (pts, opts = {}) {
    // pts: [x0, y0, x1, y1, ...]
    withStyle(opts, (c) => {
      if (pts.length < 4) return;
      c.beginPath(); c.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.closePath();
      if (opts.fill) { c.fillStyle = opts.fill; c.fill(); }
      if (opts.outline) { c.lineJoin = opts.joinstyle || "miter"; strokeWith(c, opts, 1); c.lineJoin = "miter"; }
    });
  };
  TK.line = function (pts, opts = {}) {
    withStyle(opts, (c) => {
      if (pts.length < 4) return;
      c.beginPath(); c.moveTo(pts[0], pts[1]);
      if (opts.smooth && pts.length >= 6) {
        // tkinter の smooth=True(二次ベジエのつなぎ)に近い描き方
        for (let i = 2; i < pts.length - 2; i += 2) {
          const mx = (pts[i] + pts[i + 2]) / 2, my = (pts[i + 1] + pts[i + 3]) / 2;
          c.quadraticCurveTo(pts[i], pts[i + 1], mx, my);
        }
        c.lineTo(pts[pts.length - 2], pts[pts.length - 1]);
      } else {
        for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      }
      c.lineCap = opts.capstyle === "round" ? "round" : opts.capstyle === "projecting" ? "square" : "butt";
      c.lineJoin = opts.joinstyle || "round";
      strokeWith(c, { outline: opts.fill !== undefined ? opts.fill : "#000000", width: opts.width, dash: opts.dash }, 1);
      c.lineCap = "butt"; c.lineJoin = "miter";
    });
  };
  const ANCHOR = {
    center: ["center", "middle"], n: ["center", "top"], s: ["center", "bottom"], e: ["right", "middle"], w: ["left", "middle"],
    nw: ["left", "top"], ne: ["right", "top"], sw: ["left", "bottom"], se: ["right", "bottom"],
  };
  function wrapLines(c, text, width) {
    const out = [];
    for (const para of String(text).split("\n")) {
      if (!width) { out.push(para); continue; }
      let line = "";
      for (const ch of para) {
        if (line && c.measureText(line + ch).width > width) { out.push(line); line = ch; }
        else line += ch;
      }
      out.push(line);
    }
    return out;
  }
  TK.text = function (x, y, opts = {}) {
    withStyle(opts, (c) => {
      c.font = TK.fontCss(opts.font);
      c.fillStyle = opts.fill || "#000000";
      const [ha, va] = ANCHOR[opts.anchor || "center"];
      const lines = wrapLines(c, opts.text ?? "", opts.width);
      const lh = c.measureText("Mg").actualBoundingBoxAscent * 1.25 + 4;
      const total = lh * lines.length;
      let y0 = va === "top" ? y : va === "bottom" ? y - total : y - total / 2;
      const just = opts.justify || "left";
      c.textBaseline = "top";
      // 複数行: アンカーで決まる箱の中で justify に従って並べる(tkinter と同じ考え方)
      const widths = lines.map(l => c.measureText(l).width);
      const boxW = Math.max(0, ...widths);
      const boxX = ha === "left" ? x : ha === "right" ? x - boxW : x - boxW / 2;
      lines.forEach((l, i) => {
        const w = widths[i];
        const lx = lines.length === 1 ? boxX : (just === "center" ? boxX + (boxW - w) / 2 : just === "right" ? boxX + boxW - w : boxX);
        c.textAlign = "left";
        c.fillText(l, lx, y0 + i * lh + 2);
      });
      c.textBaseline = "alphabetic";
    });
  };
  TK.measure = function (font, text) { const c = TK.ctx || _probe; c.font = TK.fontCss(font); return c.measureText(text).width; };

  // ============================================================
  // 画面の揺れ / 赤い光 / ヒットストップ / スローモーション(本家 1-1, 1-2, 1, [98])
  // ============================================================
  const SHAKE_MAX_PX = 24;
  FX.HITSTOP_FRAMES = 12;
  FX.HIT_SHAKE_PX = 16;
  FX.HIT_SHAKE_FRAMES = 20;
  FX.SLOWMO_FRAMES = 96;
  FX.SLOWMO_STEP = 4;
  FX.SLOWMO_DIM = "gray25";

  const _shake = { px: 0, left: 0, total: 1 };
  const _red = { strength: 0, left: 0, total: 1 };
  const _slowmo = { left: 0, tick: 0 };
  let _view = [0, 0];
  FX.frame = 0;
  FX.alpha = 0;   // 描画中: 次のステップまでの進み具合(0〜1)

  // 画面を揺らす。今の揺れより強いときだけ上書きする
  FX.shake = function (px, frames) {
    const current = _shake.px * _shake.left / Math.max(1, _shake.total);
    if (px >= current) { _shake.px = Math.min(+px, SHAKE_MAX_PX); _shake.left = frames | 0; _shake.total = Math.max(1, frames | 0); }
  };
  FX.redFlash = function (strength, frames) {
    const current = _red.strength * _red.left / Math.max(1, _red.total);
    if (strength >= current) { _red.strength = +strength; _red.left = frames | 0; _red.total = Math.max(1, frames | 0); }
  };
  FX.redLevel = () => _red.strength * _red.left / Math.max(1, _red.total);
  FX.shakeState = _shake;

  // ステップの最後に呼ぶ(本家 apply_view と同じく、揺れの量はステップごとに1回決める)
  FX.computeView = function (active) {
    _view = [0, 0];
    if (active && _shake.left > 0) {
      const amp = _shake.px * _shake.left / _shake.total;
      _view = [Math.round(FX.rng.uniform(-amp, amp)), Math.round(FX.rng.uniform(-amp, amp))];
    }
  };
  FX.beginRender = function (ctx, alpha) {
    TK.ctx = ctx; FX.alpha = alpha;
    ctx.save();
    if (_view[0] || _view[1]) ctx.translate(_view[0], _view[1]);
  };
  FX.endRender = function (ctx) { ctx.restore(); };

  // ヒットストップ(本家 _HitStop)。被弾の演出の部品が start を呼ぶ
  FX.hitStop = {
    left: 0, x: 0, y: 0, halfW: 0, halfH: 0, angles: [],
    reset() { this.left = 0; this.x = this.y = 0; this.halfW = this.halfH = 0; this.angles = []; },
    start(x, y, halfW, halfH, sparkCount) {
      this.left = FX.HITSTOP_FRAMES; this.x = x; this.y = y; this.halfW = halfW; this.halfH = halfH;
      const n = sparkCount || 10, base = FX.rng.uniform(0, 360), st = 360 / Math.max(1, n);
      this.angles = [];
      for (let i = 0; i < n; i++) this.angles.push((base + i * st + FX.rng.uniform(-10, 10)) * Math.PI / 180);
    },
    update() { if (this.left > 0) { this.left -= 1; if (this.left === 0) FX.shake(FX.HIT_SHAKE_PX, FX.HIT_SHAKE_FRAMES); } },
  };
  FX.isHitstop = () => FX.hitStop.left > 0;

  // スローモーション(本家 [98])
  FX.startSlowmo = function () { _slowmo.left = FX.SLOWMO_FRAMES; _slowmo.tick = 0; FX.cue("final_hit"); };
  FX.slowmoActive = () => _slowmo.left > 0;
  FX.slowmoSkip = () => _slowmo.left > 0 && _slowmo.tick % FX.SLOWMO_STEP !== 0;
  FX.endSlowmo = function () { _slowmo.left = 0; _slowmo.tick = 0; };
  FX.drawSlowmo = function (w, h) { if (_slowmo.left > 0) TK.rect(0, 0, w, h, { fill: "#000000", outline: "", stipple: FX.SLOWMO_DIM }); };

  // ============================================================
  // 部品の登録: 各演出(行の破片・コンボ背景など)は FX.addPart({reset, update, frozen}) で登録する。
  //   update(args) はステップごと、frozen() が true の部品があれば FX.isFrozen() が true。
  // ============================================================
  const _parts = [];
  FX.addPart = function (part) { _parts.push(part); if (part.reset) part.reset(); return part; };

  FX.isFrozen = function () {
    if (FX.hitStop.left > 0) return true;
    for (const p of _parts) if (p.frozen && p.frozen()) return true;
    return false;
  };

  FX.reset = function () {
    FX.frame = 0;
    FX.hitStop.reset();
    _shake.px = 0; _shake.left = 0; _shake.total = 1;
    _red.strength = 0; _red.left = 0; _red.total = 1;
    _slowmo.left = 0; _slowmo.tick = 0;
    _view = [0, 0];
    for (const p of _parts) if (p.reset) p.reset();
    _cues.length = 0;
  };

  // プレイ中シーンでステップごとに1回(本家 update)。ポーズ中は呼ばないので演出も止まる。
  // args: { comboCount, comboEnabled, comboTimer, hp, chargeRemaining, chargeTotal }
  FX.update = function (args = {}) {
    FX.frame += 1;
    FX.hitStop.update();
    if (_shake.left > 0) _shake.left -= 1;
    if (_red.left > 0) _red.left -= 1;
    for (const p of _parts) if (p.update) p.update(args);
    if (_slowmo.left > 0 && FX.hitStop.left <= 0) { _slowmo.left -= 1; _slowmo.tick += 1; }   // ヒットストップが終わってからスローに入る
  };

  // Enterで止める演出(カットイン・撃破など)を飛ばす(本家 skip)
  FX.SEQ_SKIP_KEYS = ["enter", "numpadenter"];
  FX.skip = function () { for (const p of _parts) if (p.skip) p.skip(); };

  // 寿命のある演出の上限: 超えたら古いものから消す(本家の「上限を超えたら古いものから」と同じ)
  FX.capList = function (list, max) { if (list.length > max) list.splice(0, list.length - max); };
})();
