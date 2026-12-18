export type Profile = {
  id: string;
  name: string;
  email: string;
  niche: string;
  language: string;
  audience: string;
};
let renewal: Promise<Profile> | undefined;
export async function api(
  route: string,
  data?: Record<string, string>,
  retry = true
): Promise<Profile> {
  const response = await fetch("/api/v1/auth/" + route, {
    method: data ? (route === "me" ? "PATCH" : "POST") : "GET",
    body: data ? JSON.stringify(data) : undefined,
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (response.status === 401 && route === "me" && retry) {
    renewal ??= api("refresh", {}, false).finally(() => {
      renewal = undefined;
    });
    await renewal;
    return api(route, data, false);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(
      response.status === 429
        ? "Too many attempts. Try again in a minute."
        : error?.message || "Unable to reach your account. Try again."
    );
  }
  return response.json();
}
