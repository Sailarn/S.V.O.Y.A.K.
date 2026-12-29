import {
  type ItemPath,
  kindOfPath,
  mediaPath,
  moduleCellOf,
  withModuleCell,
} from '@svoyak/siq/document';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { detectLanguage } from '@/i18n/languages';
import { detailsOfFileName, readSongDetails } from '@/lib/media/songDetails';
import { SelectField } from '@/screens/editor/fields';
import { emptyOf, type FormSchema, localizedSchema } from '@/screens/editor/formSchema';
import { useItem, usePack } from '@/screens/editor/packEditing';
import { SchemaField } from '@/screens/editor/SchemaForm';
import { type PackAudio, PackAudioContext } from '@/screens/editor/songFields';
import { usePackModule } from '@/screens/editor/usePackModule';
import { ModuleDrop } from '@/screens/modules/ModuleDrop';
import { packFiles, packModule, packModules, useEditor } from '@/state/editor';

/** Which module plays the question, if any (D-153): «Звичайне питання» or one of the pack's
 *  modules — and a way to add one to the pack. A module cell is edited in its module's own
 *  forms, drawn from its schema (§8). */
export function ModuleCellFields({ path }: { path: ItemPath }) {
  const { t, i18n } = useTranslation();
  const language = detectLanguage([i18n.language]);
  const { document, change, packId, media } = usePack();
  const pack = useEditor((state) => state.packs.find((each) => each.id === packId));
  const addModule = useEditor((state) => state.addModule);
  const question = useItem(path);
  const cell = question ? moduleCellOf(question) : null;
  const read = usePackModule(packId, cell?.ref ?? null);
  const [adding, setAdding] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  if (!pack) return null;
  const refs = packModules(pack);
  const audio: PackAudio = {
    names: packFiles(pack)
      .filter((file) => kindOfPath(file.path) === 'audio')
      .map((file) => file.path.slice(file.path.indexOf('/') + 1)),
    details: async (name) => {
      const file = await media.file(mediaPath('audio', name));
      return file ? readSongDetails(file, name) : detailsOfFileName(name);
    },
  };

  /** The question played by `ref`, filled with the module's example and its defaults. */
  const choose = async (ref: string) => {
    if (ref === '') {
      change(withModuleCell(document, path, null));
      return;
    }
    // The pack as it is now: a module added a moment ago is not in the one this render saw.
    const current = useEditor.getState().packs.find((each) => each.id === packId) ?? pack;
    const chosen = await packModule(current, ref);
    if (!chosen.ok) return;
    const { manifest } = chosen.bundle;
    change(
      withModuleCell(document, path, {
        ref,
        content: manifest.example ?? emptyOf(manifest.content as FormSchema),
        settings: emptyOf(manifest.settings as FormSchema),
      }),
    );
  };

  const add = async (files: Promise<Map<string, Uint8Array>>) => {
    const added = await addModule(packId, await files);
    if (!added.ok) {
      setProblems(added.problems);
      return;
    }
    setProblems([]);
    setAdding(false);
    await choose(added.ref);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <SelectField
            label={t('editor.module.playedBy')}
            value={cell?.ref ?? ''}
            options={[
              { value: '', label: t('editor.module.ordinary') },
              ...refs.map((ref) => ({ value: ref, label: ref })),
            ]}
            onChange={(ref) => void choose(ref)}
          />
        </div>
        <Button icon="plus" onClick={() => setAdding((open) => !open)}>
          {t('editor.module.add')}
        </Button>
      </div>
      {adding ? <ModuleDrop onFiles={(files) => void add(files)} /> : null}
      {problems.length > 0 ? (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-red-300 text-sm">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}
      {cell && read && !read.ok ? (
        <p className="text-amber-300 text-sm">{t('editor.module.broken', { ref: cell.ref })}</p>
      ) : null}
      {cell && read?.ok ? (
        <PackAudioContext.Provider value={audio}>
          <span className="sv-label">{t('editor.module.content')}</span>
          <SchemaField
            label={t('editor.module.content')}
            schema={localizedSchema(read.bundle.manifest.content, language)}
            value={cell.content}
            onChange={(content) => change(withModuleCell(document, path, { ...cell, content }))}
          />
          <span className="sv-label">{t('editor.module.settings')}</span>
          <SchemaField
            label={t('editor.module.settings')}
            schema={localizedSchema(read.bundle.manifest.settings, language)}
            value={cell.settings}
            onChange={(settings) => change(withModuleCell(document, path, { ...cell, settings }))}
          />
        </PackAudioContext.Provider>
      ) : null}
    </div>
  );
}
