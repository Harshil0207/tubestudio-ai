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
  const origin = new URL(env.WEB_ORIGIN || "http://localhost");
  if (
    origin.protocol !== "https:" ||
    origin.origin !== env.WEB_ORIGIN ||
    !env.DATABASE_URL ||
    !env.GOOGLE_CLIENT_ID ||
    !env.GOOGLE_CLIENT_SECRET ||
    ![env.AI_KEY_ENCRYPTION_SECRET, env.YOUTUBE_TOKEN_KEY].every((v) =>
      /^[0-9a-f]{64}$/i.test(v || "")
    ) ||
    env.AI_KEY_ENCRYPTION_SECRET?.toLowerCase() ===
      env.YOUTUBE_TOKEN_KEY?.toLowerCase()
  )
    throw Error(
      "Require HTTPS WEB_ORIGIN, PostgreSQL, Google OAuth and independent 32-byte encryption keys."
    );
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
    app.listen(Number(process.env.PORT || 4000), "127.0.0.1")
  );
