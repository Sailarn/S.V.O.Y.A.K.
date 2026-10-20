import { normalizationNeeds, offerReasons } from '@svoyak/siq/document';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { IconButton } from '@/components/core/IconButton';
import { BarSpacer, Screen, ScreenBar, Wordmark } from '@/components/Screen';
import { canEditFiles } from '@/lib/editor/fileAccess';
import { useIndexable } from '@/lib/useIndexable';
import { ROUTES } from '@/routes';
import { CheckStrip } from '@/screens/editor/CheckStrip';
import { RestoreDialog, UnsavedDialog } from '@/screens/editor/EditorDialogs';
import { NormalizeDialog } from '@/screens/editor/NormalizeDialog';
import { newPackDetails } from '@/screens/editor/newPackDetails';
import { PackEditingProvider } from '@/screens/editor/PackEditingProvider';
import { PackTabs } from '@/screens/editor/PackTabs';
import { type EditorView, PackToolbar } from '@/screens/editor/PackToolbar';
import { PackTree } from '@/screens/editor/PackTree';
import { SidePanel } from '@/screens/editor/SidePanel';
import { TilesView } from '@/screens/editor/TilesView';
import { useEditorKeys } from '@/screens/editor/useEditorKeys';
import { useLeaveGuard } from '@/screens/editor/useLeaveGuard';
import { ScreenTools } from '@/screens/parts/ScreenTools';
import { useAccount } from '@/state/account';
import { isDirty, packFiles, useEditor } from '@/state/editor';

function Bar({ onClose, children }: { onClose: () => void; children?: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <ScreenBar>
      <IconButton
        icon="arrow-left"
        label={t('bar.back')}
        variant="quiet"
        size="sm"
        onClick={onClose}
      />
      <Wordmark>S.V.O.Y.A.K</Wordmark>
      <span className="font-semibold text-fg-secondary text-sm">{t('editor.title')}</span>
      {children}
      <BarSpacer />
      <Button
        size="sm"
        variant="ghost"
        icon="play"
        onClick={() => void navigate(ROUTES.moduleTest)}
      >
        {t('moduleTest.title')}
      </Button>
      <ScreenTools />
    </ScreenBar>
  );
}

/** A browser that can't open files on disk: the editor's whole screen says so (D-109). */
function Unsupported({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen>
      <Bar onClose={onClose} />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <Icon name="info" size={32} className="text-fg-muted" />
        <h1 className="font-bold font-display text-xl tracking-display">
          {t('editor.unsupported.title')}
        </h1>
        <p className="max-w-md text-fg-secondary">{t('editor.unsupported.hint')}</p>
      </div>
    </Screen>
  );
}

function Notice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-line-subtle bg-surface-3 px-4 py-2 text-fg-secondary text-sm">
      <Icon name="info" size={16} />
      <span className="flex-1">{text}</span>
      <IconButton
        icon="x"
        size="sm"
        variant="quiet"
        label={t('editor.dismiss')}
        onClick={onDismiss}
      />
    </div>
  );
}

/** «Новий»: a pack in SIGame's standard shape, its words in the app's language, its author
 *  the person's profile name (D-119). */
function useCreatePack(): () => void {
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

const VIEW_KEY = 'svoyak.editorView';

/** The editor's view, tiles first, as this device last left it (D-124). Storage can be
 *  refused: then it is tiles each time. */
function useRememberedView(): [EditorView, (view: EditorView) => void] {
  const [view, setView] = useState<EditorView>(() => {
    try {
      return window.localStorage.getItem(VIEW_KEY) === 'tree' ? 'tree' : 'tiles';
    } catch {
      return 'tiles';
    }
  });
  const remember = (next: EditorView) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Not kept past this page; the view still changes.
    }
  };
  return [view, remember];
}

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
              {view === 'tree' ? <PackTree key={active.id} /> : <TilesView key={active.id} />}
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
