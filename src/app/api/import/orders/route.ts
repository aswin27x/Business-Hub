import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { detectFlipkartHeaders, parseFlipkartRow } from "@/lib/importers/flipkart";
import { amazonMappingStatus } from "@/lib/importers/amazon";
import { meeshoMappingStatus } from "@/lib/importers/meesho";

function parseCsv(input:string):string[][] {
  const rows:string[][]=[];let row:string[]=[];let cell="";let quoted=false;
  for(let i=0;i<input.length;i++){const c=input[i];
    if(c==='"'&&quoted&&input[i+1]==='"'){cell+='"';i++;}
    else if(c==='"')quoted=!quoted;
    else if(c===","&&!quoted){row.push(cell);cell="";}
    else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&input[i+1]==="\n")i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell="";}
    else cell+=c;
  }
  row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
function normalizeHeader(value:string,index:number){return (index===0?value.replace(/^\uFEFF/,""):value).trim().toLowerCase().replace(/[\s-]+/g,"_");}

export async function POST(request:Request){
  const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({error:"Please sign in first."},{status:401});
  const form=await request.formData(),file=form.get("file"),marketplaceCode=String(form.get("marketplace")||"flipkart").toLowerCase(),mode=String(form.get("mode")||"preview");
  if(!(file instanceof File))return NextResponse.json({error:"Choose a CSV file."},{status:400});
  if(!file.name.toLowerCase().endsWith(".csv"))return NextResponse.json({error:"Upload a CSV export."},{status:400});
  if(file.size>10*1024*1024)return NextResponse.json({error:"File must be smaller than 10 MB."},{status:400});
  if(!["flipkart","amazon","meesho"].includes(marketplaceCode))return NextResponse.json({error:"Unsupported marketplace."},{status:400});
  const rows=parseCsv(await file.text());if(rows.length<2)return NextResponse.json({error:"The CSV needs a header row and at least one data row."},{status:400});
  const headers=rows[0].map(normalizeHeader),records=rows.slice(1).map(values=>Object.fromEntries(headers.map((h,i)=>[h,(values[i]||"").trim()])));
  if(marketplaceCode==="amazon")return NextResponse.json({error:amazonMappingStatus},{status:422});
  if(marketplaceCode==="meesho")return NextResponse.json({error:meeshoMappingStatus},{status:422});
  if(!detectFlipkartHeaders(headers))return NextResponse.json({error:"This is not a recognised Flipkart orders export. Required headers: order_id, ordered_on, order_state, invoice_amount, quantity, sku, selling_price_per_item."},{status:422});
  const parsed=records.map((record,i)=>parseFlipkartRow(record,i+2)),valid=parsed.flatMap(x=>x.order?[x.order]:[]),failures=parsed.flatMap(x=>x.failure?[x.failure]:[]);
  const totalSalesPaise=valid.reduce((sum,o)=>sum+o.amountPaise,0);
  const preview={fileName:file.name,totalRows:records.length,validRows:valid.length,failedRows:failures.length,totalSalesPaise,
    sampleRows:valid.slice(0,5).map(o=>({orderId:o.externalOrderId,orderDate:o.orderDate,status:o.status,amountPaise:o.amountPaise,sku:o.sku,quantity:o.quantity})),
    failures:failures.slice(0,50).map(({row,reason})=>({row,reason}))};
  if(mode!=="import")return NextResponse.json({success:true,preview});
  if(!valid.length)return NextResponse.json({error:"No valid Flipkart rows to import.",preview},{status:422});

  const {data:membership,error:memberError}=await supabase.from("workspace_members").select("workspace_id").eq("user_id",user.id).limit(1).maybeSingle();
  if(memberError)return NextResponse.json({error:memberError.message},{status:500});
  let workspaceId=membership?.workspace_id;
  if(!workspaceId){const {data,error}=await supabase.rpc("create_my_workspace",{workspace_name:"ONS FAST FREIGHT"});if(error)return NextResponse.json({error:error.message},{status:500});workspaceId=data?.[0]?.id;}
  if(!workspaceId)return NextResponse.json({error:"Workspace setup returned no ID."},{status:500});
  const {data:marketplace,error:marketError}=await supabase.from("marketplaces").upsert({workspace_id:workspaceId,code:"flipkart",display_name:"Flipkart"},{onConflict:"workspace_id,code"}).select("id").single();
  if(marketError)return NextResponse.json({error:marketError.message},{status:500});
  const digest=createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
  const {data:job,error:jobError}=await supabase.from("import_jobs").upsert({workspace_id:workspaceId,marketplace_id:marketplace.id,file_name:file.name,file_sha256:digest,report_type:"orders",status:"importing",row_count:records.length,error_count:failures.length,error_summary:failures.slice(0,50).map(f=>({row:f.row,reason:f.reason}))},{onConflict:"workspace_id,file_sha256,report_type"}).select("id").single();
  if(jobError)return NextResponse.json({error:jobError.message},{status:500});
  const payload=valid.map(o=>({workspace_id:workspaceId!,marketplace_id:marketplace.id,import_job_id:job.id,external_order_id:o.externalOrderId,order_date:o.orderDate,status:o.status,currency:"INR",gross_amount_paise:o.amountPaise,net_amount_paise:o.amountPaise,raw_data:o.rawData}));
  const {data:saved,error:saveError}=await supabase.from("orders").upsert(payload,{onConflict:"workspace_id,marketplace_id,external_order_id"}).select("id,external_order_id");
  if(saveError){await supabase.from("import_jobs").update({status:"failed",error_summary:[{message:saveError.message}]}).eq("id",job.id);return NextResponse.json({error:saveError.message},{status:500});}
  // Keep the existing DB triggers. Rebuild the item rows after upsert so older rows
  // (whose INSERT trigger already ran before this mapping fix) are repaired too.
  const ids=(saved||[]).map(o=>o.id);
  if(ids.length){
    const {error:deleteError}=await supabase.from("order_items").delete().in("order_id",ids);
    if(deleteError)return NextResponse.json({error:deleteError.message},{status:500});
    const idByOrder=new Map((saved||[]).map(o=>[o.external_order_id,o.id]));
    const items=valid.map(o=>({workspace_id:workspaceId!,order_id:idByOrder.get(o.externalOrderId)!,external_sku:o.sku,quantity:o.quantity,unit_price_paise:o.unitPricePaise,total_price_paise:o.amountPaise}));
    const {error:itemError}=await supabase.from("order_items").insert(items);
    if(itemError)return NextResponse.json({error:itemError.message},{status:500});
  }
  const {error:finishError}=await supabase.from("import_jobs").update({status:"completed",imported_count:saved?.length||0,error_count:failures.length,error_summary:failures.slice(0,50).map(f=>({row:f.row,reason:f.reason}))}).eq("id",job.id);
  if(finishError)return NextResponse.json({error:finishError.message},{status:500});
  return NextResponse.json({success:true,imported:saved?.length||0,skipped:failures.length,totalSalesPaise,jobId:job.id});
}
