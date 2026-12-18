import { Injectable } from "@nestjs/common";
import { Database } from "./auth";
import { open, seal, channels, exchange } from "./youtube/google";
import { z } from "zod";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, open as file, rm, stat } from "node:fs/promises";
import { Readable } from "node:stream";

export const block = 1024 * 1024;
export const options = z
  .object({
    start: z.number().min(0).max(3600),
    length: z.number().min(1).max(600),
    vertical: z.boolean(),
    mute: z.boolean(),
  })
  .strict();
export const metadata = z
  .object({
    title: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[^<>]+$/),
    description: z
      .string()
      .max(4000)
      .regex(/^[^<>]*$/),
    privacy: z.enum(["private", "unlisted", "public"]),
    children: z.boolean(),
    synthetic: z.boolean(),
    cover: z.string().uuid().nullable(),
    publishAt: z.string().datetime().nullable(),
  })
  .strict();
import { existsSync } from "node:fs";
import { createInterface } from "node:readline";
export function executable() {
  const configured = process.env.FFMPEG_BIN;
  if (configured && configured !== "ffmpeg") return configured;
  const local = join(
    __dirname,
    "../../.local/ffmpeg",
    process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"
  );
  return existsSync(local) ? local : "ffmpeg";
}
export async function verifyDestination(owner: {
  upload: boolean;
  token: string;
  userId: string;
  channelId: string;
}) {
  if (!owner.upload || !owner.token) throw Error("permission");
  const grant = await exchange({
    grant_type: "refresh_token",
    refresh_token: open(owner.token, owner.userId + ":" + owner.channelId),
  });
  if (
    grant.scope &&
    !grant.scope
      .split(" ")
      .includes("https://www.googleapis.com/auth/youtube.upload")
  )
    throw Error("permission");
  const mine = await channels(grant.access_token);
  if (mine.length !== 1 || mine[0].id !== owner.channelId)
    throw Error("permission");
  return { access_token: grant.access_token, title: mine[0].snippet.title };
}
export async function available() {
  try {
    const { stdout } = await promisify(execFile)(
      executable(),
      ["-hide_banner", "-encoders"],
      {
        timeout: 4000,
        windowsHide: true,
      }
    );
    return /\blibx264\b/.test(stdout) && /\baac\b/.test(stdout);
  } catch {
    return false;
  }
}
export async function* bytes(
  db: Database,
  id: string,
  start: number,
  end: number
) {
  while (start <= end) {
    const offset = Math.floor(start / block) * block;
    const part = await db.mediaPart.findUniqueOrThrow({
      where: { assetId_offset: { assetId: id, offset } },
    });
    const data = Buffer.from(part.data).subarray(
      start - offset,
      end - offset + 1
    );
    if (!data.length) throw Error("Missing media");
    yield data;
    start += data.length;
  }
}
const delayed = (ms: number) => new Date(Date.now() + ms);
const call = (url: string, init: RequestInit) =>
  fetch(url, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(90000),
  });
