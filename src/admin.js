// The admin's code: the free camera over the whole line is kept behind it.
//
// The code is a short run of digits, given once on the pad in the game, and it
// is remembered on the device until it is locked again — so the camera opens at
// once the next time it is wanted.

const KEY = 'soest-railway-admin';

/// The code that opens the camera.
export const ADMIN_CODE = '25048';

/// How many digits the pad takes, which is the length of the code.
export const ADMIN_CODE_LENGTH = ADMIN_CODE.length;

/// Whether the code has already been given on this device.
export function adminUnlocked() {
  try {
    return window.localStorage.getItem(KEY) === 'open';
  } catch {
    return false;
  }
}

/// Gives the code: true once it has been accepted, and from then on it is kept.
export function unlockAdmin(code) {
  if (String(code) !== ADMIN_CODE) return false;
  try {
    window.localStorage.setItem(KEY, 'open');
  } catch {
    // The device has no room for it; the code can simply be given again.
  }
  return true;
}

/// Locks the camera again, so the code has to be given afresh.
export function lockAdmin() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing to do: the code is asked for again next time either way.
  }
}
