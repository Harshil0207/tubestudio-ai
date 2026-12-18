import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { IncomingMessage, ServerResponse } from "node:http";
import { AuthModule } from "./auth";

import { Module } from "@nestjs/common";
import { YouTubeModule } from "./youtube/module";
import { IntelligenceModule } from "./intelligence";
import { MediaModule } from "./media";
import { StudioModule } from "./studio";
@Module({
  imports: [
    AuthModule,
    YouTubeModule,
    IntelligenceModule,
    StudioModule,
    MediaModule,
  ],
})
class AppModule {}
import { randomUUID } from "node:crypto";
export function validateProduction(env: NodeJS.ProcessEnv) {
  if (env.NODE_ENV !== "production") return;
  const errors: string[] = [];
  const origin = URL.parse(env.WEB_ORIGIN ?? "");
  if (
    origin?.protocol !== "https:" ||
    origin.origin !== env.WEB_ORIGIN
  )
    errors.push("WEB_ORIGIN must be an HTTPS origin without a trailing slash.");
  for (const name of ["DATABASE_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) {
    if (!env[name]?.trim()) errors.push(name + " is required.");
  }
  const keyPattern = /^[0-9a-f]{64}$/i;
  const aiKey = env.AI_KEY_ENCRYPTION_SECRET ?? "";
  const youtubeKey = env.YOUTUBE_TOKEN_KEY ?? "";
  if (!keyPattern.test(aiKey))
    errors.push("AI_KEY_ENCRYPTION_SECRET must contain exactly 64 hex characters.");
  if (!keyPattern.test(youtubeKey))
    errors.push("YOUTUBE_TOKEN_KEY must contain exactly 64 hex characters.");
  if (keyPattern.test(aiKey) && aiKey.toLowerCase() === youtubeKey.toLowerCase())
    errors.push("AI_KEY_ENCRYPTION_SECRET and YOUTUBE_TOKEN_KEY must differ.");
  if (errors.length)
    throw Error("Invalid production configuration. " + errors.join(" "));
}
export async function createApp() {
  validateProduction(process.env);
  const app = await NestFactory.create(AppModule, {
    logger: ["error", "warn"],
  });
  app.setGlobalPrefix("api/v1");
  if (require.main === module) app.enableShutdownHooks();
  const origin = process.env.WEB_ORIGIN || "http://localhost:3000";
  const limits = new Map<string, number>();
  let reset = Date.now() + 60000;
  app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
    res.setHeader("X-Request-ID", randomUUID());
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (req.method !== "GET" && req.headers.origin !== origin) {
      res.writeHead(403).end();
      return;
    }
    if (Date.now() > reset) {
      limits.clear();
      reset = Date.now() + 60000;
    }
    const key =
      req.socket.remoteAddress +
      ":" +
      (req.method === "GET"
        ? "read"
        : req.headers["content-type"] === "application/octet-stream"
        ? "part"
        : "write");
    const count = (limits.get(key) || 0) + 1;
    if (
      count > (req.method === "GET" ? 180 : key.endsWith(":part") ? 300 : 20)
    ) {
      res.writeHead(429).end();
      return;
    }
    limits.set(key, count);
    next();
  });
  return app;
}
if (require.main === module)
  createApp().then((app) =>
    app.listen(Number(process.env.PORT || 4000), process.env.HOST || "127.0.0.1")
  );
