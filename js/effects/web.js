// Web: a spiderweb strung between your fingers, built from the same lines Landmarks measures:
// fingertip to fingertip on each hand, matching fingertips across both hands, the palm to each
// fingertip, and the thumb–index pinch line.
//
// Threads are ropes simulated with Verlet integration (Jakobsen, "Advanced Character Physics",
// 2001): each rope is 10 points whose positions carry their own velocity (x − x_prev), pulled down
// by gravity (Sag) and damped, then held to their rest length by distance constraints solved 6
// times a frame. Rope ends are pinned to landmarks, so moving your hands swings and stretches the
// web. Like an orb web, rings connect neighboring radial threads (or neighboring finger-pair threads
// between two hands) at fixed fractions along them (Rings), attached to the ropes' own points so
// they sway together. A pinched hand draws its thumb–index thread taut and bright; opening a pinch
// slowly plucks the web (every thread point gets a small random kick).
// Shoot (flick): hold your index or middle fingertip against your thumb, then snap the finger
// out, the way you flick a marble. The thumb–fingertip gap, in palm lengths, has to go from under
// 0.28 (held at least 0.1 s) to over 0.8 within 0.22 s, an opening of at least about 2.5 palm
// lengths a second; slower is a pluck. A web line flies along the finger (knuckle → tip), sticks
// where it meets the edge of the frame with a small splat web, and stays strung to that fingertip
// (see newShot). Up to six lines; a seventh lets the oldest go. Fist: cuts your lines, which hang
// from where they stuck and fade.
// Swipe: the web lets go of your fingers. Its pins are released, it is thrown along the swipe and
// floats up (buoyancy, with air drag), keeping its shape through the same constraints, and fades
// over 4 s while a new web forms on your hands.
// Silk (see drawSilk): each thread is a faint core with a soft shadow under it, so it reads on
// light pictures too, and glints where it catches the light. The glint is the Kajiya–Kay fiber
// highlight (Kajiya & Kay 1989): a thin fiber with tangent T reflects most where T is
// perpendicular to the half vector H, spec = (√(1 − (T·H)²))^40, so the glints sit on the parts of
// each curve that face the light and slide along it as the threads sway. H turns slowly. Dew:
// beads of water sit along the threads (Dew sets how many and how big), each a dark rim, a clear
// body and a bright point of light.
(function () {
  var TIPS = [4, 8, 12, 16, 20], PALM = [0, 5, 9, 13, 17], SEG = 10, ITER = 6, FLY_LIFE = 4, MAX_FLYING = 4, MAX_SHOTS = 6;
  // Fingers that can flick a web line: [name, knuckle, tip].
  var FLICK = [['index', 5, 8], ['middle', 9, 12]];

  function center(p) {
    var x = 0, y = 0;
    PALM.forEach(function (i) { x += p[i].x / 5; y += p[i].y / 5; });
    return { x: x, y: y };
  }

  // Integrate and constrain a set of ropes. pos(anchor) gives a pinned end's position, or null
  // for a free end. g: gravity in px/s² (negative floats up); damp: velocity kept per step.
  function simulate(set, pos, g, damp, dt, tautOf) {
    set.forEach(function (R) {
      var n = R.pts.length - 1, a0 = pos(R.a), b0 = pos(R.b), taut = tautOf && tautOf(R);
      if (a0 && b0 && !R.fixedRest) R.rest = Math.hypot(b0.x - a0.x, b0.y - a0.y) / n * (taut ? 1 : 1.04);
      for (var i = 0; i <= n; i++) {
        if ((i === 0 && a0) || (i === n && b0)) continue;
        var q = R.pts[i], vx = (q.x - q.px) * damp, vy = (q.y - q.py) * damp;
        q.px = q.x; q.py = q.y;
        q.x += vx; q.y += vy + (taut ? 0 : g * dt * dt);
      }
    });
    for (var it = 0; it < ITER; it++) {
      set.forEach(function (R) {
        var n = R.pts.length - 1, a0 = pos(R.a), b0 = pos(R.b);
        if (a0) { R.pts[0].x = a0.x; R.pts[0].y = a0.y; }
        if (b0) { R.pts[n].x = b0.x; R.pts[n].y = b0.y; }
        for (var i = 0; i < n; i++) {
          var p = R.pts[i], q = R.pts[i + 1], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1e-6;
          var diff = (d - R.rest) / d, fixA = i === 0 && !!a0, fixB = i + 1 === n && !!b0;
          if (fixA && fixB) continue;
          var wa = fixA ? 0 : fixB ? 1 : 0.5, wb = fixB ? 0 : fixA ? 1 : 0.5;
          p.x += dx * diff * wa; p.y += dy * diff * wa;
          q.x -= dx * diff * wb; q.y -= dy * diff * wb;
        }
      });
    }
  }

  function createWeb() {
    var ropes = [], topology = '', lastT = null, flying = [], seen = 0, bornAt = 0, shots = [], holds = {};

    // A web line: a 16-point rope from the fingertip that flicked it to a projectile. The projectile flies with a little
    // gravity (0.6 frame heights/s²); the rope is pinned at both ends and kept at its length. At the
    // frame's edge it sticks: the rope's rest length is set to 92% of the span, so it pulls taut and
    // twangs as your hand moves. Pulled past 1.7× that span it snaps: the far end lets go and the
    // line whips back to your finger (its rest length shrinking to nothing in 0.25 s). If your hand
    // leaves for over a second, the near end lets go and the line hangs from where it stuck,
    // swinging, then fades after 3 s.
    var SEG_SHOT = 16;
    function newShot(hand, tip, c, vx, vy, t) {
      var pts = [];
      for (var i = 0; i <= SEG_SHOT; i++) pts.push({ x: c.x, y: c.y, px: c.x, py: c.y });
      return { hand: hand, tip: tip, seed: Math.random(), state: 'flying', p: { x: c.x, y: c.y, vx: vx, vy: vy }, born: t, anchor: null, span: 0, lost: 0, alpha: 1, splat: 0, inward: 0,
        rope: { a: { end: 'hand' }, b: { end: 'tip' }, pts: pts, rest: 1, fixedRest: true, kind: 'shot' } };
    }
    function stepShot(S, palm, dt, t, W, H) {
      var R = S.rope, n = SEG_SHOT;
      if (palm) S.lastPalm = palm; else S.lost += dt;
      var hp = palm || S.lastPalm;
      if (S.state === 'flying') {
        S.p.vy += H * 0.4 * dt; S.p.x += S.p.vx * dt; S.p.y += S.p.vy * dt;
        var out = S.p.x < 0 || S.p.x > W || S.p.y < 0 || S.p.y > H;
        if (out || t - S.born > 1.5) {
          S.anchor = { x: Math.max(0, Math.min(W, S.p.x)), y: Math.max(0, Math.min(H, S.p.y)) };
          S.inward = Math.atan2(hp.y - S.anchor.y, hp.x - S.anchor.x);
          S.span = Math.hypot(S.anchor.x - hp.x, S.anchor.y - hp.y); S.state = 'stuck'; S.stuckAt = t;
        }
        R.rest = Math.hypot(S.p.x - hp.x, S.p.y - hp.y) / n;
      }
      if (S.state === 'stuck') {
        S.splat = Math.min(1, (t - S.stuckAt) / 0.12);
        R.rest = S.span * 0.97 / n;
        if (Math.hypot(S.anchor.x - hp.x, S.anchor.y - hp.y) > S.span * 1.7) { S.state = 'snap'; S.snapAt = t; }
        else if (S.lost > 1) { S.state = 'hang'; S.hangAt = t; }
      }
      if (S.state === 'snap') {
        if (!S.snapAt) S.snapAt = t;
        var k = Math.max(0, 1 - (t - S.snapAt) / 0.25);
        R.rest = Math.max(0.5, R.rest * k);
        S.alpha = k; S.splat = k;
        if (k <= 0) return false;
      }
      if (S.state === 'hang') { S.alpha = Math.max(0, 1 - (t - S.hangAt) / 3); if (S.alpha <= 0) return false; }
      var pos = function (an) {
        if (an.end === 'hand') return S.state === 'hang' ? null : hp;
        if (S.state === 'flying') return S.p;
        if (S.state === 'snap') return null;
        return S.anchor;
      };
      simulate([R], pos, H * 1.2, 0.97, dt);
      return true;
    }

    function rope(a, b, at, bt, n, kind) {
      var pts = [];
      for (var i = 0; i <= n; i++) {
        var x = at.x + (bt.x - at.x) * i / n, y = at.y + (bt.y - at.y) * i / n;
        pts.push({ x: x, y: y, px: x, py: y });
      }
      return { a: a, b: b, pts: pts, rest: 0, kind: kind };
    }

    // An anchor is a landmark ({ hand, idx }), a palm center ({ hand, center: true }) or a point on
    // another rope of the same web ({ rope, k }).
    function anchorOn(set, hands, cs) {
      return function (an) {
        if (an.rope !== undefined) { var q = set[an.rope].pts[an.k]; return { x: q.x, y: q.y }; }
        if (!hands) return null;
        if (an.center) return cs[an.hand];
        return hands[an.hand][an.idx];
      };
    }

    function build(hands, params) {
      ropes = [];
      var cs = hands.map(center), rings = Math.round(params.rings), fr = [], pos = anchorOn(ropes, hands, cs);
      for (var r = 0; r < rings; r++) fr.push(0.3 + 0.6 * (r + 1) / (rings + 1));
      function add(a, b, n, kind) { ropes.push(rope(a, b, pos(a), pos(b), n, kind)); return ropes.length - 1; }
      hands.forEach(function (p, h) {
        var radial = TIPS.map(function (t) { return add({ hand: h, center: true }, { hand: h, idx: t }, SEG, 'radial'); });
        for (var k = 0; k < 4; k++) add({ hand: h, idx: TIPS[k] }, { hand: h, idx: TIPS[k + 1] }, SEG, 'finger');
        fr.forEach(function (f) {
          var at = Math.round(f * SEG);
          for (var k2 = 0; k2 < 4; k2++) add({ rope: radial[k2], k: at }, { rope: radial[k2 + 1], k: at }, 6, 'ring');
        });
        add({ hand: h, idx: 4 }, { hand: h, idx: 8 }, 6, 'pinch');
      });
      if (hands.length === 2) {
        var pairs = TIPS.map(function (t) { return add({ hand: 0, idx: t }, { hand: 1, idx: t }, SEG + 4, 'pair'); });
        fr.forEach(function (f) {
          var at = Math.round(f * (SEG + 4));
          for (var k3 = 0; k3 < 4; k3++) add({ rope: pairs[k3], k: at }, { rope: pairs[k3 + 1], k: at }, 6, 'ring');
        });
      }
      ropes.forEach(function (R) {
        var a = R.pts[0], b = R.pts[R.pts.length - 1];
        R.rest = Math.hypot(b.x - a.x, b.y - a.y) / (R.pts.length - 1);
      });
    }

    // Silk: one pass per layer over every thread in a group, so a full two-hand web is a handful
    // of canvas calls. Threads are smoothed to polylines (quadratic segments between midpoints,
    // sampled three times each).
    function smooth(pts) {
      var n = pts.length - 1, o = [{ x: pts[0].x, y: pts[0].y }], a = pts[0];
      for (var i = 1; i < n; i++) {
        var c = pts[i], b = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
        for (var k = 1; k <= 3; k++) { var s = k / 3, r = 1 - s; o.push({ x: r * r * a.x + 2 * r * s * c.x + s * s * b.x, y: r * r * a.y + 2 * r * s * c.y + s * s * b.y }); }
        a = b;
      }
      o.push({ x: pts[n].x, y: pts[n].y });
      return o;
    }
    function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
    // lines: [{ poly, seed, w }]; alpha fades the whole group.
    function drawSilk(ctx, lines, alpha, o) {
      if (!lines.length || alpha <= 0.01) return;
      var u = o.u, rgb = o.rgb, H = o.H;
      function path(dx, dy) {
        ctx.beginPath();
        lines.forEach(function (L) { var q = L.poly; ctx.moveTo(q[0].x + dx, q[0].y + dy); for (var i = 1; i < q.length; i++) ctx.lineTo(q[i].x + dx, q[i].y + dy); });
      }
      ctx.save();
      ctx.lineJoin = 'round';
      // Shadow, so a thread reads on a bright picture.
      path(0, 0.9 * u); ctx.strokeStyle = 'rgba(0,0,0,' + (0.22 * alpha).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 1.8 * u); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      if (o.glow > 0) { path(0, 0); ctx.strokeStyle = 'rgba(' + rgb + ',' + (0.07 * o.glow * alpha).toFixed(3) + ')'; ctx.lineWidth = Math.max(2, 5 * u); ctx.stroke(); }
      ctx.globalCompositeOperation = 'source-over';
      path(0, 0); ctx.strokeStyle = 'rgba(' + rgb + ',' + (0.6 * alpha).toFixed(3) + ')'; ctx.lineWidth = Math.max(0.8, 0.75 * u); ctx.stroke();
      // Glints (Kajiya–Kay): spec = sin(T, H)^40 = (1 − (T·H)²)^20, binned into five strengths.
      var bins = [[], [], [], [], []], hx = o.light[0], hy = o.light[1];
      lines.forEach(function (L) {
        var q = L.poly;
        for (var i = 1; i < q.length; i++) {
          var tx = q[i].x - q[i - 1].x, ty = q[i].y - q[i - 1].y, l = Math.hypot(tx, ty);
          if (l < 1e-3) continue;
          var d = (tx * hx + ty * hy) / l, sp = Math.pow(Math.max(0, 1 - d * d), 20);
          if (sp > 0.12) bins[Math.min(4, Math.floor(sp * 5))].push(q[i - 1], q[i]);
        }
      });
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      bins.forEach(function (bin, bi) {
        if (!bin.length) return;
        ctx.beginPath();
        for (var i = 0; i < bin.length; i += 2) { ctx.moveTo(bin[i].x, bin[i].y); ctx.lineTo(bin[i + 1].x, bin[i + 1].y); }
        var a = (bi + 1) / 5 * alpha;
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.85 * a).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, 1.3 * u); ctx.stroke();
      });
      ctx.globalCompositeOperation = 'source-over';
      // Dew: beads at fixed places along each thread (by its seed), about one per 5% of the frame
      // height at full Dew, up to 10 a thread.
      if (o.dew > 0) {
        var beads = [];
        lines.forEach(function (L) {
          var q = L.poly, c = [0];
          for (var i = 1; i < q.length; i++) c.push(c[i - 1] + Math.hypot(q[i].x - q[i - 1].x, q[i].y - q[i - 1].y));
          var len = c[c.length - 1], n = Math.min(10, Math.floor(len / (H * 0.05) * o.dew + hash(L.seed * 9.1)));
          for (var k = 0; k < n; k++) {
            var f = 0.06 + 0.88 * hash(L.seed * 31.7 + k * 7.3), sAt = f * len, j = 1;
            while (j < c.length - 1 && c[j] < sAt) j++;
            var seg = c[j] - c[j - 1] || 1, m = (sAt - c[j - 1]) / seg;
            beads.push({ x: q[j - 1].x + (q[j].x - q[j - 1].x) * m, y: q[j - 1].y + (q[j].y - q[j - 1].y) * m, r: u * (0.7 + 1.6 * hash(L.seed * 3.3 + k)) * (0.6 + 0.6 * o.dew) * (L.w || 1) });
          }
        });
        if (beads.length) {
          ctx.beginPath(); beads.forEach(function (b) { ctx.moveTo(b.x + b.r * 1.1, b.y + b.r * 0.35); ctx.arc(b.x, b.y + b.r * 0.35, b.r * 1.1, 0, 6.2832); });
          ctx.fillStyle = 'rgba(0,0,0,' + (0.3 * alpha).toFixed(3) + ')'; ctx.fill();
          ctx.beginPath(); beads.forEach(function (b) { ctx.moveTo(b.x + b.r, b.y); ctx.arc(b.x, b.y, b.r, 0, 6.2832); });
          ctx.fillStyle = 'rgba(' + rgb + ',' + (0.35 * alpha).toFixed(3) + ')'; ctx.fill();
          ctx.beginPath(); beads.forEach(function (b) { var r = Math.max(0.6, b.r * 0.38), x = b.x - b.r * 0.32, y = b.y - b.r * 0.36; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832); });
          ctx.fillStyle = 'rgba(255,255,255,' + (0.95 * alpha).toFixed(3) + ')'; ctx.fill();
        }
      }
      ctx.restore();
    }
    function silkOf(set, filter) {
      var o = [];
      set.forEach(function (R, i) { if (!filter || filter(R)) o.push({ poly: smooth(R.pts), seed: R.seed || (R.seed = i + 1 + Math.random()) }); });
      return o;
    }

    return {
      animated: true,
      render: function (frame, out, params) {
        var W = frame.width, H = frame.height, u = frame.pxPerCss, t = frame.time / 1000;
        if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
        var ctx = out.getContext('2d');
        frame.draw(ctx, W, H);
        var dt = lastT === null ? 1 / 60 : Math.max(1 / 120, Math.min(1 / 30, t - lastT));
        lastT = t;
        var tracker = Magi.tracking.hands, ix = Magi.interaction.read(frame);
        var hands = ix.hands.map(function (h) { return h.points; }), cs = hands.map(center);

        var key = ix.hands.map(function (h) { return h.id; }).join('|') + ':' + params.rings;
        if (key !== topology) {
          topology = key;
          if (hands.length) { build(hands, params); bornAt = t; } else ropes = [];
        }
        function pluck() {
          ropes.forEach(function (R) {
            for (var k = 1; k < R.pts.length - 1; k++) { R.pts[k].px -= (Math.random() - 0.5) * H * 0.02; R.pts[k].py -= (Math.random() - 0.5) * H * 0.02; }
          });
        }

        // Shoot: hold a fingertip on the thumb, then flick it out (see the header).
        ix.hands.forEach(function (hd) {
          var p = hd.points, palm = hd.size || 1;
          FLICK.forEach(function (F) {
            var k = hd.id + ':' + F[0], st = holds[k] || (holds[k] = { on: false, since: 0, rel: -9 });
            var gap = Math.hypot(p[F[2]].x - p[4].x, p[F[2]].y - p[4].y) / palm, on = gap < 0.28 && !hd.fist;
            if (on && !st.on) st.since = t;
            if (!on && st.on && t - st.since > 0.1) st.rel = t;
            st.on = on;
            if (st.rel < 0) return;
            if (gap > 0.8) {
              st.rel = -9;
              var dx = p[F[2]].x - p[F[1]].x, dy = p[F[2]].y - p[F[1]].y, dl = Math.hypot(dx, dy) || 1, sp = H * 2.6;
              shots.push(newShot(hd.id, F[2], { x: p[F[2]].x, y: p[F[2]].y }, dx / dl * sp, dy / dl * sp, t));
              var live = shots.filter(function (S) { return S.state === 'stuck' || S.state === 'flying'; });
              if (live.length > MAX_SHOTS) { live[0].state = 'hang'; live[0].hangAt = t; }
            } else if (t - st.rel > 0.22) { st.rel = -9; if (F[0] === 'index') pluck(); }
          });
          // Fist: cut this hand's lines.
          if (hd.fist) shots.forEach(function (S) { if (S.hand === hd.id && (S.state === 'stuck' || S.state === 'flying')) { S.state = 'hang'; S.hangAt = t; } });
        });
        Object.keys(holds).forEach(function (k) { if (!ix.hands.some(function (h) { return k.indexOf(h.id + ':') === 0; })) delete holds[k]; });
        // Swipe: the whole web lets go and floats away; a new one forms.
        ix.events.forEach(function (e) {
          if (e.n <= seen) return;
          seen = e.n;
          if (e.type !== 'swipe' || !ropes.length) return;
          var d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[e.dir] || [0, -1];
          var vx = d[0] * H * 0.25, vy = d[1] * H * 0.25 - H * 0.05;
          ropes.forEach(function (R) { R.pts.forEach(function (q) { q.px = q.x - vx * dt; q.py = q.y - vy * dt; }); });
          flying.push({ ropes: ropes, born: t });
          if (flying.length > MAX_FLYING) flying.shift();
          ropes = []; topology = '';
        });

        var pinched = {};
        ix.hands.forEach(function (h, i) { pinched[i] = h.pinched; });
        if (hands.length && ropes.length) {
          simulate(ropes, anchorOn(ropes, hands, cs), (params.sag / 100) * H * 2.2, 0.985, dt, function (R) { return R.kind === 'pinch' && pinched[R.a.hand]; });
        }
        // Released webs: free ends, thrown gently along the swipe, then buoyant (a slow rise against
        // air drag), fading out.
        flying = flying.filter(function (F) {
          if (t - F.born > FLY_LIFE) return false;
          simulate(F.ropes, anchorOn(F.ropes, null), -H * 0.06, 0.98, dt);
          return true;
        });

        // Web lines (see newShot): flying, stuck, snapping back, or hanging, strung to their fingertip.
        var byId = {};
        ix.hands.forEach(function (hd) { byId[hd.id] = hd.points; });
        shots = shots.filter(function (S) { var p = byId[S.hand]; return stepShot(S, p ? { x: p[S.tip].x, y: p[S.tip].y } : null, dt, t, W, H); });

        // The light's half vector H = (cos a, −sin a, 0.62), normalized; a drifts slowly.
        var ink = Magi.fx.inkColor(params.color), rgb = ink.map(function (v) { return Math.round(v * 255); }).join(',');
        var la = 0.95 + 0.35 * Math.sin(t * 0.3), hn = Math.hypot(1, 0.62);
        var o = { u: u, H: H, rgb: rgb, glow: params.glow / 100, dew: params.dew / 100, light: [Math.cos(la) / hn, -Math.sin(la) / hn] };
        var form = Math.min(1, (t - bornAt) / 0.4);
        flying.forEach(function (F) { var a = 1 - (t - F.born) / FLY_LIFE; drawSilk(ctx, silkOf(F.ropes), a * a, o); });
        // Web lines: the rope and, where it stuck, a splat web of seven spokes and two sagging rings.
        shots.forEach(function (S) {
          var lines = [{ poly: smooth(S.rope.pts), seed: S.seed * 100, w: 1.2 }];
          if (S.anchor && S.splat > 0) {
            var A = S.anchor, r = H * 0.05 * S.splat, sp = [];
            for (var k = 0; k < 7; k++) { var an = S.inward + (k - 3) * 0.42; sp.push([Math.cos(an), Math.sin(an)]); lines.push({ poly: [{ x: A.x, y: A.y }, { x: A.x + sp[k][0] * r, y: A.y + sp[k][1] * r }], seed: S.seed * 100 + k + 1 }); }
            [0.45, 0.8].forEach(function (f, fi) {
              for (var k2 = 0; k2 < 6; k2++) {
                var a1 = sp[k2], a2 = sp[k2 + 1], mx = (a1[0] + a2[0]) / 2 * 0.9, my = (a1[1] + a2[1]) / 2 * 0.9 + 0.08;
                var poly = [];
                for (var j = 0; j <= 4; j++) { var s2 = j / 4, r2 = 1 - s2; poly.push({ x: A.x + r * f * (r2 * r2 * a1[0] + 2 * r2 * s2 * mx + s2 * s2 * a2[0]), y: A.y + r * f * (r2 * r2 * a1[1] + 2 * r2 * s2 * my + s2 * s2 * a2[1]) }); }
                lines.push({ poly: poly, seed: S.seed * 100 + 10 + fi * 6 + k2 });
              }
            });
          }
          drawSilk(ctx, lines, S.alpha, o);
          if (S.state === 'flying') { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(S.p.x, S.p.y, Math.max(1.5, 2.2 * u), 0, 6.2832); ctx.fill(); }
        });
        drawSilk(ctx, silkOf(ropes, function (R) { return R.kind !== 'pinch' || pinched[R.a.hand]; }), form, o);
        // A held flick: the fingertip glows, ready to fire.
        ix.hands.forEach(function (hd) {
          FLICK.forEach(function (F) {
            var st = holds[hd.id + ':' + F[0]];
            if (!st || !st.on || t - st.since < 0.1) return;
            var q = hd.points[F[2]], r = Math.max(3, 7 * u);
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            var g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
            g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(' + rgb + ',0.35)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, 6.2832); ctx.fill(); ctx.restore();
          });
        });

        if (tracker.status() !== 'ready') Magi.tracking.drawStatus(ctx, frame, tracker, 'hand');
        else if (!hands.length && !flying.length && !shots.length) Magi.tracking.hint(ctx, frame, 'Raise a hand and spread your fingers. Hold a fingertip on your thumb and flick it out to shoot a web.');
      },
      reset: function () { ropes = []; topology = ''; lastT = null; flying = []; shots = []; holds = {}; }
    };
  }

  Magi.renderers.web = createWeb;
})();
