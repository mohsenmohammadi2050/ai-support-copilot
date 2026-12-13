export type TicketInput = {
  text: string;
  customer_id: string | null;
  ticket_metadata: Record<string, unknown>;
};

export type Ticket = TicketInput & {
  id: string;
  created_at: string;
  status: string;
};

const ticketsPath = "/api/v1/tickets";

export class SignInRequiredError extends Error {}

export function isTicketId(id: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTicket(value: unknown): value is Ticket {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isTicketId(value.id) &&
    typeof value.text === "string" &&
    (value.customer_id === null || typeof value.customer_id === "string") &&
    isRecord(value.ticket_metadata) &&
    typeof value.created_at === "string" &&
    Number.isFinite(Date.parse(value.created_at)) &&
    typeof value.status === "string"
  );
}

async function requestTickets<T>(
  path: string,
  isExpectedResponse: (value: unknown) => value is T,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, signal: AbortSignal.timeout(15_000) });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error(init?.method === "POST"
        ? "The request timed out. Check whether the ticket was saved before trying again."
        : "The request timed out. Check that FastAPI and PostgreSQL are running.");
    }
    throw new Error("Could not reach the API. Check that FastAPI is running.");
  }

  if (response.status === 401) throw new SignInRequiredError("Sign in required.");
  if (response.status === 404 && path !== ticketsPath) {
    throw new Error("No ticket matches that ID.");
  }
  if (response.status === 422) throw new Error("The API rejected the input. Check the fields and try again.");
  if (!response.ok) {
    throw new Error("The API could not complete the request. Check that FastAPI and PostgreSQL are running.");
  }

  const data: unknown = await response.json().catch(() => null);
  if (!isExpectedResponse(data)) throw new Error("The API returned an unexpected ticket response.");
  return data;
}

export function createTicket(input: TicketInput) {
  return requestTickets(ticketsPath, isTicket, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function findTicket(id: string) {
  return requestTickets(`${ticketsPath}/${encodeURIComponent(id)}`, isTicket);
}

export function listTickets() {
  return requestTickets(ticketsPath, (value): value is Ticket[] =>
    Array.isArray(value) && value.every(isTicket),
  );
}
