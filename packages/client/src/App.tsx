import { useEffect } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router';
import { connection } from '@/net/connection';
import { ROUTES } from '@/routes';
import { EntryScreen } from '@/screens/EntryScreen';
import { PackInspectorScreen } from '@/screens/inspector/PackInspectorScreen';
import { NewGameScreen } from '@/screens/NewGameScreen';
import { ProfileScreen } from '@/screens/ProfileScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { useAccount } from '@/state/account';

function ProfileRoute({ mode }: { mode: 'first' | 'edit' }) {
  const navigate = useNavigate();
  return <ProfileScreen mode={mode} onDone={() => void navigate(ROUTES.entry)} />;
}

function NewGameRoute() {
  const navigate = useNavigate();
  return <NewGameScreen onClose={() => void navigate(ROUTES.entry)} />;
}

function PackRoute() {
  const navigate = useNavigate();
  const { packId } = useParams();
  if (!packId) return <Navigate to={ROUTES.newGame} replace />;
  return <PackInspectorScreen packId={packId} onClose={() => void navigate(-1)} />;
}

function SettingsRoute() {
  const navigate = useNavigate();
  return <SettingsScreen onBack={() => void navigate(-1)} />;
}

export function App() {
  const account = useAccount((state) => state.account);

  useEffect(() => {
    connection.connect();
    return () => connection.close();
  }, []);

  // Someone with no profile yet gets the profile screen first, whatever they opened.
  if (!account) {
    return (
      <Routes>
        <Route path={ROUTES.settings} element={<SettingsRoute />} />
        <Route path="*" element={<ProfileRoute mode="first" />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path={ROUTES.entry} element={<EntryScreen />} />
      <Route path={ROUTES.profile} element={<ProfileRoute mode="edit" />} />
      <Route path={ROUTES.newGame} element={<NewGameRoute />} />
      <Route path={ROUTES.pack} element={<PackRoute />} />
      <Route path={ROUTES.settings} element={<SettingsRoute />} />
      <Route path="*" element={<Navigate to={ROUTES.entry} replace />} />
    </Routes>
  );
}
