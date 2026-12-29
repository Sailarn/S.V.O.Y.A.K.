import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { Screen } from '@/components/Screen';
import { appVersion } from '@/lib/appVersion';
import { ROUTES } from '@/routes';

function textOf(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/** What stands in place of a page that broke: what happened, and the way back. A reload brings
 *  someone in a game back to their seat (`roomToRejoin`); a page that breaks every time is
 *  left through the menu. Both load the page anew: nothing of a broken one is trusted. */
export function CrashScreen({ error }: { error: unknown }) {
  const { t } = useTranslation();
  return (
    <Screen className="overflow-y-auto">
      <div
        role="alert"
        className="m-auto flex w-full max-w-120 flex-col items-center gap-4 p-6 text-center"
      >
        <Icon name="triangle-alert" size={40} className="text-amber-300" />
        <h1 className="font-display font-extrabold text-xl">{t('crash.title')}</h1>
        <p className="text-fg-secondary">{t('crash.hint')}</p>
        <p className="max-h-32 w-full overflow-y-auto rounded-md border border-line-subtle bg-surface-1 px-3 py-2 font-mono text-fg-muted text-xs [overflow-wrap:anywhere]">
          {textOf(error)}
          <br />
          {appVersion()}
        </p>
        <div className="flex w-full gap-2 desk:justify-center phone:flex-col">
          <Button
            variant="primary"
            icon="refresh-cw"
            className="phone:w-full"
            onClick={() => window.location.reload()}
          >
            {t('crash.reload')}
          </Button>
          <Button className="phone:w-full" onClick={() => window.location.assign(ROUTES.entry)}>
            {t('crash.toMenu')}
          </Button>
        </div>
      </div>
    </Screen>
  );
}
