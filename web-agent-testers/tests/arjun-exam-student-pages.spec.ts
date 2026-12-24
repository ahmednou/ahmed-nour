// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: arjun-exam-student-pages
// Trace hash: sha256:5bd10b3c6e945a7d4490ee38480a2346a75a62f5c7a64baa36565094fbcfda4a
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
  await test.step("s2: Check exam runner directly on phone", async () => {
    await page.goto("/exam.html");
  });
  await test.step("s3: Check student dashboard directly on phone", async () => {
    await page.goto("/student.html");
  });
});
