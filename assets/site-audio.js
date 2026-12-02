(() => {
  const toggle = document.querySelector('[data-audio-toggle]');
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!toggle || !AudioContext) return;

  const storageKey = 'lindeman-galleries-audio-v1';
  const sliders = document.querySelectorAll('[data-audio-level]');
  const mutes = document.querySelectorAll('[data-audio-mute]');
  const mixerStatus = document.querySelector('.mixer-status');
  const defaults = { master: .65, background: .32, interface: .42, scroll: .28 };
  const page = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  function readPreferences() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Storage is optional. */ }
    const result = { enabled: saved?.enabled === true, channels: {} };
    for (const [name, fallback] of Object.entries(defaults)) {
      const channel = saved?.channels?.[name];
      result.channels[name] = {
        volume: Number.isFinite(channel?.volume) ? Math.max(0, Math.min(1, channel.volume)) : fallback,
        muted: typeof channel?.muted === 'boolean' ? channel.muted : name === 'master' && !result.enabled,
      };
    }
    return result;
  }
  let preferences = readPreferences();

  let context;
  let loop;
  let starting = false;
  const gains = {};
  const buffers = {};
  const activeCues = {};

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* Keep session controls usable. */ }
  }

  function soundIsActive() {
    return preferences.enabled && !preferences.channels.master.muted && context?.state === 'running' && !!loop;
  }

  function update() {
    for (const [name, settings] of Object.entries(preferences.channels)) {
      const gain = gains[name]?.gain;
      if (!gain) continue;
      const level = !preferences.enabled || settings.muted ? 0 : settings.volume;
      gain.setTargetAtTime(level, context.currentTime, .035);
    }
    const active = soundIsActive();
    toggle.textContent = active ? 'Sound on' : 'Sound muted';
    toggle.title = active ? 'Mute sound' : 'Enable sound';
    toggle.setAttribute('aria-label', active ? 'Sound on. Mute sound' : 'Sound muted. Enable sound');
    for (const input of sliders) {
      const level = Math.round(preferences.channels[input.dataset.audioLevel].volume * 100);
      input.value = level;
      input.style.setProperty('--level', level + '%');
      input.nextElementSibling.value = level + '%';
    }
    for (const input of mutes) {
      input.checked = preferences.channels[input.dataset.audioMute].muted;
      input.nextElementSibling.textContent = input.checked ? 'Muted' : 'Mute';
    }
  }

  function buffer(samples) {
    const result = context.createBuffer(1, samples.length, context.sampleRate);
    result.copyToChannel(samples, 0);
    return result;
  }

  async function start(automatic = false) {
    if (starting) return;
    starting = true;
    try {
      if (!context) {
        context = new AudioContext();
        context.addEventListener('statechange', update);
        for (const name of Object.keys(defaults)) {
          gains[name] = context.createGain();
          gains[name].gain.value = 0;
          gains[name].connect(name === 'master' ? context.destination : gains.master);
        }
      }
      if (context.state !== 'running') {
        if (automatic) return;
        await context.resume();
      }
      if (context.state !== 'running' || loop) return;
      const source = context.createBufferSource();
      source.buffer = buffer(galleryVoices.loop(page, context.sampleRate));
      source.loop = true;
      source.connect(gains.background);
      source.start();
      loop = source;
    } catch {
      // Audio is optional. A later gesture can retry without interrupting navigation.
    } finally {
      starting = false;
      update();
    }
  }

  function cueChannel(kind) { return kind === 'scroll' ? 'scroll' : 'interface'; }

  function cueAllowed(kind) {
    const settings = preferences.channels[cueChannel(kind)];
    const master = preferences.channels.master;
    return preferences.enabled && !master.muted && master.volume > 0 && !settings.muted && settings.volume > 0;
  }

  function playCue(kind) {
    const channel = cueChannel(kind);
    if (!cueAllowed(kind) || context?.state !== 'running') return false;
    const previous = activeCues[channel];
    if (kind === 'hover' && (previous?.kind === 'select' || previous?.kind === 'back')) return false;
    const source = context.createBufferSource();
    buffers[kind] ??= buffer(galleryVoices.cue(kind, context.sampleRate));
    source.buffer = buffers[kind];
    source.connect(gains[channel]);
    activeCues[channel] = { kind, source };
    previous?.source.stop();
    source.addEventListener('ended', () => {
      if (activeCues[channel]?.source === source) delete activeCues[channel];
      source.disconnect();
    }, { once: true });
    source.start();
    return true;
  }

  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    if (mixerStatus) mixerStatus.textContent = '';
    if (soundIsActive()) {
      preferences.channels.master.muted = true;
    } else {
      preferences.enabled = true;
      preferences.channels.master.muted = false;
      void start();
    }
    save();
    update();
  });

  const mixer = document.querySelector('[data-audio-mixer]');
  if (mixer) mixer.hidden = false;
  for (const input of sliders) {
    input.addEventListener('input', () => {
      preferences.channels[input.dataset.audioLevel].volume = input.valueAsNumber / 100;
      mixerStatus.textContent = '';
      save();
      update();
    });
  }
  for (const input of mutes) {
    const name = input.dataset.audioMute;
    input.addEventListener('change', () => {
      preferences.channels[name].muted = input.checked;
      mixerStatus.textContent = '';
      if (name === 'master' && !input.checked) {
        preferences.enabled = true;
        void start();
      }
      save();
      update();
    });
  }

  for (const button of document.querySelectorAll('[data-audio-test]')) {
    button.addEventListener('click', async () => {
      const kind = button.dataset.audioTest;
      const master = preferences.channels.master;
      const settings = preferences.channels[cueChannel(kind)];
      if (master.muted) mixerStatus.textContent = 'Master is muted.';
      else if (settings.muted) mixerStatus.textContent = 'This channel is muted.';
      else if (!master.volume || !settings.volume) mixerStatus.textContent = 'Raise the master and channel levels above 0% to hear the cue.';
      else if (!preferences.enabled) mixerStatus.textContent = 'Enable sound to hear the cue.';
      else {
        if (context?.state !== 'running') await start();
        const played = playCue(kind);
        mixerStatus.textContent = played ? `Played ${kind} cue.`
          : context?.state === 'running' ? 'Try again after the current cue.' : 'Enable sound to hear the cue.';
      }
    });
  }

  const menuLinks = document.querySelectorAll('.menu a, .title-bar a, .sound-mixer-link a');
  let navigating = false;
  for (const link of menuLinks) {
    const kind = link.matches('.title-bar a') ? 'back' : 'select';
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        || link.hasAttribute('download') || (link.target && link.target !== '_self') || link.origin !== location.origin
        || !cueAllowed(kind)) return;
      event.preventDefault();
      if (navigating) return;
      navigating = true;

      // An ordinary page load destroys its AudioContext. Let the brief cue finish.
      let fallback;
      let finished = false;
      const navigate = () => {
        if (finished) return;
        finished = true;
        clearTimeout(fallback);
        location.assign(link.href);
      };
      const playThenNavigate = () => {
        if (finished) return;
        if (playCue(kind)) setTimeout(navigate, Math.ceil(buffers[kind].duration * 1000) + 12);
        else navigate();
      };
      if (context?.state === 'running') playThenNavigate();
      else {
        // A browser that suspended audio after navigation may resume on this click.
        fallback = setTimeout(navigate, 225);
        void start().then(() => {
          if (context?.state !== 'running') return;
          clearTimeout(fallback);
          playThenNavigate();
        });
      }
    });
  }
  for (const input of document.querySelectorAll('.work-strip input[type="radio"]')) {
    input.addEventListener('change', async () => {
      if (!input.checked || !cueAllowed('select')) return;
      if (context?.state !== 'running') await start();
      if (input.checked) playCue('select');
    });
  }

  let lastTarget;
  for (const item of [...menuLinks, ...document.querySelectorAll('.work-strip label')]) {
    const enter = () => {
      if (item === lastTarget) return;
      lastTarget = item;
      playCue('hover');
    };
    const leave = () => {
      if (item === lastTarget && !item.matches(':hover, :focus-within')) lastTarget = null;
    };
    item.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') enter(); });
    item.addEventListener('pointerleave', leave);
    item.addEventListener('focusin', event => { if (event.target.matches(':focus-visible')) enter(); });
    item.addEventListener('focusout', () => queueMicrotask(leave));
  }

  const strip = document.querySelector('.work-strip');
  if (strip) {
    const phone = matchMedia('(max-width: 42rem)');
    const thumbnails = [...strip.querySelectorAll('label')];
    const works = [...document.querySelectorAll('.work-preview figure')];
    let lastCue = -Infinity;
    let pending = false;

    function prominentWork() {
      const bounds = phone.matches ? { top: 0, bottom: innerHeight } : strip.getBoundingClientRect();
      const center = (bounds.top + bounds.bottom) / 2;
      let closest;
      let distance = Infinity;
      for (const work of phone.matches ? works : thumbnails) {
        const box = work.getBoundingClientRect();
        if (box.height === 0 || box.bottom <= bounds.top || box.top >= bounds.bottom) continue;
        const offset = Math.abs(center - (box.top + box.bottom) / 2);
        if (offset < distance) {
          distance = offset;
          closest = work;
        }
      }
      return closest;
    }

    let previous = prominentWork();
    function resetScroll() { previous = prominentWork(); }
    function onScroll(event) {
      if ((event.currentTarget === window) !== phone.matches || pending) return;
      pending = true;
      requestAnimationFrame(now => {
        pending = false;
        const work = prominentWork();
        const changed = previous && work && work !== previous;
        previous = work;
        if (changed && now - lastCue >= 240) {
          lastCue = now;
          playCue('scroll');
        }
      });
    }
    strip.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', resetScroll);
    window.addEventListener('pageshow', resetScroll);
  }

  window.addEventListener('pageshow', event => {
    navigating = false;
    if (!event.persisted) return;
    preferences = readPreferences();
    update();
    if (preferences.enabled && !preferences.channels.master.muted) void start(true);
  });
  update();
  if (preferences.enabled && !preferences.channels.master.muted) void start(true);
})();
