export type User = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "USER";
  active: boolean;
};
export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  version?: number,
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      "X-VisionRoot": "web",
      "Content-Type": "application/json",
      ...(version ? { "If-Match": String(version) } : {}),
    },
    body: JSON.stringify(data),
  });
  const body =
    response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !["/auth/login", "/auth/me"].includes(path))
      window.dispatchEvent(new Event("expired"));
    const fields = Object.entries(body?.fieldErrors ?? {})
      .map(([key, errors]) => [key, errors].join(": "))
      .join(" · ");
    throw Object.assign(
      new Error(
        fields || body?.message || "Service unavailable. Please retry.",
      ),
      { code: response.status },
    );
  }
  return body;
}
