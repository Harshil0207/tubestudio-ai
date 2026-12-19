import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Headers,
  Param,
  Body,
  Query,
  ParseUUIDPipe,
  Module,
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { z } from "zod";
import { Database, AuthModule } from "./auth";
import {
  ChannelContext,
  IntelligenceModule,
  python,
  encryptionKey,
} from "./intelligence";
import { open } from "./vault";
import { exchange, open as decryptGoogle, get, videoRetention } from "./youtube/google";

function input<T>(schema: z.ZodType<T>, body: unknown) {
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    throw new BadRequestException(
      "Check the submitted fields or provider response."
    );
  return parsed.data;
}
const text = (n: number) => z.string().trim().min(1).max(n);
const title = text(100),
  hook = text(300),
  content = text(40000);
const idea = z
  .object({
    title,
    hook,
    points: z.array(text(240)).min(1).max(5),
    effort: z.enum(["Low", "Medium", "High"]),
  })
  .strict();
const settings = z
  .object({
    provider: text(20),
    model: text(100),
    fingerprint: text(100),
    confirmed: z.literal(true),
  })
  .strict()
  .optional();
const changes = z
  .object({
    revision: z.number().int().nonnegative(),
    title: title.optional(),
    hook: hook.optional(),
    planned: z.iso.date().nullable().optional(),
    favourite: z.boolean().optional(),
    stage: z
      .enum([
        "Proposed",
        "Saved",
        "Approved",
        "Rejected",
        "Scripted",
        "Recorded",
      ])
      .optional(),
    script: content.optional(),
  })
  .strict();
