// Plays the recorded lines in audio/. The text is on the screen too, so without
// sound a grown-up can read it.

const SILENCE = `data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACA${'gICA'.repeat(266)}gA==`; // a tenth of a second
const clips = new Map();
let element; // only one, because a tap allows sound on an iPad for this element alone
let wanted = '';

export const fileName = (text) => `${text.toLowerCase().match(/[a-z]+/g).join('-')}.mp3`;

function load(text) {
  const name = fileName(text);
  if (!clips.has(name)) {
    const clip = {};
    clip.ready = fetch(new URL(`../audio/${name}`, import.meta.url))
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.status))))
      .then((blob) => { clip.url = URL.createObjectURL(blob); })
      .catch(() => clips.delete(name)); // try again next time
    clips.set(name, clip);
  }
  return clips.get(name);
}

function play(url) {
  element.src = url;
  element.play().catch(() => { /* cut short by the next line, or sound is not allowed */ });
}

export const prepare = (texts) => texts.forEach(load);

export function hush() {
  wanted = '';
  element?.pause();
}

export function speak(text) {
  element ??= new Audio();
  wanted = text;
  const clip = load(text);
  if (clip.url) { play(clip.url); return; }
  play(SILENCE); // still inside the tap, so the clip may play once it is here
  clip.ready.then(() => { if (wanted === text && clip.url) play(clip.url); });
}
