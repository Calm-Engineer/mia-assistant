/**
 * One-time script to obtain a Gmail / Google Calendar OAuth2 refresh token.
 * Run with:  npm run get-token   (or  npx ts-node scripts/get-gmail-token.ts)
 *
 * Prerequisites:
 * - GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env.local
 * - In Google Cloud Console → Credentials → your OAuth2 client, add
 *   http://localhost:3003/oauth2callback as an Authorized redirect URI.
 */

import { google } from "googleapis";
import * as http from "http";
import * as url from "url";
import * as readline from "readline";
import * as dotenv from "dotenv";
import * as path from "path";
import * as fs from "fs";

// Load .env.local
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const CLIENT_ID     = process.env.GMAIL_CLIENT_ID;
const CLIENT_SECRET = process.env.GMAIL_CLIENT_SECRET;
const REDIRECT_URI  = "http://localhost:3003/oauth2callback";

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error(
    "\n❌  GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET must be set in .env.local\n"
  );
  process.exit(1);
}

const SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.events",
];

const oauth2Client = new google.auth.OAuth2(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

const authUrl = oauth2Client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",          // forces refresh_token to be returned
  scope: SCOPES,
});

console.log("\n🔐  Opening browser for Google authorization...");
console.log("    If the browser doesn't open, visit this URL manually:\n");
console.log("   ", authUrl, "\n");

// Try to open the browser automatically
try {
  const open = require("open") as (url: string) => Promise<void>;
  open(authUrl).catch(() => {});
} catch {
  // `open` package not installed — user pastes URL manually
}

// Spin up a tiny local server to catch the OAuth2 callback
const server = http.createServer(async (req, res) => {
  if (!req.url?.startsWith("/oauth2callback")) return;

  const qs    = new url.URL(req.url, REDIRECT_URI).searchParams;
  const code  = qs.get("code");

  res.writeHead(200, { "Content-Type": "text/html" });
  res.end("<h2>✅ Authorization successful — you can close this tab.</h2>");
  server.close();

  if (!code) {
    console.error("❌  No code received from Google.");
    process.exit(1);
  }

  const { tokens } = await oauth2Client.getToken(code);

  console.log("\n✅  Success! Add these to your .env.local:\n");
  console.log(`GMAIL_REFRESH_TOKEN="${tokens.refresh_token}"`);
  console.log(`# Access token (short-lived, not needed in .env):`, tokens.access_token?.slice(0, 20) + "...");
  console.log(`\nSCOPES granted: ${SCOPES.join(", ")}\n`);

  // Optionally auto-write to .env.local
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    let envContent = fs.readFileSync(envPath, "utf-8");
    if (tokens.refresh_token) {
      if (envContent.includes("GMAIL_REFRESH_TOKEN=")) {
        envContent = envContent.replace(
          /GMAIL_REFRESH_TOKEN=".+?"/,
          `GMAIL_REFRESH_TOKEN="${tokens.refresh_token}"`
        );
      } else {
        envContent += `\nGMAIL_REFRESH_TOKEN="${tokens.refresh_token}"\n`;
      }
      fs.writeFileSync(envPath, envContent);
      console.log("📝  GMAIL_REFRESH_TOKEN written to .env.local automatically.");
    }
  }

  process.exit(0);
});

server.listen(3003, () => {
  console.log("⏳  Waiting for Google to redirect back on http://localhost:3003 ...\n");
});