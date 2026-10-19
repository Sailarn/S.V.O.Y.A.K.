import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { ConnectionBadge } from '@/screens/parts/ConnectionBadge';
import { ProfileForm } from '@/screens/parts/ProfileForm';
import { ScreenTools } from '@/screens/parts/ScreenTools';

/** The first thing a new person sees, before the menu: a name and an optional picture.
 *  Language is not asked for here; it lives in settings. A returning person skips this
 *  screen and reopens it from the bar to edit. */
export function ProfileScreen({ mode, onDone }: { mode: 'first' | 'edit'; onDone: () => void }) {
  const { t } = useTranslation();
  useIndexable(false);

  const first = mode === 'first';
  return (
    <Screen>
      <ScreenBar>
        {first ? (
          <Wordmark>S.V.O.Y.A.K</Wordmark>
        ) : (
          <>
            <IconButton
              icon="arrow-left"
              label={t('bar.back')}
              variant="quiet"
              size="sm"
              className="phone:size-10"
              onClick={onDone}
            />
            <Wordmark>{t('profile.title')}</Wordmark>
          </>
        )}
        <BarSpacer />
        <ScreenTools />
        <ConnectionBadge />
      </ScreenBar>

      <div className="grid min-h-0 flex-1 content-start justify-items-center gap-5 overflow-y-auto p-5 desk:content-center desk:gap-4 phone:gap-4 phone:p-4">
        <ProfileForm first={first} onDone={onDone} />
      </div>
    </Screen>
  );
}
