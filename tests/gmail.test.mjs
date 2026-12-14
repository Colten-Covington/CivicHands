import { test } from "node:test";
import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { chromium } from "playwright";

test(
  "owner-only staged code delivery through volunteer and account forms",
  { timeout: 160000 },
  async (t) => {
    const baseURL = "http://127.0.0.1:3273";
    const child = fork(
      "node_modules/next/dist/bin/next",
      ["start", "-H", "127.0.0.1", "-p", "3273"],
      {
        execArgv: ["--import", "./tests/fake-gmail.mjs"],
        silent: true,
      },
    );
    t.after(() => child.kill());
    let log = "";
    child.stderr.on("data", (d) => {
      log += d;
    });
    await new Promise((resolve, reject) => {
      child.stdout.on("data", (d) => {
        log += d;
        if (log.includes("Ready in")) resolve();
      });
      child.once("exit", () => reject(new Error("Fixture server unavailable")));
    });
    const control = (operation = "read", value) =>
      new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error("Fixture IPC timed out at " + operation)),
          5000,
        );
        function receive(result) {
          if (result.operation !== operation) return;
          child.off("message", receive);
          clearTimeout(timeout);
          resolve(result);
        }
        child.on("message", receive);
        child.send({ operation, value });
      });
    const b = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--enable-unsafe-swiftshader"],
    });
    t.after(() => b.close());
    const ctx = await b.newContext({
      baseURL,
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      extraHTTPHeaders: { "x-vercel-forwarded-for": "192.0.2.80" },
    });
    ctx.setDefaultTimeout(8000);
    await ctx.route("https://**/*", (r) => r.abort());
    const p = await ctx.newPage();
    const button = (page, name) =>
      page.getByRole("button", { name, exact: true });
    const post = async (page, name) => {
      const done = page.waitForResponse((r) => r.request().method() === "POST");
      await button(page, name).click();
      assert.equal((await done).status(), 200);
      await page
        .locator("form button:disabled")
        .first()
        .waitFor({ state: "hidden" });
    };
    const account = async (page) => {
      if (page.url().includes("/account")) await page.reload();
      else await page.goto("/account#helper");
      await page.locator("#helper").waitFor();
      await page.waitForLoadState("networkidle");
    };
    const request = async () => {
      await account(p);
      await post(p, "Request another code");
      return control();
    };
    const verify = async (page, code) => {
      await page.getByLabel("Verification code").fill(code);
      await post(page, "Verify email");
    };
    await p.goto("/");
    await p.getByRole("link", { name: "Become a trusted helper" }).click();
    const email = "civicfixture000000@gmail.com";
    await p.locator("[name=displayName]").fill("Fictional applicant");
    await p.locator("[name=email]").fill(email);
    await p.locator("[name=password]").fill("Test-synthetic-only-2026");
    await p.locator("[name=agree]").check();
    await button(p, "Create account").click();
    await p.locator("#helper").waitFor();
    assert.equal((await control("bind")).auth, 0);
    await p.locator("[name=motivation]").selectOption({ index: 1 });
    await p.locator("[name=experience]").selectOption({ index: 1 });
    await p.locator("#helper [name=agree]").check();
    await post(p, "Submit application");
    await p
      .getByText(/Application received/)
      .first()
      .waitFor();
    let state = await control();
    assert.equal(state.auth, 1, "Application should request exactly one token");
    assert.equal(state.messages.length, 1);
    assert.ok(state.messages[0].valid);
    assert.equal(state.member.verification_delivery, "sent");
    assert.equal(state.member.helper_status, "pending");
    assert.equal(state.member.verified, false);
    const code = state.messages[0].code;
    assert.ok(!new RegExp(`\\b${code}\\b`).test(await p.content()));
    const field = p.getByLabel("Verification code");
    assert.equal(await field.getAttribute("inputmode"), "numeric");
    assert.equal(await field.getAttribute("autocomplete"), "one-time-code");
    await verify(p, "1234567");
    await p.getByText(/Enter the six digits/).waitFor();
    assert.equal((await control()).member.verification_attempts, 0);
    await ctx.grantPermissions(["clipboard-write"], { origin: baseURL });
    const paste = async (value) => {
      await p.bringToFront();
      await field.fill("");
      await p.evaluate((text) => navigator.clipboard.writeText(text), value);
      await field.focus();
      await p.keyboard.press("Control+v");
      assert.ok((await field.inputValue()) === value);
      await post(p, "Verify email");
    };
    await paste(code === "012345" ? "012 346" : "012 345");
    await p.getByText(/incorrect, expired/).waitFor();
    assert.equal((await control()).member.verification_attempts, 1);
    assert.equal((await request()).auth, 1);
    await control("age", 31);
    await account(p);
    await verify(p, code);
    await p.getByText(/incorrect, expired/).waitFor();
    assert.equal((await control()).member.verified, false);
    t.diagnostic(
      "Signup silent, helper request issued once, wrong and expired codes rejected",
    );

    const q = await ctx.newPage();
    await Promise.all([p, q].map(account));
    await Promise.all([p, q].map((page) => post(page, "Request another code")));
    state = await control();
    assert.equal(state.messages.length, 2);
    assert.equal(state.count, 2);
    const second = state.messages[1].code;
    const wrong = second === "000000" ? "000001" : "000000";
    for (let i = 0; i < 4; i++) await verify(p, wrong);
    assert.equal((await control()).member.active, true);
    await Promise.all([p, q].map((page) => verify(page, wrong)));
    state = await control();
    assert.equal(state.member.verification_attempts, 5);
    assert.equal(state.member.active, false);
    await verify(p, second);
    assert.equal((await control()).member.verified, false);
    t.diagnostic(
      "Six-digit input, leading zero paste and concurrent lockout passed",
    );
    for (const cap of ["account", "ip", "global"]) {
      await control("age", 6);
      await control("cap", cap);
      assert.equal((await request()).auth, 2, cap);
    }
    await control("cap", "clear");
    for (const value of [
      { CIVIC_GMAIL_OWNER_ID: "4fff4ec9-474c-4acc-b83d-05bb4f48305d" },
      { CIVIC_GMAIL_PILOT: "off" },
      { VERCEL_ENV: "production" },
      { CIVIC_GMAIL_OWNER_EMAIL: "anotherfixture0000@gmail.com" },
      { VERCEL_GIT_COMMIT_REF: "main" },
    ]) {
      await control("age", 6);
      await control("config", value);
      assert.equal((await request()).auth, 2);
    }
    await control("config", {});
    t.diagnostic(
      "Concurrent requests issued once, quotas and staging restrictions enforced",
    );

    for (const mode of ["revoked", "offline", "wide", "quota"]) {
      await control("mode", mode);
      await control("age", 65);
      state = await request();
      assert.equal(state.count >= 1, true);
      assert.equal(state.member.active, false);
      assert.equal(state.member.verification_delivery, null);
      assert.equal(state.messages.length, mode === "quota" ? 3 : 2);
      await p.getByText(/email you manually/).waitFor();
    }
    assert.equal(state.auth, 6);
    const admin = await b.newPage({ baseURL, reducedMotion: "reduce" });
    admin.setDefaultTimeout(8000);
    await admin.goto("/signin");
    await admin.locator("[name=email]").fill("steward@example.test");
    await admin.locator("[name=password]").fill("Test-neighbors-42");
    await button(admin, "Sign in").click();
    await button(admin, "Sign out").waitFor();
    await admin.goto("/admin?tab=helpers");
    assert.ok(await admin.locator("option[value=approved]").isDisabled());
    await button(admin, "Prepare verification email").click();
    await admin.getByText("Open email draft").waitFor();
    t.diagnostic(
      "Expired OAuth, offline, broader scope and quota refusal retained manual admin fallback",
    );

    await control("age", 65);
    await control("mode", "timeout");
    state = await request();
    assert.equal(state.member.verification_delivery, "uncertain");
    assert.equal(state.messages.length, 4);
    const last = state.messages.at(-1).code;
    await control("age", 6);
    assert.equal((await request()).messages.length, 4);
    await admin.reload();
    await button(admin, "Prepare verification email").click();
    await admin.getByText(/active automatic code/).waitFor();
    await Promise.all([p, q].map(account));
    await paste(last.slice(0, 3) + "-" + last.slice(3));
    await p.getByRole("heading", { name: "Email verified" }).waitFor();
    await verify(q, last);
    await q.getByRole("heading", { name: "Email verified" }).waitFor();
    state = await control();
    assert.equal(state.verifiedEvents, 1);
    assert.equal(state.member.verified, true);
    assert.equal(state.member.active, false);
    assert.equal(state.member.role, "member");
    assert.equal(state.member.helper_status, "pending");
    assert.equal(state.messages.length, 4);
    assert.equal((await p.request.get("/api/moderation")).status(), 403);
    await control("age", 65);
    await control("newCycle");
    await control("mode", "offline");
    await account(p);
    await p.locator("[name=motivation]").selectOption({ index: 1 });
    await p.locator("[name=experience]").selectOption({ index: 1 });
    await p.locator("#helper [name=agree]").check();
    await post(p, "Submit application");
    await p
      .getByText(/Application received/)
      .first()
      .waitFor();
    await p.getByText(/email you manually/).waitFor();
    state = await control();
    assert.equal(state.auth, 8);
    assert.equal(state.messages.length, 4);
    assert.equal(state.member.helper_status, "pending");
    assert.equal(state.member.active, false);
    t.diagnostic(
      "Application stayed pending with manual instructions during provider outage",
    );
    const legacy = "ABCD1234FEDC4567";
    await control("legacy", legacy);
    await account(p);
    assert.equal(await field.getAttribute("inputmode"), "text");
    await verify(p, legacy.toLowerCase());
    await p.getByRole("heading", { name: "Email verified" }).waitFor();
    assert.equal((await control()).verifiedEvents, 2);
    t.diagnostic("Existing unexpired 16-character codes still work");
    for (const v of [
      legacy,
      email,
      "fake-access-value",
      "fake-refresh-value",
      "fake-secret-value",
      ...state.messages.map((m) => m.code),
    ])
      assert.ok(!log.includes(v), "Sensitive value in server log");
    t.diagnostic(
      "Timeout protected the original code, replay denied, no approval or staff access, clean logs",
    );
  },
);
