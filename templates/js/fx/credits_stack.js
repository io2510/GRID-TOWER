// ============================================================
// [本家106] エンドロール中の「積み上げ」あそび ― 本家 credits_stack.py の移植(credits100f.js から使う)
//
//   ・画面の右側にブロックが降ってくる。← → で動かし、Q / E(↑)で回し、↓ で早く落とす(70Fと同じ操作感)
//   ・置いたブロックは物理で動く(Chipmunk-js。70Fと同じ)。地面は狭い足場で、バランスを崩すと奈落へ落ちていく
//   ・積んだ高さが画面の8割まで来たら、ゆっくり下へスクロールする
//   ・崩れて、積んだブロックも地面も画面に見えなくなったら、その時の高さに新しい地面を作って続ける
// エンドロールの見た目だけのあそび。本編の処理・乱数には触れない(乱数は FX.rng)。
// [Web版] スマホでは、ブロック操作のボタン(移動・回転・ソフトドロップ)で遊べる(touch_controls.js)。
// ============================================================
(function () {
  "use strict";
  const AREA_L = 1440, AREA_R = 1880, CELL = 40, GROUND_W_CELLS = 7, GROUND_SCREEN_Y = 980, GROUND_H = 24, SPAWN_SCREEN_Y = 60;
  const GRAVITY = 900, DAMPING = 0.70, ITERATIONS = 15, MOVE_PX = 6.0, FALL_PX = 3.0, FAST_RATE = 3.5, SPAWN_DELAY = 90, FRICTION = 0.9;
  const SCROLL_LINE = 0.2, SCROLL_TO = 0.5, SCROLL_SPEED = 1.0, REGROUND_WAIT = 60, REMOVE_BELOW = 300, MAX_BODIES = 70;
  const REST_SPEED = 25.0, FALLING_VY = 250.0, REST_FRAMES = 30;
  const GROUND_COLOR = "#3a3a4a", GROUND_EDGE = "#8888aa";
  const KEYS_MOVE_L = ["left"], KEYS_MOVE_R = ["right"], KEYS_FAST = ["down"], KEYS_ROT_L = ["q"], KEYS_ROT_R = ["e", "up"];
  const GAME_KEYS = [].concat(KEYS_MOVE_L, KEYS_MOVE_R, KEYS_FAST, KEYS_ROT_L, KEYS_ROT_R);
  const POOL = (typeof BLOCKS !== "undefined" ? BLOCKS : []).filter(b => b.shape_id >= 1 && b.shape_id <= 11);
  const HW = (CELL - 1) / 2;
  const hasAny = (set, keys) => keys.some(k => set.has(k));

  function cellCenters(cells) {
    const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    const ox = (Math.min(...xs) + Math.max(...xs) + 1) * CELL / 2, oy = (Math.min(...ys) + Math.max(...ys) + 1) * CELL / 2;
    return cells.map(([cx, cy]) => [cx * CELL + CELL / 2 - ox, cy * CELL + CELL / 2 - oy]);
  }
  const boxShape = (body, lx, ly) => new cp.PolyShape(body, [lx - HW, ly - HW, lx - HW, ly + HW, lx + HW, ly + HW, lx + HW, ly - HW], cp.vzero);
  // 1マスぶんの重なり判定(70F の b70Probe と同じく、箱を使い回す)
  let _probe = null;
  function probeAt(x, y, ang) {
    if (!_probe) { const body = new cp.Body(Infinity, Infinity); _probe = { body, shape: new cp.BoxShape(body, HW * 2, HW * 2) }; }
    _probe.body.p = cp.v(x, y); _probe.body.setAngle(ang);
    return _probe;
  }

  class StackGame {
    constructor(W, H) {
      this.W = W; this.H = H;
      this.cam = 0; this.keys = new Set(); this.frame = 0;
      this.bodies = []; this.active = null; this.delay = 30; this.emptyT = 0; this.scrollTarget = null;
      const sp = this.space = new cp.Space();
      sp.gravity = cp.v(0, GRAVITY); sp.damping = DAMPING; sp.iterations = ITERATIONS;
      this.ground = null;
      this.makeGround(GROUND_SCREEN_Y);
    }
    onKey(sym, down) {
      if (!down) { this.keys.delete(sym); return; }
      const first = !this.keys.has(sym);   // 押しっぱなしのくり返しでは回さない
      this.keys.add(sym);
      if (first && this.active) {
        if (KEYS_ROT_L.includes(sym)) this.rotate(-90);
        else if (KEYS_ROT_R.includes(sym)) this.rotate(90);
      }
    }
    // ---------------- 地面 ----------------
    makeGround(screenY) {
      const y = this.cam + screenY;
      if (this.ground) this.space.removeShape(this.ground);
      for (const b of this.bodies.filter(b => b.body.p.y > y)) this.remove(b);
      const cx = (AREA_L + AREA_R) / 2, hw = GROUND_W_CELLS * CELL / 2;
      const s = new cp.PolyShape(this.space.staticBody, [cx - hw, y, cx - hw, y + GROUND_H, cx + hw, y + GROUND_H, cx + hw, y], cp.vzero);
      s.setFriction(FRICTION);
      this.space.addShape(s);
      this.ground = s; this.groundY = y; this.emptyT = 0;
    }
    // ---------------- 落ちてくるブロック ----------------
    spawn() {
      const data = FX.pick(POOL);
      const a = { x: (AREA_L + AREA_R) / 2, y: this.cam + SPAWN_SCREEN_Y, ang: 0, data, locals: cellCenters(data.shape) };
      if (this.hits(a, a.x, a.y, a.ang)) return false;   // 出てくる場所がふさがっている(スクロールを待つ)
      this.active = a;
      return true;
    }
    worldCells(a, x, y, ang) {
      const r = ang * Math.PI / 180, ca = Math.cos(r), sa = Math.sin(r);
      return a.locals.map(([lx, ly]) => [lx * ca - ly * sa + x, lx * sa + ly * ca + y]);
    }
    hits(a, x, y, ang) {
      const cells = this.worldCells(a, x, y, ang);
      for (const [wx] of cells) if (wx - HW < AREA_L || wx + HW > AREA_R) return true;
      const r = ang * Math.PI / 180;
      for (const [wx, wy] of cells) {
        const pr = probeAt(wx, wy, r);
        let hit = false;
        this.space.shapeQuery(pr.shape, (other) => {
          const body = other.body;
          // 奈落へ落ちている途中のブロックには引っかからない(空中で次々にくっつかないように)
          if (body && !body.isStatic() && body.vy > FALLING_VY) return;
          hit = true;
        });
        if (hit) return true;
      }
      return false;
    }
    rotate(d) {
      const a = this.active, ang = ((a.ang + d) % 360 + 360) % 360;
      if (!this.hits(a, a.x, a.y, ang)) a.ang = ang;
    }
    lock() {
      const a = this.active;
      this.active = null;
      let moment = 0;
      for (const [lx, ly] of a.locals) moment += (HW * 2) ** 2 * 2 / 12 + (lx * lx + ly * ly);
      const body = new cp.Body(a.locals.length, moment);
      body.p = cp.v(a.x, a.y); body.setAngle(a.ang * Math.PI / 180);
      const shapes = a.locals.map(([lx, ly]) => { const s = boxShape(body, lx, ly); s.setFriction(FRICTION); s.setElasticity(0); return s; });
      this.space.addBody(body);
      for (const s of shapes) this.space.addShape(s);
      this.bodies.push({ body, shapes, color: a.data.color, outline: a.data.outline, rest: 0 });
      this.delay = SPAWN_DELAY;
      if (this.bodies.length > MAX_BODIES) {   // 上限: 一番下のものから片付ける
        let low = this.bodies[0];
        for (const b of this.bodies) if (b.body.p.y > low.body.p.y) low = b;
        this.remove(low);
      }
    }
    remove(b) {
      for (const s of b.shapes) if (this.space.containsShape(s)) this.space.removeShape(s);
      if (this.space.containsBody(b.body)) this.space.removeBody(b.body);
      const i = this.bodies.indexOf(b);
      if (i >= 0) this.bodies.splice(i, 1);
    }
    // ---------------- 進行(エンドロールの update ごと = ゲームの1ステップごと) ----------------
    update() {
      this.frame += 1;
      if (!this.active) {
        if (this.delay > 0) this.delay -= 1; else this.spawn();
      } else {
        const a = this.active;
        const dx = (hasAny(this.keys, KEYS_MOVE_L) ? -MOVE_PX : 0) + (hasAny(this.keys, KEYS_MOVE_R) ? MOVE_PX : 0);
        if (dx) {
          if (!this.hits(a, a.x + dx, a.y, a.ang)) a.x += dx;
          else { const st = dx > 0 ? 1 : -1; for (let i = 0; i < Math.trunc(Math.abs(dx)); i++) { if (this.hits(a, a.x + st, a.y, a.ang)) break; a.x += st; } }
        }
        const fall = FALL_PX * (hasAny(this.keys, KEYS_FAST) ? FAST_RATE : 1);
        if (this.hits(a, a.x, a.y + fall, a.ang)) this.lock();
        else {
          a.y += fall;
          if (a.y > this.cam + this.H + REMOVE_BELOW) { this.active = null; this.delay = SPAWN_DELAY; }   // 何にも当たらず奈落へ
        }
      }
      this.space.step(1 / 60);
      for (const b of this.bodies.filter(b => b.body.p.y > this.cam + this.H + REMOVE_BELOW)) this.remove(b);   // 奈落へ落ちたブロック
      // 積んだ高さ(止まっているブロックの一番上)と、見えているブロックがあるか
      let top = null, visible = false;
      const bottom = this.cam + this.H;
      for (const b of this.bodies) {
        const bbTop = Math.min(...b.shapes.map(s => s.bb_b));   // y が小さい方(画面の上)
        if (bbTop < bottom) visible = true;
        const body = b.body, v = Math.hypot(body.vx, body.vy);
        b.rest = (v < REST_SPEED && Math.abs(body.w) < 0.3) ? b.rest + 1 : 0;
        if (b.rest >= REST_FRAMES) top = top === null ? bbTop : Math.min(top, bbTop);
      }
      // 8割まで積んだら、ゆっくりスクロール
      if (top !== null && top - this.cam < this.H * SCROLL_LINE) this.scrollTarget = top - this.H * SCROLL_TO;
      if (this.scrollTarget !== null) {
        if (this.cam > this.scrollTarget) this.cam = Math.max(this.scrollTarget, this.cam - SCROLL_SPEED);
        else this.scrollTarget = null;
      }
      // 崩れて、地面も積んだブロックも見えなくなったら、今の高さに新しい地面
      if (this.groundY > bottom && !visible) { if (++this.emptyT >= REGROUND_WAIT) this.makeGround(GROUND_SCREEN_Y); }
      else this.emptyT = 0;
    }
    // ---------------- 描画 ----------------
    draw() {
      const cam = Math.round(this.cam);
      const cx = (AREA_L + AREA_R) / 2, hw = GROUND_W_CELLS * CELL / 2, gy = this.groundY - cam;
      if (gy < this.H + GROUND_H) {
        TK.rect(cx - hw, gy, cx + hw, gy + GROUND_H, { fill: GROUND_COLOR, outline: GROUND_EDGE, width: 2 });
        for (let i = 1; i < GROUND_W_CELLS; i++) TK.line([cx - hw + i * CELL, gy, cx - hw + i * CELL, gy + GROUND_H], { fill: "#55556a" });
        TK.line([cx - hw, gy, cx + hw, gy], { fill: "#ccccee", width: 2 });
      }
      for (const b of this.bodies) {
        const body = b.body, rot = body.rot, p = body.p;
        if (p.y - cam > this.H + 80 || p.y - cam < -200) continue;
        for (const s of b.shapes) {
          const v = s.verts, pts = [];
          for (let i = 0; i < v.length; i += 2) pts.push(p.x + v[i] * rot.x - v[i + 1] * rot.y, p.y + v[i] * rot.y + v[i + 1] * rot.x - cam);
          TK.polygon(pts, { fill: b.color, outline: b.outline, width: 2 });
        }
      }
      const a = this.active;
      if (a) {
        const r = a.ang * Math.PI / 180, ca = Math.cos(r), sa = Math.sin(r);
        for (const [lx, ly] of a.locals) {
          const pts = [];
          for (const [vx, vy] of [[lx - HW, ly - HW], [lx + HW, ly - HW], [lx + HW, ly + HW], [lx - HW, ly + HW]]) pts.push(vx * ca - vy * sa + a.x, vx * sa + vy * ca + a.y - cam);
          TK.polygon(pts, { fill: a.data.color, outline: a.data.outline, width: 2 });
        }
      }
    }
  }
  window.CreditsStack = { StackGame, GAME_KEYS, available: () => typeof cp !== "undefined" };
})();
