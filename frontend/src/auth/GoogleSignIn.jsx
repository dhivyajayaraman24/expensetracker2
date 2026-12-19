import { useEffect, useRef } from 'react';

import { sessionGate } from './sessionGate.js';

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="google-sign-in-mark" focusable="false" viewBox="0 0 24 24">
      <path
        d="M21.6 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.2Z"
        fill="currentColor"
      />
      <path
        d="M12 22c2.7 0 5-0.9 6.6-2.5l-3.2-2.5c-.9.6-2 .9-3.4.9a6 6 0 0 1-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"
        fill="currentColor"
      />
      <path
        d="M6.4 13.8a6 6 0 0 1 0-3.6V7.6H3.1a10 10 0 0 0 0 8.8l3.3-2.6Z"
        fill="currentColor"
      />
      <path
        d="M12 6.1c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.7 9.7 0 0 0 12 2a10 10 0 0 0-8.9 5.6l3.3 2.6A6 6 0 0 1 12 6.1Z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function GoogleSignIn({
  feedback,
  feedbackKind,
  focusKey,
  pending,
  shouldFocus,
}) {
  const buttonRef = useRef(null);

  useEffect(() => {
    if (shouldFocus) {
      buttonRef.current?.focus();
    }
  }, [focusKey, shouldFocus]);

  return (
    <section className="tracker-card tracker-owner-card" aria-labelledby="tracker-owner-title">
      <div className="tracker-lock-shell" aria-hidden="true">
        <GoogleMark />
      </div>
      <div>
        <p className="tracker-kicker">Owner access</p>
        <h1 id="tracker-owner-title">Sign in to your tracker</h1>
        <p>
          Use the Google account the owner approved for this browser session.
          Access stays in memory for this live page only.
        </p>
        <div className="google-sign-in-actions">
          <button
            className="google-sign-in-button"
            disabled={pending}
            onClick={() => {
              sessionGate.startSignIn();
            }}
            ref={buttonRef}
            type="button"
          >
            <GoogleMark />
            <span>{pending ? 'Waiting for Google' : 'Sign in with Google'}</span>
          </button>
          <p
            aria-live="polite"
            className={`google-sign-in-feedback google-sign-in-feedback-${feedbackKind}`}
            role={feedbackKind === 'error' ? 'alert' : 'status'}
          >
            {feedback || 'Only the approved owner account can open the tracker.'}
          </p>
        </div>
      </div>
    </section>
  );
}
