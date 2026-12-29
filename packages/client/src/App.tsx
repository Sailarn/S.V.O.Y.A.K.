import { Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router';
import { preloadLanguages } from '@/i18n';
import { installDiagnostics } from '@/lib/diagnostics';
import { lazyScreen } from '@/lib/lazyScreen';
import { useMenuMusic } from '@/lib/sound/useGameSounds';
import { checkWhenPageReturns, connection } from '@/net/connection';
import { packRoute, ROUTES, roomRoute } from '@/routes';
import { DocScreen } from '@/screens/about/DocScreen';
import { ABOUT_PAGE, GUIDE_PAGE } from '@/screens/about/pages';
import { EntryScreen } from '@/screens/EntryScreen';
import { JoinScreen } from '@/screens/JoinScreen';
import { MyGamesScreen } from '@/screens/MyGamesScreen';
import { NewGameScreen } from '@/screens/NewGameScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { useAccount } from '@/state/account';
import { useNavigation } from '@/state/navigation';
import { useRoom } from '@/state/room';
import { roomToRejoin } from '@/state/roomMemory';

// What the first screen does not need loads apart from it (D-175): the game and the pack
// inspector are preloaded once the app is up, the editor — a computer's, rarely opened —
// only when it is opened.
const Game = lazyScreen(() => import('@/screens/game/GameScreen').then((part) => part.GameScreen));
const PackInspector = lazyScreen(() =>
  import('@/screens/inspector/PackInspectorScreen').then((part) => part.PackInspectorScreen),
);
const Editor = lazyScreen(() =>
  import('@/screens/editor/EditorScreen').then((part) => part.EditorScreen),
);
const ModuleTest = lazyScreen(() =>
  import('@/screens/editor/ModuleTestScreen').then((part) => part.ModuleTestScreen),
);
const MediaEditor = lazyScreen(() =>
  import('@/screens/mediaEditor/MediaEditorScreen').then((part) => part.MediaEditorScreen),
);

function ProfileRoute({ mode }: { mode: 'first' | 'edit' }) {
  const navigate = useNavigate();
  return <ProfileScreen mode={mode} onDone={() => void navigate(ROUTES.entry)} />;
}

/** Someone who opened a room link with no profile yet fills it in and carries on to that
 *  room — not to the menu. The path never changes; the account appearing re-renders it. */
function FirstProfileRoute() {
  return <ProfileScreen mode="first" onDone={() => undefined} />;
}

function NewGameRoute() {
  const navigate = useNavigate();
  return <NewGameScreen onClose={() => void navigate(ROUTES.entry)} />;
}

function MyGamesRoute() {
  const navigate = useNavigate();
  return <MyGamesScreen onClose={() => void navigate(ROUTES.entry)} />;
}

function AboutRoute() {
  const navigate = useNavigate();
  return <DocScreen page={ABOUT_PAGE} onBack={() => void navigate(ROUTES.entry)} />;
}

function GuideRoute() {
  const navigate = useNavigate();
  return <DocScreen page={GUIDE_PAGE} onBack={() => void navigate(ROUTES.entry)} />;
}

function EditorRoute() {
  const navigate = useNavigate();
  return <Editor.Screen onClose={() => void navigate(ROUTES.entry)} />;
}

function ModuleTestRoute() {
  const navigate = useNavigate();
  return <ModuleTest.Screen onClose={() => void navigate(ROUTES.editor)} />;
}

function MediaEditorRoute() {
  const navigate = useNavigate();
  return <MediaEditor.Screen onClose={() => void navigate(ROUTES.editor)} />;
}

/** The inspector opens from New game and from a room, so it goes back to whichever one
 *  sent it — remembered when it was opened, never guessed from history. */
function PackRoute() {
  const navigate = useNavigate();
  const { packId } = useParams();
  const back = useNavigation((state) => state.backFrom(ROUTES.pack));

  if (!packId) return <Navigate to={ROUTES.newGame} replace />;
  return <PackInspector.Screen packId={packId} onClose={() => void navigate(back)} />;
}

/** A room link only walks straight in when this browser holds a place in that room and
 *  has not left it. Anybody else is asked who they are. */
function RoomRoute() {
  const navigate = useNavigate();
  const { roomId } = useParams();
  const room = useRoom((state) => state.room);
  const leave = useRoom((state) => state.leave);
  const join = useRoom((state) => state.join);
  const status = useRoom((state) => state.status);
  const removed = useRoom((state) => state.removedRoomId);
  const kickedFrom = useRoom((state) => state.kickedFromRoomId);
  const rememberOpener = useNavigation((state) => state.rememberOpener);

  // What this browser remembers is read inside the effect, at the moment it runs: a value
  // read during render is stale the instant somebody leaves, and re-joining them on the
  // way out is how the back button stopped working.
  useEffect(() => {
    if (!roomId || status !== 'idle') return;
    const memory = roomToRejoin(roomId);
    if (memory) join({ roomId, role: memory.role });
  }, [roomId, status, join]);

  // A closed game takes everyone back to the front door, rather than leaving them
  // looking at a room that no longer exists.
  useEffect(() => {
    if (roomId && removed === roomId) void navigate(ROUTES.entry, { replace: true });
  }, [roomId, removed, navigate]);

  // Somebody the host sent out goes back to the list, where the reason is waiting.
  useEffect(() => {
    if (roomId && kickedFrom === roomId) void navigate(ROUTES.join, { replace: true });
  }, [roomId, kickedFrom, navigate]);

  if (!roomId) return <Navigate to={ROUTES.entry} replace />;
  if (!room || room.roomId !== roomId) return <JoinRoute roomId={roomId} />;

  return (
    <Game.Screen
      room={room}
      onLeave={() => {
        leave();
        void navigate(ROUTES.join);
      }}
      onOpenPack={(packId) => {
        rememberOpener(ROUTES.pack, roomRoute(roomId));
        void navigate(packRoute(packId));
      }}
    />
  );
}

function JoinRoute({ roomId }: { roomId?: string }) {
  const navigate = useNavigate();
  const room = useRoom((state) => state.room);

  useEffect(() => {
    if (room) void navigate(roomRoute(room.roomId));
  }, [room, navigate]);

  return <JoinScreen roomId={roomId} onClose={() => void navigate(ROUTES.entry)} />;
}

function SettingsRoute() {
  const navigate = useNavigate();
  const back = useNavigation((state) => state.backFrom(ROUTES.settings));
  return <SettingsScreen onBack={() => void navigate(back)} />;
}

export function App() {
  const account = useAccount((state) => state.account);
  // The menus and the lobby have their music; a game under way does not (D-89).
  const gameOn = useRoom((state) => state.room?.game != null);
  useMenuMusic(!gameOn);

  useEffect(() => {
    connection.connect();
    const stopChecking = checkWhenPageReturns(connection);
    const stopDiagnostics = installDiagnostics();
    return () => {
      stopChecking();
      stopDiagnostics();
      connection.close();
    };
  }, []);

  useEffect(() => {
    Game.preload();
    PackInspector.preload();
    preloadLanguages();
  }, []);

  // Someone with no profile yet gets the profile screen first, whatever they opened.
  if (!account) {
    return (
      <Routes>
        <Route path={ROUTES.settings} element={<SettingsRoute />} />
        <Route path="*" element={<FirstProfileRoute />} />
      </Routes>
    );
  }

  return (
    <Suspense fallback={null}>
      <Routes>
        <Route path={ROUTES.entry} element={<EntryScreen />} />
        <Route path={ROUTES.profile} element={<ProfileRoute mode="edit" />} />
        <Route path={ROUTES.newGame} element={<NewGameRoute />} />
        <Route path={ROUTES.pack} element={<PackRoute />} />
        <Route path={ROUTES.editor} element={<EditorRoute />} />
        <Route path={ROUTES.moduleTest} element={<ModuleTestRoute />} />
        <Route path={ROUTES.mediaEditor} element={<MediaEditorRoute />} />
        <Route path={ROUTES.join} element={<JoinRoute />} />
        <Route path={ROUTES.myGames} element={<MyGamesRoute />} />
        <Route path={ROUTES.room} element={<RoomRoute />} />
        <Route path={ROUTES.settings} element={<SettingsRoute />} />
        <Route path={ROUTES.about} element={<AboutRoute />} />
        <Route path={ROUTES.guide} element={<GuideRoute />} />
        <Route path="*" element={<Navigate to={ROUTES.entry} replace />} />
      </Routes>
    </Suspense>
  );
}
