// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: arjun-lessons-teacher-pages
// Trace hash: sha256:41f72342b9a0468a4d5897f641183b0d4fa66c85e52a017eabcf0aa09cbce968
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Galaxy S24"],
  locale: "en-IN",
  contrast: "more",
  baseURL: process.env.BASE_URL ?? "http://127.0.0.1:4173",
});

test("arjun: Reach the main action of the site as fast as possible and report what slows him down.", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2: Check lessons page speed, nav, and errors", async () => {
    await page.goto("/lessons.html");
  });
  await test.step("s3: Check teacher login page", async () => {
    await page.goto("/teacher.html");
  });
});
