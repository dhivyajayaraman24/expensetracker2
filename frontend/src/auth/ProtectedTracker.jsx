import { useEffect, useRef } from 'react';

import { sessionGate } from './sessionGate.js';

export const PROTECTED_VIEWS = {
  record: 'record',
  list: 'list',
};

export function protectedViewLabel(view) {
  if (view === PROTECTED_VIEWS.list) {
    return 'Expense list';
  }

  return 'Record expense';
}

export default function ProtectedTracker({
  children,
  generation,
  view,
}) {
  const isMounted = sessionGate.isActive(generation);
  const headingRef = useRef(null);

  useEffect(() => {
    if (isMounted) {
      headingRef.current?.focus();
    }
  }, [generation, isMounted, view]);

  return (
    <section className="tracker-card protected-tracker" aria-labelledby="protected-tracker-title">
      <p className="tracker-kicker">Private tracker</p>
      <h1 id="protected-tracker-title" ref={headingRef} tabIndex="-1">
        {protectedViewLabel(view)}
      </h1>
      <div className="protected-tracker-panel">
        {isMounted ? (
          children
        ) : (
          <p role="status">Your session ended. Sign in again to continue.</p>
        )}
      </div>
    </section>
  );
}
