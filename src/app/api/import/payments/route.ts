import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { parsePaymentReport } from "@/lib/importers/payment-reports";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  const form = await request.formData();
  const file = form.get("file"), mode = String(form.get("mode") || "preview");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a payment report file." }, { status: 400 });
  if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: "File must be smaller than 20 MB." }, { status: 400 });
  if (!["xlsx","xls","txt","tsv"].includes(file.name.toLowerCase().split(".").pop() || "")) return NextResponse.json({ error: "Supported formats: XLSX, XLS, TSV and TXT." }, { status: 400 });

  const bytes = Buffer.from(await file.arrayBuffer());
  let parsed;
  try { parsed = parsePaymentReport(bytes, file.name); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not read this report." }, { status: 422 }); }

  const preview = {
    fileName:file.name, marketplace:parsed.kind, totalRows:parsed.rows, skippedRows:parsed.skipped,
    paymentRows:parsed.payments.length, adRows:parsed.ads.length, settlementRows:parsed.settlements.length,
    orderRows:parsed.orders.length, failedRows:parsed.failures.length,
    salePaise:parsed.totals.sale, refundPaise:parsed.totals.refund,
    paymentNetPaise:parsed.totals.paymentNet, adsSpendPaise:parsed.totals.adsSpend,
    settlementNetPaise:parsed.totals.settlementNet, sampleRows:parsed.preview, failures:parsed.failures.slice(0,30),
  };
  if (mode !== "commit") return NextResponse.json({ success:true, preview });
  if (parsed.failures.length) return NextResponse.json({ error:"Resolve the parse failures before committing this report.", preview }, { status:422 });
  if (!parsed.payments.length&&!parsed.ads.length&&!parsed.settlements.length&&!parsed.orders.length) return NextResponse.json({ error:"No recognised payment, ads, settlement or order rows were found.", preview }, { status:422 });

  const { data: membership, error: memberError } = await supabase.from("workspace_members").select("workspace_id").eq("user_id",user.id).limit(1).maybeSingle();
  if (memberError) return NextResponse.json({ error:memberError.message }, { status:500 });
  let workspaceId=membership?.workspace_id;
  if (!workspaceId) {
    const { data,error } = await supabase.rpc("create_my_workspace",{workspace_name:"ONS FAST FREIGHT"});
    if (error) return NextResponse.json({ error:error.message },{status:500});
    workspaceId=data?.[0]?.id;
  }
  if (!workspaceId) return NextResponse.json({ error:"Workspace setup returned no ID." },{status:500});

  const code=parsed.kind, displayName=code==="flipkart"?"Flipkart":code==="meesho"?"Meesho":"Amazon";
  const { data: marketplace,error: marketplaceError } = await supabase.from("marketplaces")
    .upsert({workspace_id:workspaceId,code,display_name:displayName},{onConflict:"workspace_id,code"}).select("id").single();
  if (marketplaceError) return NextResponse.json({error:marketplaceError.message},{status:500});

  const digest=createHash("sha256").update(bytes).digest("hex");
  const { data: existing } = await supabase.from("import_jobs").select("id,status,imported_count")
    .eq("workspace_id",workspaceId).eq("file_sha256",digest).eq("report_type","payments").maybeSingle();
  if (existing?.status==="completed") return NextResponse.json({success:true,duplicate:true,imported:existing.imported_count,preview});
  const { data: job,error: jobError } = await supabase.from("import_jobs").upsert({
    workspace_id:workspaceId,marketplace_id:marketplace.id,file_name:file.name,file_sha256:digest,
    report_type:"payments",status:"importing",row_count:parsed.rows,error_count:0,error_summary:[],
  },{onConflict:"workspace_id,file_sha256,report_type"}).select("id").single();
  if (jobError) return NextResponse.json({error:jobError.message},{status:500});
  const fail=async(message:string)=>{
    await supabase.from("import_jobs").update({status:"failed",error_summary:[{message}]}).eq("id",job.id);
    return NextResponse.json({error:message,preview},{status:500});
  };

  if (parsed.payments.length) {
    const payload=parsed.payments.map(p=>({
      workspace_id:workspaceId!,marketplace_id:marketplace.id,import_job_id:job.id,
      external_order_id:p.externalOrderId,external_item_id:p.externalItemId,line_type:p.lineType,
      order_date:p.orderDate,due_date:p.dueDate,sale_amount_paise:p.sale,refund_amount_paise:p.refund,
      commission_paise:p.commission,fixed_fee_paise:p.fixedFee,shipping_fee_paise:p.shipping,
      other_fees_paise:p.otherFees,tax_on_fees_paise:p.taxOnFees,tcs_paise:p.tcs,tds_paise:p.tds,
      net_settlement_paise:p.netSettlement,raw_data:p.rawData,
    }));
    const {error}=await supabase.from("order_payments").upsert(payload,{onConflict:"workspace_id,marketplace_id,external_order_id,external_item_id,line_type"});
    if(error)return fail(error.message);
  }
  if (parsed.orders.length) {
    const payload=parsed.orders.map(o=>({
      workspace_id:workspaceId!,marketplace_id:marketplace.id,import_job_id:job.id,
      external_order_id:o.externalOrderId,order_date:o.orderDate,status:o.status,currency:"INR",
      gross_amount_paise:o.gross,net_amount_paise:o.gross,raw_data:o.rawData,
    }));
    const {data:saved,error}=await supabase.from("orders").upsert(payload,{onConflict:"workspace_id,marketplace_id,external_order_id"}).select("id,external_order_id");
    if(error)return fail(error.message);
    const ids=(saved||[]).map(o=>o.id);
    if(ids.length){
      const {error:deleteError}=await supabase.from("order_items").delete().in("order_id",ids);
      if(deleteError)return fail(deleteError.message);
      const idMap=new Map((saved||[]).map(o=>[o.external_order_id,o.id]));
      const items=parsed.orders.map(o=>({workspace_id:workspaceId!,order_id:idMap.get(o.externalOrderId)!,external_sku:o.sku,quantity:o.quantity,unit_price_paise:Math.round(o.gross/Math.max(1,o.quantity)),total_price_paise:o.gross}));
      const {error:itemError}=await supabase.from("order_items").insert(items);
      if(itemError)return fail(itemError.message);
    }
  }
  if (parsed.settlements.length) {
    const payload=parsed.settlements.map(s=>({workspace_id:workspaceId!,marketplace_id:marketplace.id,import_job_id:job.id,external_settlement_id:s.externalId,period_start:s.periodStart,period_end:s.periodEnd,net_amount_paise:s.net,payout_date:s.payoutDate,raw_data:s.rawData}));
    const {error}=await supabase.from("settlements").insert(payload);if(error)return fail(error.message);
  }
  if (parsed.ads.length) {
    const payload=parsed.ads.map(a=>({workspace_id:workspaceId!,marketplace_id:marketplace.id,campaign_name:a.campaignName,spend_paise:a.spend,report_date:a.reportDate,raw_data:a.rawData}));
    const {error}=await supabase.from("ad_campaigns").insert(payload);if(error)return fail(error.message);
  }
  const imported=parsed.payments.length+parsed.orders.length+parsed.settlements.length+parsed.ads.length;
  const {error:finishError}=await supabase.from("import_jobs").update({status:"completed",imported_count:imported,error_count:0,error_summary:[]}).eq("id",job.id);
  if(finishError)return fail(finishError.message);
  return NextResponse.json({success:true,duplicate:false,imported,preview});
}
