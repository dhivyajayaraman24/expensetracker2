import { useRef, useState } from 'react';

import './tracker.css';

function ReceiptMark() {
  return (
    <svg
      aria-hidden="true"
      className="tracker-brand-mark"
      focusable="false"
      viewBox="0 0 48 48"
    >
      <path
        d="M13 6h22a3 3 0 0 1 3 3v33l-4.5-2.5L29 42l-5-2.5-5 2.5-4.5-2.5L10 42V9a3 3 0 0 1 3-3Z"
        fill="none"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="2.4"
      />
      <path
        d="M17 17h14M17 24h14M17 31h8"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.4"
      />
    </svg>
  );
}

function LockBadge() {
  return (
    <svg
      aria-hidden="true"
      className="tracker-lock"
      focusable="false"
      viewBox="0 0 48 48"
    >
      <rect
        fill="none"
        height="22"
        rx="5"
        stroke="currentColor"
        strokeWidth="2.4"
        width="28"
        x="10"
        y="20"
      />
      <path
        d="M16 20v-5a8 8 0 0 1 16 0v5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.4"
      />
      <path
        d="M24 29v5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.4"
      />
    </svg>
  );
}

function ThemeIcon({ isDark }) {
  if (isDark) {
    return (
      <svg aria-hidden="true" className="tracker-toggle-icon" focusable="false" viewBox="0 0 24 24">
        <path
          d="M20.5 15.2A8.2 8.2 0 0 1 8.8 3.5 8.6 8.6 0 1 0 20.5 15.2Z"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
        />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" className="tracker-toggle-icon" focusable="false" viewBox="0 0 24 24">
      <circle cx="12" cy="12" fill="none" r="4.5" stroke="currentColor" strokeWidth="2" />
      <path
        d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );
}

function SignedOutPlaceholder() {
  return (
    <section className="tracker-card tracker-owner-card" aria-labelledby="tracker-owner-title">
      <div className="tracker-lock-shell">
        <LockBadge />
      </div>
      <div>
        <p className="tracker-kicker">Owner access</p>
        <h1 id="tracker-owner-title">Sign in to your tracker</h1>
        <p>
          This tracker opens only for Google accounts that the owner has
          pre-approved. Ask the owner to approve your Google account before
          trying to access private tracker details.
        </p>
      </div>
    </section>
  );
}

function StorageAside() {
  return (
    <aside className="tracker-card tracker-storage" aria-labelledby="tracker-storage-title">
      <h2 id="tracker-storage-title">Your expenses stay here</h2>
      <p>
        Expenses stay in this browser on this device and aren&apos;t uploaded.
        Clearing saved data can remove the list without recovery.
      </p>
      <p>
        Signing in does not sync your tracker or stop direct browser-profile
        inspection.
      </p>
    </aside>
  );
}

export default function TrackerShell({
  children,
  footer,
  navigation,
}) {
  const [theme, setTheme] = useState('light');
  const mainRef = useRef(null);
  const isDark = theme === 'dark';
  const themeLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  function handleSkip(event) {
    event.preventDefault();
    mainRef.current?.focus();
  }

  function toggleTheme() {
    setTheme((currentTheme) => (currentTheme === 'dark' ? 'light' : 'dark'));
  }

  return (
    <div className="tracker-shell" data-theme={theme}>
      <a className="tracker-skip-link" href="#tracker-main" onClick={handleSkip}>
        Skip to tracker
      </a>
      <header className="tracker-header">
        <a className="tracker-brand" href="/" aria-label="Simple Expense Tracker home">
          <ReceiptMark />
          <span>Simple Expense Tracker</span>
        </a>
        <div className="tracker-header-actions">
          {navigation ? <nav aria-label="Tracker navigation">{navigation}</nav> : null}
          <button
            aria-label={themeLabel}
            aria-pressed={isDark}
            className="tracker-theme-toggle"
            onClick={toggleTheme}
            type="button"
          >
            <ThemeIcon isDark={isDark} />
          </button>
        </div>
      </header>
      <div className="tracker-layout">
        <main
          className="tracker-main"
          id="tracker-main"
          ref={mainRef}
          tabIndex="-1"
        >
          {children || <SignedOutPlaceholder />}
        </main>
        <StorageAside />
      </div>
      <footer className="tracker-footer">
        {footer || <span>Currency displays with your tracker settings.</span>}
      </footer>
    </div>
  );
}
