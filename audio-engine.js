/**
 * audio-engine.js — Web Audio API: load, cache, play with trim and volume.
 * Pipeline: AudioContext → fetch/decode → AudioBuffer → BufferSource → GainNode → destination
 */

const MAX_SIMULTANEOUS_SOUNDS = 6;
const PRELOAD_COUNT = 10;

let ctx = null;
let masterVolume = 1;
const audioCache = new Map();
const activeSources = [];

function getContext() {
  if (ctx) return ctx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  ctx = new Ctx();
  return ctx;
}

function clampVolume(v) {
  if (typeof v !== 'number' || isNaN(v)) return 1;
  return Math.max(0, Math.min(1, v));
}

async function loadBuffer(fileUrl) {
  const c = getContext();
  if (!c) return null;
  if (audioCache.has(fileUrl)) return audioCache.get(fileUrl);
  try {
    let ab;
    if (typeof fileUrl === 'string' && fileUrl.startsWith('local:')) {
      const LocalAudio = window.SoundboardLocalAudio;
      if (!LocalAudio || !LocalAudio.getBlob) return null;
      const blobId = fileUrl.slice(6);
      ab = await LocalAudio.getBlob(blobId);
      if (!ab) return null;
    } else {
      const res = await fetch(fileUrl);
      if (!res.ok) throw new Error(res.statusText);
      ab = await res.arrayBuffer();
    }
    const buf = await c.decodeAudioData(ab.slice(0));
    audioCache.set(fileUrl, buf);
    return buf;
  } catch (e) {
    console.warn('audio-engine: load failed', fileUrl, e);
    return null;
  }
}

function pruneOldestActive() {
  while (activeSources.length >= MAX_SIMULTANEOUS_SOUNDS && activeSources.length > 0) {
    const old = activeSources.shift();
    try { old.src.stop(); } catch (_) {}
  }
}

function stopSound(soundId) {
  for (let i = activeSources.length - 1; i >= 0; i--) {
    const entry = activeSources[i];
    if (!soundId || entry.soundId === soundId) {
      try { entry.src.stop(); } catch (_) {}
      activeSources.splice(i, 1);
    }
  }
}

function playSound(sound) {
  if (!sound || !sound.fileUrl) return Promise.resolve(false);
  const c = getContext();
  if (!c) return Promise.resolve(false);

  return loadBuffer(sound.fileUrl).then((buffer) => {
    if (!buffer) return false;
    const perSound = clampVolume(sound.volume != null ? sound.volume : 1);
    const vol = masterVolume * perSound;
    const startMs = sound.startMs != null ? sound.startMs : 0;
    const endMs = sound.endMs != null ? sound.endMs : (buffer.duration * 1000);
    const startSec = Math.max(0, startMs / 1000);
    const endSec = Math.min(buffer.duration, endMs / 1000);
    const duration = Math.max(0, endSec - startSec);

    const gainNode = c.createGain();
    gainNode.gain.setValueAtTime(vol, c.currentTime);
    gainNode.connect(c.destination);

    const rate = Math.max(0.25, Math.min(4, typeof sound.playbackRate === 'number' && !isNaN(sound.playbackRate) ? sound.playbackRate : 1));
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(gainNode);
    let resolveEnded;
    const endedPromise = new Promise(function (r) { resolveEnded = r; });
    src.onended = () => {
      const i = activeSources.findIndex((e) => e.src === src);
      if (i !== -1) {
        const entry = activeSources[i];
        activeSources.splice(i, 1);
        if (entry.sound && entry.sound.loop) {
          playSound(entry.sound);
        } else {
          resolveEnded(true);
        }
      }
    };

    pruneOldestActive();
    activeSources.push({ src, soundId: sound.id, sound });
    src.start(0, startSec, duration);
    return endedPromise;
  });
}

function preloadSounds(sounds, count = PRELOAD_COUNT) {
  const list = Array.isArray(sounds) ? sounds.slice(0, count) : [];
  list.forEach((s) => { if (s && s.fileUrl) loadBuffer(s.fileUrl); });
}

function clearCache() {
  audioCache.clear();
}

function setMasterVolume(v) {
  const n = parseFloat(v);
  masterVolume = typeof n === 'number' && !isNaN(n) ? Math.max(0, Math.min(1, n)) : 1;
}

function getMasterVolume() {
  return masterVolume;
}

function getDurationSeconds(fileUrl) {
  const buf = audioCache.get(fileUrl);
  return buf && typeof buf.duration === 'number' ? buf.duration : null;
}

window.SoundboardAudio = {
  getContext,
  loadBuffer,
  playSound,
  stopSound,
  preloadSounds,
  clearCache,
  setMasterVolume,
  getMasterVolume,
  getDurationSeconds,
  MAX_SIMULTANEOUS_SOUNDS,
  PRELOAD_COUNT
};
