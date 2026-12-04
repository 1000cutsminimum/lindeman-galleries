(() => {
  function init() {
  const player = document.querySelector('[data-soundcloud-player]');
  if (!player) return;
  const slot = player.querySelector('.sound-player-frame');
  player.addEventListener('toggle', () => {
    if (!player.open) { slot.replaceChildren(); return; }
    if (slot.firstElementChild) return;
    const url = new URL('https://w.soundcloud.com/player/');
    url.search = new URLSearchParams({
      url: 'https://api.soundcloud.com/users/70287856',
      visual: 'true', auto_play: 'false', show_comments: 'false'
    });
    const frame = document.createElement('iframe');
    frame.title = 'Rattlegore on SoundCloud';
    frame.src = url.href;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    slot.append(frame);
  });
  player.hidden = false;
  }
  document.addEventListener('gallery:page', init);
  init();
})();
