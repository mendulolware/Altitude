// Camera moves for the graphics dev log. Each runs on the old and the new build, on the same recorded physics. No lens blur, so the comparison is fair.
var shots = (() => {
  const { V, W, lerp, smooth, head, at, shake, bone, off } = film.api, C = W.centre, H = W.height, chest = (k, t, s = .1) => { const p = smooth(k, t, s); p.y += .95; return p; };
  return [
    { id: 'light', take: 'race', t0: 11.5, dur: 7, cam: (a, k, t) => ({ p: off(k, t, -6.4, .2, 2.5, .5), l: off(k, t, 9, 0, .7, .5), fov: 56 }) },
    { id: 'forest', take: 'race', t0: 60, dur: 8, nobody: 1, cam: (a, k, t, u, q) => { const z = 1180 + q * 11, x = C(z) - 6; return { p: V(x, H(x, z) + 9, z), l: V(C(z + 90) + 14, H(C(z + 90), z + 90) + 6, z + 90), fov: 50, center: V(x, H(x, z), z) }; } },
    { id: 'branch', take: 'race', t0: 60, dur: 4, nobody: 1, cam: (a, k, t, u, q) => { const e = W.trees.filter(r => r.type === 0 && Math.abs(r.z - 1300) < 60 && r.x < C(r.z)).sort((a, b) => Math.abs(a.x - C(a.z)) - Math.abs(b.x - C(b.z)))[0], an = -.5 + u * .35; return { p: V(e.x + Math.cos(an) * 8, e.y + 4.2, e.z + Math.sin(an) * 8), l: V(e.x, e.y + 5.2, e.z), fov: 44, center: V(e.x, e.y, e.z) }; } },
    { id: 'snow', take: 'race', t0: 22.6, speed: .6, dur: 7, cam: (a, k, t) => ({ p: off(k, t, -3.9, .5, 1.25, .35), l: off(k, t, 2.2, 0, .35, .35), fov: 52 }) },
    { id: 'sky', take: 'race', t0: 60, dur: 6, nobody: 1, cam: (a, k, t, u, q) => { const z = 905, x = C(z) - 14, an = .95 - u * .75; return { p: V(x, H(x, z) + 5, z), l: V(x + Math.sin(an) * 100, H(x, z) + 14, z + Math.cos(an) * 100), fov: 58, center: V(x, H(x, z), z) }; } },
    { id: 'bib', take: 'grab', t0: 2.0, speed: .22, dur: 5, cam: (a, k, t, u) => { const c = chest(k, t, .06); return { p: c.clone().add(V(-1.5 + u * .7, -.1, 2.2)), l: c.add(V(0, -.15, 0)), fov: 40 }; } },
    { id: 'title', only: 1, take: 'race', t0: 40.2, dur: 4, cam: (a, k, t, u, q) => ({ p: off(k, t, 8.5 - u * 2, 2.2, .75, .5).add(shake(q * 2, .04)), l: chest(k, t).add(V(.6, .1, 0)), fov: 32 }) },
    { id: 'flip', only: 1, take: 'back', t0: 1.95, speed: .34, dur: 6, cam: (a, k, t, u) => { const c = chest(k, t, .06); return { p: V(c.x - 5.4, c.y - 1.4, c.z + 1.6), l: c, fov: 44 }; } },
    { id: 'end', only: 1, take: 'race', pal: 1, t0: 15.2, dur: 6, cam: (a, k, t, u, q) => ({ p: off(k, t, -7 - u * 2, -1.2, 2.2 + u * 1.6, .5).add(shake(q * 2, .04)), l: off(k, t, 9, 0, .6, .5), fov: 54 }) },
  ];
})();
