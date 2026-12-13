import { useEffect, useRef, useState, type FormEvent } from "react";
import { getCurrentEmployee, signOut, type Employee } from "./auth";
import SignInPage from "./SignInPage";
import {
  createTicket,
  findTicket,
  isRecord,
  isTicketId,
  listTickets,
  SignInRequiredError,
  type Ticket,
} from "./tickets";

const ticketDate = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

function TicketDetails({ ticket }: { ticket: Ticket }) {
  const [copyMessage, setCopyMessage] = useState("");

  async function copyId() {
    try {
      await navigator.clipboard.writeText(ticket.id);
      setCopyMessage("ID copied.");
    } catch {
      setCopyMessage("Select the ticket ID to copy it manually.");
    }
  }

  return (
    <section className="ticket-details" aria-label="Ticket details">
      <div className="detail-heading">
        <h3>Ticket details</h3>
        <span className="status">{ticket.status}</span>
      </div>
      <p className="ticket-text">{ticket.text}</p>
      <dl className="ticket-fields">
        <div className="ticket-id-field">
          <dt>Ticket ID</dt>
          <dd className="id-row">
            <code>{ticket.id}</code>
            <button className="button button-quiet" type="button" onClick={copyId}>Copy ID</button>
          </dd>
        </div>
        <div>
          <dt>Customer ID</dt>
          <dd>{ticket.customer_id || "Not provided"}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd><time dateTime={ticket.created_at}>{ticketDate.format(new Date(ticket.created_at))}</time></dd>
        </div>
      </dl>
      {copyMessage && <p className="notice" role="status">{copyMessage}</p>}
      {Object.keys(ticket.ticket_metadata).length > 0 && (
        <details className="metadata">
          <summary>View metadata</summary>
          <pre>{JSON.stringify(ticket.ticket_metadata, null, 2)}</pre>
        </details>
      )}
    </section>
  );
}

function SubmitTicketPage() {
  const [text, setText] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [metadata, setMetadata] = useState("");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState("");
  const [message, setMessage] = useState("");

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setCreateError("");
    setMessage("");

    const trimmedText = text.trim();
    if (!trimmedText) {
      setCreateError("Enter a ticket description.");
      return;
    }

    let ticketMetadata: Record<string, unknown> = {};
    if (metadata.trim()) {
      try {
        const parsed: unknown = JSON.parse(metadata);
        if (!isRecord(parsed)) throw new Error();
        ticketMetadata = parsed;
      } catch {
        setCreateError('Metadata must be a JSON object, for example {"channel":"email"}.');
        return;
      }
    }

    setBusy(true);
    try {
      const created = await createTicket({
        text: trimmedText,
        customer_id: customerId.trim() || null,
        ticket_metadata: ticketMetadata,
      });
      setTicket(created);
      setText("");
      setCustomerId("");
      setMetadata("");
      setMessage("Ticket created.");
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Could not create the ticket.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1 id="submit-heading">Submit a ticket</h1>
        <p>Describe the issue you need help with.</p>
      </div>

      <section className="panel" aria-labelledby="submit-heading">
        <form className="create-form" onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="ticket-description">Description</label>
            <textarea
              id="ticket-description"
              rows={6}
              placeholder="What do you need help with?"
              value={text}
              onChange={(event) => setText(event.target.value)}
              required
              disabled={busy}
            />
          </div>
          <div className="field">
            <label htmlFor="customer-id">Customer ID <span className="optional">Optional</span></label>
            <input
              id="customer-id"
              type="text"
              placeholder="e.g. customer-123"
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              maxLength={255}
              disabled={busy}
            />
          </div>
          <details className="metadata">
            <summary>Additional metadata <span className="optional">Optional</span></summary>
            <div className="field metadata-field">
              <label htmlFor="ticket-metadata">Metadata as JSON</label>
              <textarea
                id="ticket-metadata"
                className="code-input"
                rows={4}
                spellCheck={false}
                placeholder={'{"channel":"email"}'}
                value={metadata}
                onChange={(event) => setMetadata(event.target.value)}
                disabled={busy}
              />
            </div>
          </details>
          {createError && <p className="error" role="alert">{createError}</p>}
          <button className="button button-primary" type="submit" disabled={busy}>
            {busy ? "Creating…" : "Create ticket"}
          </button>
        </form>

        {message && <p className="notice" role="status">{message}</p>}
        {ticket && <TicketDetails key={ticket.id} ticket={ticket} />}
      </section>
    </>
  );
}

