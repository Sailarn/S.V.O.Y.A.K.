import { normalizationNeeds, offerReasons } from '@svoyak/siq/document';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Screen } from '@/components/Screen';
import { canEditFiles } from '@/lib/editor/fileAccess';
import { useIndexable } from '@/lib/useIndexable';
import { CheckStrip } from '@/screens/editor/CheckStrip';
import { Bar, Notice, Unsupported } from '@/screens/editor/EditorChrome';
import { RestoreDialog, UnsavedDialog } from '@/screens/editor/EditorDialogs';
import { EDITOR_VIEWS, useRememberedView } from '@/screens/editor/editorView';
import { NormalizeDialog } from '@/screens/editor/NormalizeDialog';
import { PackEditingProvider } from '@/screens/editor/PackEditingProvider';
import { PackTabs } from '@/screens/editor/PackTabs';
import { PackToolbar } from '@/screens/editor/PackToolbar';
import { PackTree } from '@/screens/editor/PackTree';
import { SidePanel } from '@/screens/editor/SidePanel';
import { TilesView } from '@/screens/editor/TilesView';
import { useCreatePack } from '@/screens/editor/useCreatePack';
import { useEditorKeys } from '@/screens/editor/useEditorKeys';
import { useLeaveGuard } from '@/screens/editor/useLeaveGuard';
import { isDirty, packFiles, useEditor } from '@/state/editor';

function Editor({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const createPack = useCreatePack();
  const packs = useEditor((state) => state.packs);
  const activeId = useEditor((state) => state.activeId);
  const drafts = useEditor((state) => state.drafts);
  const error = useEditor((state) => state.error);
  const start = useEditor((state) => state.start);
  const open = useEditor((state) => state.open);
  const select = useEditor((state) => state.select);
  const moveTab = useEditor((state) => state.moveTab);
  const close = useEditor((state) => state.close);
  const dismissError = useEditor((state) => state.dismissError);
  const [closing, setClosing] = useState<string | null>(null);
  const [seenUpgrade, setSeenUpgrade] = useState<string[]>([]);
  const [view, setView] = useRememberedView();
  const [panel, setPanel] = useState(false);
  const [normalizing, setNormalizing] = useState<string | null>(null);
  const [offered, setOffered] = useState<string[]>([]);

  useEffect(() => {
    void start();
  }, [start]);
  useEditorKeys();
  useLeaveGuard(packs.some(isDirty));

  const active = packs.find((pack) => pack.id === activeId) ?? null;

  // A pack that needs normalizing is offered it once, when it opens (D-112).
  useEffect(() => {
    if (!active || offered.includes(active.id)) return;
    setOffered((seen) => [...seen, active.id]);
    const reasons = offerReasons(normalizationNeeds(active.history.present, packFiles(active)));
    if (reasons.links || reasons.conversions || reasons.largePictures) setNormalizing(active.id);
  }, [active, offered]);
  const normalizingPack = packs.find((pack) => pack.id === normalizing) ?? null;
  const closingPack = packs.find((pack) => pack.id === closing) ?? null;
  const [draft] = drafts;

  return (
    <Screen>
      <Bar onClose={onClose} />
      <PackTabs
        packs={packs}
        activeId={activeId}
        onNew={createPack}
        onOpen={() => void open()}
        onSelect={select}
        onMove={moveTab}
        onClose={(id) => {
          const pack = packs.find((each) => each.id === id);
          if (pack && isDirty(pack)) setClosing(id);
          else void close(id);
        }}
      />
      {error ? <Notice text={t(`editor.errors.${error}`)} onDismiss={dismissError} /> : null}
      {active ? (
        <>
          <PackToolbar
            pack={active}
            view={view}
            onView={setView}
            panel={panel}
            onPanel={setPanel}
            onNormalize={() => setNormalizing(active.id)}
          />
          {active.file.upgraded && !seenUpgrade.includes(active.id) ? (
            <Notice
              text={t('editor.upgraded')}
              onDismiss={() => setSeenUpgrade((seen) => [...seen, active.id])}
            />
          ) : null}
          <PackEditingProvider pack={active}>
            <div className="flex min-h-0 flex-1">
              {panel ? <SidePanel pack={active} /> : null}
              {view === EDITOR_VIEWS.tree ? (
                <PackTree key={active.id} />
              ) : (
                <TilesView key={active.id} />
              )}
            </div>
          </PackEditingProvider>
          <CheckStrip pack={active} />
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <h1 className="font-bold font-display text-xl tracking-display">
            {t('editor.empty.title')}
          </h1>
          <p className="max-w-md text-fg-secondary">{t('editor.empty.hint')}</p>
          <div className="flex gap-2">
            <Button icon="file-plus" onClick={createPack}>
              {t('editor.new')}
            </Button>
            <Button variant="primary" icon="folder-open" onClick={() => void open()}>
              {t('editor.open')}
            </Button>
          </div>
        </div>
      )}
      {closingPack ? <UnsavedDialog pack={closingPack} onDone={() => setClosing(null)} /> : null}
      {!closingPack && draft ? <RestoreDialog draft={draft} /> : null}
      {normalizingPack ? (
        <NormalizeDialog pack={normalizingPack} onClose={() => setNormalizing(null)} />
      ) : null}
    </Screen>
  );
}

/** The pack editor (D-109…D-117): SIQuester's layout in the game's design. */
export function EditorScreen({ onClose }: { onClose: () => void }) {
  useIndexable(false);
  return canEditFiles() ? <Editor onClose={onClose} /> : <Unsupported onClose={onClose} />;
}
