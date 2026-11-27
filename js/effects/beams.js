// Beams: the bright points in the picture throw long sheets of light, straight beams and wide
// arcs, hairline-sharp with a soft veil and prism fringes, crossing in stars; the picture flashes to
// its negative on the beat (after a reference of light studies cut to music).
//
// Measured from the reference: nearly colorless (mean saturation 28 of 255) apart from red, green
// and blue fringes on the beams; very thin cores; the negative flashes for about 0.1 s every
// 0.45 s, 133 beats a minute, then later crossfades through gray between positive and negative.
//
// Lights: the frame shrunk to 96 px wide, its luminance Y = 0.2126R + 0.7152G + 0.0722B (Rec. 709),
// local maxima above max(0.5, 0.8·brightest) kept, strongest first, none closer than 10% of the
// width to a stronger one; matched to last frame's lights by nearest distance, eased (0.15 s) and
// faded in and out, so beams don't jitter or pop.
// Each light throws Rays lines through itself (each line two opposite beams, like a star filter's
// spikes, at angles θ + kπ/Rays, θ drifting slowly) and one arc: a circle of radius 0.6–1.3× the
// frame height through the light. Each is drawn per pixel from its distance d (in pixels):
//   I(d) = exp(−(d/w)²) + 0.25·exp(−d/4w) + Veil·exp(−d/(0.06·H)),  w = Sharpness width,
// fading along its length as 1/(1 + s/L). Dispersion: the red and blue lines sit δ = Prism·s/H·6 px
// to either side of the green one (s the distance along from the light), so fringes widen away
// from the source, as light split by a prism does. Lines add as light and cross into stars.
// Picture: the camera, desaturated (Saturation) and dimmed (Dim); light is added with soft clipping,
// 1 − (1 − base)·e^(−E·I). Invert: 1 Beat, the negative 1 − c for 0.1 s on every beat (BPM);
// 2 Fade, it crossfades positive → gray → negative over two bars.
(function () {
  var MAXL = 8, MAXR = 4;
  var FRAG = [
    'precision highp float;',
    'varying vec2 uv;',
    'uniform sampler2D cam;',
    'uniform vec2 res;',
    'uniform float nL, nR, w, veil, prism, lenL, expo, sat, dim, inv, arcs;',
    'uniform vec3 tint;',
    'uniform vec3 L[' + MAXL + '];',   // x, y (px), strength
    'uniform vec3 G[' + MAXL + '];',   // angle θ, arc radius, arc direction
    'float prof(float d) { return exp(-(d / w) * (d / w)) + 0.25 * exp(-d / (4.0 * w)) + veil * exp(-d / (0.06 * res.y)); }',
    'void main() {',
    '  vec2 p = uv * res;',
    '  vec3 I = vec3(0.0);',
    '  for (int i = 0; i < ' + MAXL + '; i++) {',
    '    if (float(i) >= nL) break;',
    '    vec2 c = L[i].xy; float b = L[i].z; vec2 r = p - c;',
    '    for (int k = 0; k < ' + MAXR + '; k++) {',
    '      if (float(k) >= nR) break;',
    '      float a = G[i].x + float(k) * 3.14159265 / nR;',
    '      vec2 dir = vec2(cos(a), sin(a)), nrm = vec2(-dir.y, dir.x);',
    '      float s = abs(dot(r, dir)), dn = dot(r, nrm), del = prism * s / res.y * 6.0, f = b / (1.0 + s / lenL);',
    '      I += f * vec3(prof(abs(dn - del)), prof(abs(dn)), prof(abs(dn + del)));',
    '    }',
    // The arc: a circle of radius R through the light, its center at c + R·(cos φ, sin φ).
    '    if (arcs > 0.0) {',
    '      float R = G[i].y; vec2 o = c + R * vec2(cos(G[i].z), sin(G[i].z)); float rr = length(p - o) - R;',
    '      float s = R * acos(clamp(dot(normalize(p - o), normalize(c - o)), -1.0, 1.0)), del = prism * s / res.y * 6.0, f = arcs * b / (1.0 + s / lenL);',
    '      I += f * vec3(prof(abs(rr - del)), prof(abs(rr)), prof(abs(rr + del)));',
    '    }',
    // A small bright point at the light itself.
    '    I += b * 0.6 * exp(-length(r) / (3.0 * w));',
    '  }',
    '  vec3 cc = texture2D(cam, uv).rgb;',
    '  float y = dot(cc, vec3(0.2126, 0.7152, 0.0722));',
    '  vec3 base = mix(vec3(y), cc, sat) * (1.0 - dim);',
    '  vec3 col = 1.0 - (1.0 - base) * exp(-expo * I * tint);',
    '  col = mix(col, 1.0 - col, inv);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function luma(d, i) { return (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; }

  Magi.renderers.beams = function () {
    var pass, small = document.createElement('canvas'), sctx = small.getContext('2d', { willReadFrequently: true });
    var lights = [], lastT = null, nextId = 1;
    return {
      animated: true,
      render: function (frame, out, params) {
        var W = frame.width, H = frame.height, t = frame.time / 1000, u = frame.pxPerCss;
        if (out.width !== W || out.height !== H) { out.width = W; out.height = H; }
        var ctx = out.getContext('2d');
        frame.draw(ctx, W, H);
        if (pass === undefined) pass = Magi.fx.shaderPass(FRAG, ['cam']);
        if (!pass) { frame.say('This effect needs WebGL, which this browser doesn’t offer.'); return; }
        var dt = lastT === null ? 1 / 30 : Math.max(0, Math.min(0.1, t - lastT)); lastT = t;

        // Find the bright points.
        var sw = 96, sh = Math.max(1, Math.round(96 * H / W));
        if (small.width !== sw || small.height !== sh) { small.width = sw; small.height = sh; }
        sctx.drawImage(out, 0, 0, sw, sh);
        var d = sctx.getImageData(0, 0, sw, sh).data, top = 0, cand = [];
        for (var i = 0; i < d.length; i += 4) top = Math.max(top, luma(d, i));
        var thr = Math.max(0.5, top * 0.8);
        for (var y = 1; y < sh - 1; y++) for (var x = 1; x < sw - 1; x++) {
          var k = (y * sw + x) * 4, v = luma(d, k);
          if (v < thr) continue;
          var peak = true;
          for (var dy = -1; dy <= 1 && peak; dy++) for (var dx = -1; dx <= 1; dx++) if ((dx || dy) && luma(d, k + (dy * sw + dx) * 4) > v) { peak = false; break; }
          if (peak) cand.push({ x: (x + 0.5) / sw * W, y: (y + 0.5) / sh * H, v: v });
        }
        cand.sort(function (a, b) { return b.v - a.v; });
        var want = Math.round(params.lights), picked = [];
        cand.forEach(function (c) { if (picked.length < want && picked.every(function (p) { return Math.hypot(p.x - c.x, p.y - c.y) > W * 0.1; })) picked.push(c); });

        // Match to the lights we have (nearest first), ease, fade in and out.
        var e = 1 - Math.exp(-dt / 0.15), used = {};
        lights.forEach(function (L) { L.seen = false; });
        picked.forEach(function (c) {
          var best = null, bd = W * 0.15;
          lights.forEach(function (L) { var dd = Math.hypot(L.x - c.x, L.y - c.y); if (!used[L.id] && dd < bd) { bd = dd; best = L; } });
          if (!best) { best = { id: nextId++, x: c.x, y: c.y, a: 0, th: Math.random() * Math.PI, R: 0.6 + Math.random() * 0.7, ph: Math.random() * 6.28, spin: (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.05) }; lights.push(best); }
          used[best.id] = true; best.seen = true; best.v = c.v;
          best.x += (c.x - best.x) * e; best.y += (c.y - best.y) * e;
        });
        var spd = params.drift / 50;
        lights = lights.filter(function (L) {
          L.a += ((L.seen ? 1 : 0) - L.a) * (1 - Math.exp(-dt / (L.seen ? 0.2 : 0.4)));
          L.th += L.spin * spd * dt * 6; L.ph += L.spin * spd * dt * 3;
          return L.a > 0.01;
        });

        var vals = {
          res: [W, H], nL: Math.min(MAXL, lights.length), nR: Math.round(params.rays), w: Math.max(0.5, (0.4 + (100 - params.sharpness) / 100 * 2.4) * u),
          veil: params.veil / 100 * 0.35, prism: params.prism / 100 * 2, lenL: Math.hypot(W, H) * (0.08 + params.length / 100 * 0.6),
          expo: 0.3 + params.exposure / 100 * 2.2, sat: params.saturation / 100, dim: params.dim / 100, arcs: params.arcs / 100,
          tint: params.color ? Magi.fx.inkColor(params.color).map(function (v) { return 0.35 + 0.65 * v; }) : [1, 1, 1]
        };
        // Invert: 1 Beat (0.1 s negative on each beat), 2 Fade (positive → gray → negative over two bars).
        var period = 60 / Math.max(30, params.bpm), inv = 0;
        if (params.invert === 1) { var ph = (t % period) / period; inv = ph < 0.1 / period ? 1 : 0; }
        else if (params.invert === 2) inv = 0.5 - 0.5 * Math.cos(2 * Math.PI * t / (period * 8));
        vals.inv = inv;
        for (var j = 0; j < MAXL; j++) {
          var L = lights[j];
          vals['L[' + j + ']'] = L ? [L.x, L.y, L.a * (0.5 + 0.5 * L.v)] : [0, 0, 0];
          vals['G[' + j + ']'] = L ? [L.th, L.R * H, L.ph] : [0, 1, 0];
        }
        pass.texture('cam', out);
        pass.run(W, H, vals);
        ctx.drawImage(pass.canvas, 0, 0, W, H);
      },
      reset: function () { lights = []; lastT = null; }
    };
  };
})();
