// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: ines-lessons-firefox
// Trace hash: sha256:0e85ad1b86184d602605d0821f16a2dc3dc9074e4cf7a0969635f38d1576a292
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Desktop Firefox"],
  locale: "es-ES",
  baseURL: process.env.BASE_URL ?? "http://127.0.0.1:4173",
});

test("ines: Do the main action end to end, and report anything that looks broken or does not respond in Firefox.", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2: open signup mode to check PIN masking", async () => {
    await page.getByRole("button", { name: "طالب جديد؟ أنشئ حسابك لأول مرة", exact: true }).click();
  });
  await test.step("s3: check if signup PIN field masks digits in Firefox", async () => {
    await page.getByLabel("كود سري (PIN)", { exact: true }).fill("1234");
  });
  await test.step("s4: check if confirm PIN field masks digits in Firefox", async () => {
    await page.getByLabel("تأكيد الكود", { exact: true }).fill("1234");
  });
  await test.step("s5", async () => {
    await page.goto("/lessons.html");
  });
  await test.step("s6: open first unlocked lesson balance scale in Firefox", async () => {
    await page.getByRole("link", { name: "⚖️", exact: true }).click();
  });
});