function TicketList({
  selectedId,
  selectionDisabled,
  onSelect,
  onSessionExpired,
}: {
  selectedId: string | undefined;
  selectionDisabled: boolean;
  onSelect: (ticket: Ticket) => void;
  onSessionExpired: () => void;
}) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadTickets() {
    setError("");
    setLoading(true);
    try {
      setTickets(await listTickets());
    } catch (error) {
      if (error instanceof SignInRequiredError) {
        onSessionExpired();
        return;
      }
      setError(error instanceof Error ? error.message : "Could not load tickets.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="list-heading">
      <header className="list-heading">
        <h2 id="list-heading">All tickets</h2>
        <button
          className="button button-secondary"
          type="button"
          onClick={loadTickets}
          disabled={loading}
        >
          {tickets ? "Refresh tickets" : "Show all tickets"}
        </button>
      </header>

      {loading && <p className="list-message" role="status">Loading tickets…</p>}
      {error && <p className="error list-message" role="alert">{error}</p>}
      {!loading && !error && tickets?.length === 0 && (
        <p className="list-message" role="status">No tickets yet.</p>
      )}
      {tickets && tickets.length > 0 && (
        <ul className="ticket-list">
          {tickets.map((ticket) => (
            <li key={ticket.id}>
              <button
                className="ticket-list-item"
                type="button"
                aria-current={ticket.id === selectedId ? "true" : undefined}
                disabled={selectionDisabled}
                onClick={() => onSelect(ticket)}
              >
                <span className="ticket-list-summary">
                  <span className="ticket-list-text">{ticket.text}</span>
                  <time dateTime={ticket.created_at}>{ticketDate.format(new Date(ticket.created_at))}</time>
                </span>
                <span className="status">{ticket.status}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TicketWorkspace({
  email,
  signOutError,
  onSignOut,
  onSessionExpired,
}: {
  email: string;
  signOutError?: string;
  onSignOut: () => void;
  onSessionExpired: () => void;
}) {
  const [lookupId, setLookupId] = useState("");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [busy, setBusy] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [message, setMessage] = useState("");

  const lookupPanel = useRef<HTMLElement>(null);

  function selectTicket(selected: Ticket) {
    setTicket(selected);
    setLookupId(selected.id);
    setLookupError("");
    setMessage("");
    lookupPanel.current?.focus();
  }

  async function handleFind(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setLookupError("");
    setMessage("");

    const id = lookupId.trim();
    if (!isTicketId(id)) {
      setLookupError("Enter a valid ticket ID (UUID).");
      return;
    }

    setBusy(true);
    try {
      const found = await findTicket(id);
      setTicket(found);
      setLookupId(found.id);
      setMessage("Ticket found.");
    } catch (error) {
      if (error instanceof SignInRequiredError) {
        onSessionExpired();
        return;
      }
      setLookupError(error instanceof Error ? error.message : "Could not look up the ticket.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-heading workspace-heading">
        <h1>Support tickets</h1>
        <div className="account-actions">
          <span className="account-email">{email}</span>
          <button type="button" className="button button-secondary" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </div>
      {signOutError && <p className="error workspace-error" role="alert">{signOutError}</p>}

      <div className="workspace-grid">
        <TicketList
          selectedId={ticket?.id}
          selectionDisabled={busy}
          onSelect={selectTicket}
          onSessionExpired={onSessionExpired}
        />

        <section className="panel lookup-panel" aria-labelledby="lookup-heading" ref={lookupPanel} tabIndex={-1}>
          <header className="panel-heading">
            <h2 id="lookup-heading">Find ticket</h2>
          </header>
          <form className="lookup-form" onSubmit={handleFind}>
            <div className="field">
              <label htmlFor="lookup-id">Ticket ID</label>
              <div className="lookup-input">
                <input
                  id="lookup-id"
                  className="code-input"
                  type="text"
                  placeholder="Paste the ticket ID"
                  value={lookupId}
                  onChange={(event) => setLookupId(event.target.value)}
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  disabled={busy}
                />
                <button className="button button-secondary" type="submit" disabled={busy}>
                  {busy ? "Finding…" : "Find ticket"}
                </button>
              </div>
            </div>
            {lookupError && <p className="error" role="alert">{lookupError}</p>}
          </form>

          {message && <p className="notice" role="status">{message}</p>}
          {ticket ? (
            <TicketDetails key={ticket.id} ticket={ticket} />
          ) : (
            <div className="empty-state">
              <span className="empty-icon" aria-hidden="true"><i /><i /><i /></span>
              <h3>No ticket selected</h3>
              <p>Select a ticket from the list or enter its ID.</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

type SessionState =
  | { status: "checking" }
  | { status: "signed-out"; message?: string }
  | { status: "signed-in"; employee: Employee; signOutError?: string }
  | { status: "signing-out" }
  | { status: "error"; message: string };

function WorkspacePage() {
  const [session, setSession] = useState<SessionState>({ status: "checking" });
  const [checkAttempt, setCheckAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    async function checkSession() {
      try {
        const employee = await getCurrentEmployee();
        if (active) {
          setSession(employee ? { status: "signed-in", employee } : { status: "signed-out" });
        }
      } catch (error) {
        if (active) {
          setSession({
            status: "error",
            message: error instanceof Error ? error.message : "Could not check your session.",
          });
        }
      }
    }

    void checkSession();
    return () => { active = false; };
  }, [checkAttempt]);

  function retrySessionCheck() {
    setSession({ status: "checking" });
    setCheckAttempt((attempt) => attempt + 1);
  }

  function handleSessionExpired() {
    setSession((current) => current === session && current.status === "signed-in"
      ? { status: "signed-out", message: "Your session ended. Sign in again." }
      : current);
  }

  async function handleSignOut() {
    if (session.status !== "signed-in") return;
    const { employee } = session;
    setSession({ status: "signing-out" });
    try {
      await signOut();
      setSession({ status: "signed-out" });
    } catch (error) {
      setSession({
        status: "signed-in",
        employee,
        signOutError: error instanceof Error ? error.message : "Could not sign out.",
      });
    }
  }

  if (session.status === "signed-in") {
    return (
      <main className="workspace workspace-wide">
        <TicketWorkspace
          email={session.employee.email}
          signOutError={session.signOutError}
          onSignOut={handleSignOut}
          onSessionExpired={handleSessionExpired}
        />
      </main>
    );
  }

  return (
    <main className="workspace workspace-auth">
      {session.status === "signed-out" && (
        <SignInPage
          message={session.message}
          onSignedIn={(employee) => setSession({ status: "signed-in", employee })}
        />
      )}
      {session.status === "checking" && <p className="session-status" role="status">Checking your session…</p>}
      {session.status === "signing-out" && <p className="session-status" role="status">Signing out…</p>}
      {session.status === "error" && (
        <section className="panel session-error">
          <p className="error" role="alert">{session.message}</p>
          <button className="button button-secondary" type="button" onClick={retrySessionCheck}>
            Try again
          </button>
        </section>
      )}
    </main>
  );
}

function App() {
  const submitPath = "/submit-ticket";
  const isSubmitPage = window.location.pathname.replace(/\/$/, "") === submitPath;

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            Support Copilot
          </div>
          <nav className="site-nav" aria-label="Main navigation">
            <a href="/" aria-current={!isSubmitPage ? "page" : undefined}>Workspace</a>
            <a href={submitPath} aria-current={isSubmitPage ? "page" : undefined}>Submit a ticket</a>
          </nav>
        </div>
      </header>

      {isSubmitPage ? (
        <main className="workspace"><SubmitTicketPage /></main>
      ) : <WorkspacePage />}
    </>
  );
}

export default App;
