import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function parseCsv(input:string):string[][] {
  const rows:string[][]=[]; let row:string[]=[]; let cell=""; let quoted=false;
  for(let i=0;i<input.length;i++){
    const c=input[i];
    if(c==='"' && quoted && input[i+1]==='"'){cell+='"';i++;}
    else if(c==='"'){quoted=!quoted;}
    else if(c==="," && !quoted){row.push(cell);cell="";}
    else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&input[i+1]==="\n")i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell="";}
    else cell+=c;
  }
  row.push(cell);if(row.some(v=>v.trim()))rows.push(row);
  return rows;
}
function pick(record:Record<string,string>,keys:string[]) { for(const key of keys){const value=record[key];if(value?.trim())return value.trim();} return ""; }
function moneyToPaise(value:string) {
  const cleaned=value.replace(/[₹,\s]/g,"").replace(/[^0-9.-]/g,"");
  const amount=Number(cleaned); return Number.isFinite(amount)?Math.round(amount*100):0;
}
export async function POST(request:Request) {
  const supabase=await createClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)return NextResponse.json({error:"Please sign in first."},{status:401});
  const form=await request.formData();
  const file=form.get("file"); const marketplaceCode=String(form.get("marketplace")||"flipkart").toLowerCase();
  if(!(file instanceof File))return NextResponse.json({error:"Choose a CSV file."},{status:400});
  if(!file.name.toLowerCase().endsWith(".csv"))return NextResponse.json({error:"For now, upload a CSV export. Excel support is being added next."},{status:400});
  if(file.size>10*1024*1024)return NextResponse.json({error:"File must be smaller than 10 MB."},{status:400});
  const text=await file.text(); const rows=parseCsv(text);
  if(rows.length<2)return NextResponse.json({error:"The CSV needs a header row and at least one data row."},{status:400});
  const headers=rows[0].map(h=>h.trim().toLowerCase().replace(/[\s-]+/g,"_"));
  const records=rows.slice(1).map(values=>Object.fromEntries(headers.map((h,i)=>[h,(values[i]||"").trim()])));
  const {data:membership,error:membershipError}=await supabase.from("workspace_members").select("workspace_id").eq("user_id",user.id).limit(1).maybeSingle();
  if(membershipError)return NextResponse.json({error:membershipError.message},{status:500});
  let workspaceId=membership?.workspace_id;
  if(!workspaceId){
    // Create the workspace in this request instead of calling our own API route.
    // A server-side self-fetch can stall on serverless deployments.
    const {data:workspaceRows,error:workspaceError}=await supabase.rpc("create_my_workspace",{workspace_name:"ONS FAST FREIGHT"});
    if(workspaceError)return NextResponse.json({error:`Workspace setup failed: ${workspaceError.message}`},{status:500});
    const workspace=workspaceRows?.[0];
    if(!workspace?.id)return NextResponse.json({error:"Workspace setup failed: the database did not return a workspace."},{status:500});
    workspaceId=workspace.id;
    const defaults=[
      {workspace_id:workspaceId,code:"flipkart",display_name:"Flipkart"},
      {workspace_id:workspaceId,code:"meesho",display_name:"Meesho"},
      {workspace_id:workspaceId,code:"amazon",display_name:"Amazon"},
    ];
    const {error:defaultsError}=await supabase.from("marketplaces").upsert(defaults,{onConflict:"workspace_id,code"});
    if(defaultsError)return NextResponse.json({error:`Marketplace setup failed: ${defaultsError.message}`},{status:500});
  }
  const {data:marketplace,error:marketError}=await supabase.from("marketplaces").upsert({workspace_id:workspaceId,code:marketplaceCode,display_name:marketplaceCode[0].toUpperCase()+marketplaceCode.slice(1)},{onConflict:"workspace_id,code"}).select("id").single();
  if(marketError)return NextResponse.json({error:marketError.message},{status:500});
  const digest=createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
  const {data:job,error:jobError}=await supabase.from("import_jobs").upsert({workspace_id:workspaceId,marketplace_id:marketplace.id,file_name:file.name,file_sha256:digest,report_type:"orders",status:"importing",row_count:records.length},{onConflict:"workspace_id,file_sha256,report_type"}).select("id,status,imported_count,error_count").single();
  if(jobError)return NextResponse.json({error:jobError.message},{status:500});
  if(job.status==="completed")return NextResponse.json({job,duplicateFile:true,message:"This exact report was already imported."});
  const orders=records.map(record=>{
    const externalId=pick(record,["order_id","orderid","order_number","amazon_order_id","sub_order_id"]);
    const date=pick(record,["order_date","purchase_date","date"]);
    const gross=moneyToPaise(pick(record,["order_amount","total_amount","gross_amount","selling_price","amount"]));
    const status=pick(record,["status","order_status","shipment_status"])||"unknown";
    return {workspace_id:workspaceId,marketplace_id:marketplace.id,import_job_id:job.id,external_order_id:externalId,order_date:date||null,status,currency:"INR",gross_amount_paise:gross,raw_data:record};
  }).filter(order=>order.external_order_id);
  if(!orders.length){await supabase.from("import_jobs").update({status:"failed",error_count:records.length,error_summary:[{message:"No recognized order ID column found."}]}).eq("id",job.id);return NextResponse.json({error:"No order IDs found. Expected a column such as Order ID, order_id, or Amazon Order ID."},{status:422});}
  const {data:inserted,error:insertError}=await supabase.from("orders").upsert(orders,{onConflict:"workspace_id,marketplace_id,external_order_id"}).select("id");
  if(insertError){await supabase.from("import_jobs").update({status:"failed",error_count:orders.length,error_summary:[{message:insertError.message}]}).eq("id",job.id);return NextResponse.json({error:insertError.message},{status:500});}
  const {error:finishError}=await supabase.from("import_jobs").update({status:"completed",imported_count:inserted?.length||orders.length,error_count:records.length-orders.length}).eq("id",job.id);
  if(finishError)return NextResponse.json({error:finishError.message},{status:500});
  return NextResponse.json({success:true,imported:inserted?.length||orders.length,skipped:records.length-orders.length,jobId:job.id});
}
