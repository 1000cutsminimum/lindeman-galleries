// Original placeholders. Integer cycles per loop keep the pad phase continuous.
const galleryVoices = (() => {
  const chords = {
    index: [48, 55, 62, 64], collage: [50, 57, 60, 65],
    sculpture: [43, 50, 58, 62], sound: [45, 52, 59, 67],
    about: [53, 60, 64, 69], contact: [47, 54, 57, 64], mixer: [52, 59, 62, 67],
  };
  const tau = 2 * Math.PI;

  function normalize(samples, targetPeak) {
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    if (peak) {
      const scale = targetPeak / peak;
      for (let frame = 0; frame < samples.length; frame++) samples[frame] *= scale;
    }
    return samples;
  }

  function loop(page, rate) {
    const duration = 8;
    const samples = new Float32Array(duration * rate);
    const notes = chords[page] ?? chords.index;
    notes.forEach((note, voice) => {
      const cycles = Math.round(duration * 440 * 2 ** ((note - 69) / 12));
      for (let frame = 0; frame < samples.length; frame++) {
        const position = frame / samples.length;
        const phase = tau * position * cycles;
        const swell = .58 + .42 * Math.cos(tau * (position + voice / notes.length));
        samples[frame] += swell * (.052 * Math.sin(phase) + .012 * Math.sin(2 * phase + .4 * Math.sin(tau * position)));
      }
    });
    return normalize(samples, .36);
  }

  function cue(channel, rate) {
    const scroll = channel === 'scroll';
    const duration = scroll ? .18 : .09;
    const samples = new Float32Array(Math.round(duration * rate));
    const pitch = scroll ? 340 : 720;
    for (let frame = 0; frame < samples.length; frame++) {
      const position = frame / (samples.length - 1);
      const time = frame / rate;
      const envelope = Math.sin(Math.PI * position) ** 2 * Math.exp(-3 * position);
      const phase = tau * pitch * time * (1 - .24 * position);
      samples[frame] = (scroll ? .2 : .25) * envelope * (Math.sin(phase) + .28 * Math.sin(phase * 2.03));
    }
    return normalize(samples, scroll ? .24 : .36);
  }

  return { loop, cue };
})();
