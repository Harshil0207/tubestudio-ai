import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Injectable,
  Module,
  OnModuleDestroy,
  Query,
  Patch,
  Post,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import { PrismaClient, Prisma } from "@prisma/client";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import type { ServerResponse } from "node:http";
import { GoogleOAuth } from "./google";
import { z } from "zod";

const login = z.object({
  email: z.string().trim().max(254).email().toLowerCase(),
  password: z.string().min(12).max(128),
});
const name = z.string().trim().min(1).max(60);
const profile = z.object({
  name,
  niche: z.string().trim().max(100),
  language: z.string().trim().min(1).max(40),
  audience: z.string().trim().max(160),
});
const fields = {
  id: true,
  email: true,
  name: true,
  niche: true,
  language: true,
  audience: true,
};
const secret = () => randomBytes(32).toString("hex");
const digest = (raw: string) => createHash("sha256").update(raw).digest("hex");
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key))
    )
  );
}
function cookie(header: string | undefined, key: string) {
  return digest(
    header
      ?.split(/; */)
      .find((c) => c.startsWith(key + "="))
      ?.slice(key.length + 1) || ""
  );
}
const lifetime = 14 * 86400;
function issue(res: ServerResponse, access = "", refresh = "") {
  const suffix =
    "; Path=/; HttpOnly; SameSite=Lax" +
    (process.env.NODE_ENV === "production" ? "; Secure" : "");
  res.appendHeader("Set-Cookie", [
    "ts_access=" + access + "; Max-Age=" + (access ? 900 : 0) + suffix,
    "ts_refresh=" + refresh + "; Max-Age=" + (refresh ? lifetime : 0) + suffix,
  ]);
}
@Injectable()
export class Database extends PrismaClient implements OnModuleDestroy {
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
@Injectable()
export class AuthService {
  constructor(private db: Database) {}
  async authenticate(body: unknown, register: boolean, res: ServerResponse) {
    const parsed = (register ? login.extend({ name }) : login).safeParse(body);
    if (!parsed.success)
      throw new BadRequestException(
        "Use a valid email, name and a password of 12–128 characters."
      );
    const { email, password } = parsed.data;
    let user = await this.db.user.findUnique({ where: { email } });
    if (register) {
      const salt = secret();
      const passwordHash =
        salt + ":" + (await derive(password, salt)).toString("hex");
      try {
        user = await this.db.user.create({
          data: {
            email,
            name: name.parse(Reflect.get(parsed.data, "name")),
            passwordHash,
          },
        });
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === "P2002"
        )
          throw new ConflictException("Account unavailable. Try signing in.");
        throw e;
      }
    } else {
      const [salt, hash] = (user?.passwordHash || "missing:").split(":");
      const key = await derive(password, salt);
      if (
        !user?.passwordHash ||
        !timingSafeEqual(key, Buffer.from(hash, "hex"))
      )
        throw new UnauthorizedException("Invalid email or password.");
    }
    return this.session(user.id, res);
  }
  async session(userId: string | null, res: ServerResponse, prior?: string) {
    const access = secret(),
      refresh = secret();
    const data = {
      access: digest(access),
      refresh: digest(refresh),
      validUntil: new Date(Date.now() + 900000),
      expires: new Date(Date.now() + lifetime * 1000),
    };
    const user = await this.db.$transaction(async (tx) => {
      if (userId) {
        await tx.session.deleteMany({
          where: { userId, expires: { lt: new Date() } },
        });
        await tx.session.create({ data: { ...data, userId } });
      } else {
        const result = await tx.session.updateMany({
          where: { refresh: prior, expires: { gt: new Date() } },
          data,
        });
        if (!result.count) throw new UnauthorizedException();
      }
      const session = await tx.session.findUniqueOrThrow({
        where: { access: data.access },
        select: { user: { select: fields } },
      });
      return session.user;
    });
    issue(res, access, refresh);
    return user;
  }
  async googleLogin(
    identity: Awaited<ReturnType<GoogleOAuth["exchange"]>>,
    res: ServerResponse
  ) {
    const { sub: googleSubject, email } = identity;
    let user = await this.db.user.findUnique({ where: { googleSubject } });
    const first = !user;
    if (!user) {
      // Never attach an existing password account based on email alone.
      try {
        user = await this.db.user.create({
          data: {
            googleSubject,
            email,
            name: (identity.name || email.split("@")[0]).slice(0, 60),
          },
        });
      } catch (err) {
        if (
          !(
            err instanceof Prisma.PrismaClientKnownRequestError &&
            err.code === "P2002"
          )
        )
          throw err;
        user = await this.db.user.findUnique({ where: { googleSubject } });
        if (!user) throw new ConflictException();
      }
    }
    await this.session(user.id, res);
    return first ? "/onboarding" : "/dashboard";
  }
  async current(header: string) {
    const session = await this.db.session.findFirst({
      where: {
        access: cookie(header, "ts_access"),
        validUntil: { gt: new Date() },
      },
      select: { user: { select: fields } },
    });
    if (!session) throw new UnauthorizedException();
    return session.user;
  }
  async update(header: string, body: unknown) {
    const { id } = await this.current(header);
    const p = profile.safeParse(body);
    if (!p.success)
      throw new BadRequestException("Review your profile fields.");
    return this.db.user.update({ where: { id }, data: p.data, select: fields });
  }
  async logout(header: string, res: ServerResponse) {
    await this.db.session.deleteMany({
      where: {
        OR: [
          { access: cookie(header, "ts_access") },
          { refresh: cookie(header, "ts_refresh") },
        ],
      },
    });
    issue(res);
    return { ok: true };
  }
}
@Controller("auth")
class AuthController {
  constructor(private auth: AuthService, private google: GoogleOAuth) {}
  @Post("google") startGoogle(
    @Body("register") register: unknown,
    @Res({ passthrough: true }) res: ServerResponse
  ) {
    return this.google.start(register === true, res);
  }
  @Get("google/callback") async googleCallback(
    @Query() query: Record<string, unknown>,
    @Headers("cookie") header: string,
    @Res() res: ServerResponse
  ) {
    res.setHeader("Referrer-Policy", "no-referrer");
    const flow = this.google.consume(header, query.state, res);
    const fallback = "/" + (flow?.page || "login") + "?google=";
    let target = fallback + "expired";
    if (flow) {
      if (query.error === "access_denied") target = fallback + "cancelled";
      else if (
        typeof query.code === "string" &&
        query.code.length > 0 &&
        query.code.length <= 4096 &&
        !query.error
      ) {
        try {
          const identity = await this.google.exchange(
            query.code,
            flow.verifier
          );
          target = await this.auth.googleLogin(identity, res);
        } catch (error) {
          target =
            fallback +
            (error instanceof ConflictException ? "existing" : "failed");
        }
      } else target = fallback + "failed";
    }
    res.writeHead(303, { Location: target }).end();
  }
  @Post("register") register(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: ServerResponse
  ) {
    return this.auth.authenticate(body, true, res);
  }
  @Post("login") login(
    @Body() body: unknown,
    @Res({ passthrough: true }) res: ServerResponse
  ) {
    return this.auth.authenticate(body, false, res);
  }
  @Get("me") me(@Headers("cookie") h: string) {
    return this.auth.current(h);
  }
  @Patch("me") edit(@Headers("cookie") h: string, @Body() body: unknown) {
    return this.auth.update(h, body);
  }
  @Post("refresh") refresh(
    @Headers("cookie") h: string,
    @Res({ passthrough: true }) res: ServerResponse
  ) {
    if (!h) throw new ForbiddenException();
    return this.auth.session(null, res, cookie(h, "ts_refresh"));
  }
  @Post("logout") logout(
    @Headers("cookie") h: string,
    @Res({ passthrough: true }) res: ServerResponse
  ) {
    return this.auth.logout(h, res);
  }
}
@Module({
  exports: [Database, AuthService],
  controllers: [AuthController],
  providers: [Database, AuthService, GoogleOAuth],
})
export class AuthModule {}
