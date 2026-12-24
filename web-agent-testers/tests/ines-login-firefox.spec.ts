// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: ines-login-firefox
// Trace hash: sha256:ab3cd3fda88dab0d0a36ff144fe977593422acb672a6da15480d3d6724ae3e9a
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
  await test.step("s2: check if PIN input masks digits in Firefox", async () => {
    await page.getByLabel("الكود السري (PIN) أو كلمة المرور", { exact: true }).fill("123456");
  });
  await test.step("s3: toggle PIN visibility button", async () => {
    await page.getByRole("button", { name: "إظهار أو إخفاء", exact: true }).click();
  });
  await test.step("s4: toggle PIN visibility back", async () => {
    await page.getByRole("button", { name: "إظهار أو إخفاء", exact: true }).click();
  });
  await test.step("s5: test empty username validation in Firefox", async () => {
    await page.getByRole("button", { name: "دخول ←", exact: true }).click();
  });
  await test.step("s6: toggle signup mode", async () => {
    await page.getByRole("button", { name: "دخول ←", exact: true }).click();
  });
});
