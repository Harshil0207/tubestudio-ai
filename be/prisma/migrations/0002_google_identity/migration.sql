ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "googleSubject" TEXT;
CREATE UNIQUE INDEX "User_googleSubject_key" ON "User"("googleSubject");
ALTER TABLE "User" ADD CONSTRAINT "user_has_login" CHECK ("passwordHash" IS NOT NULL OR "googleSubject" IS NOT NULL);
