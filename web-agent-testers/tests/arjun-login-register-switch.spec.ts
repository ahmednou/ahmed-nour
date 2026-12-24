// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: arjun-login-register-switch
// Trace hash: sha256:ab0fcb769ea4e6abdb1e441539e0f09aa1c6217b7438ff8a70991c73cc3110e7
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
  await test.step("s2: Switch to student registration mode", async () => {
    await page.getByRole("button", { name: "طالب جديد؟ أنشئ حسابك لأول مرة", exact: true }).click();
    await expect(page.getByText("إنشاء الحساب والدخول لبروفايلي ←", { exact: true })).toBeVisible(); // s2-visible-1
  });
});
