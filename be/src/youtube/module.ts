import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  ParseUUIDPipe,
  Headers,
  Res,
  Query,
  Body,
  Injectable,
  Module,
  ServiceUnavailableException,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { randomBytes, createHash } from "node:crypto";
import type { ServerResponse } from "node:http";
import { Prisma } from "@prisma/client";
import { Database, AuthModule, AuthService } from "../auth";
import {
  seal,
  open,
  read,
  reports,
  configured,
  callback,
  exchange,
  channels,
  snapshot,
} from "./google";
const random = () => randomBytes(32).toString("base64url");
const hash = (v: string) => createHash("sha256").update(v).digest("base64url");
const queue = () => ({ status: "queued", attempts: 0, due: new Date() });
@Injectable()
export class Sync {
  constructor(private db: Database) {}
  private timer?: NodeJS.Timeout;
  private busy = false;
  onModuleInit() {
    if (process.env.NODE_ENV !== "test" && !process.env.NODE_TEST_CONTEXT)
      this.timer = setInterval(() => {
        void this.tick().catch(() =>
          console.error("YouTube queue unavailable")
        );
      }, 3000).unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  private cleanup = 0;
  async tick(id?: string) {
    if (this.busy) return;
    this.busy = true;
    try {
      if (!id && Date.now() > this.cleanup) {
        await this.db.youTubeFlow.deleteMany({
          where: { expires: { lte: new Date() } },
        });
        await this.db.youTubeChannel.deleteMany({
          where: {
            OR: [
              { syncedAt: { lt: new Date(Date.now() - 29 * 86400000) } },
              {
                syncedAt: null,
                updatedAt: { lt: new Date(Date.now() - 29 * 86400000) },
              },
            ],
          },
        });
        this.cleanup = Date.now() + 3600000;
      }
      if (!configured()) return;
      const table = this.db.youTubeChannel;
      const job = await table.findFirst({
        where: {
          id,
          status: { in: ["queued", "syncing", "ready"] },
          due: { lte: new Date() },
        },
        orderBy: { due: "asc" },
      });
      if (!job) return;
      const due = new Date(Date.now() + 120000);
      if (
        !(
          await table.updateMany({
            where: { id: job.id, updatedAt: job.updatedAt },
            data: { status: "syncing", due },
          })
        ).count
      )
        return;
      const where = { id: job.id, status: "syncing", due };
      try {
        const refresh_token = open(job.token, job.userId + ":" + job.channelId);
        const { access_token } = await exchange({
          refresh_token,
          grant_type: "refresh_token",
        });
        const data = await snapshot(access_token, job.channelId, job.analytics);
        await table.updateMany({
          where,
          data: {
            title: data.title,
            snapshot: data,
            status: "ready",
            syncedAt: new Date(),
            attempts: 0,
            due: new Date(Date.now() + 86400000),
          },
        });
      } catch (e) {
        const attempts = job.attempts + 1;
        const revoked = e instanceof Error && e.message === "reconnect";
        await table.updateMany({
          where,
          data: {
            attempts,
            status: revoked ? "reconnect" : attempts >= 3 ? "failed" : "queued",
            due: new Date(Date.now() + 10000 * 2 ** attempts),
            ...(revoked
              ? {
                  analysis: Prisma.DbNull,
                  snapshot: Prisma.DbNull,
                  token: "",
                  upload: false,
                  title: "Authorization expired",
                  syncedAt: null,
                }
              : {}),
          },
        });
      }
    } finally {
      this.busy = false;
    }
  }
}
const uploadScope = "https://www.googleapis.com/auth/youtube.upload";
@Controller("youtube")
class YouTube {
  constructor(private db: Database, private auth: AuthService) {}
  @Get("channels") async list(@Headers("cookie") h: string) {
    const { id: userId } = await this.auth.current(h);
    return {
      configured: configured(),
      callback: callback(),
      channels: await this.db.youTubeChannel.findMany({
        where: { userId },
        select: {
          id: true,
          title: true,
          channelId: true,
          status: true,
          snapshot: true,
          analytics: true,
          upload: true,
          syncedAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),
    };
  }
  @Post("connect") async start(
    @Headers("cookie") h: string,
    @Body() body: { analytics?: boolean; upload?: boolean },
    @Res({ passthrough: true }) res: ServerResponse
  ) {
    const { id: userId } = await this.auth.current(h);
    if (!configured())
      throw new ServiceUnavailableException("Configure Google OAuth first.");
    if (typeof body?.analytics !== "boolean") throw new BadRequestException();
    const state =
        (body.analytics ? "1" : "0") +
        (body.upload === true ? "u" : "r") +
        random(),
      verifier = random();
    await this.db.youTubeFlow.create({
      data: {
        stateHash: hash(state + verifier),
        userId,
        expires: new Date(Date.now() + 600000),
      },
    });
    res.setHeader(
      "Set-Cookie",
      "yt_pkce=" +
        verifier +
        "; HttpOnly; SameSite=Lax; Max-Age=600; Path=/api/v1/youtube" +
        (callback().startsWith("https:") ? "; Secure" : "")
    );
    return {
      url:
        "https://accounts.google.com/o/oauth2/v2/auth?" +
        new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID!,
          redirect_uri: callback(),
          response_type: "code",
          prompt: "select_account consent",
          access_type: "offline",
          scope: [
            read,
            ...(body.analytics ? [reports] : []),
            ...(body.upload === true ? [uploadScope] : []),
          ].join(" "),
          state,
          code_challenge: hash(verifier),
          code_challenge_method: "S256",
        }),
    };
  }
  @Get("callback") async finish(
    @Headers("cookie") h: string,
    @Query("state") state: string,
    @Query("code") code: string,
    @Res() res: ServerResponse
  ) {
    const end = (result: string) => {
      res
        .writeHead(303, {
          Location: new URL("/connect?youtube=" + result, callback()).href,
          "Referrer-Policy": "no-referrer",
        })
        .end();
    };
    try {
      const { id: userId } = await this.auth.current(h);
      const verifier = h.match(/(?:^|; *)yt_pkce=([\w-]+)/)?.[1];
      if (
        !configured() ||
        !verifier ||
        typeof state !== "string" ||
        !(
          await this.db.youTubeFlow.deleteMany({
            where: {
              userId,
              stateHash: hash(state + verifier),
              expires: { gt: new Date() },
            },
          })
        ).count
      )
        return end("expired");
      res.setHeader(
        "Set-Cookie",
        "yt_pkce=; HttpOnly; SameSite=Lax; Max-Age=0; Path=/api/v1/youtube"
      );
      if (!code || typeof code !== "string") return end("cancelled");
      const result = await exchange({
        code,
        grant_type: "authorization_code",
        redirect_uri: callback(),
        code_verifier: verifier,
      });
      const scopes = result.scope?.split(" ") || [];
      const refresh = result.refresh_token;
      if (!refresh || !scopes.includes(read)) return end("permission");
      const found = await channels(result.access_token);
      if (!found.length) return end("empty");
      await this.db.$transaction(
        found.map(({ id: channelId, snippet }) => {
          const data = {
            title: snippet.title,
            upload: state[1] === "u" && scopes.includes(uploadScope),
            analytics: state.startsWith("1") && scopes.includes(reports),
            token: seal(refresh, userId + ":" + channelId),
            ...queue(),
          };
          return this.db.youTubeChannel.upsert({
            where: { userId_channelId: { userId, channelId } },
            create: { userId, channelId, ...data },
            update: {
              ...data,
              analysis: Prisma.DbNull,
              snapshot: Prisma.DbNull,
              syncedAt: null,
            },
          });
        })
      );
      return end("connected");
    } catch {
      return end("failed");
    }
  }
  @Post("sync") async sync(
    @Headers("cookie") h: string,
    @Body() body: { id?: string }
  ) {
    const { id: userId } = await this.auth.current(h);
    if (!configured()) throw new ServiceUnavailableException();
    if (
      typeof body?.id !== "string" ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(body.id)
    )
      throw new BadRequestException();
    if (
      !(
        await this.db.youTubeChannel.updateMany({
          where: { id: body.id, userId, status: { in: ["failed", "ready"] } },
          data: queue(),
        })
      ).count
    )
      throw new NotFoundException();
    return { queued: true };
  }
  @Delete("accounts/:id") async remove(
    @Headers("cookie") h: string,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const { id: userId } = await this.auth.current(h);
    const row = await this.db.youTubeChannel.findFirst({
      where: { userId, id },
    });
    if (!row) throw new NotFoundException();
    if (
      !(
        await this.db.youTubeChannel.deleteMany({
          where: { id, userId, token: row.token },
        })
      ).count
    )
      throw new NotFoundException();
    try {
      const token = open(row.token, userId + ":" + row.channelId);
      return {
        revoked: (
          await fetch("https://oauth2.googleapis.com/revoke", {
            method: "POST",
            body: new URLSearchParams({ token }),
            redirect: "error",
            signal: AbortSignal.timeout(10000),
          })
        ).ok,
      };
    } catch {
      return { revoked: false };
    }
  }
}
@Module({ imports: [AuthModule], controllers: [YouTube], providers: [Sync] })
export class YouTubeModule {}
