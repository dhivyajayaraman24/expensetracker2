import { useState } from 'react';

import GoogleSignIn from './auth/GoogleSignIn.jsx';
import ProtectedTracker, {
  PROTECTED_VIEWS,
  protectedViewLabel,
} from './auth/ProtectedTracker.jsx';
import { sessionGate, useSessionGate } from './auth/sessionGate.js';
import PreviewLogin from './preview/PreviewLogin.jsx';
import TrackerShell from './shell/TrackerShell.jsx';

export default function App() {
  const session = useSessionGate();
  const hasActiveSession = sessionGate.isActive(session.generation);
  const [viewState, setViewState] = useState({
    generation: 0,
    view: PROTECTED_VIEWS.record,
  });
  const activeView = (
    viewState.generation === session.generation
      ? viewState.view
      : PROTECTED_VIEWS.record
  );

  function showProtectedView(nextView) {
    if (!sessionGate.guard(session.generation)) {
      return;
    }

    setViewState({
      generation: session.generation,
      view: nextView,
    });
  }

  const navigation = hasActiveSession ? (
    <div className="tracker-nav-actions">
      {Object.values(PROTECTED_VIEWS).map((view) => (
        <button
          aria-current={activeView === view ? 'page' : undefined}
          className="tracker-nav-button"
          key={view}
          onClick={() => {
            showProtectedView(view);
          }}
          type="button"
        >
          {protectedViewLabel(view)}
        </button>
      ))}
      <button
        className="tracker-nav-button tracker-nav-button-strong"
        onClick={() => {
          sessionGate.signOut();
        }}
        type="button"
      >
        Sign out
      </button>
    </div>
  ) : null;

  return (
    <TrackerShell
      navigation={navigation}
      footer={(
        <>
          <span>Currency follows your tracker settings.</span>
          <PreviewLogin />
        </>
      )}
    >
      {hasActiveSession ? (
        <ProtectedTracker generation={session.generation} view={activeView}>
          <p>
            The protected expense workspace is ready for FEAT-001 to mount in
            this live browser session.
          </p>
        </ProtectedTracker>
      ) : (
        <GoogleSignIn
          feedback={session.feedback}
          feedbackKind={session.feedbackKind}
          pending={session.pending}
          shouldFocus={!hasActiveSession && Boolean(session.feedback)}
          focusKey={session.generation}
        />
      )}
    </TrackerShell>
  );
}
