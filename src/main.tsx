import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthLinkView } from './components/AuthLinkView.tsx';
import './index.css';

// Supabase email links land on /auth/confirm. Render the lightweight verification
// screen there instead of booting the full application shell.
const isAuthLink = /^\/auth(\/|$)/.test(window.location.pathname);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isAuthLink ? <AuthLinkView /> : <App />}
  </ErrorBoundary>
);
