import { useState, type FormEvent } from "react";
import { signIn, type Employee } from "./auth";

export default function SignInPage({
  message,
  onSignedIn,
}: {
  message?: string;
  onSignedIn: (employee: Employee) => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");

    setError("");
    setSubmitting(true);
    try {
      onSignedIn(await signIn(email, password));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <h1 id="sign-in-heading">Employee sign-in</h1>
        <p>Sign in to open the ticket workspace.</p>
      </div>
      <section className="panel" aria-labelledby="sign-in-heading">
        {message && <p className="notice sign-in-notice" role="status">{message}</p>}
        <form className="sign-in-form" aria-busy={submitting} onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="employee-email">Work email</label>
            <input
              id="employee-email"
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
              disabled={submitting}
            />
          </div>
          <div className="field">
            <label htmlFor="employee-password">Password</label>
            <input
              id="employee-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              disabled={submitting}
            />
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button button-primary" type="submit" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </section>
    </>
  );
}
