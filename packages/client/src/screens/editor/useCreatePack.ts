import { useTranslation } from 'react-i18next';
import { newPackDetails } from '@/screens/editor/newPackDetails';
import { useAccount } from '@/state/account';
import { useEditor } from '@/state/editor';

/** «Новий»: a pack in SIGame's standard shape, its words in the app's language, its author
 *  the person's profile name (D-119). */
export function useCreatePack(): () => void {
  const { t, i18n } = useTranslation();
  const create = useEditor((state) => state.create);
  const author = useAccount((state) => state.account?.name ?? '');
  return () =>
    void create(
      newPackDetails({
        translate: (key, values) => t(key, values),
        author,
        language: i18n.language,
        now: new Date(),
        id: crypto.randomUUID(),
      }),
    );
}
