import { BRIDGE_SCRIPT } from '@/lib/modules/bridgeScript';
import type { ModuleBundle } from '@/lib/modules/bundle';
import { frameDocument } from '@/lib/modules/frameDocument';
import { currentFrameTheme } from '@/lib/modules/frameTheme';

/** The page a module's frame loads: its own HTML and code, the bridge, and the game's theme
 *  as it is now. */
export function modulePage(bundle: Pick<ModuleBundle, 'html' | 'code'>): string {
  return frameDocument({
    html: bundle.html,
    code: bundle.code,
    theme: currentFrameTheme(),
    bridge: BRIDGE_SCRIPT,
  });
}
