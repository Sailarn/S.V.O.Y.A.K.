import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { IconButton } from '@/components/core/IconButton';
import { useFullscreen } from '@/lib/useFullscreen';
import { ROUTES } from '@/routes';

/** Full screen and settings: the same controls in the same corner on every pre-game
 *  screen. Language lives in settings only. */
export function ScreenTools() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const fullscreen = useFullscreen();

  return (
    <>
      {fullscreen.supported ? (
        <IconButton
          icon={fullscreen.active ? 'minimize' : 'maximize'}
          label={fullscreen.active ? t('bar.fullscreenExit') : t('bar.fullscreen')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={fullscreen.toggle}
        />
      ) : null}
      <IconButton
        icon="settings"
        label={t('bar.settings')}
        variant="quiet"
        size="sm"
        className="phone:size-10"
        onClick={() => void navigate(ROUTES.settings)}
      />
    </>
  );
}
