import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Headers,
  Body,
  Module,
  ServiceUnavailableException,
  NotFoundException,
  BadRequestException,
  ParseUUIDPipe,
  ConflictException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { z } from "zod";
import { AuthModule, AuthService, Database } from "./auth";
import { seal, open } from "./vault";

const settings = z
  .object({
    provider: z.enum(["openai", "claude", "gemini"]),
    model: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/),
    key: z
      .string()
      .trim()
      .min(12)
      .max(512)
      .regex(/^[!-~]+$/),
  })
  .strict();
const short = z.string().trim().max(160);
const profile = z
  .object({
    niche: short,
    audience: short,
    language: short,
    goal: short,
    tone: short,
    format: short,
  })
  .strict();
const item = z.object({
  id: z.string(),
  snippet: z.object({ title: z.string(), publishedAt: z.string().optional() }),
  contentDetails: z.object({ duration: z.string().optional() }).optional(),
  statistics: z.object({ viewCount: z.string().optional() }).optional(),
});
const group = z.object({ label: z.string(), ids: z.array(z.string()) });
const historySchema = z.object({
  dated: z.number(),
  eligible: z.number(),
  latest: z.string().nullable(),
  gap: z.number().nullable(),
  comparisons: z.array(
    z.object({
      label: z.string(),
      selected: z.array(z.string()),
      others: z.array(z.string()),
      topicMedian: z.number(),
      otherMedian: z.number(),
    })
  ),
});
const signals = z.object({
  history: historySchema,
  terms: z.array(group),
  formats: z.array(group),
  medianSeconds: z.number().nullable(),
});
const field = z.string().trim().min(1).max(700);
const insight = z
  .object({
    theme: field,
    gap: field,
    sources: z.array(z.number().int().min(1).max(20)).min(1).max(4),
  })
  .strict();
const output = z
  .object({ positioning: field, experiment: field, measure: field })
  .strict();
