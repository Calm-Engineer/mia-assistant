import { NextRequest, NextResponse } from "next/server";
import { runMiaCore } from "@/agents/mia-core";
import { getOrCreateSession, checkRateLimit } from "@/lib/session-manager";
import { summarizeAndStoreConversation } from "@/tools/memory-tools";

export const runtime = "nodejs";

type ParsedBody = {
  message: string;
  sessionId: string;
  fileBase64?: string;
  filename?: string;
  fileType?: string;
};

async function parseBody(req: NextRequest): Promise<ParsedBody | null> {
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = await req.json();
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const rawSession = typeof body.sessionId === "string" ? body.sessionId.trim() : undefined;
    if (!message) return null;
    return {
      message,
      sessionId: getOrCreateSession(rawSession),
      fileBase64: typeof body.fileBase64 === "string" ? body.fileBase64 : undefined,
      filename: typeof body.filename === "string" ? body.filename : undefined,
      fileType: typeof body.fileType === "string" ? body.fileType : undefined,
    };
  }
  const formData = await req.formData();
  const message = (formData.get("message") as string)?.trim();
  const rawSession = (formData.get("sessionId") as string)?.trim() || undefined;
  const file = formData.get("file") ?? formData.get("files");
  if (!message) return null;
  let fileBase64: string | undefined;
  let filename: string | undefined;
  let fileType: string | undefined;
  if (file instanceof File && file.size > 0) {
    const buf = Buffer.from(await file.arrayBuffer());
    fileBase64 = buf.toString("base64");
    filename = file.name;
    fileType = file.type || undefined;
  }
  return {
    message,
    sessionId: getOrCreateSession(rawSession),
    fileBase64,
    filename,
    fileType,
  };
}

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseBody(req);
    if (!parsed) {
      return NextResponse.json({ error: "message is required" }, { status: 400 });
    }
    const { message, sessionId, fileBase64, filename, fileType } = parsed;

    if (!checkRateLimit(sessionId)) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait a moment." },
        { status: 429 }
      );
    }

    const context = {
      sessionId,
      ...(fileBase64 && filename && { fileBase64, filename, fileType }),
    };

    const result = await runMiaCore(message, context);

    summarizeAndStoreConversation(sessionId, message, result.reply).catch(() => {});

    return NextResponse.json({
      sessionId,
      response: result.reply,
      agentsUsed: result.routingDecisions.map((d) => d.agent),
      sources: result.sources ?? [],
    });
  } catch (err) {
    console.error("[/api/chat] Error:", err);
    return NextResponse.json(
      { error: "MIA encountered an unexpected error. Please try again." },
      { status: 500 }
    );
  }
}
