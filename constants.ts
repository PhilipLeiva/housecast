// True in the hosted demo build (`npm run build:demo`): a static page that only builds commands. It cannot reach other hosts or save files.
export const IS_DEMO: boolean = import.meta.env.VITE_DEMO === 'true';
