import { normalizationNeeds, offerReasons, outlineOf } from '@svoyak/siq/document';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { fileSize } from '@/lib/editor/fileSize';
import { serverMediaHelper } from '@/lib/editor/mediaHelper';
import { type NormalizeResult, runNormalize } from '@/lib/editor/normalize';
import { shrinkPicture } from '@/lib/editor/shrinkPicture';
import { useEscapeKey } from '@/lib/useEscapeKey';
import { placeLabel } from '@/screens/editor/place';
import { type EditorPack, mediaFile, packFiles, useEditor } from '@/state/editor';

type Phase =
  | { name: 'ready' }
  | { name: 'running'; done: number; total: number }
  | { name: 'done'; result: NormalizeResult };

/** The report of a finished run: what changed, how much smaller, what failed and where. */
function Report({ result }: { result: NormalizeResult }) {
  const { t, i18n } = useTranslation();
  const outline = useMemo(() => outlineOf(result.document), [result.document]);
  const count = (outcome: string) => result.steps.filter((step) => step.outcome === outcome).length;
  const saved = result.steps.reduce((total, step) => total + step.savedBytes, 0);
  const failures = result.steps.filter((step) => step.outcome === 'failed');
  const words = {
    pack: t('editor.check.pack'),
    files: t('editor.check.files'),
    untitled: t('editor.tree.untitled'),
  };
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="text-fg-secondary">
        {t('editor.normalize.summary', {
          done: count('done'),
          unchanged: count('unchanged'),
          skipped: count('skipped'),
          failed: count('failed'),
        })}
      </p>
      {saved !== 0 ? (
        <p className="text-fg-secondary">
          {saved > 0
            ? t('editor.normalize.smaller', { size: fileSize(saved, i18n.language) })
            : t('editor.normalize.bigger', { size: fileSize(-saved, i18n.language) })}
        </p>
      ) : null}
      {failures.length ? (
        <>
          <p className="font-semibold text-amber-300">{t('editor.normalize.failures')}</p>
          <ul className="max-h-40 overflow-y-auto">
            {failures.map((step) => {
              const what = step.need.kind === 'download' ? step.need.url : step.need.path;
              const place = step.need.kind === 'download' ? (step.need.places[0] ?? null) : null;
              return (
                <li key={what} className="text-fg-secondary">
                  <span className="text-fg-muted">{placeLabel(outline, place, words)}</span> —{' '}
                  {what}: {step.reason}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      <p className="text-fg-muted text-xs">{t('editor.normalize.undoHint')}</p>
    </div>
  );
}

/** D-112's «Normalize»: the reasons, the run with its progress and cancel, then the report. */
export function NormalizeDialog({ pack, onClose }: { pack: EditorPack; onClose: () => void }) {
  const { t } = useTranslation();
  const addMedia = useEditor((state) => state.addMedia);
  const applyNormalized = useEditor((state) => state.applyNormalized);
  const [phase, setPhase] = useState<Phase>({ name: 'ready' });
  const [ffmpeg, setFfmpeg] = useState(true);
  const cancel = useRef<AbortController | null>(null);
  const document = pack.history.present;
  const needs = useMemo(() => normalizationNeeds(document, packFiles(pack)), [document, pack]);
  const reasons = offerReasons(needs);
  const checksVideo = needs.some((need) => need.kind === 'convert' && need.ifNeeded);

  useEffect(() => {
    void serverMediaHelper.abilities().then((abilities) => setFfmpeg(abilities.ffmpeg));
  }, []);

  const close = () => {
    cancel.current?.abort();
    onClose();
  };
  useEscapeKey(close);

  const start = async () => {
    const controller = new AbortController();
    cancel.current = controller;
    const result = await runNormalize(
      document,
      needs,
      {
        helper: serverMediaHelper,
        canConvert: ffmpeg,
        shrink: shrinkPicture,
        file: (path) => mediaFile(pack, path),
        add: (kind, file) => addMedia(pack.id, kind, file),
      },
      (done, total) => setPhase({ name: 'running', done, total }),
      controller.signal,
    );
    if (!result) {
      setPhase({ name: 'ready' });
      return;
    }
    applyNormalized(pack.id, result);
    setPhase({ name: 'done', result });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('editor.normalize.title')}
      className="fixed inset-0 z-50 flex items-center justify-center"
    >
      <button
        type="button"
        aria-label={t('editor.normalize.cancel')}
        className="absolute inset-0 bg-(--scrim)"
        onClick={close}
      />
      <div className="relative flex w-full max-w-lg flex-col gap-3 rounded-lg border border-line-strong bg-surface-2 p-4 shadow-3">
        <h2 className="font-bold font-display text-lg tracking-display">
          {t('editor.normalize.title')}
        </h2>
        {phase.name === 'ready' ? (
          needs.length === 0 ? (
            <p className="text-fg-secondary text-sm">{t('editor.normalize.nothing')}</p>
          ) : (
            <div className="flex flex-col gap-1 text-fg-secondary text-sm">
              <p>{t('editor.normalize.intro')}</p>
              <ul className="list-disc pl-5">
                {reasons.links ? (
                  <li>{t('editor.normalize.links', { count: reasons.links })}</li>
                ) : null}
                {reasons.conversions ? (
                  <li>{t('editor.normalize.conversions', { count: reasons.conversions })}</li>
                ) : null}
                {reasons.largePictures ? (
                  <li>{t('editor.normalize.largePictures', { count: reasons.largePictures })}</li>
                ) : null}
              </ul>
              {checksVideo ? (
                <p className="text-fg-muted">{t('editor.normalize.checkVideo')}</p>
              ) : null}
              {ffmpeg ? null : <p className="text-amber-300">{t('editor.normalize.noFfmpeg')}</p>}
            </div>
          )
        ) : null}
        {phase.name === 'running' ? (
          <div className="flex flex-col gap-2">
            <progress max={phase.total} value={phase.done} className="w-full" />
            <p className="text-center font-mono text-fg-muted text-sm">
              {t('editor.normalize.progress', { done: phase.done, total: phase.total })}
            </p>
          </div>
        ) : null}
        {phase.name === 'done' ? <Report result={phase.result} /> : null}
        <div className="flex justify-end gap-2">
          {phase.name === 'ready' ? (
            <>
              <Button variant="ghost" size="lg" onClick={close}>
                {t('editor.normalize.later')}
              </Button>
              {needs.length ? (
                <Button variant="primary" size="lg" onClick={() => void start()}>
                  {t('editor.normalize.start')}
                </Button>
              ) : null}
            </>
          ) : null}
          {phase.name === 'running' ? (
            <Button variant="ghost" size="lg" onClick={() => cancel.current?.abort()}>
              {t('editor.normalize.cancel')}
            </Button>
          ) : null}
          {phase.name === 'done' ? (
            <Button variant="primary" size="lg" onClick={onClose}>
              {t('editor.normalize.close')}
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
