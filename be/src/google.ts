import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import type { ServerResponse } from "node:http";
import { z } from "zod";

const identity = z.object({
  sub: z.string().min(1).max(255),
  email: z.string().trim().email().max(254).toLowerCase(),
  email_verified: z.literal(true),
  name: z.string().trim().optional(),
});
const random = () => randomBytes(32).toString("base64url");
const cookieName = "ts_google_flow";
function config() {
  const id = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const origin = process.env.WEB_ORIGIN || "http://localhost:3000";
  if (
    !id ||
    !secret ||
    (process.env.NODE_ENV === "production" && !origin.startsWith("https://"))
  )
    throw new ServiceUnavailableException(
      "Google sign-in is not configured yet. Please use email instead."
    );
  return { id, secret, redirect_uri: origin + "/api/v1/auth/google/callback" };
}
function flowCookie(res: ServerResponse, value = "") {
  res.appendHeader(
    "Set-Cookie",
    cookieName +
      "=" +
      value +
      "; Path=/api/v1/auth/google; HttpOnly; SameSite=Lax; Max-Age=" +
      (value ? 600 : 0) +
      (process.env.NODE_ENV === "production" ? "; Secure" : "")
  );
}
@Injectable()
export class GoogleOAuth {
  start(register: boolean, res: ServerResponse) {
    const { id, redirect_uri } = config();
    const state = random(),
      verifier = random();
    flowCookie(
      res,
      [register ? "register" : "login", state, verifier, Date.now()].join(".")
    );
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: id,
      redirect_uri,
      response_type: "code",
      scope: "openid email profile",
      prompt: "select_account",
      state,
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    }).toString();
    return { url: url.href };
  }
  consume(header: string | undefined, state: unknown, res: ServerResponse) {
    flowCookie(res);
    const value = header
      ?.split(/; */)
      .find((v) => v.startsWith(cookieName + "="))
      ?.slice(cookieName.length + 1);
    const match = value?.match(
      /^(login|register)\.([\w-]{43})\.([\w-]{43})\.(\d+)$/
    );
    if (!match || match[2] !== state || Date.now() - Number(match[4]) > 600000)
      return null;
    return { page: match[1], verifier: match[3] };
  }
  async exchange(code: string, verifier: string) {
    const { id, secret, redirect_uri } = config();
    const token = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        client_id: id,
        client_secret: secret,
        code,
        code_verifier: verifier,
        redirect_uri,
        grant_type: "authorization_code",
      }),
    });
    if (!token.ok) throw new Error("Google exchange failed");
    const { access_token } = z
      .object({ access_token: z.string().min(1) })
      .parse(await token.json());
    // Only trust UserInfo from Google's endpoint using the server-exchanged token.
    const profile = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      {
        headers: { Authorization: "Bearer " + access_token },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!profile.ok) throw new Error("Google profile unavailable");
    return identity.parse(await profile.json());
  }
}
