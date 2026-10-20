import { type ItemPath, moduleCellOf, withModuleCell } from '@svoyak/siq/document';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import type { BundleRead } from '@/lib/modules/bundle';
import { SelectField } from '@/screens/editor/fields';
import { useItem, usePack } from '@/screens/editor/packEditing';
import { emptyOf, type FormSchema, SchemaField } from '@/screens/editor/SchemaForm';
import { ModuleDrop } from '@/screens/modules/ModuleDrop';
import { packModule, packModules, useEditor } from '@/state/editor';

/** The pack's module `ref`, read and checked — null while it is being read. */
function useModule(packId: string, ref: string | null): BundleRead | null {
  const pack = useEditor((state) => state.packs.find((each) => each.id === packId));
  const [read, setRead] = useState<BundleRead | null>(null);
  useEffect(() => {
    setRead(null);
    if (!pack || !ref) return;
    let current = true;
    void packModule(pack, ref).then((loaded) => {
      if (current) setRead(loaded);
    });
    return () => {
      current = false;
    };
  }, [pack, ref]);
  return read;
}

/** Which module plays the question, if any (D-153): «Звичайне питання» or one of the pack's
 *  modules — and a way to add one to the pack. A module cell is edited in its module's own
 *  forms, drawn from its schema (§8). */
export function ModuleCellFields({ path }: { path: ItemPath }) {
  const { t } = useTranslation();
  const { document, change, packId } = usePack();
  const pack = useEditor((state) => state.packs.find((each) => each.id === packId));
  const addModule = useEditor((state) => state.addModule);
  const question = useItem(path);
  const cell = question ? moduleCellOf(question) : null;
  const read = useModule(packId, cell?.ref ?? null);
  const [adding, setAdding] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  if (!pack) return null;
  const refs = packModules(pack);

  /** The question played by `ref`, filled with the module's example and its defaults. */
  const choose = async (ref: string) => {
    if (ref === '') {
      change(withModuleCell(document, path, null));
      return;
    }
    const chosen = await packModule(pack, ref);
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
        <>
          <span className="sv-label">{t('editor.module.content')}</span>
          <SchemaField
            label={t('editor.module.content')}
            schema={read.bundle.manifest.content as FormSchema}
            value={cell.content}
            onChange={(content) => change(withModuleCell(document, path, { ...cell, content }))}
          />
          <span className="sv-label">{t('editor.module.settings')}</span>
          <SchemaField
            label={t('editor.module.settings')}
            schema={read.bundle.manifest.settings as FormSchema}
            value={cell.settings}
            onChange={(settings) => change(withModuleCell(document, path, { ...cell, settings }))}
          />
        </>
      ) : null}
    </div>
  );
}
