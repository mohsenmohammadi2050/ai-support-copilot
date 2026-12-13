export type Employee = {
  id: number;
  email: string;
};

const authPath = "/api/v1/auth";

async function requestAuth(path: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(authPath + path, {
      ...init,
      cache: "no-store",
      credentials: "same-origin",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error("The authentication request timed out. Try again.");
    }
    throw new Error("Could not reach the API. Check that FastAPI is running.");
  }
}

async function readEmployee(response: Response): Promise<Employee> {
  if (!response.ok) {
    throw new Error("Could not check your sign-in. Try again.");
  }

  const data: unknown = await response.json().catch(() => null);
  if (
    !data ||
    typeof data !== "object" ||
    !("id" in data) ||
    typeof data.id !== "number" ||
    !("email" in data) ||
    typeof data.email !== "string"
  ) {
    throw new Error("The API returned an unexpected employee response.");
  }

  return { id: data.id, email: data.email };
}

export async function getCurrentEmployee(): Promise<Employee | null> {
  const response = await requestAuth("/me");
  if (response.status === 401) return null;
  return readEmployee(response);
}

export async function signIn(email: string, password: string): Promise<Employee> {
  const response = await requestAuth("/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (response.status === 401) throw new Error("Email or password is incorrect.");
  if (response.status === 403) throw new Error("Sign-in is unavailable from this address.");
  if (response.status === 422) throw new Error("Check your email and password and try again.");
  return readEmployee(response);
}

export async function signOut(): Promise<void> {
  const response = await requestAuth("/logout", { method: "POST" });
  if (response.status !== 204) throw new Error("Could not sign out. Try again.");
}
