// Who sent a request, as far as rate limits need to know. Server only.

/** The address, hashed: enough to slow down one sender, never stored as it is. */
export async function sender(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return Buffer.from(digest).toString("hex").slice(0, 24);
}