const uuid = new ParseUUIDPipe();
const list = z.object({
  items: z
    .array(
      z.object({
        id: text(100),
        snippet: z.object({ title: text(300) }),
        contentDetails: z.object({
          relatedPlaylists: z.object({ uploads: text(150) }),
        }),
      })
    )
    .default([]),
});
const videos = z.object({
  items: z
    .array(
      z.object({
        id: text(100),
        snippet: z.object({
          title: text(300),
          publishedAt: z.string(),
          channelId: z.string(),
          channelTitle: z.string().optional(),
        }),
        status: z.object({ privacyStatus: z.string() }),
        statistics: z
          .object({
            viewCount: z.string().optional(),
            likeCount: z.string().optional(),
            commentCount: z.string().optional(),
          })
          .optional(),
      })
    )
    .default([]),
});
const discoveryQuery = z.object({
  topic: text(100),
  region: z.string().regex(/^[A-Z]{2}$/).optional(),
});
const searchResults = z.object({
  items: z.array(z.object({ id: z.object({ videoId: text(100) }) })).default([]),
});
const words = (s: string) =>
  new Set(s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
function score(
  v: z.infer<typeof idea>,
  niche: string,
  topic: string,
  titles: string[]
) {
  const tokens = words(v.title + " " + v.hook + " " + v.points.join(" "));
  const match = (s: string) => [...words(s)].some((w) => tokens.has(w));
  const factors = [
    {
      label: "Production ease · " + v.effort,
      value: { Low: 30, Medium: 20, High: 10 }[v.effort],
      max: 30,
    },
  ];
  if (words(niche).size)
    factors.push({
      label: "Niche keyword match",
      value: match(niche) ? 30 : 0,
      max: 30,
    });
  if (words(topic).size)
    factors.push({
      label: "Requested topic match",
      value: match(topic) ? 20 : 0,
      max: 20,
    });
  if (titles.length >= 3) {
    const subject = words(v.title);
    const common = titles.filter((t) =>
      [...words(t)].some(
        (w) =>
          subject.has(w) &&
          ![
            "the",
            "for",
            "and",
            "how",
            "with",
            "you",
            "your",
            "this",
            "from",
            "are",
            "what",
          ].includes(w)
      )
    ).length;
    factors.push({
      label:
        "Title vocabulary overlap (" + common + " of " + titles.length + ")",
      value: Math.min(3, common) * 5,
      max: 15,
    });
  }
  if (titles.length)
    factors.push({
      label: "New title in synced sample",
      value: titles.some((t) => t.toLowerCase() === v.title.toLowerCase())
        ? 0
        : 20,
      max: 20,
    });
  return {
    factors,
    score: Math.round(
      (100 * factors.reduce((n, f) => n + f.value, 0)) /
        factors.reduce((n, f) => n + f.max, 0)
    ),
  };
}
@Controller("studio/:channel")
export class Studio {
  constructor(private db: Database, private intel: ChannelContext) {}
  private async load(h: string, id: string) {
    const ctx = await this.intel.load(h, id);
    return {
      ...ctx,
      scope: { userId: ctx.userId, channel: ctx.row.channelId },
    };
  }
  @Get("videos/:video")
  async video(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Param("video") videoId: string,
    @Query("section") section: string
  ) {
    const ctx = await this.load(h, id);
    if (!/^[\w-]{11}$/.test(videoId) || !["details", "insights", "comments"].includes(section))
      throw new BadRequestException("Choose a video and section.");
    const row = await this.db.youTubeChannel.findFirst({
      where: { id, userId: ctx.userId },
      select: { token: true, analytics: true },
    });
    if (!row?.token) throw new BadRequestException("Reconnect YouTube first.");
    try {
      const { access_token } = await exchange({
        grant_type: "refresh_token",
        refresh_token: decryptGoogle(row.token, ctx.userId + ":" + ctx.scope.channel),
      });
      const { items } = z.object({ items: z.array(z.object({
        id: z.literal(videoId),
        snippet: z.object({
          channelId: z.string(), title: z.string(), description: z.string(),
          publishedAt: z.string(), tags: z.array(z.string()).optional(),
        }),
        status: z.object({
          privacyStatus: z.string(), uploadStatus: z.string().optional(),
          madeForKids: z.boolean().optional(), containsSyntheticMedia: z.boolean().optional(),
        }),
        contentDetails: z.object({ duration: z.string(), caption: z.string() }),
        statistics: z.record(z.string(), z.string()).optional(),
      })).default([]) }).parse(await get(access_token, "videos", {
        id: videoId, part: "snippet,status,statistics,contentDetails",
      }));
      const video = items.find((item) => item.snippet.channelId === ctx.scope.channel);
      if (!video) throw new NotFoundException("Video unavailable on this channel.");
      const day = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
      const dates = { startDate: day(28), endDate: day(1) };
      const retention = section === "insights" && row.analytics
        ? await videoRetention(access_token, ctx.scope.channel, videoId, dates).catch(() => [])
        : [];
      let comments = null;
      if (section === "comments" && !video.status.madeForKids) {
        const comment = z.object({
          id: z.string(),
          snippet: z.object({ topLevelComment: z.object({ snippet: z.object({
            authorDisplayName: z.string(), textDisplay: z.string(), publishedAt: z.string(),
          }) }) }),
        });
        const result = await get(access_token, "commentThreads", {
          videoId, part: "snippet", textFormat: "plainText", maxResults: "50",
        }).catch(() => null);
        if (result) comments = z.object({ items: z.array(comment).default([]) }).parse(result)
          .items.map(({ id, snippet }) => ({ id, ...snippet.topLevelComment.snippet }));
      }
      return { video, analytics: row.analytics, retention, dates, comments };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw new ServiceUnavailableException("Could not load video data from YouTube. Check the connection and try again.");
    }
  }
  @Get("discovery")
  async discover(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Query() query: unknown
  ) {
    const ctx = await this.load(h, id);
    const { topic, region } = input(discoveryQuery, query);
    const row = await this.db.youTubeChannel.findFirst({
      where: { id, userId: ctx.userId },
      select: { token: true },
    });
    if (!row?.token)
      throw new BadRequestException("Reconnect YouTube to search public videos.");
    const publishedAfter = new Date(Date.now() - 28 * 86400000).toISOString();
    try {
      const { access_token: access } = await exchange({
        grant_type: "refresh_token",
        refresh_token: decryptGoogle(row.token, ctx.userId + ":" + ctx.scope.channel),
      });
      const search = searchResults.parse(await get(access, "search", {
        part: "snippet",
        type: "video",
        q: topic,
        publishedAfter,
        order: "relevance",
        maxResults: "12",
        ...(region ? { regionCode: region } : {}),
      }));
      const ids = [...new Set(search.items.map(({ id }) => id.videoId))];
      const matches = ids.length ? videos.parse(await get(access, "videos", {
        id: ids.join(","),
        part: "snippet,status,statistics",
      })).items : [];
      const byId = new Map(matches.map((video) => [video.id, video]));
      return {
        topic,
        region: region ?? null,
        publishedAfter,
        checkedAt: new Date().toISOString(),
        videos: ids.flatMap((videoId) => {
          const video = byId.get(videoId);
          if (!video || video.status.privacyStatus !== "public") return [];
          return [{
            id: videoId,
            title: video.snippet.title,
            channelTitle: video.snippet.channelTitle ?? null,
            publishedAt: video.snippet.publishedAt,
            views: video.statistics?.viewCount ?? null,
          }];
        }),
      };
    } catch (error) {
      if (error instanceof Error && error.message === "reconnect")
        throw new BadRequestException("Reconnect YouTube to search public videos.");
      throw new ServiceUnavailableException(
        "YouTube search is unavailable. Check API access and quota, then try again."
      );
    }
  }
  private active = new Set<string>();
  protected invoke = python;
  private async create(
    ctx: Awaited<ReturnType<Studio["load"]>>,
    task: string,
    data: object,
    ai: z.infer<typeof settings>
  ) {
    if (!ai) return this.invoke({ task, context: data });
    const { userId } = ctx;
    const c = await this.db.aiCredential.findUnique({ where: { userId } });
    if (
      !c ||
      c.model !== ai.model ||
      c.provider !== ai.provider ||
      ctx.fingerprint !== ai.fingerprint ||
      this.active.has(userId)
    )
      throw new ConflictException(
        "Profile or provider changed, or generation already in progress. Refresh and retry."
      );
    this.active.add(userId);
    try {
      const key = open(
        c.encryptedKey,
        userId + ":" + c.provider,
        encryptionKey()
      );
      const result = await this.invoke({
        task,
        context: data,
        provider: c.provider,
        model: c.model,
        key,
      });
      if (
        JSON.stringify(result).includes(key) ||
        z
          .object({ error: z.unknown().refine((x) => x !== undefined) })
          .safeParse(result).success
      )
        throw new BadRequestException(
          "Provider request failed. Check your key, model and quota."
        );
      return result;
    } finally {
      this.active.delete(userId);
    }
  }
  @Get() async index(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string
  ) {
    const ctx = await this.load(h, id);
    const [projects, competitors, provider] = await Promise.all([
      this.db.contentProject.findMany({
        where: ctx.scope,
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { versions: true } } },
      }),
      this.db.competitor.findMany({ where: { ownerId: id } }),
      this.db.aiCredential.findUnique({
        where: { userId: ctx.userId },
        select: { provider: true, model: true },
      }),
    ]);
    return {
      projects,
      competitors,
      provider,
      fingerprint: ctx.fingerprint,
      preferences: ctx.context.preferences,
      titles: ctx.context.titles,
    };
  }
  @Post("projects")
  async add(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Body() body: unknown
  ) {
    const { scope } = await this.load(h, id);
    const data = input(
      z
        .object({
          title,
          format: z.enum(["Long-form", "Short"]),
          script: content.optional(),
        })
        .strict(),
      body
    );
    return this.db.contentProject.create({
      data: {
        ...scope,
        title: data.title,
        format: data.format,
        origin: "Creator",
        stage: data.script ? "Scripted" : "Saved",
        hook: "What will change by the end of this video?",
        brief: {
          points: [data.title],
          topic: data.title,
          effort: "Unrated",
          factors: [],
          score: null,
        },
        ...(data.script
          ? { versions: { create: { content: data.script } } }
          : {}),
      },
    });
  }
  @Post("thumbnail")
  async concept(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Body() body: unknown
  ) {
    const { title: subject, ai } = input(
      z.object({ title, ai: settings }).strict(),
      body
    );
    if (!ai) throw new BadRequestException("Confirm your provider.");
    const ctx = await this.load(h, id);
    return input(
      z.object({
        concepts: z
          .array(
            z.object({
              caption: text(50),
              color: z.string().regex(/^#[0-9a-f]{6}$/i),
              direction: text(240),
            })
          )
          .min(1)
          .max(3),
      }),
      await this.create(
        ctx,
        "thumbnail",
        { title: subject, preferences: ctx.context.preferences },
        ai
      )
    );
  }
  @Post("ideas") async generate(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Body() body: unknown
  ) {
    const { topic, format, ai } = input(
      z
        .object({
          topic: z.string().trim().max(100),
          format: z.enum(["Short", "Long-form"]),
          ai: settings,
        })
        .strict(),
      body
    );
    const ctx = await this.load(h, id);
    const { preferences, titles } = ctx.context;
    if (!topic && !preferences.niche && !titles.length)
      throw new BadRequestException(
        "Enter a topic or save your channel niche."
      );
    const recent = await this.db.contentProject.findMany({
      where: { ...ctx.scope, format },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { title: true, stage: true, favourite: true },
    });
    const avoid = recent.map((p) => p.title),
      liked = recent
        .filter((p) => p.favourite || p.stage === "Approved")
        .map((p) => p.title);
    const result = await this.create(
      ctx,
      "ideas",
      { ...ctx.context, topic, format, avoid, liked, round: recent.length },
      ai
    );
    const { ideas } = input(z.object({ ideas: z.array(idea).max(3) }), result);
    const used = new Set(
      [...avoid, ...titles].map((s) => s.trim().toLowerCase())
    );
    const unique = ideas.filter((v) => {
      const s = v.title.toLowerCase();
      if (used.has(s)) return false;
      used.add(s);
      return true;
    });
    if (!unique.length)
      throw new BadRequestException(
        "No fresh ideas found. Try a more specific topic."
      );
    return this.db.$transaction(
      unique.map((v) =>
        this.db.contentProject.create({
          data: {
            ...ctx.scope,
            format,
            title: v.title,
            hook: v.hook,
            origin: ai ? ai.provider + " · " + ai.model : "Local template",
            brief: {
              topic,
              points: v.points,
              effort: v.effort,
              ...score(v, preferences.niche, topic, titles),
            },
          },
        })
      )
    );
  }
  @Patch("projects/:pid") async edit(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Param("pid", uuid) pid: string,
    @Body() body: unknown
  ) {
    const { scope } = await this.load(h, id);
    const { revision, script, ...data } = input(changes, body);
    return this.db.$transaction(async (tx) => {
      const result = await tx.contentProject.updateMany({
        where: { ...scope, id: pid, revision },
        data: {
          ...data,
          ...(data.stage === "Rejected" ? { planned: null } : {}),
          ...(script ? { stage: "Scripted" } : {}),
          revision: { increment: 1 },
        },
      });
      if (!result.count)
        throw new ConflictException("Project changed. Refresh before saving.");
      if (script)
        await tx.scriptVersion.create({
          data: { projectId: pid, content: script },
        });
      return { revision: revision + 1 };
    });
  }
  @Delete("projects/:pid")
  async destroy(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Param("pid", uuid) pid: string,
    @Body() body: unknown
  ) {
    const { scope } = await this.load(h, id);
    const { revision } = input(
      z.object({ revision: z.number().int().nonnegative() }).strict(),
      body
    );
    const result = await this.db.contentProject.deleteMany({
      where: { ...scope, id: pid, revision },
    });
    if (!result.count)
      throw new ConflictException("Project changed. Refresh before deleting.");
    return result;
  }
  @Get("projects/:pid/versions") async versions(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Param("pid", uuid) pid: string
  ) {
    const { scope } = await this.load(h, id);
    return this.db.scriptVersion.findMany({
      where: { projectId: pid, project: scope },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }
  @Post("projects/:pid/script") async script(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Param("pid", uuid) pid: string,
    @Body() body: unknown
  ) {
    const { duration, ai, revision } = input(
      z
        .object({
          duration: z.number().int().min(15).max(1200),
          ai: settings,
          revision: z.number().int(),
        })
        .strict(),
      body
    );
    const ctx = await this.load(h, id);
    const p = await this.db.contentProject.findFirst({
      where: { ...ctx.scope, id: pid, revision },
    });
    if (!p) throw new NotFoundException("Refresh the project first.");
    const { points } = input(
      z.object({ points: z.array(z.string()) }),
      p.brief
    );
    const result = await this.create(
      ctx,
      "script",
      {
        preferences: ctx.context.preferences,
        idea: { title: p.title, hook: p.hook, format: p.format, points },
        durationSeconds: duration,
      },
      ai
    );
    return input(z.object({ script: content }).strict(), result);
  }
  @Post("competitors") async compare(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Body() body: unknown
  ) {
    const { handle } = input(
      z.object({
        handle: z
          .string()
          .trim()
          .regex(/^(@[\p{L}\p{M}\p{N}._-]{1,40}|UC[\w-]{22})$/u),
      }),
      body
    );
    const ctx = await this.load(h, id);
    const row = await this.db.youTubeChannel.findFirst({
      where: { id, userId: ctx.userId },
      select: { token: true },
    });
    if (!row?.token)
      throw new BadRequestException(
        "Reconnect YouTube to look up public channels."
      );
    try {
      const { access_token: access } = await exchange({
        grant_type: "refresh_token",
        refresh_token: decryptGoogle(
          row.token,
          ctx.userId + ":" + ctx.scope.channel
        ),
      });
      const channel = list.parse(
        await get(access, "channels", {
          part: "snippet,contentDetails",
          ...(handle.startsWith("@") ? { forHandle: handle } : { id: handle }),
        })
      ).items[0];
      if (!channel || channel.id === ctx.scope.channel)
        throw new BadRequestException(
          "Choose a valid public channel other than your own."
        );
      const ids = z
        .object({
          items: z
            .array(
              z.object({ contentDetails: z.object({ videoId: text(100) }) })
            )
            .default([]),
        })
        .parse(
          await get(access, "playlistItems", {
            part: "contentDetails",
            playlistId: channel.contentDetails.relatedPlaylists.uploads,
            maxResults: "20",
          })
        )
        .items.map((i) => i.contentDetails.videoId);
      const clips = ids.length
        ? videos
            .parse(
              await get(access, "videos", {
                part: "snippet,status,statistics",
                id: ids.join(","),
              })
            )
            .items.filter(
              (v) =>
                v.status.privacyStatus === "public" &&
                v.snippet.channelId === channel.id
            )
            .map((v) => ({
              id: v.id,
              title: v.snippet.title,
              date: v.snippet.publishedAt,
              ...v.statistics,
            }))
        : [];
      const terms = input(
        z.array(
          z.object({
            term: text(300),
            ids: z.array(z.string()),
            shared: z.boolean(),
          })
        ),
        await python({
          task: "compare",
          context: { titles: ctx.videos.map((v) => v.title), videos: clips },
        })
      );
      const externalId = channel.id;
      await this.db.competitor.upsert({
        where: { ownerId_externalId: { ownerId: id, externalId } },
        create: { ownerId: id, externalId },
        update: {},
      });
      return {
        externalId,
        title: channel.snippet.title,
        clips,
        terms,
        own: ctx.videos.length,
      };
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      throw new ServiceUnavailableException(
        "Could not fetch public uploads. Check YouTube access and quota, then retry."
      );
    }
  }
  @Delete("competitors/:pid") async remove(
    @Headers("cookie") h: string,
    @Param("channel", uuid) id: string,
    @Param("pid", uuid) pid: string
  ) {
    await this.load(h, id);
    return this.db.competitor.deleteMany({ where: { id: pid, ownerId: id } });
  }
}
@Module({ imports: [AuthModule, IntelligenceModule], controllers: [Studio] })
export class StudioModule {}
