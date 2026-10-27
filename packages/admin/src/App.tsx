import { useEffect, useState } from 'react';
import { admin } from '@/api';
import { Dashboard } from '@/Dashboard';
import { SignIn } from '@/SignIn';

type Gate = 'checking' | 'signedOut' | 'signedIn';

/** The admin is a sign-in until the server says this browser holds a session (D-165). */
export function App() {
  const [gate, setGate] = useState<Gate>('checking');

  useEffect(() => {
    admin
      .me()
      .then(() => setGate('signedIn'))
      .catch(() => setGate('signedOut'));
  }, []);

  if (gate === 'checking') return null;
  if (gate === 'signedOut') return <SignIn onSignedIn={() => setGate('signedIn')} />;
  return <Dashboard onSignedOut={() => setGate('signedOut')} />;
}
