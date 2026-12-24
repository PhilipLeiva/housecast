/** The player's volume (0 to 1), kept in this browser. */
const KEY = 'dl-commander-volume';

export const loadVolume = (): number => {
  try {
    const value = Number(window.localStorage.getItem(KEY) ?? 1);
    return value >= 0 && value <= 1 ? value : 1;
  } catch {
    return 1;
  }
};

export const saveVolume = (volume: number) => {
  try {
    window.localStorage.setItem(KEY, String(volume));
  } catch {
    // Storage is off: the volume holds until the page is closed.
  }
};