const saved = z.object({
  result: output,
  insight: insight.nullable().optional(),
  fingerprint: z.string(),
  provider: z.string(),
  model: z.string(),
  created: z.string(),
});
export const encryptionKey = () => {
  const secret = process.env.AI_KEY_ENCRYPTION_SECRET || "";
  if (!/^[a-f0-9]{64}$/i.test(secret))
    throw new ServiceUnavailableException(
      "Server encryption is not configured."
    );
  return Buffer.from(secret, "hex");
};
export function python(input: object) {
  return new Promise<unknown>((resolve, reject) => {
    const child = spawn(
      process.env.PYTHON_BIN || "python",
      ["-I", "-B", join(__dirname, "../ai/channel.py")],
      {
        windowsHide: true,
        timeout: 40000,
        env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
      }
    );
    const fail = () =>
      reject(
        new ServiceUnavailableException(
          "Channel analysis worker unavailable. Check PYTHON_BIN."
        )
      );
    child.on("error", fail);
    child.stdin.on("error", fail);
    child.stderr.resume();
    let raw = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 200000) child.kill();
    });
    child.on("close", (code) => {
      if (code !== 0) return fail();
      try {
        resolve(JSON.parse(raw));
      } catch {
        fail();
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}
const select = { provider: true, model: true };
import { Injectable } from "@nestjs/common";
@Injectable()
export class ChannelContext {
  constructor(private db: Database, private auth: AuthService) {}
  async load(h: string, id: string) {
    const u = await this.auth.current(h);
    const row = await this.db.youTubeChannel.findFirst({
      where: { id, userId: u.id },
      select: {
        channelId: true,
        preferences: true,
        snapshot: true,
        analysis: true,
        updatedAt: true,
        status: true,
        syncedAt: true,
      },
    });
    if (!row) throw new NotFoundException();
    const preferences = profile.parse(
      row.preferences ?? {
        niche: u.niche,
        audience: u.audience,
        language: u.language,
        goal: "",
        tone: "",
        format: "",
      }
    );
    const videos =
      z
        .object({ videos: z.array(item).max(50) })
        .nullable()
        .parse(row.snapshot)
        ?.videos.map((v) => ({
          id: v.id,
          title: v.snippet.title,
          publishedAt: v.snippet.publishedAt,
          duration: v.contentDetails?.duration,
          views: v.statistics?.viewCount,
        })) ?? [];
    const context = {
      preferences,
      titles: videos.slice(0, 20).map((v) => v.title),
    };
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([context, videos.slice(0, 20).map((v) => v.id)]))
      .digest("hex");
    return { userId: u.id, row, context, fingerprint, videos };
  }
}
@Controller("intelligence")
export class Intelligence {
  constructor(
    private db: Database,
    private auth: AuthService,
    private profile: ChannelContext
  ) {}
  @Get("provider") async get(@Headers("cookie") h: string) {
    const { id: userId } = await this.auth.current(h);
    return {
      provider: await this.db.aiCredential.findUnique({
        where: { userId },
        select,
      }),
    };
  }
  @Put("provider") async save(
    @Headers("cookie") h: string,
    @Body() body: unknown
  ) {
    const { id: userId } = await this.auth.current(h);
    const parsed = settings.safeParse(body);
    if (!parsed.success)
      throw new BadRequestException("Check the provider, model ID and key.");
    const { provider, model, key: secret } = parsed.data;
    const data = {
      provider,
      model,
      encryptedKey: seal(secret, userId + ":" + provider, encryptionKey()),
    };
    return {
      provider: await this.db.aiCredential.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
        select,
      }),
    };
  }
  @Delete("provider") async remove(@Headers("cookie") h: string) {
    const { id: userId } = await this.auth.current(h);
    await this.db.aiCredential.deleteMany({ where: { userId } });
    return { provider: null };
  }
  @Get(":id/dna") async dna(
    @Headers("cookie") h: string,
    @Param("id", ParseUUIDPipe) id: string
  ) {
    const { userId, row, context, fingerprint, videos } =
      await this.profile.load(h, id);
    const prior = saved.safeParse(row.analysis).data;
    const provider = await this.db.aiCredential.findUnique({
      where: { userId },
      select,
    });
    const { history, ...evidence } = videos.length
      ? signals.parse(await python({ videos }))
      : {
          terms: [],
          formats: [],
          medianSeconds: null,
          history: {
            dated: 0,
            eligible: 0,
            gap: null,
            latest: null,
            comparisons: [],
          },
        };
    return {
      preferences: context.preferences,
      custom: !!row.preferences,
      provider,
      videos,
      evidence,
      history,
      syncedAt: row.syncedAt,
      status: row.status,
      fingerprint,
      analysis: prior?.fingerprint === fingerprint ? prior : null,
    };
  }
  @Put(":id/dna") async edit(
    @Headers("cookie") h: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown
  ) {
    const { id: userId } = await this.auth.current(h);
    const parsed = profile.safeParse(body);
    if (!parsed.success) throw new BadRequestException("Check profile fields.");
    if (
      !(
        await this.db.youTubeChannel.updateMany({
          where: { id, userId },
          data: { preferences: parsed.data, analysis: Prisma.DbNull },
        })
      ).count
    )
      throw new NotFoundException();
    return { saved: true };
  }
  protected generate = python;
  private running = new Set<string>();
  @Post(":id/analyse") async analyse(
    @Headers("cookie") h: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown
  ) {
    const { userId, context, fingerprint, row } = await this.profile.load(
      h,
      id
    );
    const credential = await this.db.aiCredential.findUnique({
      where: { userId },
    });
    if (
      !credential ||
      !context.preferences.niche ||
      !context.preferences.audience ||
      row.status === "reconnect"
    )
      throw new BadRequestException(
        "Check the connection, provider and profile."
      );
    const { provider, model, encryptedKey } = credential;
    if (
      !z
        .object({
          confirmed: z.literal(true),
          provider: z.literal(provider),
          model: z.literal(model),
          fingerprint: z.literal(fingerprint),
        })
        .strict()
        .safeParse(body).success ||
      this.running.has(userId)
    )
      throw new ConflictException(
        "Refresh your profile and confirm the current inputs."
      );
    this.running.add(userId);
    try {
      const secret = open(
        encryptedKey,
        userId + ":" + provider,
        encryptionKey()
      );
      const result = await this.generate({
        provider,
        model,
        key: secret,
        context,
      });
      const valid = output
        .extend({ insight: context.titles.length ? insight : z.null() })
        .safeParse(result);
      if (
        !valid.success ||
        valid.data.insight?.sources.some(
          (n, i, a) => n > context.titles.length || a.indexOf(n) !== i
        ) ||
        JSON.stringify(valid.data).includes(secret)
      )
        throw new BadRequestException(
          "No usable response. Check the model ID, key, quota and provider availability."
        );
      const analysis = {
        result: output.parse({
          positioning: valid.data.positioning,
          experiment: valid.data.experiment,
          measure: valid.data.measure,
        }),
        insight: valid.data.insight,
        provider,
        model,
        fingerprint,
        created: new Date().toISOString(),
      };
      if (
        !(
          await this.db.youTubeChannel.updateMany({
            where: {
              id,
              userId,
              updatedAt: row.updatedAt,
              user: { ai: { is: { encryptedKey } } },
            },
            data: { analysis },
          })
        ).count
      )
        throw new ConflictException(
          "Channel or provider changed. Refresh before trying again."
        );
      return analysis;
    } finally {
      this.running.delete(userId);
    }
  }
}
@Module({
  imports: [AuthModule],
  controllers: [Intelligence],
  providers: [ChannelContext],
  exports: [ChannelContext],
})
export class IntelligenceModule {}
