import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

type PaymentRow = {
  external_order_id: string | null;
  order_date: string | null;
  due_date: string | null;
  line_type: string | null;
  sale_amount_paise: number | null;
  refund_amount_paise: number | null;
  net_settlement_paise: number | null;
  marketplace_id: string | null;
  created_at: string | null;
};
type OrderRow = {
  id: string;
  external_order_id: string;
  order_date: string | null;
  status: string | null;
  gross_amount_paise: number | null;
  marketplace_id: string | null;
  created_at: string | null;
};
type AdRow = { spend_paise: number | null; report_date: string | null };

type PagedQuery<T> = { range(from: number, to: number): PromiseLike<{ data: T[] | null; error: { message: string } | null }> };

async function readAll<T>(query: PagedQuery<T>): Promise<{ rows: T[]; error: string | null }> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query.range(from, from + 999);
    if (error) return { rows: [], error: error.message };
    const batch = (data || []) as T[];
    rows.push(...batch);
    if (batch.length < 1000) break;
  }
  return { rows, error: null };
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const requestedDays = Number(url.searchParams.get("days"));
  const days = requestedDays === 0 ? 0 : Math.min(365, Math.max(7, requestedDays || 30));
  const since = new Date();
  if (days > 0) since.setDate(since.getDate() - days + 1);
  else since.setTime(0);
  const sinceDate = days > 0 ? since.toISOString().slice(0, 10) : "1970-01-01";

  const { data: membership, error: membershipError } = await supabase
    .from("workspace_members").select("workspace_id").eq("user_id", user.id).limit(1).maybeSingle();
  if (membershipError) return NextResponse.json({ error: membershipError.message }, { status: 500 });
  if (!membership?.workspace_id) {
    return NextResponse.json({ data: { days, since: sinceDate, grossSalesPaise: 0, refundPaise: 0, settledPaise: 0, adSpendPaise: 0, orderCount: 0, returnCount: 0, returnRate: 0, recentOrders: [], dailySales: [], marketplaces: [] } });
  }
  const workspaceId = membership.workspace_id;

  const [paymentResult, orderResult, adResult, marketplaceResult] = await Promise.all([
    readAll<PaymentRow>(supabase.from("order_payments")
      .select("external_order_id,order_date,due_date,line_type,sale_amount_paise,refund_amount_paise,net_settlement_paise,marketplace_id,created_at")
      .eq("workspace_id", workspaceId).order("created_at", { ascending: false })),
    readAll<OrderRow>(supabase.from("orders")
      .select("id,external_order_id,order_date,status,gross_amount_paise,marketplace_id,created_at")
      .eq("workspace_id", workspaceId).order("created_at", { ascending: false })),
    readAll<AdRow>(supabase.from("ad_campaigns")
      .select("spend_paise,report_date").eq("workspace_id", workspaceId)),
    supabase.from("marketplaces").select("id,code,display_name").eq("workspace_id", workspaceId),
  ]);
  for (const result of [paymentResult, orderResult, adResult]) {
    if (result.error) return NextResponse.json({ error: result.error }, { status: 500 });
  }
  if (marketplaceResult.error) return NextResponse.json({ error: marketplaceResult.error.message }, { status: 500 });

  const inRange = (value: string | null | undefined) => days === 0 || Boolean(value && value.slice(0, 10) >= sinceDate);
  const payments = paymentResult.rows.filter(p => inRange(p.order_date || p.due_date || p.created_at));
  const orders = orderResult.rows.filter(o => inRange(o.order_date || o.created_at));
  const ads = adResult.rows.filter(a => inRange(a.report_date));
  const marketplaceById = new Map((marketplaceResult.data || []).map(m => [m.id, m.display_name]));
  const paymentOrderKeys = new Set(payments.filter(p => p.external_order_id).map(p => p.marketplace_id + ":" + p.external_order_id));
  const orderKeys = new Set(orders.map(o => o.marketplace_id + ":" + o.external_order_id));
  const uniqueOrderKeys = new Set([...paymentOrderKeys, ...orderKeys]);
  const paymentSales = payments.reduce((sum, p) => sum + Number(p.sale_amount_paise || 0), 0);
  const orderOnlySales = orders.filter(o => !paymentOrderKeys.has(o.marketplace_id + ":" + o.external_order_id))
    .reduce((sum, o) => sum + Number(o.gross_amount_paise || 0), 0);
  const grossSalesPaise = paymentSales + orderOnlySales;
  const refundPaise = payments.reduce((sum, p) => sum + Math.abs(Number(p.refund_amount_paise || 0)), 0);
  const settledPaise = payments.reduce((sum, p) => sum + Number(p.net_settlement_paise || 0), 0);
  const returnOrderKeys = new Set(payments.filter(p => p.line_type === "return" && p.external_order_id)
    .map(p => p.marketplace_id + ":" + p.external_order_id));
  const returnCount = returnOrderKeys.size;
  const adSpendPaise = ads.reduce((sum, a) => sum + Number(a.spend_paise || 0), 0);

  type RecentOrder = { id: string; date: string | null; status: string; marketplace: string; amountPaise: number; sku: string };
  const recentByKey = new Map<string, RecentOrder>();
  for (const order of orders) {
    const key = order.marketplace_id + ":" + order.external_order_id;
    recentByKey.set(key, {
      id: order.external_order_id, date: order.order_date || order.created_at,
      status: order.status || "—", marketplace: marketplaceById.get(order.marketplace_id || "") || "Marketplace",
      amountPaise: Number(order.gross_amount_paise || 0), sku: "",
    });
  }
  for (const payment of payments) {
    const key = payment.marketplace_id + ":" + payment.external_order_id;
    const existing = recentByKey.get(key);
    if (existing) {
      if (!orderKeys.has(key)) existing.amountPaise += Number(payment.sale_amount_paise || 0);
      continue;
    }
    recentByKey.set(key, {
      id: payment.external_order_id || "—", date: payment.order_date || payment.due_date || payment.created_at,
      status: payment.line_type === "return" ? "Return" : "Payment report",
      marketplace: marketplaceById.get(payment.marketplace_id || "") || "Marketplace",
      amountPaise: Number(payment.sale_amount_paise || 0), sku: "",
    });
  }
  const recentOrders = [...recentByKey.values()].sort((a,b) => String(b.date || "").localeCompare(String(a.date || ""))).slice(0, 8);
  const daily = new Map<string, number>();
  for (const payment of payments) {
    const date = (payment.order_date || payment.due_date || payment.created_at || "").slice(0, 10);
    if (date) daily.set(date, (daily.get(date) || 0) + Number(payment.sale_amount_paise || 0));
  }
  if (!payments.length) {
    for (const order of orders) {
      const date = (order.order_date || order.created_at || "").slice(0, 10);
      if (date) daily.set(date, (daily.get(date) || 0) + Number(order.gross_amount_paise || 0));
    }
  }
  const salesByMarketplace = new Map<string, number>();
  for (const payment of payments) {
    if (!payment.marketplace_id) continue;
    salesByMarketplace.set(payment.marketplace_id, (salesByMarketplace.get(payment.marketplace_id) || 0) + Number(payment.sale_amount_paise || 0));
  }
  if (!payments.length) {
    for (const order of orders) {
      if (!order.marketplace_id) continue;
      salesByMarketplace.set(order.marketplace_id, (salesByMarketplace.get(order.marketplace_id) || 0) + Number(order.gross_amount_paise || 0));
    }
  }
  const marketplaceSales = (marketplaceResult.data || []).map(m => ({ id: m.id, code: m.code, name: m.display_name, salesPaise: salesByMarketplace.get(m.id) || 0 }));
  const dailySales = [...daily.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([date, amountPaise]) => ({ date, amountPaise }));
  return NextResponse.json({ data: {
    days, since: sinceDate, grossSalesPaise, refundPaise, settledPaise, adSpendPaise,
    orderCount: uniqueOrderKeys.size, returnCount,
    returnRate: uniqueOrderKeys.size ? returnCount / uniqueOrderKeys.size * 100 : 0,
    recentOrders, dailySales,
    marketplaces: marketplaceSales,
  }});
}
