import type { BrowserContext } from '@playwright/test';

/** Background blur switched off, for WebKit only. A Linux CI runner has no GPU, so WebKit
 *  draws blur in software, seconds a frame, and a click then waits forever for its element to
 *  hold still. A real iPhone draws blur on its GPU, so this hides nothing a player sees wrong. */
const NO_BLUR = '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}';

/** Adds the no-blur style to every page the context opens, if the context is WebKit's. */
export async function withoutBlurInWebKit(context: BrowserContext): Promise<void> {
  if (context.browser()?.browserType().name() !== 'webkit') return;
  await context.addInitScript((css) => {
    const addStyle = () => {
      const style = document.createElement('style');
      style.textContent = css;
      (document.head ?? document.documentElement).append(style);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addStyle);
    else addStyle();
  }, NO_BLUR);
}
