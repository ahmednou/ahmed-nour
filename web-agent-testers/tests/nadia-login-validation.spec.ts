// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: nadia-login-validation
// Trace hash: sha256:1d67cd9270eaea80b7ace2ebbe6deb85adf7947496c098b012fc7c600a7d8971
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
  await test.step("s2: Submit empty login form to verify validation", async () => {
    await page.getByRole("button", { name: "دخول ←", exact: true }).click();
    await expect(page.getByText("اكتب رقم هاتفك المصري أو بريد المعلم الإلكتروني.", { exact: true })).toBeVisible(); // s2-visible-1
  });
  await test.step("s3: Open new student signup form", async () => {
    await page.getByRole("button", { name: "طالب جديد؟ أنشئ حسابك لأول مرة", exact: true }).click();
    await expect(page.getByText("اسم الطالب ثلاثي", { exact: true })).toBeVisible(); // s3-visible-1
  });
});
