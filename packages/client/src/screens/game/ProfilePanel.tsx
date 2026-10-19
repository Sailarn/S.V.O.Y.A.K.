import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { IconButton } from '@/components/core/IconButton';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { ProfileForm } from '@/screens/parts/ProfileForm';
import { useAccount } from '@/state/account';
import { useRoom } from '@/state/room';

/** The profile from inside a game (D-143): the avatar in the bar opens the same name and
 *  picture form over the table, so nobody leaves the game — and its seat — to change them.
 *  Saving tells the room at once. */
export function ProfileButton() {
  const { t } = useTranslation();
  const account = useAccount((state) => state.account);
  const updateProfile = useRoom((state) => state.updateProfile);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEscapeKey(close);

  return (
    <>
      <button
        type="button"
        aria-label={t('bar.profile', { name: account?.name ?? '' })}
        className="flex min-h-8 shrink-0 cursor-pointer items-center rounded-sm border-0 bg-transparent p-0 hover:opacity-85 phone:size-10 phone:justify-center"
        onClick={() => setOpen(true)}
      >
        <Avatar src={account?.pic} alt={account?.name} size="sm" />
      </button>
      {open
        ? createPortal(
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <button
                type="button"
                aria-label={t('inspector.close')}
                className="absolute inset-0 cursor-default bg-(--scrim)"
                onClick={close}
              />
              <div
                role="dialog"
                className="relative flex max-h-full w-full max-w-110 flex-col items-center gap-4 overflow-y-auto rounded-md border border-line bg-surface-2 p-5 shadow-2"
              >
                <IconButton
                  icon="x"
                  label={t('inspector.close')}
                  variant="quiet"
                  size="sm"
                  className="absolute top-2 right-2"
                  onClick={close}
                />
                <ProfileForm
                  first={false}
                  onDone={(profile) => {
                    updateProfile(profile);
                    close();
                  }}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
