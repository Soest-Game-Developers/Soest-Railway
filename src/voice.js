// The voice of the OV: what the bus and the stops say.
//
// Every line is written in Dutch with the English underneath it, and every one
// of them is drawn from what is actually happening on the road in front of the
// driver — the stop the bus is at, the connection waiting there, the working
// that has been cancelled, the stop that has gone by. Nothing is said that does
// not belong to the service being worked.

/// The bus has come up to a stop: its name, what waits there, and whether the
/// road is running late.
export function arriving(stop, connection, lateMinutes = 0) {
  const late =
    lateMinutes >= 1
      ? ` Wij rijden met ${lateMinutes} ${lateMinutes === 1 ? 'minuut' : 'minuten'} vertraging.`
      : '';
  const lateEn =
    lateMinutes >= 1
      ? ` We are running ${lateMinutes} ${lateMinutes === 1 ? 'minute' : 'minutes'} late.`
      : '';
  return {
    nl: `Dames en heren, wij zijn bij halte ${stop}.${late} ${connection.nl}`,
    en: `Ladies and gentlemen, we are at ${stop}.${lateEn} ${connection.en}`
  };
}

/// What a stop connects with, said the way the stop would say it.
export function connectionTo(platform, station) {
  if (platform) {
    return {
      nl: `U kunt hier overstappen op de trein van spoor ${platform}.`,
      en: `You can change here for the train from platform ${platform}.`
    };
  }
  return {
    nl: `Voor ${station} reist u verder met deze bus.`,
    en: `This bus continues towards ${station}.`
  };
}

/// The stop the bus is coming up to.
export function nextStop(stop) {
  return {
    nl: `Dames en heren, de volgende halte is ${stop}.`,
    en: `Ladies and gentlemen, the next stop is ${stop}.`
  };
}

/// A stop that has gone by without the bus standing at it.
export function missedStop(stop) {
  return {
    nl: `Dames en heren, halte ${stop} is vervallen. Onze excuses.`,
    en: `Ladies and gentlemen, the stop ${stop} has been cancelled. We are sorry.`
  };
}

/// A working of the day's book that has been taken off the road.
export function cancelledWorking(time) {
  return {
    nl: `Attentie: de rit van ${time} is vervallen. De volgende rit rijdt wel.`,
    en: `Attention: the service at ${time} has been cancelled. The next service will run.`
  };
}
