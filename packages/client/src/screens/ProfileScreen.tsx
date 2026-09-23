import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/core/Avatar';
import { Button } from '@/components/core/Button';
import { IconButton } from '@/components/core/IconButton';
import { Input } from '@/components/forms/Input';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { type Area, pictureFromArea } from '@/lib/picture';
import { useIndexable } from '@/lib/useIndexable';
import { ConnectionBadge } from '@/screens/parts/ConnectionBadge';
import { PhotoCropper } from '@/screens/parts/PhotoCropper';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { NAME_MAX_LENGTH, useAccount } from '@/state/account';

/** The first thing a new person sees, before the menu: a name and an optional picture.
 *  Language is not asked for here; it lives in settings. A returning person skips this
 *  screen and reopens it from the bar to edit. */
export function ProfileScreen({ mode, onDone }: { mode: 'first' | 'edit'; onDone: () => void }) {
  const { t } = useTranslation();
  const account = useAccount((state) => state.account);
  const save = useAccount((state) => state.save);

  const [name, setName] = useState(account?.name ?? '');
  const [pic, setPic] = useState<string | null>(account?.pic ?? null);
  const [pictureError, setPictureError] = useState(false);
  // The photo just picked, while its owner chooses which part of it to keep.
  const [cropping, setCropping] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useIndexable(false);

  const first = mode === 'first';
  const ready = name.trim() !== '';

  async function keepPhoto(photo: Blob, area: Area) {
    setCropping(null);
    try {
      setPic(await pictureFromArea(photo, area));
      setPictureError(false);
    } catch {
      setPictureError(true);
    }
  }

  function submit() {
    if (!ready) return;
    save({ name, pic });
    onDone();
  }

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
        <div className="flex flex-col items-center gap-2">
          <h1 className="text-center font-display text-xl/[1.18] font-extrabold tracking-display text-ink-000">
            {first ? t('profile.askName') : t('profile.title')}
          </h1>
          <Avatar
            src={pic}
            alt={t('profile.photoAlt', { name: name || '' })}
            size="xl"
            shape="circle"
          />
          <div className="flex items-stretch gap-2 desk:flex-row">
            <Button
              icon="image"
              size="sm"
              className="phone:min-h-11"
              onClick={() => fileInput.current?.click()}
            >
              {t('profile.photo')}
            </Button>
            {pic ? (
              <Button
                variant="ghost"
                icon="x"
                size="sm"
                className="phone:min-h-11"
                onClick={() => setPic(null)}
              >
                {t('profile.photoRemove')}
              </Button>
            ) : null}
          </div>
          {pictureError ? (
            <p className="max-w-[36ch] text-center text-sm text-red-300">
              {t('profile.photoFailed')}
            </p>
          ) : null}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              setCropping(event.target.files?.[0] ?? null);
              event.target.value = '';
            }}
          />
          {cropping ? (
            <PhotoCropper
              photo={cropping}
              onUse={(area) => void keepPhoto(cropping, area)}
              onCancel={() => setCropping(null)}
            />
          ) : null}
        </div>

        <form
          className="flex w-full max-w-110 min-w-0 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Input
            label={t('profile.name')}
            placeholder={t('profile.namePlaceholder')}
            value={name}
            size="lg"
            autoComplete="nickname"
            maxLength={NAME_MAX_LENGTH}
            onChange={(event) => setName(event.target.value)}
          />
          <Button
            type="submit"
            variant="primary"
            size="xl"
            block
            icon={first ? 'arrow-right' : 'check'}
            disabled={!ready}
          >
            {first ? t('profile.next') : t('profile.save')}
          </Button>
        </form>
      </div>
    </Screen>
  );
}
