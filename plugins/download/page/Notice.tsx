import React from 'react';
import { IS_DEMO } from '../../../constants';

/** Responsible-use notice, for the foot of every page. Keep the wording in sync with README.md and docs/POSITIONING.md. */
const Notice: React.FC = () => (
  <>
    <p>
      Housecast only builds <span className="font-mono">yt-dlp</span> commands. Use them for content you have the right to download, such as
      your own uploads, public-domain or Creative Commons material, or where the law and the site&rsquo;s terms allow it. You are
      responsible for how you use them.
    </p>
    {IS_DEMO && (
      <p>This hosted demo only builds commands. Running downloads in a container and settings files are in the self-hosted version.</p>
    )}
    <p>Not affiliated with yt-dlp, YouTube or any other site.</p>
  </>
);

export default Notice;
