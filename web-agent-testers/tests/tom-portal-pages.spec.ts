// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: tom-portal-pages
// Trace hash: sha256:9c27deea5fca7cb155dece6aac8b9cdcf84ce6371faf636f5d4bc823c4c78b13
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
  await test.step("s2", async () => {
    await page.goto("/exam.html");
    await expect(page.getByText("دخول الطالب للامتحان", { exact: true })).toBeVisible(); // s2-visible-1
  });
  await test.step("s3", async () => {
    await page.goto("/student.html");
    await expect(page.getByText("دخول لوحة درجاتي", { exact: true })).toBeVisible(); // s3-visible-1
  });
  await test.step("s4", async () => {
    await page.goto("/teacher.html");
    await expect(page.getByText("دخول المعلم", { exact: true })).toBeVisible(); // s4-visible-1
  });
});
