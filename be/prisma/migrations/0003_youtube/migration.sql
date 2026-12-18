-- CreateTable
CREATE TABLE "YouTubeFlow" (
    "id" UUID NOT NULL,
    "stateHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "YouTubeFlow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "YouTubeChannel" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "channelId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "analytics" BOOLEAN NOT NULL,
    "snapshot" JSONB,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "due" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "syncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "YouTubeChannel_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "YouTubeFlow_stateHash_key" ON "YouTubeFlow"("stateHash");

-- CreateIndex
CREATE INDEX "YouTubeFlow_expires_idx" ON "YouTubeFlow"("expires");

-- CreateIndex
CREATE INDEX "YouTubeChannel_status_due_idx" ON "YouTubeChannel"("status", "due");

-- CreateIndex
CREATE UNIQUE INDEX "YouTubeChannel_userId_channelId_key" ON "YouTubeChannel"("userId", "channelId");

-- AddForeignKey
ALTER TABLE "YouTubeFlow" ADD CONSTRAINT "YouTubeFlow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "YouTubeChannel" ADD CONSTRAINT "YouTubeChannel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

