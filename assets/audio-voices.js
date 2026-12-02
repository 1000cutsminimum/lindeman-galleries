// Original gallery audio. Integer cycles per loop keep the pad phase continuous.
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

  function cue(kind, rate) {
    const duration = { hover: .035, select: .118, back: .101, scroll: .18 }[kind];
    const samples = new Float32Array(Math.round(duration * rate));
    if (kind === 'scroll') {
      for (let frame = 0; frame < samples.length; frame++) {
        const position = frame / (samples.length - 1);
        const time = frame / rate;
        const envelope = Math.sin(Math.PI * position) ** 2 * Math.exp(-3 * position);
        const phase = tau * 340 * time * (1 - .24 * position);
        samples[frame] = .2 * envelope * (Math.sin(phase) + .28 * Math.sin(phase * 2.03));
      }
      return normalize(samples, .24);
    }

    // A rounded, nearly stable sine tick keeps cursor movement light.
    if (kind === 'hover') {
      for (let frame = 0; frame < samples.length; frame++) {
        const time = frame / rate;
        const tail = (samples.length - 1 - frame) / rate;
        const attack = Math.sin(Math.PI / 2 * Math.min(1, time / .005)) ** 2;
        const envelope = attack * Math.min(1, tail / .009) * Math.exp(-time / .009);
        const phase = tau * time * (1040 + 15 * time / duration);
        samples[frame] = envelope * (Math.sin(phase) + .035 * Math.sin(2 * phase));
      }
      return normalize(samples, .17);
    }

    // Confirmation rises. Return is a quieter descending pair.
    const notes = kind === 'back'
      ? [[0, .048, 760, -8, .75], [.023, .078, 505, -12, 1]]
      : [[0, .056, 880, 24, .74], [.026, .092, 1320, -18, 1]];
    for (const [offset, length, pitch, sweep, level] of notes) {
      const onset = Math.round(offset * rate);
      const count = Math.min(Math.round(length * rate), samples.length - onset);
      for (let frame = 0; frame < count; frame++) {
        const time = frame / rate;
        const tail = (count - 1 - frame) / rate;
        const envelope = Math.min(1, time / .003) * Math.min(1, tail / .010) * Math.exp(-3 * time / length);
        const phase = tau * time * (pitch + .5 * sweep * time / length);
        const harmonics = Math.sin(phase) + .24 * Math.sin(2 * phase) + (kind === 'back' ? .035 : .16) * Math.sin(3.01 * phase);
        samples[onset + frame] += level * envelope * harmonics;
      }
    }
    return normalize(samples, kind === 'back' ? .22 : .40);
  }

  return { loop, cue };
})();
