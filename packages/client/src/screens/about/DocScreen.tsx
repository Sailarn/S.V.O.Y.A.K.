import { Trans, useTranslation } from 'react-i18next';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import {
  DOC_LINKS,
  type DocPage,
  type DocSection,
  type ThirdPartyPart,
} from '@/screens/about/docPage';
import { ScreenTools } from '@/screens/parts/ScreenTools';

const LINK_CLASS = 'text-gold-400 underline underline-offset-2 hover:text-gold-300';

/** The tags a page's translations may use: bold, and the page's named links. */
const MARKUP = {
  b: <strong className="font-semibold text-fg" />,
  ...Object.fromEntries(
    Object.entries(DOC_LINKS).map(([tag, url]) => [
      tag,
      // biome-ignore lint/a11y/useAnchorContent: Trans puts the translated words inside.
      <a key={tag} href={url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS} />,
    ]),
  ),
};

/** A page of plain reading, the same on both layouts: one readable column. */
export function DocScreen({ page, onBack }: { page: DocPage; onBack: () => void }) {
  const { t } = useTranslation();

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
        <Wordmark>{t(`${page.id}.title`)}</Wordmark>
        <BarSpacer />
        <ScreenTools />
      </ScreenBar>

      <article className="mx-auto flex w-full max-w-170 min-w-0 flex-col gap-8 overflow-y-auto px-6 py-8 phone:gap-6 phone:p-4 phone:pb-10">
        {page.sections.map((section) => (
          <Section key={section.id} keyPrefix={`${page.id}.${section.id}`} section={section} />
        ))}
      </article>
    </Screen>
  );
}

function Section({ keyPrefix, section }: { keyPrefix: string; section: DocSection }) {
  const { t } = useTranslation();
  const line = (key: string) => <Trans i18nKey={`${keyPrefix}.${key}`} components={MARKUP} />;

  return (
    <section className="flex flex-col gap-3 text-base/[1.65] text-fg-secondary phone:text-sm/[1.6]">
      <h2 className="font-display text-lg font-bold tracking-display text-fg phone:text-md">
        {t(`${keyPrefix}.title`)}
      </h2>
      {section.text?.map((key) => (
        <p key={key}>{line(key)}</p>
      ))}
      {section.steps ? (
        <ol className="flex list-decimal flex-col gap-2 pl-6 marker:font-semibold marker:text-gold-400">
          {section.steps.map((key) => (
            <li key={key}>{line(key)}</li>
          ))}
        </ol>
      ) : null}
      {section.points ? (
        <ul className="flex list-disc flex-col gap-2 pl-6 marker:text-fg-muted">
          {section.points.map((key) => (
            <li key={key}>{line(key)}</li>
          ))}
        </ul>
      ) : null}
      {section.parts ? <Parts parts={section.parts} /> : null}
    </section>
  );
}

function Parts({ parts }: { parts: readonly ThirdPartyPart[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 phone:grid-cols-1">
      {parts.map((part) => (
        <li key={part.name} className="flex min-w-0 items-baseline gap-2">
          <a href={part.url} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
            {part.name}
          </a>
          <span className="shrink-0 font-mono text-2xs text-fg-muted">{part.licence}</span>
        </li>
      ))}
    </ul>
  );
}
