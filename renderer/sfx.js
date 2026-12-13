/* Cozy UI sounds. Each one is preloaded once; SFX.play(name) is instant. */
const SFX = (() => {
  const names = ['tap', 'hover', 'play', 'pause', 'skip', 'on', 'off', 'select', 'add', 'remove', 'open', 'hello'];
  const sounds = {};
  for (const name of names) {
    sounds[name] = new Audio(`./assets/sounds/${name}.wav`);
    sounds[name].preload = 'auto';
    sounds[name].volume = 0.6;
  }

  let enabled = localStorage.getItem('puroro.sfx') !== 'off';

  function play(name) {
    const s = sounds[name];
    if (!enabled || !s) return;
    s.currentTime = 0;
    s.play().catch(() => {});
  }

  function toggle() {
    enabled = !enabled;
    localStorage.setItem('puroro.sfx', enabled ? 'on' : 'off');
    play('on');
    return enabled;
  }

  return { play, toggle, get enabled() { return enabled; } };
})();
