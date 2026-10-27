import { ServiceMode, type ServiceState } from '@svoyak/protocol';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';

/** The server's own word on why no game can start right now (D-169). */
export function ServiceNotice({ state }: { state: ServiceState }) {
  const { t } = useTranslation();
  if (state.mode === ServiceMode.open) return null;
  return (
    <div className="flex w-full max-w-100 items-start gap-3 rounded-lg border border-[#F2445C59] bg-[#F2445C0F] p-3 text-red-300">
      <Icon name={state.mode === ServiceMode.paused ? 'pause' : 'wifi-off'} size={20} />
      <span className="text-sm/[1.4] text-fg-muted">{t(`service.${state.mode}`)}</span>
    </div>
  );
}
