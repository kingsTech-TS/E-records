import { expect, test, type Page } from "@playwright/test";

const PASSWORD = process.env.E2E_PASSWORD ?? "";
test.skip(!PASSWORD, "Set E2E_PASSWORD to the demo password printed by scripts/seed_synthetic.py");

async function login(page: Page, role: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Username").fill(`demo_${role}`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/);
}

// A unique synthetic surname per run (letters only, as the backend's name rule requires).
const SURNAME = "Testpatient" + "abcdefghij".split("").sort(() => Math.random() - 0.5).slice(0, 5).join("");

test.describe.serial("SEMRMS smoke", () => {
  let patientUrl = "";

  test("unauthenticated users are sent to the login page", async ({ page }) => {
    await page.goto("/patients");
    await expect(page).toHaveURL(/\/login\?next=%2Fpatients/);
  });

  test("wrong password shows a generic error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Username").fill("demo_doctor");
    await page.getByLabel("Password", { exact: true }).fill("not-the-password-123");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Invalid username or password.")).toBeVisible();
  });

  test("tokens are httpOnly and invisible to page scripts", async ({ page }) => {
    await login(page, "receptionist");
    const cookies = await page.context().cookies();
    const session = cookies.filter((c) => c.name.startsWith("semr_"));
    expect(session.length).toBe(3);
    expect(session.every((c) => c.httpOnly)).toBe(true);
    expect(await page.evaluate(() => document.cookie)).not.toContain("semr_");
  });

  test("session survives concurrent refreshes from several tabs (no refresh-token reuse)", async ({ page, context }) => {
    await login(page, "nurse");
    const expireAccess = async () => {
      await context.clearCookies({ name: "semr_at" });
      await context.addCookies([{ name: "semr_exp", value: "1", url: page.url(), httpOnly: true, sameSite: "Lax" }]);
    };
    const tabs = [page, await context.newPage(), await context.newPage()];

    // 1) Three navigations at once with an expired access token → the proxy refreshes once, shared.
    await expireAccess();
    await Promise.all(tabs.map((t) => t.goto("/patients")));
    for (const t of tabs) await expect(t.getByRole("heading", { name: "Patients" })).toBeVisible();

    // 2) Concurrent client-side refresh calls (what apiRequest does after a 401).
    await expireAccess();
    const results = await Promise.all(
      tabs.slice(0, 2).flatMap((t) =>
        Array.from({ length: 5 }, () => t.evaluate(async () => (await fetch("/api/auth/refresh", { method: "POST" })).status)),
      ),
    );
    expect(results.every((s) => s === 200)).toBe(true);

    // 3) The session is still valid afterwards (a reuse would have revoked it).
    const me = await page.evaluate(async () => (await fetch("/api/backend/auth/me")).status);
    expect(me).toBe(200);
    await page.reload();
    await expect(page).toHaveURL(/\/patients/);
    for (const t of tabs.slice(1)) await t.close();
  });

  test("receptionist registers a patient, and a duplicate triggers the override dialog", async ({ page }) => {
    await login(page, "receptionist");
    await page.goto("/patients/new");
    await page.getByLabel("First name").fill("Ada");
    await page.getByLabel("Last name").fill(SURNAME);
    await page.getByLabel("Date of birth").fill("1990-04-01");
    await page.getByLabel("Gender").selectOption("female");
    await page.getByRole("button", { name: "Register patient" }).click();
    await page.waitForURL(/\/patients\/[a-f0-9]{24}$/);
    patientUrl = page.url();
    await expect(page.getByRole("heading", { name: `Ada ${SURNAME}` })).toBeVisible();

    // Same name + DOB + gender again → 409 POSSIBLE_DUPLICATE_PATIENT
    await page.goto("/patients/new");
    await page.getByLabel("First name").fill("Ada");
    await page.getByLabel("Last name").fill(SURNAME);
    await page.getByLabel("Date of birth").fill("1990-04-01");
    await page.getByLabel("Gender").selectOption("female");
    await page.getByRole("button", { name: "Register patient" }).click();
    await expect(page.getByRole("heading", { name: "Possible duplicate patient" })).toBeVisible();
  });

  test("receptionist books and checks in an appointment", async ({ page }) => {
    await login(page, "receptionist");
    await page.goto(patientUrl);
    await page.getByRole("button", { name: "Book" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Doctor").selectOption({ label: "Demo Doctor" });
    const start = new Date(Date.now() + 26 * 3600_000 + Math.floor(Math.random() * 400) * 15 * 60_000);
    const p = (n: number) => String(n).padStart(2, "0");
    await dialog.getByLabel("Date").fill(`${start.getFullYear()}-${p(start.getMonth() + 1)}-${p(start.getDate())}`);
    await dialog.getByLabel("Start time").fill(`${p(start.getHours())}:${p(Math.floor(start.getMinutes() / 15) * 15)}`);
    await dialog.getByRole("button", { name: "Book appointment" }).click();
    await expect(page.getByText("Appointment booked.")).toBeVisible();

    await page.getByRole("tab", { name: "Appointments" }).click();
    await page.getByRole("row").filter({ hasText: "Scheduled" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Check in" }).click();
    await expect(page.getByText("Marked as checked in.")).toBeVisible();
  });

  test("doctor orders a lab test, technician claims and reports it, doctor reads the result", async ({ page }) => {
    await login(page, "doctor");
    await page.goto(patientUrl);
    await page.getByRole("button", { name: "Lab order" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Test code").fill("K");
    await dialog.getByLabel("Test name").fill("Serum potassium");
    await dialog.getByLabel("Priority").selectOption("stat");
    await dialog.getByRole("button", { name: "Create order" }).click();
    await expect(page.getByText("Lab order created.")).toBeVisible();

    await login(page, "lab_technician");
    await page.goto("/lab");
    const orders = page.getByRole("article", { name: `Serum potassium order for Ada ${SURNAME}` });
    await orders.filter({ has: page.getByRole("button", { name: "Claim" }) }).first().getByRole("button", { name: "Claim" }).click();
    await expect(page.getByText("Order claimed")).toBeVisible();
    await orders.filter({ has: page.getByRole("button", { name: "Submit result" }) }).first().getByRole("button", { name: "Submit result" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Analyte").fill("Potassium");
    await dialog.getByLabel("Value", { exact: true }).fill("6.4");
    await dialog.getByLabel("Unit", { exact: true }).fill("mmol/L");
    await dialog.getByLabel("Reference range").fill("3.5-5.1");
    await dialog.getByLabel("Flag").selectOption("critical");
    await dialog.getByRole("button", { name: "Submit result" }).click();
    await expect(page.getByText("Result submitted")).toBeVisible();

    await login(page, "doctor");
    await page.goto(patientUrl);
    await page.getByRole("tab", { name: "Lab" }).click();
    await page.getByRole("row").filter({ hasText: "Serum potassium" }).getByRole("button", { name: "View result" }).click();
    await expect(page.getByRole("dialog").getByText("6.4")).toBeVisible();
  });

  test("role-based UI: receptionist can't open the lab or admin pages", async ({ page }) => {
    await login(page, "receptionist");
    await expect(page.getByRole("link", { name: "Laboratory" })).toHaveCount(0);
    await page.goto("/admin/users");
    await expect(page.getByText("You don't have access to this page")).toBeVisible();
  });

  test("admin sees the audit log with an intact chain", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/admin/audit");
    await page.getByRole("button", { name: "Verify chain" }).click();
    await expect(page.getByText(/Chain intact/)).toBeVisible();
  });
});
