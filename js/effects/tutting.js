// Tutting: a volume of image tiles held in the box your arms make, cut from your own room.
//
// Tutting is a dance of right angles made with the arms and hands, so the volume follows the box
// between your palms: its width is their horizontal distance, its height their vertical offset
// (never thinner than a hand), so it stretches to a slab side by side and stacks into a column
// one above the other. Tiles fill the box in 3D and are drawn in perspective, far to near.
// Each tile turns about the vertical axis like a page of an open book, by θ = (π/2)(1 − |x|)
// from the edges in, so its visible width is w·sin(π|x|/2): full at the sides, an edge-on
// sliver at the center. Fan sets how strongly they turn.
// Flick a hand down or up and that side of
// the volume turns 90° like a Rubik's cube layer, its front going down or up, over 0.35 s
// (smoothstep easing); the tiles keep the new places. The hand on the left of the screen turns the
// left half, the one on the right the right half. With fewer than two hands the volume holds.
// Turns read more easily than the Interaction Engine's general flick: the index fingertip snapping
// faster than 3 palm lengths per second relative to the palm (flick: 6), or the palm itself moving
// faster than 1.1 frame heights per second, mostly vertically (twice as much as sideways); 0.45 s
// apart per hand. The engine's flick and swipe events count too.
// 3D: every tile is a card in space with its own orientation (the page turn above, then the
// volume's rotation), projected in perspective with a focal length of 2.4 frame heights; each is
// drawn through the affine map of three projected corners. Cards are lit (Lambert, n·L, light from
// the upper left front, brightness 0.6 + 0.4·n·L, plus a Blinn–Phong glint (n·H)^30), show a darker
// back when turned away,
// and fade into a dark fog with distance (Depth sets how deep the volume is). The volume turns:
// push one hand nearer the camera than the other (it looks bigger, measured as palm length; a 6%
// difference is ignored as noise) and the volume yaws toward the farther hand, up to about 50°;
// pinch to grab it (it stops following your palms), drag to spin it about the vertical and
// horizontal axes, and let go: it keeps spinning and slows (time constant 0.8 s). At rest it sways
// slowly, so its depth always shows. After a layer turn its tiles flip back to face you over about
// 0.3 s, like cards.
// Tiles show the camera itself, no outside images. Scatter: each tile keeps a piece of the room
// from somewhere in the frame. Behind: each tile shows what is behind it, shifted by its depth,
// like a pane of thick glass.
(function () {
  var PALM = [0, 5, 9, 13, 17], WRIST = 0, MIDDLE_TIP = 12, FOCAL = 3;

  function palmCenter(p) {
    var x = 0, y = 0;
    PALM.forEach(function (i) { x += p[i].x; y += p[i].y; });
    return { x: x / PALM.length, y: y / PALM.length };
  }

  var SHADE = [], GLINT = [];
  for (var si = 0; si <= 20; si++) { SHADE.push('rgba(0,0,0,' + (si / 20).toFixed(2) + ')'); GLINT.push('rgba(255,255,255,' + (si / 20 * 0.5).toFixed(3) + ')'); }

  function smoothstep(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

  function createTutting() {
    var tiles = [], box = null, last = 0, turns = [], seenEvent = 0, lastTurn = {}, lastIx = null;
    var yawU = 0, pitchU = 0, spinY = 0, spinX = 0, yawH = 0, grab = null;
    var cam = document.createElement('canvas'), cctx = cam.getContext('2d');

    function build(n) {
      tiles = [];
      for (var i = 0; i < n; i++) {
        tiles.push({
          x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() * 2 - 1,
          s: 0.6 + Math.random() * 0.8, u: Math.random(), v: Math.random(),
          ph: Math.random() * 6.28, rate: 0.4 + Math.random()
        });
      }
    }

    return {
      animated: true,
      render: function (frame, out, params) {
        var W = frame.width, H = frame.height, t = frame.time / 1000;
        if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
        var ctx = out.getContext('2d');
        if (cam.width !== W || cam.height !== H) { cam.width = W; cam.height = H; }
        frame.draw(cctx, W, H);
        ctx.drawImage(cam, 0, 0);
        if (tiles.length !== params.tiles) build(params.tiles);
        var dt = last ? Math.min(0.05, (frame.time - last) / 1000) : 1 / 60;
        last = frame.time;

        var tracker = Magi.tracking.hands, hands = tracker.detect(frame), ix = Magi.interaction.read(frame);
        // A flick (or quick swipe) down or up turns that hand's half of the volume like a Rubik's
        // cube layer, down or up. The half is the side of the screen the hand is on.
        function turn(hd, dir) {
          if (frame.time / 1000 - (lastTurn[hd.id] || -9) < 0.45) return;
          lastTurn[hd.id] = frame.time / 1000;
          var mid = ix.pair ? ix.pair.midpoint.x : (box ? box.x : W / 2);
          var side = hd.center.x < mid ? -1 : 1;
          if (!turns.some(function (tn) { return tn.side === side; })) turns.push({ side: side, t: 0, dir: dir });
        }
        ix.events.forEach(function (e) {
          if (e.n <= seenEvent) return;
          seenEvent = e.n;
          if ((e.type !== 'flick' && e.type !== 'swipe') || (e.dir !== 'down' && e.dir !== 'up')) return;
          var hd = ix.hands.filter(function (h) { return h.id === e.hand; })[0];
          if (hd) turn(hd, e.dir === 'down' ? 1 : -1);
        });
        if (ix !== lastIx) {
          ix.hands.forEach(function (hd) {
            var tv = hd.tipVelocity || { x: 0, y: 0 }, v = hd.velocity;
            if (Math.abs(tv.y) > 3 * hd.size && Math.abs(tv.y) > 2 * Math.abs(tv.x)) turn(hd, tv.y > 0 ? 1 : -1);
            else if (Math.abs(v.y) > 1.1 * H && Math.abs(v.y) > 2 * Math.abs(v.x)) turn(hd, v.y > 0 ? 1 : -1);
          });
        }
        lastIx = ix;
        turns = turns.filter(function (tn) {
          tn.t += dt / 0.35;
          if (tn.t < 1) return true;
          // Done: the half's tiles keep their new places, (y, z) → (−z, y) turning down, (z, −y) up.
          tiles.forEach(function (q) {
            if ((q.x < 0 ? -1 : 1) !== tn.side) return;
            var y = q.y;
            if (tn.dir > 0) { q.y = -q.z; q.z = y; } else { q.y = q.z; q.z = -y; }
            q.rx = tn.dir * Math.PI / 2;
          });
          return false;
        });
        // Grab: a pinch holds the volume still and dragging spins it (yaw from x, pitch from y,
        // 1.5π per frame width); released, the spin carries on and decays.
        var pincher = ix.hands.filter(function (h) { return h.pinched; })[0];
        if (pincher && ix.hands.length >= 1) {
          var gp = { x: (pincher.points[4].x + pincher.points[8].x) / 2, y: (pincher.points[4].y + pincher.points[8].y) / 2 };
          if (grab && grab.id === pincher.id) {
            var gx = (gp.x - grab.x) / W * Math.PI * 1.5, gy = (gp.y - grab.y) / W * Math.PI * 1.5;
            yawU += gx; pitchU -= gy;
            spinY = spinY * 0.6 + 0.4 * gx / Math.max(dt, 1e-3); spinX = spinX * 0.6 - 0.4 * gy / Math.max(dt, 1e-3);
          } else { spinY = 0; spinX = 0; }
          grab = { id: pincher.id, x: gp.x, y: gp.y };
        } else {
          grab = null;
          var dec = Math.exp(-dt / 0.8);
          yawU += spinY * dt; pitchU += spinX * dt; spinY *= dec; spinX *= dec;
          pitchU *= Math.exp(-dt / 3);
        }
        // Push one hand nearer: the volume yaws toward the other (see the header).
        if (ix.hands.length >= 2) {
          var hs = ix.hands.slice(0, 2).sort(function (a, b) { return a.center.x - b.center.x; });
          var r = (hs[0].size - hs[1].size) / (hs[0].size + hs[1].size), wantYaw = Math.abs(r) < 0.06 ? 0 : -Math.sign(r) * Math.min(1, (Math.abs(r) - 0.06) * 4) * 0.9;
          yawH += (wantYaw - yawH) * (1 - Math.exp(-dt / 0.15));
        }
        if (hands.length >= 2 && !grab) {
          var A = palmCenter(hands[0]), B = palmCenter(hands[1]);
          var hand = (Math.hypot(hands[0][MIDDLE_TIP].x - hands[0][WRIST].x, hands[0][MIDDLE_TIP].y - hands[0][WRIST].y) +
            Math.hypot(hands[1][MIDDLE_TIP].x - hands[1][WRIST].x, hands[1][MIDDLE_TIP].y - hands[1][WRIST].y)) / 2;
          var want = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, w: Math.max(Math.abs(B.x - A.x) / 2, hand * 0.5), h: Math.max(Math.abs(B.y - A.y) / 2, hand * 0.55) };
          if (!box) box = want;
          var e = 1 - Math.exp(-dt / 0.07);
          Object.keys(want).forEach(function (k) { box[k] += (want[k] - box[k]) * e; });
        }
        // Fewer than two hands (hands together, a clap, one hand out of view): the volume holds
        // its last shape until both hands are back.

        if (box) {
          if (params.dim) {
            ctx.fillStyle = 'rgba(0,0,0,' + (params.dim / 100 * 0.85).toFixed(3) + ')';
            ctx.fillRect(0, 0, W, H);
          }
          var depth = 0.15 + (params.depth / 100) * 0.85, fan = params.fan / 100, drift = (params.drift / 100) * 0.06;
          var base = Math.min(W, H) * 0.012 + (params.size / 100) * Math.min(W, H) * 0.05;
          var pack = 1 - (params.squish || 0) / 100 * 0.85, behind = params.mode === 'behind';
          var D = H * 2.4, bz = Math.max(box.w, box.h) * depth * 1.2;
          var yaw = yawU + yawH + 0.14 * Math.sin(t * 0.35), pitch = pitchU + 0.07 * Math.sin(t * 0.27);
          var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
          // The volume's rotation: yaw about the vertical axis, then pitch about the horizontal.
          function rot(v) { var x = v[0] * cy + v[2] * sy, z = -v[0] * sy + v[2] * cy; return [x, v[1] * cp - z * sp, v[1] * sp + z * cp]; }
          function proj(v) { var k = D / (D + v[2]); return [box.x + v[0] * k, box.y + v[1] * k]; }
          var L = [-0.45, -0.55, -0.7], Ln = Math.hypot(L[0], L[1], L[2]); L = L.map(function (c) { return c / Ln; });
          var Hh = [L[0], L[1], L[2] - 1], Hn = Math.hypot(Hh[0], Hh[1], Hh[2]); Hh = Hh.map(function (c) { return c / Hn; });
          var placed = tiles.map(function (q) {
            if (q.rx) { q.rx *= Math.exp(-dt / 0.1); if (Math.abs(q.rx) < 0.01) q.rx = 0; }
            // Squish packs the tiles toward the middle of the volume (positions × 1 − 0.85·Squish).
            var x = Math.max(-1, Math.min(1, q.x + Math.sin(t * q.rate + q.ph) * drift)) * pack;
            var y = Math.max(-1, Math.min(1, q.y + Math.cos(t * q.rate * 0.8 + q.ph) * drift)) * pack, z = q.z * pack;
            // The card's own frame: the page turn about the vertical axis, θ = ±fan·(π/2)(1 − |x|).
            var th = (x < 0 ? -1 : 1) * fan * Math.PI / 2 * (1 - Math.abs(x)), ct = Math.cos(th), st = Math.sin(th);
            var ex = [ct, 0, -st], ey = [0, 1, 0], ax = q.rx || 0;
            if (ax) { var ca = Math.cos(ax), sa = Math.sin(ax); ey = [0, ca, sa]; ex = [ct, st * sa, -st * ca]; }
            // A turning half rotates about the horizontal axis, its front going down, cards with it.
            turns.forEach(function (tn) {
              if ((q.x < 0 ? -1 : 1) !== tn.side) return;
              var a = tn.dir * smoothstep(tn.t) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), y0 = y;
              y = y0 * c - z * s; z = y0 * s + z * c;
              ey = [ey[0], ey[1] * c - ey[2] * s, ey[1] * s + ey[2] * c];
              ex = [ex[0], ex[1] * c - ex[2] * s, ex[1] * s + ex[2] * c];
            });
            var C = rot([x * box.w, y * box.h, z * bz]), X = rot(ex), Y = rot(ey);
            var hw = base * q.s / 2, hh = hw * 0.55;
            var tl = proj([C[0] - X[0] * hw - Y[0] * hh, C[1] - X[1] * hw - Y[1] * hh, C[2] - X[2] * hw - Y[2] * hh]);
            var tr = proj([C[0] + X[0] * hw - Y[0] * hh, C[1] + X[1] * hw - Y[1] * hh, C[2] + X[2] * hw - Y[2] * hh]);
            var bl = proj([C[0] - X[0] * hw + Y[0] * hh, C[1] - X[1] * hw + Y[1] * hh, C[2] - X[2] * hw + Y[2] * hh]);
            // Normal n = X × Y (toward the camera, −z, when the card faces you).
            var n = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
            var front = n[2] < 0; if (!front) n = [-n[0], -n[1], -n[2]];
            var lam = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]), spec = Math.pow(Math.max(0, n[0] * Hh[0] + n[1] * Hh[1] + n[2] * Hh[2]), 30);
            var fog = Math.max(0, Math.min(1, (C[2] / Math.max(1, bz) + 1) / 2));
            var bright = (0.6 + 0.4 * lam) * (front ? 1 : 0.55) * (1 - 0.3 * fog);
            return { q: q, tl: tl, tr: tr, bl: bl, z: C[2], k: D / (D + C[2]), cx: (tr[0] + bl[0]) / 2, cy: (tr[1] + bl[1]) / 2, w: hw * 2, h: hh * 2, bright: bright, spec: spec * (front ? 1 : 0) };
          });
          placed.sort(function (a, b) { return b.z - a.z; });
          placed.forEach(function (p) {
            var sw = Math.max(2, p.w * 1.4 * p.k), sh = Math.max(2, p.h * 1.4 * p.k), sx, sy;
            if (behind) { sx = p.cx - sw / 2 + p.z / Math.max(1, bz) * box.w * 0.35; sy = p.cy - sh / 2; }
            else { sx = p.q.u * (W - sw); sy = p.q.v * (H - sh); }
            sx = Math.max(0, Math.min(W - sw, sx));
            sy = Math.max(0, Math.min(H - sh, sy));
            // Unit square → the card's parallelogram (top-left, top-right, bottom-left corners).
            ctx.setTransform(p.tr[0] - p.tl[0], p.tr[1] - p.tl[1], p.bl[0] - p.tl[0], p.bl[1] - p.tl[1], p.tl[0], p.tl[1]);
            ctx.drawImage(cam, sx, sy, sw, sh, 0, 0, 1, 1);
            // Shade and glint in 20 steps each, from prebuilt colors (a fill per card, no blend-mode
            // switches: those cost more than the cards).
            var sh8 = Math.round((1 - p.bright) * 20), gl8 = Math.round(p.spec * 20);
            if (sh8 > 0) { ctx.fillStyle = SHADE[sh8]; ctx.fillRect(0, 0, 1, 1); }
            if (gl8 > 0) { ctx.fillStyle = GLINT[gl8]; ctx.fillRect(0, 0, 1, 1); }
            if (params.edges) {
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              var br = [p.tr[0] + p.bl[0] - p.tl[0], p.tr[1] + p.bl[1] - p.tl[1]];
              ctx.strokeStyle = 'rgba(255,255,255,' + (0.2 + 0.3 * p.bright).toFixed(3) + ')';
              ctx.lineWidth = 1;
              ctx.beginPath(); ctx.moveTo(p.tl[0], p.tl[1]); ctx.lineTo(p.tr[0], p.tr[1]); ctx.lineTo(br[0], br[1]); ctx.lineTo(p.bl[0], p.bl[1]); ctx.closePath(); ctx.stroke();
            }
          });
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = 1;
        }

        if (tracker.status() !== 'ready') Magi.tracking.drawStatus(ctx, frame, tracker, 'hand');
        else if (!box) Magi.tracking.hint(ctx, frame, 'Hold up both hands. Move them apart, together, above and below.');
      },
      reset: function () { last = 0; box = null; turns = []; yawU = pitchU = spinY = spinX = yawH = 0; grab = null; }
    };
  }

  Magi.renderers.tutting = createTutting;
})();
