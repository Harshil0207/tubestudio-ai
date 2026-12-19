import {
  Module,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Headers,
  Param,
  Req,
  Res,
  ParseUUIDPipe,
  ParseIntPipe,
  BadRequestException,
  ServiceUnavailableException,
  NotFoundException,
  ConflictException,
  StreamableFile,
} from "@nestjs/common";
import { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { z } from "zod";
import { AuthModule, AuthService, Database } from "./auth";
import {
  MediaWorker,
  verifyDestination,
  available,
  options,
  metadata,
  bytes,
  block,
} from "./media-worker";
import { exchange, get, open, videoRetention } from "./youtube/google";
const uuid = new ParseUUIDPipe();
function parse<T>(schema: z.ZodType<T>, v: unknown) {
  const parsed = schema.safeParse(v);
  if (!parsed.success)
    throw new BadRequestException(
      "Check the file, time range and required fields."
    );
  return parsed.data;
}
const submission = z.object({
  name: z.string().trim().min(1).max(180),
  project: z.string().max(100),
  mime: z.enum(["video/mp4", "video/webm", "image/jpeg"]),
  size: z
    .number()
    .int()
    .min(16)
    .max(256 * block),
});
const safe = {
  id: true,
  status: true,
  metadata: true,
  sent: true,
  videoId: true,
  actualPrivacy: true,
  approvedAt: true,
};
@Controller("media/:owner")
export class Media {
  constructor(private db: Database, private auth: AuthService) {}
  private async channel(h: string, id: string) {
    const { id: userId } = await this.auth.current(h);
    const channel = await this.db.youTubeChannel.findFirst({
      where: { id, userId },
    });
    if (!channel) throw new NotFoundException();
    return channel;
  }
  @Get() async list(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string
  ) {
    const channel = await this.channel(h, ownerId);
    return {
      assets: await this.db.studioAsset.findMany({
        where: { ownerId },
        include: { publication: { select: safe } },
        orderBy: { createdAt: "desc" },
      }),
      upload: channel.upload,
      ffmpeg: await available(),
    };
  }
  @Post() async start(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string,
    @Body() body: unknown
  ) {
    const c = await this.channel(h, ownerId);
    const data = parse(submission, body);
    if (data.mime === "image/jpeg" && data.size > 2 * block)
      throw new BadRequestException("JPEG exceeds 2 MiB.");
    if (
      data.project &&
      !(await this.db.contentProject.count({
        where: {
          id: parse(z.string().uuid(), data.project),
          channel: c.channelId,
          userId: c.userId,
        },
      }))
    )
      throw new BadRequestException("Select a project from this channel.");
    const used = await this.db.studioAsset.aggregate({
      where: { ownerId },
      _sum: { size: true },
    });
    if ((used._sum.size || 0) + data.size > 1024 * block)
      throw new BadRequestException(
        "Channel storage limit reached. Delete unused media."
      );
    return this.db.studioAsset.create({ data: { ...data, ownerId } });
  }
  @Put(":id/parts/:offset") async append(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string,
    @Param("id", uuid) id: string,
    @Param("offset", ParseIntPipe) offset: number,
    @Req() req: IncomingMessage
  ) {
    await this.channel(h, ownerId);
    const a = await this.db.studioAsset.findFirst({
      where: { id, ownerId, status: "receiving", received: offset },
    });
    if (!a) throw new ConflictException("Unexpected offset.");
    const length = Math.min(block, a.size - offset);
    if (
      req.headers["content-type"] !== "application/octet-stream" ||
      Number(req.headers["content-length"]) !== length
    )
      throw new BadRequestException();
    const parts: Buffer[] = [];
    let received = 0;
    for await (const chunk of req) {
      received += chunk.length;
      if (received > length) throw new BadRequestException();
      parts.push(chunk);
    }
    if (received !== length) throw new BadRequestException();
    const data = Buffer.concat(parts);
    if (
      !offset &&
      !(a.mime === "video/mp4"
        ? data.toString("ascii", 4, 8) === "ftyp"
        : a.mime === "image/jpeg"
        ? data.toString("hex", 0, 3) === "ffd8ff"
        : data.toString("hex", 0, 4) === "1a45dfa3")
    )
      throw new BadRequestException(
        "File signature does not match the selected type."
      );
    return this.db.$transaction(async (tx) => {
      const result = await tx.studioAsset.updateMany({
        where: { id, ownerId, status: "receiving", received: offset },
        data: {
          received: offset + length,
          status: offset + length === a.size ? "ready" : "receiving",
        },
      });
      if (!result.count) throw new ConflictException();
      await tx.mediaPart.create({ data: { offset, data, assetId: id } });
      return { received: offset + length };
    });
  }
  @Get(":id/file") async file(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string,
    @Param("id", uuid) id: string,
    @Req() req: IncomingMessage,
    @Res({ passthrough: true }) res: ServerResponse
  ) {
    await this.channel(h, ownerId);
    const a = await this.db.studioAsset.findFirst({
      where: { id, ownerId, status: "ready" },
    });
    if (!a) throw new NotFoundException();
    const match = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    const start = Number(match?.[1] || 0),
      end = Math.min(a.size - 1, Number(match?.[2] || a.size - 1));
    if (start > end) throw new BadRequestException();
    res.setHeader("Accept-Ranges", "bytes");
    if (match) {
      res.statusCode = 206;
      res.setHeader(
        "Content-Range",
        "bytes " + start + "-" + end + "/" + a.size
      );
    }
    return new StreamableFile(Readable.from(bytes(this.db, id, start, end)), {
      type: a.mime,
      length: end - start + 1,
    });
  }
  @Delete(":id") async remove(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string,
    @Param("id", uuid) id: string
  ) {
    await this.channel(h, ownerId);
    if (
      await this.db.publication.count({
        where: {
          asset: { ownerId },
          videoId: null,
          metadata: { path: ["cover"], equals: id },
        },
      })
    )
      throw new ConflictException(
        "This thumbnail belongs to an approved upload."
      );
    const result = await this.db.studioAsset.deleteMany({
      where: { id, ownerId, publication: null },
    });
    if (!result.count)
      throw new ConflictException("Published or queued files are locked.");
    return result;
  }
  @Post(":id/render") async render(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string,
    @Param("id", uuid) id: string,
    @Body() body: unknown
  ) {
    await this.channel(h, ownerId);
    const source = await this.db.studioAsset.findFirst({
      where: { id, ownerId, mime: { startsWith: "video/" }, status: "ready" },
    });
    if (!source) throw new NotFoundException();
    const opt = parse(options, body);
    if (
      (await this.db.studioAsset.count({
        where: { ownerId, status: { in: ["queued", "rendering"] } },
      })) >= 3
    )
      throw new ConflictException("Wait for a render to finish first.");
    if (!(await available()))
      throw new ServiceUnavailableException(
        "Install FFmpeg and set FFMPEG_BIN."
      );
    return this.db.studioAsset.create({
      data: {
        ownerId,
        project: source.project,
        source: id,
        status: "queued",
        size: 0,
        options: opt,
        name: (opt.vertical ? "Vertical · " : "Clip · ") + source.name,
        mime: "video/mp4",
      },
    });
  }
  @Post("verify")
  async verify(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string
  ) {
    const channel = await this.channel(h, ownerId);
    try {
      const { title } = await verifyDestination(channel);
      return { channelId: channel.channelId, title, checkedAt: new Date() };
    } catch (e) {
      if (
        e instanceof Error &&
        ["permission", "reconnect", "denied"].includes(e.message)
      )
        throw new BadRequestException(
          "Reconnect this YouTube channel and grant upload access."
        );
      throw new ServiceUnavailableException(
        "Google could not verify the destination. Check API availability and quota."
      );
    }
  }
  @Post(":id/approve") async approve(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string,
    @Param("id", uuid) id: string,
    @Body() body: unknown
  ) {
    const c = await this.channel(h, ownerId);
    if (!c.upload || !c.token || c.status === "reconnect")
      throw new BadRequestException("Reconnect with upload permission.");
    const { details } = parse(
      z
        .object({
          approved: z.literal(true),
          assetId: z.literal(id),
          channelId: z.literal(c.channelId),
          details: metadata,
        })
        .strict(),
      body
    );
    if (
      details.publishAt &&
      (details.privacy !== "private" ||
        Date.parse(details.publishAt) <= Date.now() + 60000)
    )
      throw new BadRequestException(
        "Scheduling requires private visibility and a future time."
      );
    if (
      !(await this.db.studioAsset.count({
        where: { id, ownerId, status: "ready", mime: { startsWith: "video/" } },
      }))
    )
      throw new NotFoundException();
    if (
      details.cover &&
      !(await this.db.studioAsset.count({
        where: {
          id: details.cover,
          ownerId,
          status: "ready",
          mime: "image/jpeg",
        },
      }))
    )
      throw new BadRequestException("Invalid cover.");
    const publication = await this.db.publication.upsert({
      where: { assetId: id },
      update: {},
      create: { assetId: id, metadata: details },
      select: safe,
    });
    if (
      JSON.stringify(metadata.parse(publication.metadata)) !==
      JSON.stringify(details)
    )
      throw new ConflictException(
        "This file already has an approved upload with different details. Check upload history."
      );
    return publication;
  }
  @Post(":id/retry") async retry(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string,
    @Param("id", uuid) id: string,
    @Body() body: unknown
  ) {
    await this.channel(h, ownerId);
    parse(z.object({ approved: z.literal(true) }), body);
    const result = await this.db.publication.updateMany({
      where: {
        assetId: id,
        asset: { ownerId },
        status: "needs review",
        videoId: null,
      },
      data: { attempts: 0, due: new Date(), status: "queued" },
    });
    if (!result.count) throw new ConflictException();
    return result;
  }
  @Get(":id/feedback") async feedback(
    @Headers("cookie") h: string,
    @Param("owner", uuid) ownerId: string,
    @Param("id", uuid) id: string
  ) {
    const c = await this.channel(h, ownerId);
    const pub = await this.db.publication.findFirst({
      where: { assetId: id, asset: { ownerId } },
    });
    if (!pub?.videoId) throw new NotFoundException();
    try {
      const { access_token } = await exchange({
        grant_type: "refresh_token",
        refresh_token: open(c.token, c.userId + ":" + c.channelId),
      });
      const video = z
        .object({
          items: z.array(
            z.object({
              snippet: z.object({
                channelId: z.literal(c.channelId),
                publishedAt: z.string(),
                title: z.string(),
              }),
              status: z.object({
                uploadStatus: z.string(),
                privacyStatus: z.string(),
              }),
              statistics: z.object({
                viewCount: z.string().optional(),
                likeCount: z.string().optional(),
                commentCount: z.string().optional(),
              }),
            })
          ),
        })
        .parse(
          await get(access_token, "videos", {
            id: pub.videoId,
            part: "snippet,statistics,status",
          })
        ).items[0];
      if (!video) throw Error("pending");
      const day = (n: number) =>
        new Date(Date.now() - 86400000 * n).toISOString().slice(0, 10);
      const dates = { startDate: day(28), endDate: day(1) };
      let report = null;
      let retention = null;
      if (c.analytics) {
        retention = await videoRetention(access_token, c.channelId, pub.videoId, dates)
          .then((points) => ({ ...dates, points }))
          .catch(() => null);
        const result = await get(access_token, "reports", {
          ids: "channel==" + c.channelId,
          ...dates,
          filters: "video==" + pub.videoId,
          metrics:
            "views,estimatedMinutesWatched,averageViewDuration,subscribersGained",
        }).catch(() => null);
        const row = z
          .object({
            rows: z.array(
              z.tuple([z.number(), z.number(), z.number(), z.number()])
            ),
          })
          .safeParse(result).data?.rows[0];
        if (row)
          report = {
            ...dates,
            views: row[0],
            minutes: row[1],
            averageSeconds: row[2],
            subscribers: row[3],
          };
      }
      const baseline =
        z
          .object({
            report: z.object({
              startDate: z.literal(dates.startDate),
              endDate: z.literal(dates.endDate),
              metrics: z.object({ averageViewDuration: z.number() }),
            }),
          })
          .safeParse(c.snapshot).data?.report.metrics.averageViewDuration ??
        null;
      return { video, report, baseline, retention, analyticsAuthorized: c.analytics, at: new Date() };
    } catch {
      throw new ServiceUnavailableException(
        "Report unavailable. Check YouTube permissions and processing status."
      );
    }
  }
}
@Controller("health")
class Health {
  constructor(private db: Database) {}
  @Get() async ready() {
    try {
      await this.db.$queryRaw`SELECT 1 FROM "Publication" LIMIT 1`;
      return { status: "ready" };
    } catch {
      throw new ServiceUnavailableException();
    }
  }
}
@Module({
  imports: [AuthModule],
  controllers: [Media, Health],
  providers: [MediaWorker],
})
export class MediaModule {}
