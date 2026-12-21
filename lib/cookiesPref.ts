// Whether the "Use cookies.txt" toggle on the run panel is on. Remembered across reloads.
const KEY = 'dlc.run.useCookies';

export const loadUseCookies = (): boolean => {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false; // storage disabled
  }
};

export const saveUseCookies = (on: boolean): void => {
  try {
    window.localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* not persisted: the choice still holds until the page is reloaded */
  }
};