@Injectable()
export class MediaWorker {
  constructor(private db: Database) {}
  private timer?: NodeJS.Timeout;
  private running = false;
  onModuleInit() {
    if (process.env.NODE_ENV !== "test" && !process.env.NODE_TEST_CONTEXT)
      this.timer = setInterval(() => {
        void this.tick().catch(() => console.error("Media queue unavailable"));
      }, 4000).unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async tick(only?: string) {
    if (this.running) return;
    this.running = true;
    try {
      if (!only) {
        await this.db.studioAsset.deleteMany({
          where: { status: "receiving", updatedAt: { lt: delayed(-86400000) } },
        });
        await this.db.studioAsset.updateMany({
          where: { status: "rendering", updatedAt: { lt: delayed(-1300000) } },
          data: { status: "failed" },
        });
      }
      await Promise.allSettled([this.publish(only), this.render(only)]).then(
        (results) => {
          if (results.some((r) => r.status === "rejected"))
            throw Error("Worker unavailable");
        }
      );
    } finally {
      this.running = false;
    }
  }
  private async render(only?: string) {
    const table = this.db.studioAsset;
    const a = await table.findFirst({
      where: { id: only, status: "queued" },
      orderBy: { createdAt: "asc" },
    });
    if (
      !a ||
      !a.source ||
      !(
        await table.updateMany({
          where: { id: a.id, status: "queued" },
          data: { status: "rendering" },
        })
      ).count
    )
      return;
    const dir = await mkdtemp(join(tmpdir(), "tube-"));
    try {
      const input = join(dir, "raw"),
        out = join(dir, "output.mp4");
      const src = await table.findFirstOrThrow({
        where: { id: a.source, ownerId: a.ownerId, status: "ready" },
      });
      const f = await file(input, "wx");
      try {
        await f.writeFile(
          Readable.from(bytes(this.db, src.id, 0, src.size - 1))
        );
      } finally {
        await f.close();
      }
      const opt = options.parse(a.options);
      const scale = opt.vertical
        ? "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280"
        : "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2";
      await new Promise<void>((resolve, reject) => {
        const proc = spawn(
          executable(),
          [
            "-nostdin",
            "-progress",
            "pipe:1",
            "-nostats",
            "-v",
            "error",
            "-protocol_whitelist",
            "file",
            "-format_whitelist",
            "mov,matroska,webm",
            "-f",
            src.mime === "video/mp4" ? "mov" : "matroska",
            "-ss",
            String(opt.start),
            "-i",
            input,
            "-t",
            String(opt.length),
            "-vf",
            scale + ",setsar=1",
            "-map",
            "0:v:0",
            "-map",
            "0:a:0?",
            "-map_metadata",
            "-1",
            "-fs",
            String(256 * block),
            "-threads",
            "2",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            ...(opt.mute ? ["-an"] : ["-c:a", "aac"]),
            "-movflags",
            "+faststart",
            out,
          ],
          {
            stdio: ["ignore", "pipe", "ignore"],
            windowsHide: true,
            timeout: 1200000,
          }
        );
        let progress = 0;
        const lines = createInterface({ input: proc.stdout! });
        lines.on("line", (line) => {
          if (!line.startsWith("out_time_us=")) return;
          const value = Math.min(
            99,
            Math.floor(Number(line.split("=")[1]) / 10000 / opt.length)
          );
          if (!Number.isFinite(value) || value <= progress) return;
          progress = value;
          void table
            .updateMany({
              where: { id: a.id, status: "rendering" },
              data: { options: { ...opt, progress } },
            })
            .catch(() => proc.kill());
        });
        const check = setInterval(() => {
          void table
            .count({ where: { id: a.id, status: "rendering" } })
            .then((n) => {
              if (!n) proc.kill();
            })
            .catch(() => proc.kill());
        }, 3000);
        proc.on("error", reject);
        proc.on("close", (code) => {
          clearInterval(check);
          if (code === 0) resolve();
          else reject(Error("render"));
        });
      });
      const size = (await stat(out)).size;
      await promisify(execFile)(
        executable(),
        [
          "-nostdin",
          "-v",
          "error",
          "-xerror",
          "-i",
          out,
          "-map",
          "0:v:0",
          "-frames:v",
          "1",
          "-f",
          "null",
          "-",
        ],
        { windowsHide: true, timeout: 20000 }
      );
      if (size < 32 || size >= 256 * block) throw Error("size");
      const used = await table.aggregate({
        where: { ownerId: a.ownerId },
        _sum: { size: true },
      });
      if ((used._sum.size || 0) + size > 1024 * block) throw Error("limit");
      const result = await file(out, "r");
      try {
        for (let offset = 0; offset < size; offset += block) {
          const data = Buffer.alloc(Math.min(block, size - offset));
          if (
            (await result.read(data, 0, data.length, offset)).bytesRead !==
            data.length
          )
            throw Error("short read");
          await this.db.mediaPart.create({
            data: { assetId: a.id, offset, data },
          });
        }
      } finally {
        await result.close();
      }
      await table.updateMany({
        where: { id: a.id, status: "rendering" },
        data: {
          status: "ready",
          size,
          received: size,
          options: { ...opt, progress: 100 },
        },
      });
    } catch {
      await this.db.mediaPart.deleteMany({ where: { assetId: a.id } });
      await table.updateMany({
        where: { id: a.id },
        data: { status: "failed" },
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  private async publish(only?: string) {
    const table = this.db.publication;
    const job = await table.findFirst({
      where: {
        assetId: only,
        status: { in: ["queued", "uploading"] },
        due: { lte: new Date() },
      },
      orderBy: { due: "asc" },
      include: { asset: { include: { owner: true } } },
    });
    if (!job) return;
    const { asset } = job,
      { owner } = asset,
      due = delayed(300000);
    const where = { id: job.id, status: "uploading", due };
    if (
      !(
        await table.updateMany({
          where: { id: job.id, updatedAt: job.updatedAt, status: job.status },
          data: { status: "uploading", due },
        })
      ).count
    )
      return;
    let complete = false;
    try {
      const m = metadata.parse(job.metadata);
      const { access_token } = await verifyDestination(owner);
      const headers = { Authorization: "Bearer " + access_token };
      const aad = "upload:" + job.id;
      let url = job.session ? open(job.session, aad) : "";
      if (!url) {
        if (m.publishAt && Date.parse(m.publishAt) <= Date.now())
          throw Error("schedule");
        const init = await call(
          "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false",
          {
            method: "POST",
            headers: {
              ...headers,
              "Content-Type": "application/json",
              "X-Upload-Content-Length": String(asset.size),
              "X-Upload-Content-Type": asset.mime,
            },
            body: JSON.stringify({
              snippet: { title: m.title, description: m.description },
              status: {
                privacyStatus: m.privacy,
                selfDeclaredMadeForKids: m.children,
                containsSyntheticMedia: m.synthetic,
                ...(m.publishAt ? { publishAt: m.publishAt } : {}),
              },
            }),
          }
        );
        if (!init.ok) throw Error("init");
        url = init.headers.get("location") || "";
        if (
          ![
            "https://www.googleapis.com",
            "https://youtube.googleapis.com",
          ].includes(new URL(url).origin)
        )
          throw Error("upload host");
        if (
          !(
            await table.updateMany({ where, data: { session: seal(url, aad) } })
          ).count
        )
          return;
      }
      const put = (range: string, body?: Buffer<ArrayBuffer>) =>
        call(url, {
          method: "PUT",
          headers: {
            ...headers,
            "Content-Type": asset.mime,
            "Content-Range": "bytes " + range + "/" + asset.size,
          },
          body,
        });
      let offset = 0,
        response: Response | undefined;
      if (job.session) {
        response = await put("*", Buffer.alloc(0));
        if (response.status === 308) {
          const range = response.headers.get("range");
          offset = range ? Number(range.split("-")[1]) + 1 : 0;
          response = undefined;
        }
      }
      if (!response) {
        const end = Math.min(offset + 4 * block, asset.size) - 1;
        const parts: Buffer[] = [];
        for await (const chunk of bytes(this.db, asset.id, offset, end))
          parts.push(chunk);
        if (!(await table.count({ where }))) return;
        response = await put(offset + "-" + end, Buffer.concat(parts));
      }
      if (response.status === 308) {
        const sent = Number(response.headers.get("range")?.split("-")[1]) + 1;
        if (!Number.isSafeInteger(sent) || sent <= offset || sent > asset.size)
          throw Error("stalled");
        await table.updateMany({
          where,
          data: { sent, due: new Date(), attempts: 0 },
        });
        return;
      }
      if (!response.ok)
        throw Error(
          response.status === 404 || response.status === 410
            ? "expired"
            : "transfer"
        );
      const result = z
        .object({
          id: z.string().regex(/^[\w-]+$/),
          status: z.object({ privacyStatus: z.string() }).optional(),
        })
        .parse(await response.json());
      await table.updateMany({
        where,
        data: {
          sent: asset.size,
          videoId: result.id,
          status: m.cover ? "thumbnail pending" : "uploaded",
          session: null,
          actualPrivacy: result.status?.privacyStatus ?? null,
        },
      });
      complete = true;
      if (m.cover) {
        const image = await this.db.studioAsset.findFirstOrThrow({
          where: {
            id: m.cover,
            ownerId: owner.id,
            status: "ready",
            mime: "image/jpeg",
          },
        });
        const parts: Buffer[] = [];
        for await (const data of bytes(this.db, image.id, 0, image.size - 1))
          parts.push(data);
        const r = await call(
          "https://www.googleapis.com/upload/youtube/v3/thumbnails/set?uploadType=media&videoId=" +
            result.id,
          {
            method: "POST",
            headers: { ...headers, "Content-Type": image.mime },
            body: Buffer.concat(parts),
          }
        );
        if (!r.ok) throw Error("thumbnail");
        await table.updateMany({
          where: { id: job.id },
          data: { status: "uploaded" },
        });
      }
    } catch (e) {
      const reason = e instanceof Error ? e.message : "";
      const stop =
        ["permission", "expired", "schedule"].includes(reason) ||
        job.attempts >= 2;
      await table.updateMany({
        where: complete ? { id: job.id } : where,
        data: complete
          ? { status: "uploaded · thumbnail failed" }
          : {
              status: stop ? "needs review" : "queued",
              attempts: { increment: 1 },
              due: delayed(15000 * 2 ** job.attempts),
            },
      });
    }
  }
}
