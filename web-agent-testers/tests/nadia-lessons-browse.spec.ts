// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: nadia-lessons-browse
// Trace hash: sha256:de063fad6355ff85e4d0b1f2ca11c11e5459e9ad8a3c174acafb3b48a200f3a8
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Desktop Chrome"],
  locale: "en-GB",
  baseURL: process.env.BASE_URL ?? "http://127.0.0.1:4173",
});

test("nadia: Understand what the site offers and its price, then do the main action end to end.", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2: Browse interactive lessons", async () => {
    await page.goto("/lessons.html");
    await expect(page).toHaveURL(/^[^:]+:\/\/[^/]+\/lessons\.html(#.*)?$/); // s2-url-1
    await expect(page.getByText("أهلاً بيك في رحلة فهم المعادلات! 👋", { exact: true })).toBeVisible(); // s2-visible-2
  });
});
