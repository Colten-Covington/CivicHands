// Run on the owner's trusted desktop. This tool never sends mail.
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { join } from "node:path";

const scope = "https://www.googleapis.com/auth/gmail.send";
const random = () => randomBytes(32).toString("base64url");

async function authorize() {
  const { installed } = JSON.parse(await readFile(process.argv[2], "utf8"));
  if (!installed?.client_id || !installed.client_secret) throw Error();
  const state = random();
  const verifier = random();
  const start = "/" + random();
  let started = false;
  let finished = false;
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    const host = "127.0.0.1:" + server.address().port;
    const redirect = "http://" + host + "/";
    if (req.method !== "GET" || req.headers.host !== host)
      return res.writeHead(400).end();
    const url = new URL(req.url, redirect);
    if (!started && url.pathname === start) {
      started = true;
      const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      auth.search = new URLSearchParams({
        client_id: installed.client_id,
        redirect_uri: redirect,
        response_type: "code",
        scope,
        access_type: "offline",
        prompt: "select_account consent",
        state,
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
      }).toString();
      return res.writeHead(302, { Location: auth.href }).end();
    }
    if (
      !started ||
      finished ||
      url.pathname !== "/" ||
      url.searchParams.get("state") !== state
    )
      return res.writeHead(400).end();
    finished = true;
    try {
      const code = url.searchParams.get("code");
      if (!code) throw Error();
      const response = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        body: new URLSearchParams({
          client_id: installed.client_id,
          client_secret: installed.client_secret,
          redirect_uri: redirect,
          grant_type: "authorization_code",
          code,
          code_verifier: verifier,
        }),
      });
      if (!response.ok) throw Error();
      const token = await response.json();
      if (token.scope !== scope || !token.refresh_token) throw Error();
      await writeFile(
        join(homedir(), ".civichands-gmail.env"),
        [
          "CIVIC_GMAIL_CLIENT_ID=" + installed.client_id,
          "CIVIC_GMAIL_CLIENT_SECRET=" + installed.client_secret,
          "CIVIC_GMAIL_REFRESH_TOKEN=" + token.refresh_token,
          "CIVIC_GMAIL_IP_SECRET=" + random(),
          "",
        ].join("\n"),
        { mode: 0o600, flag: "wx" },
      );
      res.end("Saved credentials locally. Close this tab. No email was sent.");
      console.log("Saved ~/.civichands-gmail.env. Keep it private.");
    } catch {
      process.exitCode = 1;
      res
        .writeHead(400)
        .end("Authorization failed. Check the client, scope and output file.");
    } finally {
      clearTimeout(timer);
      server.close();
    }
  });
  const timer = setTimeout(() => {
    server.close();
    process.exitCode = 1;
  }, 300000);
  server.listen(0, "127.0.0.1", () => {
    console.log("Open privately in your local browser within five minutes:");
    console.log("http://127.0.0.1:" + server.address().port + start);
  });
}

authorize().catch(() => {
  console.error("Provide the downloaded Google desktop client JSON file path.");
  process.exitCode = 1;
});
