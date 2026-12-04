(() => {
  let toggle, sliders, mutes, mixerStatus, pageAbort;
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContext || !document.querySelector('[data-audio-toggle]')) return;

  const storageKey = 'lindeman-galleries-audio-v1';
  const visitKey = 'lindeman-galleries-audio-visit';
  const defaults = { master: .65, background: .32, interface: .42, scroll: .28 };
  const pageName = () => location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  const continuation = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type)
    || (document.referrer && new URL(document.referrer).origin === location.origin);
  function readPreferences() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Storage is optional. */ }
    let visit;
    if (continuation) {
      try { visit = JSON.parse(sessionStorage.getItem(visitKey)); } catch { /* Storage is optional. */ }
    }
    const result = { enabled: visit?.enabled === true, channels: {} };
    for (const [name, fallback] of Object.entries(defaults)) {
      const channel = saved?.channels?.[name];
      result.channels[name] = {
        volume: Number.isFinite(channel?.volume) ? Math.max(0, Math.min(1, channel.volume)) : fallback,
        muted: name === 'master' ? !result.enabled || visit?.masterMuted === true : channel?.muted === true,
      };
    }
    return result;
  }
  const preferences = readPreferences();
  save();

  let context;
  let loop;
  let starting = false;
  const gains = {};
  const buffers = {};
  const activeCues = {};

  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify({channels: preferences.channels})); } catch { /* Optional. */ }
    try { sessionStorage.setItem(visitKey, JSON.stringify({enabled: preferences.enabled, masterMuted: preferences.channels.master.muted})); } catch { /* Optional. */ }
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
    const requested = preferences.enabled && !preferences.channels.master.muted;
    toggle.textContent = requested ? 'Sound on' : 'Sound muted';
    toggle.title = requested ? 'Mute sound' : 'Enable sound';
    toggle.setAttribute('aria-pressed', String(requested));
    toggle.setAttribute('aria-label', requested ? 'Sound on. Mute sound' : 'Sound muted. Enable sound');
    toggle.dataset.audioState = active ? 'playing' : requested ? 'waiting' : 'muted';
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
      startTrack();
    } catch {
      // Audio is optional. A later gesture can retry without interrupting navigation.
    } finally {
      starting = false;
      update();
    }
  }

  function startTrack() {
    if (context?.state !== 'running') return;
    const prior = loop;
    const source = context.createBufferSource();
    source.buffer = buffer(galleryVoices.loop(pageName(), context.sampleRate));
    source.loop = true;
    source.connect(gains.background);
    source.start();
    loop = source;
    if (prior) { prior.stop(); prior.disconnect(); }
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

  let navigating = false;
  function mountPage() {
  pageAbort?.abort();
  pageAbort = new AbortController();
  const {signal} = pageAbort;
  toggle = document.querySelector('[data-audio-toggle]');
  sliders = document.querySelectorAll('[data-audio-level]');
  mutes = document.querySelectorAll('[data-audio-mute]');
  mixerStatus = document.querySelector('.mixer-status');
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    if (mixerStatus) mixerStatus.textContent = '';
    if (preferences.enabled && !preferences.channels.master.muted) {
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
  for (const link of menuLinks) {
    const kind = link.matches('.title-bar a') ? 'back' : 'select';
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        || link.hasAttribute('download') || (link.target && link.target !== '_self') || link.origin !== location.origin
        || !preferences.enabled || preferences.channels.master.muted) return;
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
        void showPage(link.href);
      };
      const playThenNavigate = () => {
        if (finished) return;
        if (playCue(kind)) setTimeout(navigate, Math.ceil(buffers[kind].duration * 1000) + 12);
        else navigate();
      };
      if (!cueAllowed(kind)) navigate();
      else if (context?.state === 'running') playThenNavigate();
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
    window.addEventListener('scroll', onScroll, { passive: true, signal });
    window.addEventListener('resize', resetScroll, {signal});
    window.addEventListener('pageshow', resetScroll, {signal});
  }

  update();
  }

  const styles = new Map([...document.querySelectorAll('link[rel="stylesheet"]')].map(link => [link.href, Promise.resolve()]));
  function preloadStyle(href) {
    if (!styles.has(href)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = href;
      const ready = new Promise((resolve, reject) => {
        link.addEventListener('load', resolve, {once:true});
        link.addEventListener('error', reject, {once:true});
      });
      styles.set(href, ready);
      document.head.append(link);
    }
    return styles.get(href);
  }

  let displayed = location.href;
  let ticket = 0;
  async function showPage(href, replaceHistory = false) {
    const request = ++ticket;
    const target = new URL(href);
    const controller = new AbortController();
    let timeout;
    try {
      const result = await Promise.race([
        (async () => {
          const response = await fetch(target, {signal:controller.signal});
          if (!response.ok || new URL(response.url).origin !== location.origin) throw Error('Not a gallery page');
          const next = new DOMParser().parseFromString(await response.text(), 'text/html');
          if (!next.body.querySelector('main') || !next.body.querySelector('[data-audio-toggle]')) throw Error('Not a gallery page');
          await Promise.all([...next.querySelectorAll('link[rel="stylesheet"]')].map(el => preloadStyle(new URL(el.getAttribute('href'), target).href)));
          return next;
        })(),
        new Promise((_, reject) => { timeout = setTimeout(() => { controller.abort(); reject(Error('Navigation timed out')); }, 4000); })
      ]);
      if (request !== ticket) return;
      if (!replaceHistory && location.href !== target.href) history.pushState(null, '', target.href);
      document.title = result.title;
      document.body.className = result.body.className;
      document.body.replaceChildren(...result.body.childNodes);
      displayed = target.href;
      document.dispatchEvent(new Event('gallery:page'));
      mountPage();
      startTrack();
      update();
      window.scrollTo(0, 0);
      const focus = document.querySelector('main h1, main');
      if (focus) { focus.setAttribute('tabindex', '-1'); focus.focus({preventScroll:true}); }
    } catch {
      if (request === ticket) {
        if (replaceHistory) location.reload();
        else location.assign(target.href);
      }
    } finally {
      clearTimeout(timeout);
      if (request === ticket) navigating = false;
    }
  }

  window.addEventListener('popstate', () => {
    if (location.href !== displayed) void showPage(location.href, true);
  });
  window.addEventListener('pageshow', () => {
    navigating = false;
    update();
    if (preferences.enabled && !preferences.channels.master.muted) void start(true);
  });
  for (const type of ['pointerdown', 'keydown']) {
    document.addEventListener(type, () => {
      if (preferences.enabled && !preferences.channels.master.muted && !soundIsActive()) void start();
    }, {capture:true, passive:true});
  }
  mountPage();
  if (preferences.enabled && !preferences.channels.master.muted) void start(true);
})();
