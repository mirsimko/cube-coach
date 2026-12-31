// Reads instructions aloud with the device's own voice. Without one, the app still
// shows every sentence, so a grown-up can read it.

const synth = globalThis.speechSynthesis;
let current; // kept, because some browsers drop a sentence nobody refers to
let timer;

export function hush() {
  clearTimeout(timer);
  if (synth?.speaking || synth?.pending) synth.cancel();
}

export function speak(text) {
  if (!synth || !globalThis.SpeechSynthesisUtterance) return;
  const start = () => {
    current = new SpeechSynthesisUtterance(text);
    current.lang = 'en-US';
    current.rate = 0.85;
    try { synth.speak(current); } catch { /* no voice */ }
  };
  // The first sentence has to start inside the tap, or an iPad stays silent. After
  // cutting one short, some browsers need a moment before the next.
  if (synth.speaking || synth.pending) { hush(); timer = setTimeout(start, 80); } else { clearTimeout(timer); start(); }
}
