// Pelican Post — synthesized sound: engine hum, wind rush, ring chimes.
// Audio starts only after a user gesture, so headless renders stay silent.
window.PP = window.PP || {};

PP.createAudio = function createAudio() {
  const audio = { ctx: null, engineOsc: null, engineGain: null, windGain: null, windFilter: null };

  audio.unlock = function unlockAudio() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    audio.ctx = ctx;

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    engineFilter.connect(audio.engineGain).connect(ctx.destination);
    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 58;
    const subOsc = ctx.createOscillator();
    subOsc.type = 'square';
    subOsc.frequency.value = 29;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;
    audio.engineOsc.connect(engineFilter);
    subOsc.connect(subGain).connect(engineFilter);
    audio.engineOsc.start();
    subOsc.start();
    audio.subOsc = subOsc;
    audio.engineFilter = engineFilter;

    // Wind: looped noise through a bandpass, loudness follows airspeed.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    audio.windFilter = ctx.createBiquadFilter();
    audio.windFilter.type = 'bandpass';
    audio.windFilter.frequency.value = 640;
    audio.windFilter.Q.value = 0.55;
    audio.windGain = ctx.createGain();
    audio.windGain.gain.value = 0;
    windSource.connect(audio.windFilter).connect(audio.windGain).connect(ctx.destination);
    windSource.start();
  };

  audio.update = function updateAudio(flight, flying) {
    if (!audio.ctx) return;
    const t = audio.ctx.currentTime;
    const rpm = flight.engineOut ? 0 : 0.24 + flight.throttle * 0.76;
    const freq = 52 + rpm * 88;
    audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    audio.subOsc.frequency.setTargetAtTime(freq / 2, t, 0.08);
    audio.engineFilter.frequency.setTargetAtTime(320 + rpm * 760, t, 0.1);
    audio.engineGain.gain.setTargetAtTime(flying ? 0.028 + rpm * 0.055 : 0, t, 0.12);
    const wind = flying ? PP.clamp((flight.speed - 14) / 52, 0, 1) : 0;
    audio.windGain.gain.setTargetAtTime(wind * 0.11, t, 0.15);
    audio.windFilter.frequency.setTargetAtTime(420 + wind * 780, t, 0.15);
  };

  function tone(freq, startDelay, duration, type, gainValue) {
    if (!audio.ctx) return;
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const start = ctx.currentTime + startDelay;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(gainValue || 0.14, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  audio.ringChime = function ringChime(finalRing) {
    tone(880, 0, 0.5, 'sine', 0.15);
    tone(1318, 0.09, 0.6, 'sine', 0.13);
    if (finalRing) tone(1760, 0.2, 0.8, 'sine', 0.13);
  };

  audio.touchdownThud = function touchdownThud(hard) {
    tone(hard ? 64 : 82, 0, 0.32, 'sine', hard ? 0.3 : 0.18);
  };

  audio.crashNoise = function crashNoise() {
    if (!audio.ctx) return;
    const ctx = audio.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.7, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = 0.4;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
    tone(48, 0, 0.8, 'sine', 0.3);
  };

  audio.fanfare = function fanfare() {
    [523, 659, 784, 1046].forEach(function (freq, i) {
      tone(freq, i * 0.14, 0.7, 'triangle', 0.16);
    });
  };

  audio.stallHorn = function stallHorn() {
    tone(392, 0, 0.22, 'square', 0.045);
  };

  return audio;
};
