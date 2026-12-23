// Whether playlists show a cover, title and artist for each file. Off unless the user turns it on.
const KEY = 'dlc.playlists.covers';

export const loadCovers = (): boolean => {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false; // storage disabled
  }
};

export const saveCovers = (on: boolean): void => {
  try {
    window.localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* not persisted: the choice still holds until the page is reloaded */
  }
};
