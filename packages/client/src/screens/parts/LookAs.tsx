import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';

/** Whose screen the author looks at a test table through: one button for each. */
export function LookAs<Id extends string | number>({
  screens,
  chosen,
  onChoose,
}: {
  screens: readonly { id: Id; title: string }[];
  chosen: Id;
  onChoose: (id: Id) => void;
}) {
  const { t } = useTranslation();
  return (
    <>
      <span className="text-fg-secondary text-sm">{t('moduleTest.lookAs')}</span>
      {screens.map(({ id, title }) => (
        <Button
          key={id}
          size="sm"
          variant={id === chosen ? 'primary' : 'secondary'}
          aria-pressed={id === chosen}
          onClick={() => onChoose(id)}
        >
          {title}
        </Button>
      ))}
    </>
  );
}
