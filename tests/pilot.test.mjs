import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const baseURL = "http://127.0.0.1:3271";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const link = (page, name) => page.getByRole("link", { name, exact: true });
const category = (page) => page.locator("[name=category]");
const privateText = "Behind the fictional blue gate";
const title = "Light yard help at Sample Square";
async function credentials(page, user) {
  await page.locator("[name=email]").fill(user + "@example.test");
  await page.locator("[name=password]").fill("Test-neighbors-42");
  await button(page, "Sign in").click();
  await button(page, "Sign out").waitFor();
}
async function selectCard(page, name) {
  await page.locator(".result-card").filter({ hasText: name }).click();
  await page.getByRole("article", { name }).waitFor();
}
async function fits(page) {
  assert.ok(
    await page.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll("dialog[open]"),
      ].every((el) => el.scrollWidth <= el.clientWidth + 1),
    ),
    "Horizontal overflow on " + page.url(),
  );
}
test(
  "report, review, offer, accept and finish through the community board",
  { timeout: 120000 },
  async (t) => {
    // Only run against a fresh disposable server we started. Never accept a remote URL.
    const server = spawn(
      process.execPath,
      [
        "--import",
        "./tests/pilot-db.mjs",
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        "3271",
      ],
      {
        stdio: ["ignore", "pipe", "inherit"],
        env: { ...process.env, CIVIC_REHEARSE_PRIVATE: "1" },
      },
    );
    t.after(() => server.kill());
    await new Promise((resolve, reject) => {
      server.stdout.on("data", (chunk) => {
        if (chunk.toString().includes("Ready in")) resolve();
      });
      server.on("exit", (code) =>
        reject(new Error("Pilot server stopped " + code)),
      );
    });
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--enable-unsafe-swiftshader"],
    });
    t.after(() => browser.close());
    const errors = [];
    async function home(width = 1280) {
      const page = await browser.newPage({
        baseURL,
        viewport: { width, height: 800 },
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(10000);
      page.on("pageerror", (e) => errors.push(e.message));
      // Exercise the fallback without sending test traffic to tile providers.
      await page.route("https://**/*", (r) => r.abort());
      await page.goto("/");
      await page.getByText(/Private test environment/).waitFor();
      await link(page, "Browse the board").click();
      await fits(page);
      return page;
    }
    const neighbor = await home(360);
    await neighbor.getByLabel("Search needs or streets").fill("zzzz");
    await button(neighbor, "Clear search and filters").click();
    await button(neighbor, "Report a need").click();
    await neighbor.getByLabel(/General area/).fill("Sample Square");
    await button(neighbor, "Use my device location").click();
    await neighbor.getByText(/Location permission was unavailable/).waitFor();
    await button(neighbor, "Continue without a pin").click();
    await category(neighbor).selectOption("tow_referral");
    assert.equal(await button(neighbor, "Submit for review").count(), 0);
    await category(neighbor).selectOption("yard_help");
    await fits(neighbor);
    await link(neighbor.getByRole("dialog"), "Sign in").click();
    await credentials(neighbor, "neighbor");
    await neighbor.getByRole("dialog").waitFor();
    assert.equal(await category(neighbor).inputValue(), "yard_help");
    assert.equal(
      await neighbor.locator("[name=area]").inputValue(),
      "Sample Square",
    );
    assert.equal(
      await neighbor.evaluate(() =>
        sessionStorage.getItem("civichands-report"),
      ),
      null,
    );
    await neighbor.locator("[name=directions]").fill(privateText);
    await button(neighbor, "Back").click();
    await button(neighbor, "Continue without a pin").click();
    assert.equal(
      await neighbor.locator("[name=directions]").inputValue(),
      privateText,
    );
    await category(neighbor).selectOption("park_cleanup");
    assert.equal(
      await neighbor.locator("[name=location]").inputValue(),
      "Sample Square",
    );
    await category(neighbor).selectOption("yard_help");
    await neighbor.locator("[name=directions]").fill(privateText);
    await neighbor.locator("[name=title]").fill(title);
    await fits(neighbor);
    await button(neighbor, "Submit for review").click();
    await link(neighbor, "View my report").click();
    await neighbor.getByText(/Awaiting moderator review/).waitFor();
    await fits(neighbor);
    const path = new URL(neighbor.url()).pathname;
    const guest = await home(320);
    const feed = async () => (await guest.request.get("/api/needs")).json();
    assert.equal((await feed()).length, 2);
    assert.ok(
      !(await (await guest.request.get(path)).text()).includes(privateText),
    );
    t.diagnostic(
      "Mobile, denied GPS, no-pin sign-in, private fields and pending visibility passed",
    );
    const reviewer = await home();
    await link(reviewer, "Sign in").click();
    await credentials(reviewer, "reviewer");
    await link(reviewer, "Manage reports").first().click();
    const card = reviewer.getByRole("listitem").filter({ hasText: title });
    await card.getByText("Manage", { exact: true }).click();
    assert.ok(!(await reviewer.content()).includes(privateText));
    assert.ok((await card.innerText()).includes("Sample Square"));
    await card.getByLabel("Decision").selectOption("approve");
    await button(card, "Record review").click();
    await card.getByText("Review: approved").waitFor();
    const report = (await feed()).find((n) => n.title === title);
    assert.equal(report.latitude, null);
    assert.equal(report.longitude, null);
    assert.equal(report.location, "Sample Square");
    assert.ok(!JSON.stringify(report).includes(privateText));
    await guest.reload();
    await selectCard(guest, title);
    assert.ok(!(await guest.content()).includes(privateText));
    await link(guest, "Sign in to offer help").waitFor();
    await reviewer.goto(path);
    await link(reviewer, "Apply to become a vetted helper").waitFor();
    assert.ok(!(await reviewer.content()).includes(privateText));
    const helper = await home(390);
    await selectCard(helper, title);
    await link(helper, "Sign in to offer help").click();
    await credentials(helper, "helper");
    await helper
      .getByLabel(/Message to the requester/)
      .fill("Available Saturday");
    await button(helper, "Offer to help").click();
    await button(helper, "Withdraw offer").waitFor();
    assert.ok(!(await helper.content()).includes(privateText));
    await neighbor.reload();
    await link(neighbor, "Track your reports and offers").click();
    await button(neighbor, "Accept helper").click();
    await neighbor.getByText("Offer accepted", { exact: true }).waitFor();
    await helper.reload();
    await helper.getByText(new RegExp(privateText)).waitFor();
    await button(helper, "Mark complete").click();
    await helper.getByText("The helper marked this report complete.").waitFor();
    await helper.reload();
    assert.ok(!(await helper.content()).includes(privateText));
    for (const url of ["/", path, "/api/needs", "/transparency"]) {
      const response = await guest.request.get(url);
      assert.equal(response.status(), 200);
      const html = await response.text();
      assert.ok(
        !html.includes(privateText) && !html.includes("Available Saturday"),
        url,
      );
    }
    t.diagnostic(
      "Moderator review, role checks, acceptance, completion, public feed and history passed",
    );
    await helper.goto("/");
    await selectCard(helper, "Sidewalk repair");
    await link(helper, "View city updates").waitFor();
    assert.equal(await button(helper, "Claim cleanup").count(), 0);
    await selectCard(helper, "Garden watering");
    await neighbor.goto("/");
    await selectCard(neighbor, "Garden watering");
    const competitors = [helper, neighbor];
    await Promise.all(
      competitors.map((p) => button(p, "Claim cleanup").click()),
    );
    await Promise.all(
      competitors.map((p) =>
        p.locator(".need-actions [role=status]").waitFor(),
      ),
    );
    const winners = await Promise.all(
      competitors.map((p) => button(p, "Release").isVisible()),
    );
    assert.equal(winners.filter(Boolean).length, 1);
    await button(competitors[winners.indexOf(true)], "Release").click();
    await button(competitors[winners.indexOf(true)], "Claim cleanup").waitFor();
    await helper.goto("/");
    await selectCard(helper, "Garden watering");
    await button(helper, "Claim cleanup").click();
    await button(helper, "Mark complete").click();
    await link(helper, "Details & public history").click();
    await helper.getByText("The helper marked this report complete.").waitFor();
    assert.equal(
      await helper
        .getByText("A volunteer claimed this report and is on it.")
        .count(),
      2,
    );
    t.diagnostic(
      "City separation, competing claims, release, reclaim and audit history passed",
    );
    const signup = await home(375);
    const exact = { latitude: 29.348219, longitude: -95.017456 };
    await signup.context().setGeolocation(exact);
    await signup.context().grantPermissions(["geolocation"]);
    await button(signup, "Report a need").click();
    await button(signup, "Use my device location").click();
    await button(signup, "Continue with pin").click();
    await category(signup).selectOption("groceries_supplies");
    await link(signup.getByRole("dialog"), "Create account").click();
    await signup.locator("[name=displayName]").fill("Test resident");
    await signup.locator("[name=email]").fill("resident@example.test");
    await signup.locator("[name=password]").fill("Fictional-account-2026");
    await signup.locator("[name=agree]").check();
    await button(signup, "Create account").click();
    await signup.getByRole("dialog").waitFor();
    assert.equal(await category(signup).inputValue(), "groceries_supplies");
    assert.equal(
      await signup.locator("[name=latitude]").inputValue(),
      String(exact.latitude),
    );
    assert.equal(
      await signup.locator("[name=longitude]").inputValue(),
      String(exact.longitude),
    );
    assert.ok(!signup.url().includes("29.348219"));
    await signup.locator("[name=title]").fill("Sample groceries");
    await button(signup, "Submit for review").click();
    await link(signup, "View my report").click();
    await signup.getByText(/Awaiting moderator review/).waitFor();
    await reviewer.goto("/admin");
    const pinned = reviewer
      .getByRole("listitem")
      .filter({ hasText: "Sample groceries" });
    await pinned.getByText("Manage", { exact: true }).click();
    await pinned.getByLabel("Decision").selectOption("approve");
    await button(pinned, "Record review").click();
    await pinned.getByText("Review: approved").waitFor();
    const published = (await feed()).find(
      (n) => n.title === "Sample groceries",
    );
    assert.equal(published.latitude, 29.35);
    assert.equal(published.longitude, -95.02);
    assert.equal(published.approximate, true);
    await guest.goto("/");
    assert.ok(!(await guest.content()).includes("29.348219"));
    await button(guest, "Report a need").click();
    await guest.keyboard.press("Escape");
    await guest.getByRole("dialog").waitFor({ state: "hidden" });
    await button(guest, "Report a need").click();
    await button(guest, "Continue without a pin").click();
    await category(guest).selectOption("road_damage");
    await guest.locator("[name=title]").fill("Example crossing");
    await button(guest, "Submit for review").click();
    await guest
      .getByText(/Anonymous reports have no private tracking page/)
      .waitFor();
    await button(guest, "Done").click();
    await reviewer.reload();
    const city = reviewer
      .getByRole("listitem")
      .filter({ hasText: "Example crossing" });
    await city.getByText("Manage", { exact: true }).click();
    await city.getByLabel("Decision").selectOption("approve");
    await button(city, "Record review").click();
    await city.getByText("Review: approved").waitFor();
    assert.equal(
      await city.locator("[name=status] option[value=claimed]").count(),
      0,
    );
    assert.equal(
      (await feed()).find((n) => n.title === "Example crossing").status,
      "referred",
    );
    t.diagnostic(
      "Optional GPS through sign-up, approximate public coordinates, keyboard dismissal and anonymous city referral passed",
    );
    assert.deepEqual(errors, []);
  },
);

