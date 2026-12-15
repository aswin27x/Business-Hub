import { expect, test } from "@playwright/test";

const workspaceId = "00000000-0000-4000-8000-000000000001";
const user = { id: "00000000-0000-4000-8000-000000000002", aud: "authenticated", role: "authenticated", email: "qa@example.test", app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, created_at: "2026-01-01T00:00:00.000Z" };

async function mockWorkspace(page: import("@playwright/test").Page) {
  await page.addInitScript(({ user }) => {
    localStorage.setItem("sb-mock-project-auth-token", JSON.stringify({
      access_token: "playwright-access-token",
      refresh_token: "playwright-refresh-token",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    }));
  }, { user });

  await page.route("**/auth/v1/user*", route => route.fulfill({ json: user }));
  await page.route("**/api/workspace", route => route.fulfill({ json: { workspace: { id: workspaceId, name: "ONS QA Workspace" }, role: "owner" } }));
  await page.route("**/api/dashboard/orders?**", route => route.fulfill({ json: {
    data: [{ id: "order-1", externalOrderId: "QA-ORDER-001", date: "2026-12-14", status: "delivered", amountPaise: 125000, marketplace: "Flipkart", marketplaceCode: "flipkart", sku: "QA-SKU", quantity: 1 }],
    total: 1, page: 1, pageSize: 50,
    marketplaces: [{ id: "market-1", code: "flipkart", display_name: "Flipkart" }],
  }}));
  await page.route("**/rest/v1/**", async route => {
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop() || "";
    const rows: Record<string, unknown[]> = {
      workspace_members: [{ workspace_id: workspaceId }],
      v_marketplace_summary: [{ workspace_id: workspaceId, marketplace: "flipkart", display_name: "Flipkart", orders: 1, return_lines: 0, return_rate_pct: 0, net_after_ads_paise: 100000 }],
      v_daily_sales: [{ workspace_id: workspaceId, marketplace: "flipkart", day: "2026-12-14", orders: 1, returned_orders: 0, gross_paise: 125000 }],
      v_payments_daily: [{ workspace_id: workspaceId, marketplace: "flipkart", day: "2026-12-14", orders: 1, return_lines: 0, sale_paise: 125000, refund_paise: 0, commission_paise: 0, fixed_fee_paise: 0, shipping_fee_paise: 0, other_fees_paise: 0, tax_on_fees_paise: 0, tcs_paise: 0, tds_paise: 0, net_settlement_paise: 100000 }],
      v_ads_daily: [{ workspace_id: workspaceId, marketplace: "flipkart", day: "2026-12-14", ads_spend_paise: 0 }],
      v_sku_performance: [{ workspace_id: workspaceId, sku: "QA-SKU", title: "QA product", orders: 1, units: 1, revenue_paise: 125000, returned_orders: 0, return_rate_pct: 0, unit_cost_paise: 25000, gross_profit_paise: 75000 }],
      v_alerts: [],
      v_pnl_monthly: [],
    };
    const data = rows[table] || [];
    const singular = route.request().headers()["accept"]?.includes("application/vnd.pgrst.object+json");
    await route.fulfill({ status: 200, json: singular ? (data[0] || null) : data });
  });
}

test("all workspace pages render at 390px without browser errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await mockWorkspace(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("ONS QA Workspace")).toBeVisible();

  const sections = ["Overview", "Orders", "Returns", "Inventory", "Settlements", "Expenses", "Ads", "GST", "Products", "Imports"];
  for (const section of sections) {
    await page.getByRole("button", { name: "Open navigation" }).click().catch(async () => {
      await page.locator(".menu-button").click();
    });
    await page.locator(".nav-item").filter({ hasText: section }).first().click();
    await expect(page.locator(".page-content h1")).toContainText(section === "Overview" ? "Good afternoon" : section);
    await expect(page.locator(".page-content")).not.toBeEmpty();
    await expect.poll(async () => (await page.locator("body").innerText()).trim().length).toBeGreaterThan(80);
  }
  expect(errors, errors.join("\n")).toEqual([]);
});

test("Orders search, marketplace filter and reset controls respond", async ({ page }) => {
  await mockWorkspace(page);
  await page.goto("/");
  await page.locator(".menu-button").click();
  await page.locator(".nav-item").filter({ hasText: "Orders" }).click();
  await expect(page.getByText("QA-ORDER-001")).toBeVisible();
  await page.getByRole("textbox", { name: "Search order ID" }).fill("QA-ORDER");
  await page.getByLabel("Filter marketplace").selectOption("flipkart");
  await page.getByRole("button", { name: /Reset filters/ }).click();
  await expect(page.getByRole("textbox", { name: "Search order ID" })).toHaveValue("");
  await expect(page.getByLabel("Filter marketplace")).toHaveValue("all");
});

test("Imports exposes a usable file picker and preview action", async ({ page }) => {
  await mockWorkspace(page);
  await page.goto("/");
  await page.locator(".menu-button").click();
  await page.locator(".nav-item").filter({ hasText: "Imports" }).click();
  await expect(page.getByText("Import marketplace report")).toBeVisible();
  await expect(page.locator("#marketplace-report")).toBeVisible();
  await expect(page.getByRole("button", { name: "Detect & preview report" })).toBeEnabled();
});
