// ============================================================
// [本家101〜107] ドット絵(自機・100Fのボス・ボスの立ち絵)
//
// 本家 player_sprite.py / boss_portrait.py の移植。見た目だけで、当たり判定・動き・乱数には触れない。
// [Web版] 本家は PNG を1枚ずつ読むが、Web版は数枚のアトラス(assets/*.png)にまとめて読む
//   (位置は js/sprite_atlas_data.js)。ボスの立ち絵は 1ドット=1px で保存して、描くときに2倍にする。
//   ボスの赤い絵(被弾)・つぶれた絵は、本家と同じ計算で描くときに作る(色 ×0.5 + (254,234,220) ×0.5 / 縦横の倍率)。
// [Web版] 本家は描くたびに向き・走りのコマを進めるが、Web版は描く回数が画面によって違う(120Hz など)ので、
//   ゲームの1ステップごとに PSPRITE.step() で進める(本家の 60fps と同じ速さになる)。
// 絵が読めていない間は false を返し、呼び出し側が今まで通り四角を描く。
// ============================================================
(function () {
  "use strict";
  const ATLAS = window.SPRITE_ATLAS || {};

  // ---------------- 読み込み ----------------
  const _img = {};        // 名前 → { img, ok, tint }
  function load(name) {
    if (_img[name]) return _img[name];
    const e = { img: new Image(), ok: false, tint: null };
    e.img.onload = () => { e.ok = true; };
    e.img.onerror = () => { e.ok = false; e.failed = true; };
    e.img.src = `assets/${name}.png`;
    _img[name] = e;
    return e;
  }
  function ready(name) { const e = _img[name]; return !!(e && e.ok); }
  // 赤い絵(本家 boss<階>_hit.png と同じ計算: 色 ×0.5 + (254,234,220) ×0.5。透明はそのまま)
  function tinted(name, rgba) {
    const e = _img[name];
    if (!e || !e.ok) return null;
    if (!e.tint) {
      const c = document.createElement("canvas");
      c.width = e.img.width; c.height = e.img.height;
      const g = c.getContext("2d");
      g.drawImage(e.img, 0, 0);
      g.globalCompositeOperation = "source-atop";
      g.fillStyle = rgba; g.fillRect(0, 0, c.width, c.height);
      e.tint = c;
    }
    return e.tint;
  }
  // アトラスの1枚を描く。(x, y) と anchor(本家の tk と同じ: "s" 下の真ん中 / "n" 上の真ん中 / "center")
  function blit(ctx, src, rect, x, y, anchor, sx = 1, sy = 1) {
    if (!rect) return false;
    const [rx, ry, rw, rh] = rect, w = rw * sx, h = rh * sy;
    let dx = x - w / 2, dy;
    if (anchor === "s") dy = y - h; else if (anchor === "n") dy = y; else dy = y - h / 2;
    const prev = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, rx, ry, rw, rh, Math.round(dx), Math.round(dy), Math.round(w), Math.round(h));
    ctx.imageSmoothingEnabled = prev;
    return true;
  }
  window.SPRITES = { load, ready };

  // ============================================================
  // 自機(本家 player_sprite.py)
  // ============================================================
  const STATES = ["idle", "run1", "run2", "run3", "air", "crouch", "rise", "fall"];
  const RUN_ORDER = ["run1", "run2", "run3", "run2"];
  const RUN_FRAMES_PER_STEP = 5, MOVE_EPS = 0.5, WARP_DIST = 40;
  const AIR_CONFIRM_FRAMES = 4, AIR_DY = 1.0, AIR_GROUND_DY = 2.0;   // [Web版] 段差を1px持ち上げたコマも接地のまま見せる   // [Web版] 2→4: 70Fのシーソーやブロックの上で、接地が3コマに1回切れて絵がブルブルしないように
  const FLIP_STEPS = 5, FLIP_FRAMES_PER_STEP = 3;   // [本家105] 60Fでくるっと裏返る
  const P = ATLAS.player || {};

  function newAnim() { return { facing: "R", lastX: null, lastY: null, runT: 0, airT: 0, upside: false, flipT: 0, st: "idle", spin: null }; }
  function resetAnim(a, facing = "R") { Object.assign(a, newAnim(), { facing }); }

  function pickState(a, pl, moving, dy, upside) {
    a.airT = pl.isGrounded ? 0 : a.airT + 1;
    let onGround = pl.isGrounded || (a.airT < AIR_CONFIRM_FRAMES && Math.abs(dy) < AIR_GROUND_DY);
    if (upside) { onGround = Math.abs(dy) < AIR_DY; dy = -dy; }
    if (onGround) {
      if (pl.isCrouching) return "crouch";
      if (moving) { a.runT += 1; return RUN_ORDER[Math.floor(a.runT / RUN_FRAMES_PER_STEP) % RUN_ORDER.length]; }
      a.runT = 0; return "idle";
    }
    a.runT = 0;
    if (pl.isCrouching) return "crouch";
    if (moving) return "air";
    if (upside) return dy < 0 ? "rise" : "fall";
    return (Math.abs(dy) >= AIR_DY ? dy < 0 : pl.vy < 0) ? "rise" : "fall";
  }
  // 1ステップ進める(本家は draw の中でやっている部分)。pl: x, y, vx, vy, isGrounded, isCrouching
  function stepAnim(a, pl, upside, canFlip) {
    let dx = 0;
    if (a.lastX !== null) { dx = pl.x - a.lastX; if (Math.abs(dx) > WARP_DIST) dx = 0; }
    a.lastX = pl.x;
    const dy = (a.lastY === null || Math.abs(pl.y - a.lastY) > WARP_DIST) ? 0 : pl.y - a.lastY;
    a.lastY = pl.y;
    const intent = Math.abs(pl.vx) > MOVE_EPS ? pl.vx : dx;
    if (intent > MOVE_EPS) a.facing = "R"; else if (intent < -MOVE_EPS) a.facing = "L";
    const moving = Math.abs(dx) > MOVE_EPS || Math.abs(pl.vx) > MOVE_EPS;
    upside = !!upside && canFlip;
    if (upside !== a.upside) { a.upside = upside; a.flipT = FLIP_STEPS * FLIP_FRAMES_PER_STEP; }
    a.st = pickState(a, pl, moving, dy, upside);
    a.spin = null;
    if (a.flipT > 0) {
      const done = FLIP_STEPS * FLIP_FRAMES_PER_STEP - a.flipT, k = Math.floor(done / FLIP_FRAMES_PER_STEP) + 1;
      const ang = 30 * k + (upside ? 0 : 180), face = a.facing, mirror = face === "L" ? "R" : "L";
      const use = upside ? (ang < 90 ? face : mirror) : (ang < 270 ? mirror : face);
      a.spin = `player_spin${String(ang).padStart(3, "0")}_${use}`;
      a.flipT -= 1;
    }
  }

  const PS = {};
  window.PSPRITE = PS;
  const _main = newAnim();          // 本編の自機
  PS.anim = _main;
  PS.reset = () => resetAnim(_main);
  PS.step = function (pl, upside = false) { stepAnim(_main, pl, upside, !!P["player_idle_R_V"]); };
  PS.ok = () => ready("player");
  // 本編の自機を描く。描けたら true
  PS.draw = function (ctx, pl, halfH, invincible) {
    if (!ready("player")) return false;
    const img = _img.player.img, a = _main;
    if (a.spin) return blit(ctx, img, P[a.spin], pl.x, pl.y, "center");
    const hurt = invincible ? "_hurt" : "";
    if (a.upside) return blit(ctx, img, P[`player_${a.st}_${a.facing}${hurt}_V`], pl.x, pl.y - halfH, "n");
    return blit(ctx, img, P[`player_${a.st}_${a.facing}${hurt}`], pl.x, pl.y + halfH, "s");
  };
  // [本家104] 演出の中の自機(被弾のシルエット・踏みつけ・光の泡・ゲームオーバー)
  //   variant: "" / "_white" / "_red" / "_ghost1〜3" / "_gray1〜3"
  PS.drawFx = function (ctx, x, y, halfH = 30, sx = 1, sy = 1, variant = "") {
    if (!ready("player")) return false;
    const img = _img.player.img, a = _main;
    const st = (halfH < 24 || sy < 0.85) ? "crouch" : (sy > 1.08 ? "rise" : "idle");
    if (a.upside && P[`player_${st}_${a.facing}${variant}_V`]) return blit(ctx, img, P[`player_${st}_${a.facing}${variant}_V`], x, y - halfH * sy, "n");
    const r = P[`player_${st}_${a.facing}${variant}`];
    if (!r) return false;
    return blit(ctx, img, r, x, y + halfH * sy, "s");
  };
  // [本家106] 決まったポーズをそのまま描く(エンディング・エンドロール)。who: "player" / "boss100"
  //   white: 同じ形の真っ白な絵を重ねる / scale: 倍率。footY: 足もと(絵の下の端)
  PS.drawPose = function (ctx, who, st, face, x, footY, white = false, scale = 1) {
    const name = who === "boss100" ? "boss100" : "player", R = ATLAS[name] || {};
    if (!ready(name)) return false;
    if (!STATES.includes(st)) st = "idle";
    const base = `${name}_${st}_${face}`;
    if (!blit(ctx, _img[name].img, R[base], x, footY, "s", scale, scale)) return false;
    if (white) blit(ctx, _img[name].img, R[base + (who === "boss100" ? "_white" : "_glow")], x, footY, "s", scale, scale);
    return true;
  };
  // [本家104][本家106] 100Fの盤面の自機(左: 自機 / 右: 影の自機)。向き・走りのコマはそれぞれ別に持つ
  const _b100 = { player: newAnim(), boss100: newAnim() };
  PS.reset100 = () => { resetAnim(_b100.player, "R"); resetAnim(_b100.boss100, "L"); };
  PS.step100 = function (who, pl) { stepAnim(_b100[who], pl, false, false); };
  PS.draw100 = function (ctx, who, pl, halfH, invincible) {
    const name = who === "boss100" ? "boss100" : "player", R = ATLAS[name] || {};
    if (!ready(name)) return false;
    const a = _b100[who];
    return blit(ctx, _img[name].img, R[`${name}_${a.st}_${a.facing}${invincible ? "_hurt" : ""}`], pl.x, pl.y + halfH, "s");
  };

  // ============================================================
  // ボスの立ち絵(本家 boss_portrait.py)
  // ============================================================
  const BP = {};
  window.BPORTRAIT = BP;
  const RED_SWITCH = 0.35, BOTTOM_PAD = 10, IDLE_FRAMES_PER_IMAGE = 6;
  const IDLE_FRAMES_BY_FLOOR = { 30: 10, 80: 10, 90: 10, 70: 8, 50: 6, 60: 8 };
  const ATK_WARN_RANGE = [0, 12], ATK_FIRE_START = [12, 15], ATK_FIRE_LOOP = [15, 22], ATK_FIRE_END = [22, 25];
  const ATK_FIRE_EDGE = 9 / 60, ATK_LOOP_TICKS = 5;
  const HIT_TINT = "rgba(254,234,220,0.5)";
  const SCALE = 2;                      // 1ドット = 2px
  let _tick = 0;
  function frames(floor, kind) {
    const R = ATLAS[`boss${floor}`] || {}, out = [];
    for (let i = 0; i < 60; i++) { const k = `${kind}${String(i).padStart(2, "0")}`; if (!R[k]) break; out.push(R[k]); }
    return out;
  }
  const span = ([lo, hi], p) => lo + Math.min(hi - lo - 1, Math.max(0, Math.floor(p * (hi - lo))));
  function attackIndex(phase, prog) {
    if (phase === "warning") return span(ATK_WARN_RANGE, prog);
    if (prog < ATK_FIRE_EDGE) return span(ATK_FIRE_START, prog / ATK_FIRE_EDGE);
    if (prog >= 1 - ATK_FIRE_EDGE) return span(ATK_FIRE_END, (prog - (1 - ATK_FIRE_EDGE)) / ATK_FIRE_EDGE);
    const [lo, hi] = ATK_FIRE_LOOP;
    return lo + Math.floor((prog - ATK_FIRE_EDGE) * 60 / ATK_LOOP_TICKS) % (hi - lo);
  }
  // そのボスの絵を読み始める(ボス戦の前の階で呼ぶ。本家 preload)
  BP.preload = function (floor) { if (floor >= 10 && floor <= 90 && ATLAS[`boss${floor}`]) load(`boss${floor}`); };
  BP.ready = (floor) => ready(`boss${floor}`);
  // 1ステップ進める(待機モーションのコマ)
  BP.step = function () { _tick += 1; };
  // 枠の下辺 baseY の少し上に足をそろえて描く。描けたら true。attack: ["warning"|"firing", 0〜1]
  BP.draw = function (ctx, floor, cx, baseY, red, sy, attack = null) {
    const name = `boss${floor}`, R = ATLAS[name];
    if (!R) return false;
    load(name);
    if (!ready(name)) return false;
    const isRed = red >= RED_SWITCH;
    const src = isRed ? tinted(name, HIT_TINT) : _img[name].img;
    const squash = sy < 1 ? (1 - sy) / 0.45 : 0;
    const k = Math.min(4, Math.floor(squash * 4 + 0.5));
    const idle = frames(floor, "idle"), atk = frames(floor, "atk");
    let rect, sx = SCALE, syy = SCALE;
    if (k === 0 && attack && atk.length >= ATK_FIRE_END[1]) rect = atk[attackIndex(attack[0], attack[1])];
    else if (k === 0 && idle.length) rect = idle[Math.floor(_tick / (IDLE_FRAMES_BY_FLOOR[floor] || IDLE_FRAMES_PER_IMAGE)) % idle.length];
    else {                                 // つぶれた絵(本家 sq1〜4: 横 ×(1+0.3q)、縦 ×(1−0.45q)、q = k/4)
      rect = R.base; const q = k / 4; sx = SCALE * (1 + 0.3 * q); syy = SCALE * (1 - 0.45 * q);
    }
    return blit(ctx, src, rect, Math.round(cx), Math.round(baseY - BOTTOM_PAD * sy), "s", sx, syy);
  };
  // [本家107] エンドロール用: 立ち絵を決まった大きさで描く(scale 1 = 本家の 1/2 の大きさ)
  BP.drawStill = function (ctx, floor, x, footY, red = false, scale = 1) {
    const name = `boss${floor}`, R = ATLAS[name];
    if (!R || !ready(name)) return false;
    return blit(ctx, red ? tinted(name, HIT_TINT) : _img[name].img, R.base, x, footY, "s", scale, scale);
  };
  BP.size = function (floor) { const R = ATLAS[`boss${floor}`]; return R && R.base ? [R.base[2], R.base[3]] : null; };
})();
