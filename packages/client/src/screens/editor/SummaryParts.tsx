import {
  type ContentPlace,
  contentItemsAt,
  itemView,
  optionLabels,
  type QuestionSettings,
  type XmlElement,
} from '@svoyak/siq/document';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { SlashedText } from '@/components/core/SlashedText';
import { detectLanguage } from '@/i18n/languages';
import { cn } from '@/lib/cn';
import { LinkedMedia, MediaPreview } from '@/screens/editor/media';
import { usePack } from '@/screens/editor/packEditing';
import { pointPicture, rightRing } from '@/screens/editor/pointSpot';
import { usePackModule } from '@/screens/editor/usePackModule';
import { WithPicture } from '@/screens/editor/WithPicture';
import { RevealedPoint } from '@/screens/game/RevealedPoint';

// The pieces a question's summary is read in (D-126).

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold font-ui text-fg-secondary text-xs">{title}</h3>
      {children}
    </section>
  );
}

/** A place's content as it reads: texts, pictures, sounds and videos in order. */
export function ContentView({ question, place }: { question: XmlElement; place: ContentPlace }) {
  const { t } = useTranslation();
  return (
    <>
      {contentItemsAt(question, place)
        .map(itemView)
        .map((view, index) => {
          // An item is its place in the content; two may read the same.
          const key = index;
          if (view.kind === 'text') {
            return (
              <p key={key} className="whitespace-pre-wrap wrap-anywhere text-fg">
                {view.value}
              </p>
            );
          }
          if (!view.inPack) {
            return (
              <div key={key} className="flex flex-col gap-2">
                <p className="break-all text-amber-300 text-sm">
                  {t('editor.question.link', { url: view.value })}
                </p>
                <LinkedMedia kind={view.kind} url={view.value} />
              </div>
            );
          }
          return <MediaPreview key={key} kind={view.kind} name={view.value} zoomable />;
        })}
    </>
  );
}

export function Lines({ lines, className }: { lines: string[]; className: string }) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((line, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: two answers may read the same
        <li key={index} className={cn('wrap-anywhere', className)}>
          <SlashedText text={line} />
        </li>
      ))}
    </ul>
  );
}

/** A point question's answer: its picture with the spot pinned and ringed, as the host sees
 *  it in a game, and the numbers under it. */
function RightSpot({ question, settings }: { question: XmlElement; settings: QuestionSettings }) {
  const { t } = useTranslation();
  const ring = rightRing(settings);
  const { x, y, tolerance } = ring;
  const picture = pointPicture(question);
  return (
    <>
      {picture ? (
        <WithPicture picture={picture}>
          {(url) => (
            <div className="flex h-64 flex-col">
              <RevealedPoint url={url} markers={[{ x, y, tone: 'right' }]} ring={ring} />
            </div>
          )}
        </WithPicture>
      ) : null}
      <p className="text-fg-muted text-sm">
        {t('editor.summary.spot', { x, y, deviation: tolerance })}
      </p>
    </>
  );
}

/** The right answer, as the question is answered: in words, by an option, or by a spot. */
export function RightAnswer({
  question,
  settings,
}: {
  question: XmlElement;
  settings: QuestionSettings;
}) {
  if (settings.answerType === 'select') {
    return (
      <ul className="flex flex-col gap-2">
        {optionLabels(question).map((label) => {
          const right = settings.right.includes(label);
          return (
            <li key={label} className="flex items-start gap-3">
              <span className={right ? 'font-bold text-green-400' : 'text-fg-muted'}>
                {label}
                {right ? <Icon name="check" size={14} className="ml-1 inline" /> : null}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <ContentView question={question} place={['answerOptions', label]} />
              </div>
            </li>
          );
        })}
      </ul>
    );
  }
  if (settings.answerType === 'point') {
    return <RightSpot question={question} settings={settings} />;
  }
  return <Lines lines={settings.right} className="font-semibold text-green-400" />;
}

/** The module a cell is played by, at a glance: its name, what it is, how it looks. */
export function ModuleSummary({ moduleRef }: { moduleRef: string }) {
  const { t, i18n } = useTranslation();
  const { packId } = usePack();
  const read = usePackModule(packId, moduleRef);
  if (!read) return null;
  if (!read.ok) {
    return (
      <p className="text-amber-300 text-sm">{t('editor.module.broken', { ref: moduleRef })}</p>
    );
  }
  const { manifest, screenshot } = read.bundle;
  const language = detectLanguage([i18n.language]);
  return (
    <Section title={t('editor.summary.module')}>
      <p className="font-semibold text-fg">
        {manifest.name[language]}
        <span className="ml-2 font-mono text-fg-muted text-xs">{manifest.version}</span>
      </p>
      {manifest.description ? (
        <p className="whitespace-pre-wrap text-fg-secondary text-sm">
          {manifest.description[language]}
        </p>
      ) : null}
      {screenshot ? (
        <img
          src={screenshot}
          alt={t('editor.summary.screenshot')}
          className="max-h-80 w-fit max-w-full rounded-md border border-line-subtle object-contain"
        />
      ) : null}
    </Section>
  );
}
