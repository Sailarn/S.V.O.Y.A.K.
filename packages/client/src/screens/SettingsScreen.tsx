import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { TabStrip } from '@/components/core/TabStrip';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { useIndexable } from '@/lib/useIndexable';
import { useLayout } from '@/lib/useLayout';
import { GeneralSettings } from '@/screens/parts/GeneralSettings';
import { KeysSettings } from '@/screens/parts/KeysSettings';

const TABS = [
  { tab: 'main', label: 'settings.tabs.main' },
  { tab: 'keys', label: 'settings.tabs.keys' },
] as const;
type Tab = (typeof TABS)[number]['tab'];

/** This device's settings. The main ones are the same on both layouts — sound is here on the
 *  phone too, because that is the layout most people play on. A computer has a second tab
 *  for the keys; a phone has no keys to set. */
export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  useIndexable(false);
  const desk = useLayout() === 'desktop';
  const [tab, setTab] = useState<Tab>('main');

  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('bar.back')}
          variant="quiet"
          size="sm"
          className="phone:size-10"
          onClick={onBack}
        />
        <Wordmark>{t('settings.title')}</Wordmark>
        <BarSpacer />
      </ScreenBar>

      <div className="mx-auto flex w-full max-w-130 min-w-0 flex-col gap-3 overflow-y-auto p-5 phone:p-4">
        {desk ? <TabStrip tabs={TABS} tab={tab} onTab={setTab} /> : null}
        {desk && tab === 'keys' ? <KeysSettings /> : <GeneralSettings />}
      </div>
    </Screen>
  );
}
