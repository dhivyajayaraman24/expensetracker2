export default function App() {
  return (
    <main className="app-shell" aria-labelledby="app-title">
      <section className="overview">
        <p className="eyebrow">Expense Tracker</p>
        <h1 id="app-title">Preview shell is ready</h1>
        <p>
          The React client is served by Vite in preview and by FastAPI from the
          production build for one-origin delivery.
        </p>
      </section>
      <section className="status-panel" aria-label="Delivery status">
        <span className="status-dot" aria-hidden="true" />
        <div>
          <h2>Application delivery</h2>
          <p>Health checks are available at /api/health.</p>
        </div>
      </section>
    </main>
  );
}
