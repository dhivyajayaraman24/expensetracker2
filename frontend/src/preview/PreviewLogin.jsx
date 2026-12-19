import { useEffect, useId, useState } from 'react';

const initialForm = {
  email: '',
  password: '',
};

const panelStyle = {
  background: 'var(--tracker-card)',
  border: '1px solid var(--tracker-border)',
  borderRadius: '8px',
  boxShadow: 'var(--tracker-shadow)',
  display: 'grid',
  gap: '16px',
  marginTop: '18px',
  maxWidth: '720px',
  padding: '20px',
};

const formStyle = {
  display: 'grid',
  gap: '12px',
};

const fieldGridStyle = {
  display: 'grid',
  gap: '12px',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
};

const labelStyle = {
  color: 'var(--tracker-text)',
  display: 'grid',
  fontWeight: 700,
  gap: '6px',
};

const inputStyle = {
  background: 'var(--tracker-surface)',
  border: '1px solid var(--tracker-border)',
  borderRadius: '6px',
  color: 'var(--tracker-text)',
  font: 'inherit',
  minHeight: '44px',
  padding: '10px 12px',
};

const buttonStyle = {
  background: 'var(--tracker-blue-strong)',
  border: '1px solid var(--tracker-blue-strong)',
  borderRadius: '8px',
  color: 'var(--tracker-surface)',
  cursor: 'pointer',
  font: 'inherit',
  fontWeight: 700,
  justifySelf: 'start',
  minHeight: '44px',
  padding: '10px 16px',
};

const credentialsStyle = {
  background: 'var(--tracker-surface)',
  border: '1px solid var(--tracker-border)',
  borderRadius: '8px',
  color: 'var(--tracker-text)',
  display: 'grid',
  gap: '8px',
  padding: '14px',
};

const feedbackStyle = {
  color: 'var(--tracker-blue-strong)',
  fontWeight: 700,
  margin: 0,
};

const errorStyle = {
  color: '#b42318',
  fontWeight: 700,
  margin: 0,
};

async function readJsonResponse(response) {
  if (!response.ok) {
    return null;
  }

  return response.json();
}

export default function PreviewLogin() {
  const emailId = useId();
  const passwordId = useId();
  const [isEnabled, setIsEnabled] = useState(false);
  const [credentials, setCredentials] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (typeof fetch !== 'function') {
      return undefined;
    }

    const controller = new AbortController();

    async function loadPreviewAccess() {
      try {
        const statusResponse = await fetch('/api/preview/status', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const statusBody = await readJsonResponse(statusResponse);
        if (!statusBody?.enabled) {
          return;
        }

        setIsEnabled(true);

        const credentialsResponse = await fetch('/api/preview/login-credentials', {
          cache: 'no-store',
          signal: controller.signal,
        });
        const credentialsBody = await readJsonResponse(credentialsResponse);
        if (
          credentialsBody?.email
          && credentialsBody.password
          && credentialsBody.role
        ) {
          setCredentials(credentialsBody);
        }
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setIsEnabled(false);
        }
      }
    }

    loadPreviewAccess();

    return () => {
      controller.abort();
    };
  }, []);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((currentForm) => ({
      ...currentForm,
      [name]: value,
    }));
  }

  async function submitPreviewLogin(event) {
    event.preventDefault();
    const submittedForm = form;
    setIsSubmitting(true);
    setFeedback('');
    setError('');
    setForm((currentForm) => ({
      ...currentForm,
      password: '',
    }));

    try {
      const response = await fetch('/api/preview/login', {
        body: JSON.stringify({
          email: submittedForm.email,
          password: submittedForm.password,
        }),
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
        },
        method: 'POST',
      });
      const result = await readJsonResponse(response);

      if (!result?.ok || !result.preview_only) {
        setError('Preview credentials were not accepted. Check them and try again.');
        return;
      }

      setFeedback('Preview credentials confirmed. The tracker remains signed out.');
    } catch {
      setError('Preview login is unavailable. Try again in a moment.');
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!isEnabled) {
    return null;
  }

  return (
    <section aria-labelledby="preview-login-title" style={panelStyle}>
      <div>
        <p className="tracker-kicker">Preview-only access</p>
        <h2 id="preview-login-title">Use the disposable preview login</h2>
        <p>
          This check verifies the seeded preview account only. It does not sign
          in to the tracker or create a product session.
        </p>
      </div>

      {credentials ? (
        <dl aria-label="Preview login credentials" style={credentialsStyle}>
          <div>
            <dt>Email</dt>
            <dd>{credentials.email}</dd>
          </div>
          <div>
            <dt>Password</dt>
            <dd>{credentials.password}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{credentials.role}</dd>
          </div>
        </dl>
      ) : null}

      <form onSubmit={submitPreviewLogin} style={formStyle}>
        <div style={fieldGridStyle}>
          <label htmlFor={emailId} style={labelStyle}>
            Preview email
            <input
              autoComplete="username"
              id={emailId}
              name="email"
              onChange={updateField}
              required
              style={inputStyle}
              type="email"
              value={form.email}
            />
          </label>
          <label htmlFor={passwordId} style={labelStyle}>
            Preview password
            <input
              autoComplete="current-password"
              id={passwordId}
              name="password"
              onChange={updateField}
              required
              style={inputStyle}
              type="password"
              value={form.password}
            />
          </label>
        </div>

        <button disabled={isSubmitting} style={buttonStyle} type="submit">
          {isSubmitting ? 'Checking preview login' : 'Check preview login'}
        </button>
      </form>

      {feedback ? <p role="status" style={feedbackStyle}>{feedback}</p> : null}
      {error ? <p role="alert" style={errorStyle}>{error}</p> : null}
    </section>
  );
}