test(
  "public launch limits new reports to moderated cleanups and city issues",
  { timeout: 90000 },
  async (t) => {
    const server = spawn(
      process.execPath,
      [
        "--import",
        "./tests/pilot-db.mjs",
        "node_modules/next/dist/bin/next",
        "start",
        "-H",
        "127.0.0.1",
        "-p",
        "3272",
      ],
      {
        stdio: ["ignore", "pipe", "inherit"],
        env: { ...process.env, CIVIC_REHEARSE_PRIVATE: "0" },
      },
    );
    t.after(() => server.kill());
    await new Promise((resolve, reject) => {
      server.stdout.on("data", (chunk) => {
        if (chunk.toString().includes("Ready in")) resolve();
      });
      server.on("exit", (code) =>
        reject(new Error("Pilot server stopped " + code)),
      );
    });
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      args: ["--enable-unsafe-swiftshader"],
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
      baseURL: "http://127.0.0.1:3272",
      viewport: { width: 375, height: 800 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(12000);
    await page.route("https://**/*", (r) => r.abort());
    await page.goto("/");
    await page.getByText(/Private test environment/).waitFor();
    assert.equal(await page.title(), "CivicHands — Hitchcock community board");
    await page.getByText("Hitchcock, Texas", { exact: true }).waitFor();
    // The board repeats the city above the list on wider screens.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByText("Hitchcock, TX", { exact: true }).waitFor();
    await page.setViewportSize({ width: 375, height: 800 });
    await button(page, "Report a need").click();
    await page.getByLabel(/General area/).fill("Sample civic center");
    await button(page, "Continue without a pin").click();
    assert.deepEqual(
      await category(page)
        .locator("optgroup")
        .evaluateAll((groups) => groups.map((g) => g.label)),
      ["Community volunteers", "City or trained crews"],
    );
    assert.equal(
      await page.locator("[name=directions], [name=locationDetails]").count(),
      0,
    );
    assert.equal(await page.locator("[name=city]").inputValue(), "Hitchcock");
    await category(page).selectOption("park_cleanup");
    await page.locator("[name=title]").fill("Litter by sample benches");
    await button(page, "Submit for review").click();
    await page
      .getByText(/Anonymous reports have no private tracking page/)
      .waitFor();
    const feed = async () => (await page.request.get("/api/needs")).json();
    assert.equal((await feed()).length, 2);
    await button(page, "Done").click();
    await link(page, "Sign in").click();
    await credentials(page, "reviewer");
    await page.goto("/admin?review=pending");
    const card = page
      .getByRole("listitem")
      .filter({ hasText: "Litter by sample benches" });
    await card.getByText("Manage", { exact: true }).click();
    await card.getByLabel("Decision").selectOption("approve");
    await button(card, "Record review").click();
    await card.waitFor({ state: "detached" });
    const publishedReports = await feed();
    assert.equal(publishedReports.length, 3);
    // Covers both the SQL default for fixtures and the submitted report.
    assert.ok(publishedReports.every((report) => report.city === "Hitchcock"));
    await button(page, "Sign out").click();
    await selectCard(page, "Litter by sample benches");
    await link(page, "Sign in to claim cleanup").click();
    await credentials(page, "neighbor");
    await button(page, "Claim cleanup").click();
    await button(page, "Mark complete").click();
    await page.getByText("The helper marked this report complete.").waitFor();
    await page.goto("/account");
    assert.equal(await button(page, "Submit application").count(), 0);
    await fits(page);
  },
);
