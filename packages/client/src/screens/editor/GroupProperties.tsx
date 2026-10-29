import {
  FINAL_ROUND_TYPE,
  type ItemPath,
  isFinalRound,
  isSequentialTheme,
  STANDARD_SHAPE,
  themeQuestionOf,
  withOptionalAttribute,
  withRoundPrices,
  withSequentialTheme,
  withThemePrices,
  withThemeQuestion,
} from '@svoyak/siq/document';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/core/Icon';
import { Switch } from '@/components/forms/Switch';
import { CommitField, PricesForm } from '@/screens/editor/fields';
import { ItemInfoFields, NameField } from '@/screens/editor/itemParts';
import { useItem, usePack } from '@/screens/editor/packEditing';

/** SIGame's prices for a round: 100 and up by 100 in the first, 200 by 200 in the second,
 *  and so on — where the prices form starts for a round or a theme in it. */
function roundPriceStep(path: ItemPath): number {
  return STANDARD_SHAPE.basePrice * ((path[0] ?? 0) + 1);
}

/** The theme's question (D-129): the line its questions with only media are asked with. */
function ThemeQuestionField({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { document, change } = usePack();
  const theme = useItem(path);
  const line = theme ? themeQuestionOf(theme) : '';
  return (
    <div className="flex flex-col gap-1">
      <CommitField
        key={line}
        label={t('editor.tree.themeQuestion')}
        value={line}
        onCommit={(value) => change(withThemeQuestion(document, path, value))}
      />
      <p className="text-fg-muted text-xs">{t('editor.tree.themeQuestionHint')}</p>
    </div>
  );
}

/** The lock beside a theme played in order (D-128), in the tree and the tiles. */
export function SequentialMark() {
  const { t } = useTranslation();
  return (
    <span role="img" aria-label={t('editor.tree.sequential')} title={t('editor.tree.sequential')}>
      <Icon name="lock" size={14} className="shrink-0 text-gold-400" />
    </span>
  );
}

/** A theme's properties: its name, its questions' prices, its info. */
export function ThemeProperties({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { document, change, changeItem } = usePack();
  const theme = useItem(path);
  return (
    <>
      <NameField path={path} label={t('editor.tree.themeName')} />
      <ThemeQuestionField path={path} />
      <div className="flex flex-col gap-1">
        <Switch
          label={t('editor.tree.sequential')}
          checked={theme !== undefined && isSequentialTheme(theme)}
          onChange={(sequential) => change(withSequentialTheme(document, path, sequential))}
        />
        <p className="text-fg-muted text-xs">{t('editor.tree.sequentialHint')}</p>
      </div>
      <PricesForm
        initial={roundPriceStep(path)}
        onApply={(base, step) =>
          changeItem(path, (element) => withThemePrices(element, base, step))
        }
      />
      <ItemInfoFields path={path} />
    </>
  );
}

/** A round's properties: its name, whether it is the final, its prices, its info. */
export function RoundProperties({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { changeItem } = usePack();
  const round = useItem(path);
  const final = round !== undefined && isFinalRound(round);
  return (
    <>
      <NameField path={path} label={t('editor.tree.roundName')} />
      <Switch
        label={t('editor.tree.finalRound')}
        checked={final}
        onChange={(isFinal) =>
          changeItem(path, (element) =>
            withOptionalAttribute(element, 'type', isFinal ? FINAL_ROUND_TYPE : ''),
          )
        }
      />
      <PricesForm
        initial={roundPriceStep(path)}
        onApply={(base, step) =>
          changeItem(path, (element) => withRoundPrices(element, base, step))
        }
      />
      <ItemInfoFields path={path} />
    </>
  );
}
