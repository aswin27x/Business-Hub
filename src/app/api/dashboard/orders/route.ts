import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data: membership, error: memberError } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", user.id).limit(1).maybeSingle();
  if (memberError) return NextResponse.json({ error: memberError.message }, { status: 500 });
  if (!membership?.workspace_id) return NextResponse.json({ data: [], total: 0 });
  const url = new URL(request.url);
  const search = (url.searchParams.get("q") || "").trim().slice(0, 120);
  const marketplace = (url.searchParams.get("marketplace") || "").trim().toLowerCase();
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const pageSize = 50;
  let query = supabase.from("orders").select("id,external_order_id,order_date,status,gross_amount_paise,marketplace_id,created_at", { count: "exact" }).eq("workspace_id", membership.workspace_id).order("order_date", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
  if (search) query = query.ilike("external_order_id", "%" + search + "%");
  const { data: marketplaces, error: marketplaceError } = await supabase.from("marketplaces").select("id,code,display_name").eq("workspace_id", membership.workspace_id);
  if (marketplaceError) return NextResponse.json({ error: marketplaceError.message }, { status: 500 });
  const marketById = new Map((marketplaces || []).map(m => [m.id, m]));
  if (marketplace) { const selected = (marketplaces || []).find(m => m.code === marketplace); if (!selected) return NextResponse.json({ data: [], total: 0, page, pageSize, marketplaces }); query = query.eq("marketplace_id", selected.id); }
  const { data: orders, error, count } = await query.range((page - 1) * pageSize, page * pageSize - 1);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const ids = (orders || []).map(o => o.id);
  let itemRows: { order_id: string; external_sku: string | null; quantity: number | null }[] = [];
  if (ids.length) { const result = await supabase.from("order_items").select("order_id,external_sku,quantity").eq("workspace_id", membership.workspace_id).in("order_id", ids); if (result.error) return NextResponse.json({ error: result.error.message }, { status: 500 }); itemRows = result.data || []; }
  const items = new Map<string, { skus: string[]; quantity: number }>();
  for (const item of itemRows) { const current = items.get(item.order_id) || { skus: [], quantity: 0 }; if (item.external_sku && !current.skus.includes(item.external_sku)) current.skus.push(item.external_sku); current.quantity += Number(item.quantity || 0); items.set(item.order_id, current); }
  const data = (orders || []).map(o => { const item = items.get(o.id); const market = marketById.get(o.marketplace_id || ""); return { id: o.id, externalOrderId: o.external_order_id, date: o.order_date || o.created_at, status: o.status || "unknown", amountPaise: Number(o.gross_amount_paise || 0), marketplace: market?.display_name || "Marketplace", marketplaceCode: market?.code || "", sku: item?.skus.join(", ") || "", quantity: item?.quantity || 0 }; });
  return NextResponse.json({ data, total: count || 0, page, pageSize, marketplaces: marketplaces || [] });
}