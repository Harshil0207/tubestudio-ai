-- AlterTable
ALTER TABLE "YouTubeChannel" ADD COLUMN     "upload" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "StudioAsset" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "project" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "received" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'receiving',
    "source" TEXT,
    "options" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MediaPart" (
    "assetId" UUID NOT NULL,
    "offset" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "MediaPart_pkey" PRIMARY KEY ("assetId","offset")
);

-- CreateTable
CREATE TABLE "Publication" (
    "id" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "metadata" JSONB NOT NULL,
    "session" TEXT,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "videoId" TEXT,
    "actualPrivacy" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "due" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Publication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudioAsset_ownerId_project_idx" ON "StudioAsset"("ownerId", "project");

-- CreateIndex
CREATE INDEX "StudioAsset_status_createdAt_idx" ON "StudioAsset"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Publication_assetId_key" ON "Publication"("assetId");

-- CreateIndex
CREATE INDEX "Publication_status_due_idx" ON "Publication"("status", "due");

-- AddForeignKey
ALTER TABLE "StudioAsset" ADD CONSTRAINT "StudioAsset_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "YouTubeChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaPart" ADD CONSTRAINT "MediaPart_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "StudioAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Publication" ADD CONSTRAINT "Publication_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "StudioAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

