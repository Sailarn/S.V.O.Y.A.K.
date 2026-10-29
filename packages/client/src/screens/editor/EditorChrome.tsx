import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { ROUTES } from '@/routes';
import { ScreenTools } from '@/screens/parts/ScreenTools';

/** The editor's bar: back, its title, and the ways to the media editor and «Тест модуля». */
export function Bar({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <ScreenBar>
      <IconButton
        icon="arrow-left"
        label={t('bar.back')}
        variant="quiet"
        size="sm"
        onClick={onClose}
      />
      <Wordmark>S.V.O.Y.A.K</Wordmark>
      <span className="font-semibold text-fg-secondary text-sm">{t('editor.title')}</span>
      {children}
      <BarSpacer />
      <Button
        size="sm"
        variant="ghost"
        icon="scissors"
        onClick={() => void navigate(ROUTES.mediaEditor)}
      >
        {t('mediaEditor.title')}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        icon="play"
        onClick={() => void navigate(ROUTES.moduleTest)}
      >
        {t('moduleTest.title')}
      </Button>
      <ScreenTools />
    </ScreenBar>
  );
}

/** A browser that can't open files on disk: the editor's whole screen says so (D-109). */
export function Unsupported({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Bar onClose={onClose} />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <Icon name="info" size={32} className="text-fg-muted" />
        <h1 className="font-bold font-display text-xl tracking-display">
          {t('editor.unsupported.title')}
        </h1>
        <p className="max-w-md text-fg-secondary">{t('editor.unsupported.hint')}</p>
      </div>
    </Screen>
  );
}

/** A line across the editor that says something until it is dismissed. */
export function Notice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-line-subtle bg-surface-3 px-4 py-2 text-fg-secondary text-sm">
      <Icon name="info" size={16} />
      <span className="flex-1">{text}</span>
      <IconButton
        icon="x"
        size="sm"
        variant="quiet"
        label={t('editor.dismiss')}
        onClick={onDismiss}
      />
    </div>
  );
}
