// The guard's compartment: what the conductor says from his own desk.
//
// The announcements are the ones a conductor on the line gives — the train is
// late, the next station is this one, thank you for travelling — and each is
// written in Dutch with the English underneath it, as the stations speak.
//
// A call is either fixed words or a line with the station in it, so the guard
// names the stop the train is actually coming to rather than one of his own.

/// The announcements the guard can give, in the order his panel lists them.
export const GUARD_CALLS = [
  {
    id: 'welcome',
    title: 'Fijn dat u vandaag met ons reist',
    nl: 'Dames en heren, fijn dat u vandaag met ons reist.',
    en: 'Ladies and gentlemen, thank you for travelling with us today.'
  },
  {
    id: 'station',
    title: 'We zijn bij station \u2026',
    nl: (words) => `Dames en heren, we zijn bij station ${words.station}.`,
    en: (words) => `Ladies and gentlemen, we are at ${words.station}.`
  },
  {
    id: 'next',
    title: 'De volgende halte is \u2026',
    nl: (words) => `Dames en heren, de volgende halte is ${words.station}.`,
    en: (words) => `Ladies and gentlemen, the next stop is ${words.station}.`
  },
  {
    id: 'delayed',
    title: 'De trein is vertraagd',
    nl: 'Dames en heren, de trein is vertraagd. Onze excuses voor het ongemak.',
    en: 'Ladies and gentlemen, this train is delayed. We are sorry for the delay.'
  },
  {
    id: 'doors',
    title: 'De deuren sluiten',
    nl: 'Dames en heren, de deuren sluiten. Let op bij het uitstappen.',
    en: 'Ladies and gentlemen, the doors are closing. Please mind your step.'
  },
  {
    id: 'gap',
    title: 'Let op het hoogteverschil',
    nl: 'Dames en heren, let op het hoogteverschil tussen trein en perron.',
    en: 'Ladies and gentlemen, please mind the gap between the train and the platform.'
  }
];

/// The words of one call, with the station named in the ones that carry it.
export function callWords(call, words) {
  const fill = (line) => (typeof line === 'function' ? line(words) : line);
  return { nl: fill(call.nl), en: fill(call.en) };
}

/// The languages the conductor can give his announcements in: he says one of
/// them, not both, and the card over the desk follows whichever he has picked.
export const GUARD_LANGUAGES = [
  { id: 'nl', label: 'Nederlands', short: 'NL' },
  { id: 'eng', label: 'English', short: 'ENG' }
];
