-- CreateTable
CREATE TABLE "RoutingLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "requestId" TEXT NOT NULL,
    "userMessage" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "confidence" REAL NOT NULL,
    "reason" TEXT,
    "extractedParams" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
