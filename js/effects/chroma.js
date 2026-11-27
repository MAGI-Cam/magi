// Chroma: a glowing cloud of particles whose color keeps shifting, the particle side of Color Shift
// (after the same reference: a dense ball of light that swells as the hands rise and condenses as
// they drop, its color drifting through cyan, violet, magenta, orange and white).
//
// Measured from the reference: the cloud covers about 75% of its panel with the hands raised and
// 5–15% with them lowered (a radius about 4× larger); its hue drifts steadily round the wheel
// (cyan 185° → violet 280° → magenta 320° → orange 20° → back, about 25° a second), and it is two
// colors at once, one side tinted another hue, with a white-hot middle when large. When it
// condenses it breaks into fine streaks (fast particles with long trails).
//
// It runs on Magi.gpuParticles (see that file for the physics and drawing):
//   Particles are born in a solid ball (radius ∝ ∛u, uniform in volume) of radius R about the cloud's
//   center and live 0.6–1.8 s, so the cloud takes its new size within about a second; they are
//   stirred by Kinematic Simulation turbulence and pulled to the middle by a softened
//   inverse-square attractor, stronger as R shrinks. Turbulence and trails both rise as the cloud
//   shrinks, which draws the streaks.
//   R: from how high your hand is: R = R₀(0.4 + 0.6·raise), raise 0 with your hand at the bottom
//   of the picture, 1 near the top (2.5× across, about 6× in area); a fist takes it to 0.6×. Two hands: their mean height, and the cloud
//   sits between them. No hand: it breathes slowly in the middle.
//   Color: Magi.fx.shiftColor, made vivid (stretched so its strongest channel is full and its
//   weakest near zero); the second color (another seed) tints a side of the ball that slowly
//   circles it; the middle goes toward white as the cloud grows.
(function () {
  function toWorld(q, W, H) { var a = W / H; return [(q.x / W * 2 - 1) * a, 1 - q.y / H * 2, 0]; }
  function vivid(c) {
    var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), d = Math.max(1e-3, mx - mn);
    return c.map(function (v) { return 0.08 + 0.92 * (v - mn) / d; });
  }

  Magi.renderers.chroma = function () {
    var sys, lastT = null, S = { c: [0, 0, 0], R: 0.3 };
    return {
      animated: true,
      render: function (frame, out, params) {
        var W = frame.width, H = frame.height, u = frame.pxPerCss, t = frame.time / 1000;
        if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
        var ctx = out.getContext('2d');
        frame.draw(ctx, W, H);
        ctx.fillStyle = 'rgba(0,0,0,' + (params.dim / 100).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
        if (sys === undefined) sys = Magi.gpuParticles();
        if (!sys) { frame.say('This effect needs WebGL2 with float textures, which this browser doesn’t offer.'); return; }
        var dt = lastT === null ? 1 / 60 : Math.max(1 / 240, Math.min(1 / 30, t - lastT)); lastT = t;

        var hands = Magi.interaction.read(frame).hands.slice(0, 2), R0 = 0.25 + params.size / 100 * 0.6;
        var T = { c: [0, 0, 0], R: R0 * (0.55 + 0.2 * Math.sin(t * 0.7)) };
        if (hands.length) {
          var y = 0, cx = 0, cy = 0, fist = 0;
          hands.forEach(function (h) { var w = toWorld(h.center, W, H); y += h.center.y / H; cx += w[0]; cy += w[1]; if (h.fist) fist++; });
          y /= hands.length; cx /= hands.length; cy /= hands.length;
          var raise = Math.max(0, Math.min(1, (0.9 - y) / 0.65));
          T.R = R0 * (0.4 + 0.6 * raise) * (fist ? 0.6 : 1);
          // The cloud floats above the hands, a little, so it isn't hidden behind them.
          T.c = [cx, cy + 0.25, 0];
        }
        var e = 1 - Math.exp(-dt / 0.35), shrink = Math.max(0, S.R - T.R);
        S.c = S.c.map(function (v, i) { return v + (T.c[i] - v) * e; });
        S.R += (T.R - S.R) * e;
        var small = 1 - Math.max(0, Math.min(1, (S.R / R0 - 0.4) / 0.6));   // 1 condensed … 0 full

        var N = Math.round(params.count) * 1000;
        sys.setCount(N);
        sys.step({
          dt: dt, time: t, count: N, emitShape: 3, center: S.c, radius: S.R, jitter: 0,
          amp: (0.08 + params.turbulence / 100 * 0.5) * (1 + 1.5 * small), kscale: 1.5 / Math.max(0.2, S.R), follow: 2.5,
          attract: [S.c.concat([(0.01 + 0.05 * small + 0.3 * shrink) * (params.pull / 50)])], soft: Math.max(0.05, S.R * 0.3),
          lifeMin: 0.6, lifeMax: 1.8
        });

        var rate = 0.2 + params.speed / 100 * 1.2, A = vivid(Magi.fx.shiftColor(1, t * rate)), B = vivid(Magi.fx.shiftColor(2.6, t * rate * 0.8));
        if (params.color) { A = Magi.fx.inkColor(params.color); B = A.map(function (v) { return 0.5 + 0.5 * v; }); }
        // The second color sits on one side of the ball and slowly circles it.
        var side = [S.c[0] + Math.cos(t * 0.4) * S.R * 0.55, S.c[1] + Math.sin(t * 0.4) * S.R * 0.55, 0];
        var sL = Math.min(1, 1280 / Math.max(W, H)), w = Math.max(1, Math.round(W * sL)), h = Math.max(1, Math.round(H * sL));
        var decay = Math.min(0.96, 0.35 + params.trails / 100 * 0.4 + 0.35 * small), nEff = sys.count() / (1 - decay);
        var area = Math.PI * Math.pow(S.R * h / 2, 2);
        sys.draw({
          w: w, h: h, view: [1, 0, 0, 0, 1, 0, 0, 0, 1], pivot: [0, 0, 0], color: A, focal: 3, psize: Math.max(1, Math.round(0.8 * u * sL)),
          bright: 1.2 * area / nEff, decay: decay, exposure: 0.3 + params.exposure / 100 * 2.4, glow: params.glow / 100 * 1.5, depthK: 0.3,
          coreColor: B, coreK: 1, coreR: S.R * 0.8, coreC: side
        });
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(sys.canvas, 0, 0, W, H);
        // The white-hot middle, as the cloud grows.
        var full = 1 - small, px = (S.c[0] / (W / H) + 1) / 2 * W, py = (1 - S.c[1]) / 2 * H, pr = S.R * H / 2 * 0.6;
        if (full > 0.3 && params.core > 0) {
          var g = ctx.createRadialGradient(px, py, 0, px, py, pr);
          g.addColorStop(0, 'rgba(255,255,255,' + (0.35 * (full - 0.3) * params.core / 50).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
        }
        ctx.restore();
        var tracker = Magi.tracking.hands;
        if (tracker.status() !== 'ready') Magi.tracking.drawStatus(ctx, frame, tracker, 'hand');
        else if (!hands.length) frame.say('Raise your hands to swell the cloud, lower them to condense it; a fist pulls it in.');
      },
      reset: function () { lastT = null; if (sys) sys.reset(); }
    };
  };
})();
