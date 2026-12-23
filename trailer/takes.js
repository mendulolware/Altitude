// What the skiers do. Everything here is the game's own physics.
(() => {
  const { sim, W } = __fl, R = film.record, K = z => W.kickers.find(k => k.z === z);
  const go = f => () => { __fl.play(2.5); f && f(); }, jump = (z, run, v) => go(() => { const k = K(z); sim.place(k.x, k.z - run, 0, v); });
  const ride = (z, air) => s => !s.air && s.z < K(z).z + 3 ? { jump: s.z > K(z).z - 16 } : s.air ? air(s) : {};
  R('idle', () => {}, 2.35);
  partner.join([{ at: 0, speed: 104, line: .8 }, { at: 1240, spin: 1 }]); R('race', go(), 105); partner.leave();
  R('goggles', go(() => { sim.place(W.centre(960), 960, 0, 22); __fl.view(1); }), 9); __fl.view(0);
  R('back', jump(905, 44, 23), 6, ride(905, s => ({ jump: Math.abs(s.flip) < 4.9, flip: 1, grab: s.flip > 5.2 && s.vy > -8 })));
  R('front', jump(1540, 40, 25), 6, ride(1540, s => ({ jump: Math.abs(s.flip) < 5.2, flip: -1 })));
  R('double', jump(1120, 40, 27), 6, ride(1120, s => ({ jump: Math.abs(s.flip) < 11.2, flip: 1 })));
  R('spin', jump(1330, 40, 25), 6, ride(1330, s => ({ jump: Math.abs(s.spin) < 6.15, steer: 1, grab: s.airT > .3 && s.vy > -7 })));
  R('grab', jump(700, 40, 25), 6, ride(700, s => ({ grab: s.airT > .15 && s.vy > -8 })));
  R('crash', jump(2140, 40, 24), 8, ride(2140, s => ({ jump: s.flip < 8.6, flip: 1 })));
  R('stop', go(() => sim.place(W.centre(2300), 2300, 0, 21)), 5, (s, t) => t < 1.1 ? {} : { brake: true });
  const sum = {}; for (const [n, k] of Object.entries(film.takes)) sum[n] = { n: k.n, puffs: k.log.length, ev: k.ev.filter(e => e[1] !== 'gate').map(e => [+e[0].toFixed(2), e[1]]).slice(0, 14), air: (() => { const a = []; k.st.forEach((s, i) => { if (s.air !== (k.st[i - 1]?.air || 0)) a.push(+(i / 60).toFixed(2)); }); return a.slice(0, 40); })(), end: k.st.at(-1).state };
  const r = film.takes.race; sum.turns = []; for (let i = 60; i < r.n - 60; i++) { const a = Math.abs(r.st[i].lat); if (a > 13 && a >= Math.abs(r.st[i - 1].lat) && a > Math.abs(r.st[i + 1].lat) && (!sum.turns.length || i / 60 - sum.turns.at(-1)[0] > 1.2)) sum.turns.push([+(i / 60).toFixed(1), +r.st[i].lat.toFixed(0), Math.round(r.st[i].v * 3.6), Math.round(r.st[i].z), +Math.hypot(r.st[i].x - r.st[i].px, r.st[i].z - r.st[i].pz).toFixed(0)]); } return sum;
})()
