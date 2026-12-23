import { useCallback, useState } from 'react';
import { listFiles, type FileListing } from '../lib/runner';

export interface Files extends FileListing {
  /** `null` until the first answer; false when the last try got none, and what was known before is still shown. */
  ok: boolean | null;
  reload: () => void;
  /** Take a file off the list that was just moved to the trash. */
  forget: (path: string) => void;
}

/** The files in the container's library. Held by `App`, so that coming back to the Library tab shows them at once. */
export const useFiles = (): Files => {
  const [listing, setListing] = useState<FileListing>({ files: [], total: 0 });
  const [ok, setOk] = useState<boolean | null>(null);
  const reload = useCallback(() => {
    listFiles().then(
      (next) => {
        setListing(next);
        setOk(true);
      },
      () => setOk(false),
    );
  }, []);
  const forget = useCallback(
    (path: string) =>
      setListing((l) => (l.files.some((f) => f.path === path) ? { files: l.files.filter((f) => f.path !== path), total: l.total - 1 } : l)),
    [],
  );
  return { ...listing, ok, reload, forget };
};
