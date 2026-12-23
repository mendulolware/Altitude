// Surf takes for the trailer, run after film.js inside the game page. One autopilot ride, recorded with the same film.record as the ski takes.
(async () => {
  await __fl.pick('surf');
  // 30 s: the 3 s countdown, then about 27 s of surfing. The autopilot rides; no inputs.
  film.record('surfTest', () => {}, 30, null, __fl.surf);
})();
