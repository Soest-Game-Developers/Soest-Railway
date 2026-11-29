// The stations' voice: what is said out loud on the platform, in Dutch with
// the English underneath it.
//
// Every line is drawn from what is actually happening in front of the driver —
// a heritage working arriving, a platform changed, the doors closing, the day's
// festival under way at a named station — so the station never says anything
// that does not belong to the working it is looking at.
//
// The words are spoken through the browser's own speech engine where it has a
// Dutch voice, and read on the card in both languages either way. The game is
// quiet when it is muted, and nothing is spoken while the page is hidden.

import { isMuted, isChannelOn } from './audio.js';

let voice = null;
let looked = false;

/// Whether the browser can speak at all. A web view without it still shows
/// the announcement on the card.
function canSpeak() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/// The Dutch voice, if the browser has one: the list is loaded late, so a
/// failed look is tried again on the next announcement.
function dutchVoice() {
  const voices = window.speechSynthesis.getVoices() || [];
  const found = voices.find(
    (entry) => entry.lang && entry.lang.toLowerCase().startsWith('nl')
  );
  return found || null;
}

/// Says one announcement: the Dutch line out loud where a Dutch voice stands,
/// and the English one where it does not. The card carries both.
///
/// One of the two may be left out altogether — the conductor's own panel says
/// the language he has been given rather than both — and then that one is what
/// is spoken, whatever voice the browser has.
export function announce(nl, en) {
  if (!canSpeak() || isMuted() || !isChannelOn('voice')) return;

  if (!looked) {
    voice = dutchVoice();
    looked = Boolean(voice);
  }

  // One announcement at a time: a new one cuts off the last, which is what a
  // station does rather than talking over itself.
  window.speechSynthesis.cancel();

  const englishOnly = nl === null || nl === undefined;
  const dutchOnly = en === null || en === undefined;
  const dutchSpoken = englishOnly ? false : dutchOnly ? true : Boolean(voice);
  const speech = new SpeechSynthesisUtterance(dutchSpoken ? nl : en);
  speech.lang = dutchSpoken ? 'nl-NL' : 'en-GB';
  if (dutchSpoken && voice) speech.voice = voice;
  speech.rate = 0.95;
  speech.pitch = 1;
  speech.volume = 1;

  window.speechSynthesis.speak(speech);
}

/// Cuts the announcement off: the run has ended, or the page is going away.
export function quietStation() {
  if (canSpeak()) window.speechSynthesis.cancel();
}
