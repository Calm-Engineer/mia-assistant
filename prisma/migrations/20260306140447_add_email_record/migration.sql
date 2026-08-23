-- CreateTable
CREATE TABLE "EmailRecord" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "gmailId" TEXT NOT NULL,
    "threadId" TEXT,
    "from" TEXT,
    "to" TEXT,
    "subject" TEXT,
    "snippet" TEXT,
    "sentAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "label" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailRecord_gmailId_key" ON "EmailRecord"("gmailId");
