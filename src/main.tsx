import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthLinkView } from './components/AuthLinkView.tsx';
import { installAdClickGate } from './services/adClickGate';
import './index.css';

// Gate the page-wide Monetag Onclick listener to the Claim / Start Mining /
// Boost buttons before the ad tag is injected by GlobalAdCode.
installAdClickGate();

// Supabase email links land on /auth/confirm. Render the lightweight verification
// screen there instead of booting the full application shell.
const isAuthLink = /^\/auth(\/|$)/.test(window.location.pathname);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isAuthLink ? <AuthLinkView /> : <App />}
  </ErrorBoundary>
);
