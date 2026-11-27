// Flying Swords: thousands of glowing swords that fly in formation around your hand (after a
// "ten thousand flying swords" hand-tracking study).
//
// Measured from the reference (optical flow, Farnebäck, on a 60 fps screen recording): the burst
// and the sphere both turn about the view axis at about 250 px/s at a rim of about 200 px (about
// 1.3 rad/s, one turn every 5 s); switching formation takes about 1.5 s, the swords flying across
// as a flock rather than morphing in place; the stream moves at 400–800 px/s; the colors are a
// green (about 80, 255, 120) and a gold (about 255, 210, 80), added as light.
//
// Formations (each sword i has fixed random numbers and a target place and direction in each):
//   Burst (open hand): a ball of swords pointing outward, the radial direction û_i, at radius
//     R·(0.35 + 0.65·ρ_i), turning about the view axis. Swords near the middle point at you and
//     read as dots, which leaves the dark eye the reference shows.
//   Sphere (fist): swords lying on the shell |p| = R, each orbiting its own great circle about an
//     axis a_i near a common tilted axis (a_i = norm(A + 0.55·r_i)), pointing along its motion,
//     a_i × p: a ball of yarn.
//   Stream (index pointing, or index and middle together): sword i follows the fingertip's path
//     as it was k_i seconds ago (k_i up to 1.2 s), spread a little sideways, so the swords trail
//     your finger as a ribbon; each points along its flight.
//   Rain (index and pinky up, the horns): one sword in four, larger, hanging blade down in a box in
//     front of you, moving toward the camera at a steady speed and reborn far away, under a ring of light.
// Flight: every sword is a damped spring toward its target, x'' = ω²(T − x) + 2ζω(T' − x') (ζ = 0.75,
// T' the target's own velocity, so a turning formation is followed without lag),
// with its own ω (2.2–5 rad/s), its speed capped, so they arrive one after another. A sword points
// along its velocity while flying fast and settles to the formation's direction as it slows.
// View: perspective, k = f/(f + z), f = 1.6·min(W, H); near swords are larger and brighter.
// Drawing: each sword is a quad in WebGL2 (instanced): a tapered blade, a cross guard a quarter of
// the way from the hilt, and a soft glow across its width, added as light; then a soft halo (the
// image at a sixth of its size, scaled up).
(function () {
  var VS = [
    '#version 300 es',
    'precision highp float;',
    'layout(location = 0) in vec2 corner;',      // x: 0 hilt … 1 tip; y: −1 … 1 across
    'layout(location = 1) in vec4 seg;',         // hilt xy, tip xy (pixels)
    'layout(location = 2) in vec4 look;',        // width (px), r, g, b (premultiplied by brightness)
    'uniform vec2 res;',
    'out vec2 vUV; out vec3 vC; out float vLen;',
    'void main() {',
    '  vec2 a = seg.xy, b = seg.zw, d = b - a; float L = max(length(d), 1e-3); vec2 t = d / L, n = vec2(-t.y, t.x);',
    '  float w = look.x * 3.0;',                 // room for the glow either side of the blade
    '  vec2 p = a + t * (corner.x * (L + w) - w * 0.5) + n * corner.y * w;',
    '  gl_Position = vec4(p / res * 2.0 - 1.0, 0.0, 1.0); gl_Position.y = -gl_Position.y;',
    '  vUV = vec2((corner.x * (L + w) - w * 0.5) / L, corner.y * 3.0); vC = look.yzw; vLen = L / look.x;',
    '}'
  ].join('\n');
  var FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec2 vUV; in vec3 vC; in float vLen; out vec4 o;',
    'void main() {',
    '  float u = vUV.x, v = abs(vUV.y);',        // u: 0 hilt … 1 tip; v: 0 axis … 3 glow edge, in blade widths
    // The blade: full width near the guard, tapering to a point at the tip.
    '  float hw = mix(0.55, 0.0, smoothstep(0.25, 1.0, u)) * step(0.0, u) * step(u, 1.0);',
    '  float blade = smoothstep(hw + 0.35, hw - 0.15, v) * step(0.25, u);',
    // The grip (hilt to guard) is narrower; the guard is a bar across at u = 0.25.
    '  float grip = smoothstep(0.55, 0.2, v) * step(0.0, u) * step(u, 0.25);',
    '  float gw = 3.0 / max(vLen, 4.0);',        // the guard's thickness along the sword
    '  float guard = smoothstep(gw, 0.0, abs(u - 0.25)) * smoothstep(2.0, 1.4, v);',
    '  float core = max(blade, max(grip * 0.8, guard));',
    // Glow: a soft falloff across the width, fading toward the ends.
    '  float along = smoothstep(-0.15, 0.1, u) * smoothstep(1.15, 0.8, u);',
    '  float glow = exp(-v * v * 0.9) * along * 0.18;',
    '  vec3 c = vC * (core + glow) + vec3(core * 0.08) * length(vC);',
    '  o = vec4(c, 1.0);',
    '}'
  ].join('\n');

  function createGL() {
    var c = document.createElement('canvas'), gl = c.getContext('webgl2', { premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('Magi swords:', gl.getShaderInfoLog(s)); return s; }
    var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    var quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    var inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(2, 1);
    var uRes = gl.getUniformLocation(pr, 'res');
    return {
      canvas: c,
      draw: function (w, h, data, n) {
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
        gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(pr); gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 8), gl.STREAM_DRAW);
        gl.uniform2f(uRes, w, h);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      }
    };
  }

  var GREEN = [0.32, 1.0, 0.48], GOLD = [1.0, 0.82, 0.32];
  function rnd() { return Math.random(); }
  function unit() { var z = rnd() * 2 - 1, a = rnd() * 6.2832, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function up(h, f) { return h.fingers[f].extended; }

  // Which formation a hand asks for. Horns: index and pinky up, middle and ring down. Pointing:
  // index up (middle may be up beside it, the "sword fingers"), ring and pinky down. Fist: all
  // four curled. Open: three or more fingers up.
  function formationOf(h) {
    if (h.fist) return 'sphere';
    var i = up(h, 'index'), m = up(h, 'middle'), r = up(h, 'ring'), p = up(h, 'pinky');
    if (i && p && !m && !r) return 'rain';
    if (i && !r && !p) return 'stream';
    if ((i + m + r + p) >= 3) return 'burst';
    return null;
  }

  Magi.renderers.swords = function () {
    var g, lastT = null, S = [], N = 0, data = null, form = 'burst', pending = null, pendT = 0;
    var C = null, trail = [], spin = 0, axis = norm([0.35, 1, 0.25]);
    var halo = document.createElement('canvas'), hctx = halo.getContext('2d');

    function make() {
      var u = unit(), a = norm([axis[0] + 0.55 * (rnd() * 2 - 1), axis[1] + 0.55 * (rnd() * 2 - 1), axis[2] + 0.55 * (rnd() * 2 - 1)]);
      return {
        u: u, rho: Math.pow(rnd(), 0.6), a: a, k: rnd(), side: [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1],
        w: 2.2 + rnd() * 2.8, len: 0.75 + rnd() * 0.5, gold: rnd() < 0.3, br: 0.6 + rnd() * 0.4,
        rx: rnd() * 2 - 1, ry: rnd(), rz: rnd(),
        p: [u[0] * 50, u[1] * 50, u[2] * 50], v: [0, 0, 0], d: u.slice()
      };
    }

    return {
      animated: true,
      render: function (frame, out, params) {
        var W = frame.width, H = frame.height, M = Math.min(W, H), t = frame.time / 1000;
        if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
        var ctx = out.getContext('2d');
        frame.draw(ctx, W, H);
        ctx.fillStyle = 'rgba(0,0,0,' + (params.dim / 100).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
        if (g === undefined) g = createGL();
        if (!g) { frame.say('This effect needs WebGL2, which this browser doesn’t offer.'); return; }
        var dt = lastT === null ? 1 / 60 : Math.max(1 / 240, Math.min(1 / 20, t - lastT)); lastT = t;

        // Swords: Count is in hundreds.
        var want = Math.round(params.count) * 100;
        while (S.length < want) S.push(make());
        if (S.length > want) S.length = want;
        N = S.length;
        if (!data || data.length < N * 8) data = new Float32Array(N * 8);

        // Hand: where the formation sits, and which one (held 0.15 s so a passing pose doesn't flip it).
        var hands = Magi.interaction.read(frame).hands, hd = hands[0];
        if (C === null) C = [W / 2, H * 0.45];
        var tip = null;
        if (hd) {
          var f = formationOf(hd);
          if (f && f !== form) { if (pending !== f) { pending = f; pendT = 0; } pendT += dt; if (pendT > 0.15) { form = f; pending = null; } }
          else pending = null;
          // The formation floats above the palm, by about the hand's size.
          var tx = hd.center.x, ty = hd.center.y - (hd.size || M * 0.15) * 1.3;
          var e = 1 - Math.exp(-dt / 0.2); C[0] += (tx - C[0]) * e; C[1] += (ty - C[1]) * e;
          var ip = hd.fingers.index.tip, mp = hd.fingers.middle.tip;
          tip = up(hd, 'middle') ? [(ip.x + mp.x) / 2, (ip.y + mp.y) / 2] : [ip.x, ip.y];
        }
        if (tip) trail.unshift({ t: t, x: tip[0], y: tip[1] });
        while (trail.length > 2 && t - trail[trail.length - 1].t > 1.6) trail.pop();
        function trailAt(age) {
          if (!trail.length) return [C[0], C[1]];
          for (var j = 0; j < trail.length - 1; j++) if (t - trail[j + 1].t >= age) { var a = trail[j], b = trail[j + 1], s = Math.max(0, Math.min(1, (t - a.t - age) / Math.max(1e-3, a.t - b.t))); return [a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s]; }
          var l = trail[trail.length - 1]; return [l.x, l.y];
        }

        // Colors: green and gold, or Color's hue and a paler one.
        var green = GREEN, gold = GOLD;
        if (params.color) { green = Magi.fx.inkColor(params.color); gold = green.map(function (v) { return 0.55 + 0.45 * v; }); }
        var R = M * (0.12 + params.size / 100 * 0.26), f0 = 1.6 * M, sp = 0.4 + params.speed / 100 * 1.6;
        spin += dt * 1.3 * sp;
        var cs = Math.cos(spin), sn = Math.sin(spin), L0 = M * (0.012 + params.length / 100 * 0.05);
        var wmax = M * (0.0018 + params.length / 100 * 0.0016);
        var rainSpeed = M * 0.9 * sp, box = [W * 0.75, H * 0.6, f0 * 1.6];
        var vmax = M * 3.5 * sp, zeta = 0.75;

        for (var i = 0; i < N; i++) {
          var q = S[i], T, D;
          if (form === 'burst') {
            // Radial, turning about the view axis.
            var rr = R * (0.35 + 0.65 * q.rho), ux = q.u[0] * cs - q.u[1] * sn, uy = q.u[0] * sn + q.u[1] * cs;
            T = [C[0] + ux * rr, C[1] + uy * rr, q.u[2] * rr]; D = [ux, uy, q.u[2]];
          } else if (form === 'sphere') {
            // On the shell, each orbiting its own great circle: rotate û about a_i by an angle that grows.
            var ang = spin * (0.8 + 0.4 * q.ry) + q.rz * 6.28, a = q.a, u = q.u, ca = Math.cos(ang), sa = Math.sin(ang);
            var ad = a[0] * u[0] + a[1] * u[1] + a[2] * u[2], ax = cross(a, u);
            var pu = [u[0] * ca + ax[0] * sa + a[0] * ad * (1 - ca), u[1] * ca + ax[1] * sa + a[1] * ad * (1 - ca), u[2] * ca + ax[2] * sa + a[2] * ad * (1 - ca)];
            var rs = R * 0.85;
            T = [C[0] + pu[0] * rs, C[1] + pu[1] * rs, pu[2] * rs]; D = norm(cross(a, pu));
          } else if (form === 'stream') {
            var k = q.k * 1.2, pt = trailAt(k), wid = M * (0.03 + 0.05 * k);
            T = [pt[0] + q.side[0] * wid, pt[1] + q.side[1] * wid, q.side[2] * wid * 2]; D = null;
          } else {
            // Rain: a box in front of you, blade down, moving toward the camera and reborn far away.
            var zz = ((q.rz * box[2] - t * rainSpeed * (0.7 + 0.6 * q.ry)) % box[2] + box[2]) % box[2] - f0 * 0.55;
            T = [C[0] + q.rx * box[0], C[1] + (q.ry - 0.25) * box[1], zz]; D = [0, 1, 0];
            // Reborn: jump instead of flying back across the scene.
            if (q.p[2] - zz < -box[2] * 0.5) { q.p = T.slice(); q.v = [0, rainSpeed * 0.2, -rainSpeed]; }
          }
          var w = q.w * (form === 'rain' ? 1.6 : 1), dx = T[0] - q.p[0], dy = T[1] - q.p[1], dz = T[2] - q.p[2];
          // The target's own velocity (feed-forward), so a turning or advancing formation is followed
          // without lag; not across a change of formation or a rebirth (a jump, not a motion).
          var tv = [0, 0, 0];
          if (q.T && q.form === form) { tv = [(T[0] - q.T[0]) / dt, (T[1] - q.T[1]) / dt, (T[2] - q.T[2]) / dt]; if (Math.hypot(tv[0], tv[1], tv[2]) > vmax) tv = [0, 0, 0]; }
          q.T = T; q.form = form;
          q.v[0] += (w * w * dx + 2 * zeta * w * (tv[0] - q.v[0])) * dt;
          q.v[1] += (w * w * dy + 2 * zeta * w * (tv[1] - q.v[1])) * dt;
          q.v[2] += (w * w * dz + 2 * zeta * w * (tv[2] - q.v[2])) * dt;
          var vs = Math.hypot(q.v[0], q.v[1], q.v[2]);
          if (vs > vmax) { q.v[0] *= vmax / vs; q.v[1] *= vmax / vs; q.v[2] *= vmax / vs; vs = vmax; }
          q.p[0] += q.v[0] * dt; q.p[1] += q.v[1] * dt; q.p[2] += q.v[2] * dt;
          // Direction: along the flight when fast, the formation's when settled.
          // Flying is being far from its place (a formation's own turning or advance doesn't count, so
          // a turning burst stays radial); in the stream, it is the speed.
          var fly = form === 'stream' ? Math.min(1, vs / (M * 0.6)) : Math.min(1, Math.hypot(dx, dy, dz) / (M * 0.25));
          var vd = vs > 1e-3 ? [q.v[0] / vs, q.v[1] / vs, q.v[2] / vs] : q.d;
          if (!D) D = vd;
          var tgt = norm([D[0] * (1 - fly) + vd[0] * fly, D[1] * (1 - fly) + vd[1] * fly, D[2] * (1 - fly) + vd[2] * fly]);
          var e2 = 1 - Math.exp(-dt / 0.08);
          q.d = norm([q.d[0] + (tgt[0] - q.d[0]) * e2, q.d[1] + (tgt[1] - q.d[1]) * e2, q.d[2] + (tgt[2] - q.d[2]) * e2]);

          // Project: k = f/(f + z) about the formation's center.
          var z = q.p[2], kp = f0 / Math.max(f0 * 0.08, f0 + z), cx = W / 2, cy = H / 2;
          var Ls = L0 * q.len * (form === 'rain' ? 3.5 : 1), hx = q.p[0] - q.d[0] * Ls * 0.5, hy = q.p[1] - q.d[1] * Ls * 0.5, hz = z - q.d[2] * Ls * 0.5;
          var bx = q.p[0] + q.d[0] * Ls * 0.5, by = q.p[1] + q.d[1] * Ls * 0.5, bz = z + q.d[2] * Ls * 0.5;
          var k1 = f0 / Math.max(f0 * 0.08, f0 + hz), k2 = f0 / Math.max(f0 * 0.08, f0 + bz);
          var o = i * 8, fade = form === 'rain' ? Math.min(1, (box[2] - (zz + f0 * 0.55)) / (box[2] * 0.25)) : 1;
          data[o] = cx + (hx - cx) * k1; data[o + 1] = cy + (hy - cy) * k1;
          data[o + 2] = cx + (bx - cx) * k2; data[o + 3] = cy + (by - cy) * k2;
          data[o + 4] = Math.max(0.6, wmax * kp * (form === 'rain' ? 2.6 : 1));
          // Rain shows one sword in four, larger and brighter, so each reads as a sword.
          if (form === 'rain') fade *= i % 4 ? 0 : 3.2;
          var col = q.gold ? gold : green, bright = q.br * Math.min(1.6, kp) * fade * params.exposure / 50 * 0.16 * Math.min(1.5, 3000 / N);
          data[o + 5] = col[0] * bright; data[o + 6] = col[1] * bright; data[o + 7] = col[2] * bright;
        }

        var sL = Math.min(1, 1280 / Math.max(W, H)), cw = Math.max(1, Math.round(W * sL)), ch = Math.max(1, Math.round(H * sL));
        if (sL !== 1) for (var j = 0; j < N; j++) { var b0 = j * 8; data[b0] *= sL; data[b0 + 1] *= sL; data[b0 + 2] *= sL; data[b0 + 3] *= sL; data[b0 + 4] = Math.max(0.6, data[b0 + 4] * sL); }
        g.draw(cw, ch, data, N);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(g.canvas, 0, 0, W, H);
        if (params.glow > 0) {
          var hw = Math.max(1, Math.round(W / 6)), hh = Math.max(1, Math.round(H / 6));
          if (halo.width !== hw || halo.height !== hh) { halo.width = hw; halo.height = hh; }
          hctx.clearRect(0, 0, hw, hh); hctx.drawImage(g.canvas, 0, 0, hw, hh);
          ctx.globalAlpha = params.glow / 100 * 0.9;
          ctx.drawImage(halo, 0, 0, W, H);
          ctx.drawImage(halo, -W * 0.03, -H * 0.03, W * 1.06, H * 1.06);
          ctx.globalAlpha = 1;
        }
        // Rain: a ring of light overhead, two thin ellipses seen from below.
        if (form === 'rain') {
          ctx.lineWidth = Math.max(1, M * 0.004);
          [1, 0.86].forEach(function (s, n2) {
            ctx.strokeStyle = 'rgba(255,240,200,' + (0.75 - n2 * 0.2) + ')';
            ctx.shadowColor = 'rgba(255,220,140,0.9)'; ctx.shadowBlur = M * 0.02;
            ctx.beginPath(); ctx.ellipse(C[0], C[1] - box[1] * 0.45, box[0] * 0.55 * s, box[1] * 0.12 * s, 0, 0, Math.PI * 2); ctx.stroke();
          });
          ctx.shadowBlur = 0;
        }
        ctx.restore();

        var tracker = Magi.tracking.hands;
        if (tracker.status() !== 'ready') Magi.tracking.drawStatus(ctx, frame, tracker, 'hand');
        else if (!hands.length) frame.say('Raise your hand. Open: a burst of swords. Fist: a sphere. Point: they follow your finger. Index and pinky up: sword rain.');
      },
      reset: function () { lastT = null; S = []; C = null; trail = []; form = 'burst'; }
    };
  };
})();
