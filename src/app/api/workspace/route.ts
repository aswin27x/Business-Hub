import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error:"Unauthorized" },{status:401});
  const { data: membership, error: memberError } = await supabase.from("workspace_members").select("workspace_id,role,workspaces(id,name,owner_id)").eq("user_id",user.id).limit(1).maybeSingle();
  if(memberError) return NextResponse.json({error:memberError.message},{status:500});
  if(membership) return NextResponse.json({workspace:membership.workspaces,role:membership.role});
  const {data:workspaceRows,error}=await supabase.rpc("create_my_workspace",{workspace_name:"ONS FAST FREIGHT"});
  if(error) return NextResponse.json({error:error.message},{status:500});
  const workspace=workspaceRows?.[0];
  if(!workspace?.id) return NextResponse.json({error:"Workspace creation returned no workspace."},{status:500});
  const defaults=[{workspace_id:workspace.id,code:"flipkart",display_name:"Flipkart"},{workspace_id:workspace.id,code:"meesho",display_name:"Meesho"},{workspace_id:workspace.id,code:"amazon",display_name:"Amazon"}];
  const {error:marketError}=await supabase.from("marketplaces").upsert(defaults,{onConflict:"workspace_id,code"});
  if(marketError) return NextResponse.json({error:marketError.message},{status:500});
  return NextResponse.json({workspace,role:"owner"});
}
