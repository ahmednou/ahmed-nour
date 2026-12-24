// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: tom-login-validation
// Trace hash: sha256:64449fa2f202caf11e35c27718b0bc44c681483e9cd6c920001057daa86a3a3c
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["iPhone SE"],
  locale: "en-GB",
  baseURL: process.env.BASE_URL ?? "http://127.0.0.1:4173",
});

test("tom: Find out what the site offers and how to get in touch, in under two minutes.", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2: check empty form validation", async () => {
    await page.getByRole("button", { name: "دخول ←", exact: true }).click();
    await expect(page.getByText("اكتب رقم هاتفك المصري أو بريد المعلم الإلكتروني.", { exact: true })).toBeVisible(); // s2-visible-1
  });
});
