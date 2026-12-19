import { useState } from 'react';

import GoogleSignIn from './auth/GoogleSignIn.jsx';
import ProtectedTracker, {
  PROTECTED_VIEWS,
  protectedViewLabel,
} from './auth/ProtectedTracker.jsx';
import { sessionGate, useSessionGate } from './auth/sessionGate.js';
import ExpenseWorkspace from './expenses/ExpenseWorkspace.jsx';
import { BUSINESS_CURRENCY } from './expenses/businessCurrency.js';
import PreviewLogin from './preview/PreviewLogin.jsx';
import TrackerShell from './shell/TrackerShell.jsx';

export default function App({ expenseController } = {}) {
  const session = useSessionGate();
  const hasActiveSession = sessionGate.isActive(session.generation);
  const [viewState, setViewState] = useState({
    generation: 0,
    listRefreshKey: 0,
    view: PROTECTED_VIEWS.record,
  });
  const activeView = (
    viewState.generation === session.generation
      ? viewState.view
      : PROTECTED_VIEWS.record
  );
  const activeListRefreshKey = (
    viewState.generation === session.generation
      ? viewState.listRefreshKey
      : 0
  );

  function showProtectedView(nextView, options = {}) {
    if (!sessionGate.guard(session.generation)) {
      return;
    }

    setViewState((current) => {
      const listRefreshKey = (
        current.generation === session.generation
          ? current.listRefreshKey
          : 0
      );
      const shouldRefreshList = (
        nextView === PROTECTED_VIEWS.list
        && options.refreshList !== false
      );

      return {
        generation: session.generation,
        listRefreshKey: shouldRefreshList ? listRefreshKey + 1 : listRefreshKey,
        view: nextView,
      };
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
          <span>{`Currency: ${BUSINESS_CURRENCY.code}`}</span>
          <PreviewLogin />
        </>
      )}
    >
      {hasActiveSession ? (
        <ProtectedTracker
          generation={session.generation}
          key={session.generation}
          view={activeView}
        >
          <ExpenseWorkspace
            controller={expenseController}
            generation={session.generation}
            listRefreshKey={activeListRefreshKey}
            onViewChange={showProtectedView}
            view={activeView}
          />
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
