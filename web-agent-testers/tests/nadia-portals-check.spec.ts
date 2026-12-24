// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: nadia-portals-check
// Trace hash: sha256:f78faca36fa271f3707820bc4dd199334f59c78ba18d192b8983bc1db45df421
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
  await test.step("s2: Inspect exam runner page", async () => {
    await page.goto("/exam.html");
  });
  await test.step("s3: Inspect student dashboard login", async () => {
    await page.goto("/student.html");
  });
  await test.step("s4: Inspect teacher portal login", async () => {
    await page.goto("/teacher.html");
  });
});
