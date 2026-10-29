import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { serverMediaHelper } from '@/lib/editor/mediaHelper';
import type { FrameSize } from '@/screens/mediaEditor/CropFrame';
import { CropOptions } from '@/screens/mediaEditor/CropOptions';
import { MediaStage } from '@/screens/mediaEditor/MediaStage';
import {
  EMPTY_DRAFT,
  editsOf,
  isValidRange,
  type MediaDraft,
  type MediaSource,
} from '@/screens/mediaEditor/mediaDraft';
import { MediaPlayerContext } from '@/screens/mediaEditor/playerContext';
import { RangeList } from '@/screens/mediaEditor/RangeList';
import { SaveParts } from '@/screens/mediaEditor/SaveParts';
import { SoundOptions } from '@/screens/mediaEditor/SoundOptions';
import { SourcePicker } from '@/screens/mediaEditor/SourcePicker';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useEditor } from '@/state/editor';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-md border border-line-subtle bg-surface-2 p-3">
      <span className="font-semibold text-sm">{title}</span>
      {children}
    </section>
  );
}

function Message({ text }: { text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <Icon name="info" size={32} className="text-fg-muted" />
      <p className="max-w-md text-fg-secondary">{text}</p>
    </div>
  );
}

/** The file's address for the player, made while it is the one being edited. */
function useObjectUrl(file: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return file ? url : null;
}

/** The media editor (D-186): one sound or video of the pack, or from the disk, cut into parts,
 *  muted whole or over stretches, its sound taken out, its picture cropped — each part saved
 *  into the open pack as a file of its own, the original left as it was. */
export function MediaEditorScreen({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const pack = useEditor((state) => state.packs.find((each) => each.id === state.activeId));
  const [ffmpeg, setFfmpeg] = useState(true);
  const [source, setSource] = useState<MediaSource | null>(null);
  const [draft, setDraft] = useState<MediaDraft>(EMPTY_DRAFT);
  const [durationMs, setDurationMs] = useState(0);
  const [size, setSize] = useState<FrameSize | null>(null);
  const [cropping, setCropping] = useState(false);
  const player = useRef<HTMLMediaElement | null>(null);
  const url = useObjectUrl(source?.file ?? null);

  useEffect(() => {
    void serverMediaHelper.abilities().then((abilities) => setFfmpeg(abilities.ffmpeg));
  }, []);

  const change = (patch: Partial<MediaDraft>) => setDraft((was) => ({ ...was, ...patch }));
  const edits = useMemo(() => {
    if (!source || durationMs <= 0) return null;
    const ranges = [...draft.parts, ...(draft.sound === 'stretches' ? draft.mutes : [])];
    if (!ranges.every((range) => isValidRange(range, durationMs))) return null;
    return editsOf(source, draft, durationMs);
  }, [source, draft, durationMs]);
  const croppable = Boolean(source?.video && size && !draft.soundOnly);

  const body = !pack ? (
    <Message text={t('mediaEditor.noPack')} />
  ) : !ffmpeg ? (
    <Message text={t('mediaEditor.noFfmpeg')} />
  ) : (
    <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 desk:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-3">
        <Section title={t('mediaEditor.source')}>
          <SourcePicker
            pack={pack}
            chosen={source?.name ?? null}
            onPick={(picked) => {
              setSource(picked);
              setDraft(EMPTY_DRAFT);
              setDurationMs(0);
              setSize(null);
              setCropping(false);
            }}
          />
        </Section>
        {source && url ? (
          <MediaStage
            media={{ url, video: source.video }}
            cropping={
              cropping && croppable
                ? { rect: draft.crop, onChange: (crop) => change({ crop }) }
                : null
            }
            onReady={(duration, frame) => {
              setDurationMs(duration);
              setSize(frame);
            }}
          />
        ) : null}
      </div>
      {source ? (
        <div className="flex flex-col gap-3">
          <Section title={t('mediaEditor.parts')}>
            <span className="text-fg-muted text-xs">{t('mediaEditor.partsHint')}</span>
            <RangeList
              ranges={draft.parts}
              addLabel={t('mediaEditor.addPart')}
              onChange={(parts) => change({ parts })}
            />
          </Section>
          <Section title={t('mediaEditor.sound')}>
            <SoundOptions draft={draft} video={source.video} onChange={change} />
          </Section>
          {croppable && size ? (
            <Section title={t('mediaEditor.crop')}>
              <CropOptions
                size={size}
                cropping={{
                  on: cropping,
                  toggle: (on) => {
                    setCropping(on);
                    if (!on) change({ crop: null });
                  },
                }}
                crop={{ rect: draft.crop, onChange: (crop) => change({ crop }) }}
              />
            </Section>
          ) : null}
          <span className="text-fg-muted text-xs">{t('mediaEditor.keyframeHint')}</span>
          <SaveParts packId={pack.id} source={source} edits={edits} />
        </div>
      ) : null}
    </div>
  );

  return (
    <Screen>
      <ScreenBar>
        <IconButton
          icon="arrow-left"
          label={t('bar.back')}
          variant="quiet"
          size="sm"
          onClick={onClose}
        />
        <Wordmark>S.V.O.Y.A.K</Wordmark>
        <span className="font-semibold text-fg-secondary text-sm">{t('mediaEditor.title')}</span>
        <BarSpacer />
        <ScreenTools />
      </ScreenBar>
      <MediaPlayerContext.Provider value={{ player, durationMs }}>
        {body}
      </MediaPlayerContext.Provider>
    </Screen>
  );
}
