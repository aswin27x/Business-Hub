"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Activity, ArrowUpRight, BarChart3, Bell, Boxes, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, CreditCard, FileSpreadsheet, LayoutDashboard,
  Menu, Package, Plus, Search, Settings2, ShoppingBag, ShoppingCart, Sparkles,
  Wallet, X, Download, RefreshCw, CheckCircle2
} from "lucide-react";

type Section = "Overview" | "Orders" | "Returns" | "Inventory" | "Settlements" | "Expenses" | "Ads" | "GST" | "Products" | "Imports";
const nav: { label: Section; icon: typeof LayoutDashboard; group: string }[] = [
  { label: "Overview", icon: LayoutDashboard, group: "WORKSPACE" },
  { label: "Orders", icon: ShoppingCart, group: "SALES & OPERATIONS" },
  { label: "Returns", icon: RefreshCw, group: "SALES & OPERATIONS" },
  { label: "Inventory", icon: Boxes, group: "SALES & OPERATIONS" },
  { label: "Settlements", icon: Wallet, group: "FINANCE" },
  { label: "Expenses", icon: CreditCard, group: "FINANCE" },
  { label: "Ads", icon: BarChart3, group: "FINANCE" },
  { label: "GST", icon: FileSpreadsheet, group: "FINANCE" },
  { label: "Products", icon: Package, group: "CATALOG" },
  { label: "Imports", icon: Download, group: "CATALOG" },
];
export default function Home() {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("ONS FAST FREIGHT");
  useEffect(() => {
    const supabase = createClient();
    let active = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!active) return;
      if (!data.user) { router.replace("/auth"); return; }
      const response = await fetch("/api/workspace");
      if (response.ok) {
        const payload = await response.json();
        if (active && payload.workspace?.name) setWorkspaceName(payload.workspace.name);
      }
      if (active) setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/auth");
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router]);
  const [section, setSection] = useState<Section>("Overview");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");



  if (!authReady) return <main className="auth-shell"><div className="auth-card">Loading your secure workspace…</div></main>;
  return <main className="app-shell">
    <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
      <div className="brand"><div className="brand-mark">O</div><div><strong>ONS</strong><span>BUSINESS HUB</span></div><button className="mobile-close" onClick={() => setMobileOpen(false)}><X size={18}/></button></div>
      <div className="workspace-switch"><div className="workspace-avatar">O</div><div className="workspace-copy"><b>{workspaceName}</b><small>Seller workspace</small></div><ChevronDown size={15}/></div>
      {["WORKSPACE","SALES & OPERATIONS","FINANCE","CATALOG"].map(group => <div className="nav-group" key={group}><p>{group}</p>{nav.filter(n=>n.group===group).map(item => { const Icon=item.icon; return <button key={item.label} onClick={()=>{setSection(item.label);setMobileOpen(false)}} className={`nav-item ${section===item.label?"active":""}`}><Icon size={17}/><span>{item.label}</span>{item.label==="Orders"&&<em>12</em>}</button>})}</div>)}
      <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><b>Need a hand?</b><span>Learn how to use your workspace.</span><button onClick={()=>setSection("Imports")}>View quick guide <ArrowUpRight size={13}/></button></div><button className="nav-item"><Settings2 size={17}/><span>Settings</span></button><div className="profile"><div className="profile-avatar">A</div><div><b>Account</b><small>Signed in</small></div><button aria-label="Sign out" onClick={async()=>{await createClient().auth.signOut();router.replace("/auth");}}>Sign out</button></div></div>
    </aside>
    {mobileOpen && <button className="scrim" aria-label="Close navigation" onClick={()=>setMobileOpen(false)}/>}
    <section className="main-area">
      <header className="topbar"><div className="top-left"><button className="menu-button" onClick={()=>setMobileOpen(true)}><Menu size={20}/></button><div className="breadcrumbs">Workspace <ChevronRight size={14}/> <b>{section}</b></div></div><div className="top-actions"><div className="search-box"><Search size={16}/><input placeholder="Search anything..." value={query} onChange={e=>setQuery(e.target.value)}/><kbd>⌘ K</kbd></div><button className="icon-button" aria-label="Notifications"><Bell size={18}/><i/></button><div className="top-avatar">A</div></div></header>
      <div className="page-content">
        <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> YOUR BUSINESS AT A GLANCE</div><h1>{section==="Overview"?"Good afternoon, Aswin":section}</h1><p>{section==="Overview"?"Here’s what’s happening across your imported marketplace reports.":"Manage and review your "+section.toLowerCase()+" in one place."}</p></div><div className="welcome-actions"><button className="primary-button" onClick={()=>setSection("Imports")}><Plus size={16}/> Import data</button></div></div>
        {section==="Overview" ? <HomeDashboard/> : <ModuleView section={section} onImport={()=>setSection("Imports")} />}
        <footer className="footer"><span>© 2026 ONS Business Hub</span><span><span className="footer-dot"/> Workspace ready <span className="footer-sep">·</span> Live imported data</span></footer>
      </div>
    </section>
  </main>;
}


type MarketplaceSummary = {
  workspace_id:string; marketplace:string; display_name:string; orders:number; return_lines:number; return_rate_pct:number|null;
  sale_paise:number; refund_paise:number; commission_paise:number; fixed_fee_paise:number; shipping_fee_paise:number;
  other_fees_paise:number; tax_on_fees_paise:number; tcs_paise:number; tds_paise:number; net_settlement_paise:number;
  ads_spend_paise:number; net_after_ads_paise:number;
};
type DailySale = {workspace_id:string;marketplace:string;day:string;orders:number;returned_orders:number;gross_paise:number};
type PaymentsDaily = {workspace_id:string;marketplace:string;day:string;orders:number;return_lines:number;sale_paise:number;refund_paise:number;commission_paise:number;fixed_fee_paise:number;shipping_fee_paise:number;other_fees_paise:number;tax_on_fees_paise:number;tcs_paise:number;tds_paise:number;net_settlement_paise:number};
type AdsDaily = {workspace_id:string;marketplace:string;day:string;ads_spend_paise:number};
type SkuPerformance = {workspace_id:string;sku:string;title:string;orders:number;units:number;revenue_paise:number;returned_orders:number;return_rate_pct:number|null;unit_cost_paise:number|null;gross_profit_paise:number|null};
const moneyINR=(paise:number|null|undefined)=>"₹"+((Number(paise||0))/100).toLocaleString("en-IN",{maximumFractionDigits:2,minimumFractionDigits:0});
const dateInIndia=()=>{const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());const part=(type:string)=>parts.find(p=>p.type===type)?.value||"";return part("year")+"-"+part("month")+"-"+part("day");};

function HomeDashboard() {
  const supabase=useMemo(()=>createClient(),[]);
  const [summary,setSummary]=useState<MarketplaceSummary[]>([]);
  const [daily,setDaily]=useState<DailySale[]>([]);
  const [paymentsDaily,setPaymentsDaily]=useState<PaymentsDaily[]>([]);
  const [adsDaily,setAdsDaily]=useState<AdsDaily[]>([]);
  const [skus,setSkus]=useState<SkuPerformance[]>([]);
  const [workspaceId,setWorkspaceId]=useState("");
  const [marketplace,setMarketplace]=useState("all");
  const [period,setPeriod]=useState("30 days");
  const [costInputs,setCostInputs]=useState<Record<string,string>>({});
  const [savingSku,setSavingSku]=useState("");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const loadDashboard=useCallback(async()=>{
    setLoading(true);setError("");
    try {
      const {data:{user}}=await supabase.auth.getUser();
      if(!user)throw new Error("Please sign in again to view your dashboard.");
      const {data:member,error:memberError}=await supabase.from("workspace_members").select("workspace_id").eq("user_id",user.id).limit(1).maybeSingle();
      if(memberError)throw memberError;
      if(!member?.workspace_id){setSummary([]);setDaily([]);setSkus([]);setWorkspaceId("");return;}
      setWorkspaceId(member.workspace_id);
      const [summaryResult,dailyResult,paymentsResult,adsResult,skuResult]=await Promise.all([
        supabase.from("v_marketplace_summary").select("workspace_id,marketplace,display_name,orders,return_lines,return_rate_pct,net_after_ads_paise").eq("workspace_id",member.workspace_id),
        supabase.from("v_daily_sales").select("workspace_id,marketplace,day,orders,returned_orders,gross_paise").eq("workspace_id",member.workspace_id).order("day",{ascending:true}),
        supabase.from("v_payments_daily").select("workspace_id,marketplace,day,orders,return_lines,sale_paise,refund_paise,commission_paise,fixed_fee_paise,shipping_fee_paise,other_fees_paise,tax_on_fees_paise,tcs_paise,tds_paise,net_settlement_paise").eq("workspace_id",member.workspace_id).order("day",{ascending:true}),
        supabase.from("v_ads_daily").select("workspace_id,marketplace,day,ads_spend_paise").eq("workspace_id",member.workspace_id).order("day",{ascending:true}),
        supabase.from("v_sku_performance").select("workspace_id,sku,title,orders,units,revenue_paise,returned_orders,return_rate_pct,unit_cost_paise,gross_profit_paise").eq("workspace_id",member.workspace_id).order("revenue_paise",{ascending:false}),
      ]);
      if(summaryResult.error)throw summaryResult.error;
      if(dailyResult.error)throw dailyResult.error;
      if(paymentsResult.error)throw paymentsResult.error;
      if(adsResult.error)throw adsResult.error;
      if(skuResult.error)throw skuResult.error;
      setSummary(summaryResult.data||[]);setDaily(dailyResult.data||[]);setPaymentsDaily(paymentsResult.data||[]);setAdsDaily(adsResult.data||[]);setSkus(skuResult.data||[]);
    } catch(e) {setError(e instanceof Error?e.message:"Could not load dashboard views.");}
    finally {setLoading(false);}
  },[supabase]);
  useEffect(()=>{void loadDashboard();},[loadDashboard]);
  const selectedSummary=summary.filter(s=>marketplace==="all"||s.marketplace===marketplace);
  const selectedDaily=daily.filter(d=>marketplace==="all"||d.marketplace===marketplace);
  const selectedPayments=paymentsDaily.filter(d=>marketplace==="all"||d.marketplace===marketplace);
  const selectedAds=adsDaily.filter(d=>marketplace==="all"||d.marketplace===marketplace);
  const today=dateInIndia();
  const monthStart=today.slice(0,7)+"-01";
  const todayRows=selectedDaily.filter(d=>d.day===today);
  const monthRows=selectedDaily.filter(d=>d.day>=monthStart&&d.day<=today);
  const sum=(rows:DailySale[],key:"orders"|"gross_paise")=>rows.reduce((n,r)=>n+Number(r[key]||0),0);
  const total=(key:keyof MarketplaceSummary)=>selectedSummary.reduce((n,r)=>n+Number(r[key]||0),0);
  const totalOrders=selectedSummary.reduce((n,r)=>n+Number(r.orders||0),0);
  const returnRate=totalOrders?selectedSummary.reduce((n,r)=>n+Number(r.return_rate_pct||0)*Number(r.orders||0),0)/totalOrders:0;
  const fromDate=period==="7 days"?new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1,Number(today.slice(8,10))-6)).toISOString().slice(0,10):period==="30 days"?new Date(Date.UTC(Number(today.slice(0,4)),Number(today.slice(5,7))-1,Number(today.slice(8,10))-29)).toISOString().slice(0,10):period==="This month"?monthStart:"0000-01-01";
  const chartRows=selectedDaily.filter(d=>d.day>=fromDate&&d.day<=today);
  const periodPayments=selectedPayments.filter(d=>d.day>=fromDate&&d.day<=today);
  const periodAds=selectedAds.filter(d=>d.day>=fromDate&&d.day<=today);
  const paymentTotal=(key:keyof PaymentsDaily)=>periodPayments.reduce((n,r)=>n+Number(r[key]||0),0);
  const adsSpend=periodAds.reduce((n,r)=>n+Number(r.ads_spend_paise||0),0);
  const netSettlement=paymentTotal("net_settlement_paise");
  const netAfterAds=netSettlement-adsSpend;
  const chartMap=new Map<string,number>();
  chartRows.forEach(d=>chartMap.set(d.day,(chartMap.get(d.day)||0)+Number(d.gross_paise||0)));
  const chart=[...chartMap.entries()].sort(([a],[b])=>a.localeCompare(b));
  const maxChart=Math.max(1,...chart.map(x=>x[1]));
  const breakdown=[
    ["Sale","sale_paise"],["Refunds","refund_paise"],["Commission","commission_paise"],["Fixed fee","fixed_fee_paise"],["Shipping","shipping_fee_paise"],["Other fees","other_fees_paise"],["Tax on fees","tax_on_fees_paise"],["TCS","tcs_paise"],["TDS","tds_paise"]
  ] as [string,keyof PaymentsDaily][];
  async function saveCost(sku:SkuPerformance) {
    const raw=costInputs[sku.sku]??"";
    const value=Number(raw);
    if(!raw.trim()||!Number.isFinite(value)||value<0){setError("Enter a valid non-negative unit cost in rupees.");return;}
    if(!workspaceId){setError("Workspace not available. Reload and try again.");return;}
    setSavingSku(sku.sku);setError("");setNotice("");
    const paise=Math.round(value*100);
    const {error:saveError}=await supabase.from("skus").upsert({workspace_id:workspaceId,sku_code:sku.sku,title:sku.title||sku.sku,unit_cost_paise:paise},{onConflict:"workspace_id,sku_code"});
    if(saveError){setError(saveError.message);setSavingSku("");return;}
    setCostInputs(current=>({...current,[sku.sku]:""}));setNotice("Unit cost saved for "+sku.sku+".");await loadDashboard();setSavingSku("");
  }
  const cards=[
    {label:"Today orders",value:sum(todayRows,"orders").toLocaleString("en-IN"),note:"Today · "+today},
    {label:"Today sales",value:moneyINR(sum(todayRows,"gross_paise")),note:"Today · "+today},
    {label:"This month orders",value:sum(monthRows,"orders").toLocaleString("en-IN"),note:"Since "+monthStart},
    {label:"This month sales",value:moneyINR(sum(monthRows,"gross_paise")),note:"Since "+monthStart},
    {label:"Net settlement",value:moneyINR(netSettlement),note:period+" · selected marketplace"},
    {label:"Ads spend",value:moneyINR(adsSpend),note:period+" · selected marketplace"},
    {label:"Net after ads",value:moneyINR(netAfterAds),note:period+" · selected marketplace"},
    {label:"Return rate",value:returnRate.toFixed(1)+"%",note:"Return lines / marketplace orders"},
  ];
  return <div className="home-dashboard">
    <div className="dashboard-filters"><div className="marketplace-tabs" role="group" aria-label="Filter marketplace">{[{value:"all",label:"All"},{value:"flipkart",label:"Flipkart"},{value:"amazon",label:"Amazon"},{value:"meesho",label:"Meesho"}].map(tab=><button key={tab.value} className={marketplace===tab.value?"selected":""} onClick={()=>setMarketplace(tab.value)}>{tab.label}</button>)}</div><span className="dashboard-range-note">Amounts use INR · India time</span></div>
    {error&&<p className="auth-message" role="alert">{error}</p>}{notice&&<p className="import-success" role="status">{notice}</p>}
    {loading&&!summary.length?<p className="muted-cell">Loading your dashboard…</p>:null}
    <div className="kpi-grid dashboard-kpis">{cards.map(card=><article className="kpi-card" key={card.label}><div className="kpi-top"><span>{card.label}</span></div><strong>{card.value}</strong><div className="kpi-foot"><small>{card.note}</small></div></article>)}</div>
    <div className="dashboard-two-col">
      <article className="panel sales-panel"><div className="panel-heading"><div><h2>Daily sales</h2><p>Gross sales from imported orders · Asia/Kolkata</p></div><select className="select-button" aria-label="Sales chart period" value={period} onChange={e=>setPeriod(e.target.value)}><option>7 days</option><option>30 days</option><option>This month</option><option>All</option></select></div>
        <div className="chart-summary"><strong>{moneyINR(chart.reduce((n,x)=>n+x[1],0))}</strong><small>{period}</small></div>
        <div className="bar-chart dashboard-chart" aria-label="Daily sales chart">{chart.map(([day,amount])=><div className="bar-column" key={day} title={day+" · "+moneyINR(amount)}><div className="bar" style={{height:Math.max(3,amount/maxChart*100)+"%"}}/></div>)}</div>
        <div className="chart-labels"><span>{chart[0]?.[0]||"—"}</span><span>{chart.length} sales days</span><span>{chart[chart.length-1]?.[0]||"—"}</span></div>
      </article>
      <article className="panel money-panel"><div className="panel-heading"><div><h2>Where my money goes</h2><p>{period} · selected marketplace · Asia/Kolkata days</p></div></div>
        <div className="money-breakdown">{breakdown.map(([label,key])=><div key={key}><span>{label}</span><b>{moneyINR(paymentTotal(key))}</b></div>)}<div><span>Ads</span><b>{moneyINR(adsSpend)}</b></div><div className="money-net"><span>Net after ads</span><b>{moneyINR(netAfterAds)}</b></div></div>
      </article>
    </div>
    <article className="panel marketplace-panel"><div className="panel-heading"><div><h2>Marketplace performance</h2><p>Net after advertising · negative values need attention</p></div></div>
      <div className="marketplace-performance">{selectedSummary.map(row=><div className={Number(row.net_after_ads_paise)<0?"negative-row":""} key={row.marketplace}><b>{row.display_name}</b><span>{Number(row.orders||0).toLocaleString("en-IN")} orders</span><span>Returns {Number(row.return_rate_pct||0).toFixed(1)}%</span><strong>{moneyINR(row.net_after_ads_paise)}</strong></div>)}</div>
    </article>
    <article className="panel sku-panel"><div className="panel-heading"><div><h2>SKU performance</h2><p>All marketplaces · sorted by revenue</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>SKU / PRODUCT</th><th>UNITS</th><th>REVENUE</th><th>RETURN RATE</th><th>UNIT COST</th><th>GROSS PROFIT</th></tr></thead><tbody>
        {skus.map(sku=><tr key={sku.sku} className={Number(sku.return_rate_pct||0)>20?"negative-row":""}><td><b>{sku.title||sku.sku}</b><small className="sku-code">{sku.sku}</small></td><td>{Number(sku.units||0).toLocaleString("en-IN")}</td><td>{moneyINR(sku.revenue_paise)}</td><td>{Number(sku.return_rate_pct||0).toFixed(1)}%</td><td>{sku.unit_cost_paise==null?<div className="cost-entry"><input aria-label={"Unit cost in rupees for "+sku.sku} type="number" min="0" step="0.01" placeholder="₹ cost" value={costInputs[sku.sku]||""} onChange={e=>setCostInputs(v=>({...v,[sku.sku]:e.target.value}))}/><button disabled={savingSku===sku.sku} onClick={()=>void saveCost(sku)}>{savingSku===sku.sku?"Saving…":"Add cost"}</button></div>:moneyINR(sku.unit_cost_paise)}</td><td>{sku.gross_profit_paise==null?"—":moneyINR(sku.gross_profit_paise)}</td></tr>)}
        {!loading&&!skus.length&&<tr><td colSpan={6} className="muted-cell">No SKU performance data found yet.</td></tr>}
      </tbody></table></div>
      <small className="dashboard-footnote">Saved unit costs update the SKU performance view; gross profit is calculated from revenue less unit cost × units.</small>
    </article>
  </div>;
}

function ModuleView({section,onImport}:{section:Section;onImport:()=>void}) {
  const descriptions:Record<Section,string>={Overview:"",Orders:"Track orders from every connected marketplace.",Returns:"Monitor returns, refunds, and reverse logistics.",Inventory:"Keep stock levels accurate across your channels.",Settlements:"Reconcile marketplace payouts, fees, and deductions.",Expenses:"Record operating costs and understand your margins.",Ads:"Track campaign spend and advertising performance.",GST:"Organise tax data and prepare filing summaries.",Products:"Manage your product catalogue and SKU details.",Imports:"Upload marketplace order, payment, advertising and settlement exports into your private workspace."};
  return <div className="module-wrap"><div className="module-banner"><div className="module-symbol"><Activity size={22}/></div><div><h2>{section} workspace</h2><p>{descriptions[section]}</p></div></div>{section==="Imports"?<ImportOrders/>:section==="Orders"?<OrdersView/>:<div className="panel module-panel"><div className="module-empty"><div className="empty-icon"><ShoppingBag size={25}/></div><h3>{section} data workflow</h3><p>This module will populate from your imported marketplace reports. Import orders first to start building your real operating data.</p><button className="primary-button" onClick={onImport}><Plus size={16}/>Go to imports</button><small>Only records from your signed-in workspace are visible.</small></div></div>}<div className="module-hints"><div><CheckCircle2 size={16}/><span>Private workspace data</span></div><div><CheckCircle2 size={16}/><span>Duplicate file detection</span></div><div><CheckCircle2 size={16}/><span>INR amounts stored as paise</span></div></div></div>;
}

function ImportOrders() {
  const [marketplace,setMarketplace]=useState("flipkart");
  const [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState(false);
  const [preview,setPreview]=useState<null|{
    fileName:string;totalRows:number;validRows:number;failedRows:number;totalSalesPaise:number;
    sampleRows:{orderId:string;orderDate:string;status:string;amountPaise:number;sku:string;quantity:number}[];
    failures:{row:number;reason:string}[];
  }>(null);
  const [paymentPreview,setPaymentPreview]=useState<PaymentImportPreview|null>(null);
  const money=(paise:number)=>"₹"+(paise/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  const ext=(file?.name.split(".").pop()||"").toLowerCase();
  const isCsv=ext==="csv";
  async function run(mode:"preview"|"save") {
    if(!file){setError(true);setMessage("Choose a marketplace report first.");return;}
    setBusy(true);setMessage("");setError(false);
    const body=new FormData();body.append("file",file);
    const paymentMode=mode==="save"?"commit":"preview";
    if(isCsv){body.append("marketplace",marketplace);body.append("mode",mode==="save"?"import":"preview");}
    else body.append("mode",paymentMode);
    try {
      const response=await fetch(isCsv?"/api/import/orders":"/api/import/payments",{method:"POST",body});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Import failed.");
      if(isCsv){
        if(mode==="preview"){setPreview(result.preview);setPaymentPreview(null);setMessage("Order preview ready. No records have been saved.");}
        else {setMessage(`Imported ${result.imported} orders. ${result.skipped} rows failed validation.`);setPreview(null);setFile(null);}
      } else {
        if(mode==="preview"){setPaymentPreview(result.preview);setPreview(null);setMessage("Report detected and previewed. No records have been saved.");}
        else {setPaymentPreview(result.preview);setMessage(result.duplicate?"This exact file was already imported. No duplicate records were created.":"Saved "+result.imported+" records successfully.");setFile(null);}
      }
      const input=document.getElementById("marketplace-report") as HTMLInputElement|null;if(input&&mode==="save")input.value="";
    } catch(e){setError(true);setMessage(e instanceof Error?e.message:"Import failed.");}
    finally{setBusy(false);}
  }
  return <section className="panel module-panel"><div className="module-empty import-content">
    <div className="empty-icon"><FileSpreadsheet size={25}/></div><h3>Import marketplace report</h3>
    <p>Upload a marketplace export. CSV order files use the selected marketplace; Excel and TXT/TSV payment reports are detected automatically from their sheet names and headers.</p>
    <form onSubmit={e=>{e.preventDefault();void run("preview");}} className="auth-form import-form">
      <label>Marketplace <small>(used for CSV order exports)</small><select value={marketplace} onChange={e=>{setMarketplace(e.target.value);setPreview(null);setPaymentPreview(null);setMessage("");}}><option value="flipkart">Flipkart</option><option value="meesho">Meesho</option><option value="amazon">Amazon</option></select></label>
      <label>Marketplace report<input id="marketplace-report" type="file" accept=".csv,.xlsx,.xls,.txt,.tsv,text/csv,text/tab-separated-values" onChange={e=>{setFile(e.target.files?.[0]||null);setPreview(null);setPaymentPreview(null);setMessage("");}} required/></label>
      <button className="primary-button auth-submit" disabled={busy}>{busy?"Checking…":"Detect & preview report"}</button>
    </form>
    {message&&<p className={error?"auth-message":"import-success"} role="status">{message}</p>}
    {preview&&<div className="table-wrap"><h3>Order import preview</h3><p>{preview.fileName} · {preview.validRows} valid / {preview.totalRows} total · {preview.failedRows} failed</p><p><b>Total sales: {money(preview.totalSalesPaise)}</b></p>
      <table><thead><tr><th>ORDER ID</th><th>DATE</th><th>STATUS</th><th>SKU</th><th>QTY</th><th>AMOUNT</th></tr></thead><tbody>{preview.sampleRows.map((r,i)=><tr key={r.orderId+"-"+i}><td>{r.orderId}</td><td>{r.orderDate?new Date(r.orderDate).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"}):"—"}</td><td>{r.status}</td><td>{r.sku}</td><td>{r.quantity}</td><td>{money(r.amountPaise)}</td></tr>)}</tbody></table>
      {preview.failures.length>0&&<div><h4>Rows that failed to parse</h4>{preview.failures.slice(0,10).map((f,i)=><p key={i}>Row {f.row}: {f.reason}</p>)}</div>}
      <button className="primary-button auth-submit" disabled={busy||preview.validRows===0} onClick={()=>void run("save")}>{busy?"Saving…":`Confirm and import ${preview.validRows} orders`}</button>
    </div>}
    {paymentPreview&&<div className="table-wrap"><h3>Payment report preview</h3><p>{paymentPreview.fileName} · {paymentPreview.marketplace} · {paymentPreview.totalRows} rows · {paymentPreview.failedRows} parse failures · {paymentPreview.skippedRows} skipped</p>
      <div className="kpi-grid">
        <article className="kpi-card"><span>Sale amount</span><strong>{money(paymentPreview.salePaise)}</strong><small>Payment lines</small></article>
        <article className="kpi-card"><span>Refund amount</span><strong>{money(paymentPreview.refundPaise)}</strong><small>Payment lines</small></article>
        <article className="kpi-card"><span>Payment net</span><strong>{money(paymentPreview.paymentNetPaise)}</strong><small>{paymentPreview.paymentRows} payment lines</small></article>
        <article className="kpi-card"><span>Ads spend</span><strong>{money(paymentPreview.adsSpendPaise)}</strong><small>{paymentPreview.adRows} ad rows</small></article>
        <article className="kpi-card"><span>Settlement summary</span><strong>{money(paymentPreview.settlementNetPaise)}</strong><small>{paymentPreview.settlementRows} settlement rows</small></article>
      </div>
      {paymentPreview.sampleRows?.length>0&&<><h4>First five payment lines</h4><table><thead><tr><th>ORDER ID</th><th>ITEM ID</th><th>TYPE</th><th>SALE</th><th>REFUND</th><th>NET</th></tr></thead><tbody>{paymentPreview.sampleRows.map((r,i)=><tr key={i}><td>{r.orderId}</td><td>{r.itemId||"—"}</td><td>{r.lineType}</td><td>{money(r.salePaise)}</td><td>{money(r.refundPaise)}</td><td>{money(r.netPaise)}</td></tr>)}</tbody></table></>}
      {paymentPreview.failures?.length>0&&<div><h4>Rows that failed to parse</h4>{paymentPreview.failures.slice(0,10).map((f,i)=><p key={i}>Row {f.row||"—"}: {f.reason}</p>)}</div>}
      <button className="primary-button auth-submit" disabled={busy||paymentPreview.failedRows>0||(!paymentPreview.paymentRows&&!paymentPreview.adRows&&!paymentPreview.settlementRows&&!paymentPreview.orderRows)} onClick={()=>void run("save")}>{busy?"Saving…":"Confirm and save report"}</button>
    </div>}
    <small>Supported formats: CSV, XLSX, XLS, TXT and TSV · preview never writes to your workspace · maximum 20 MB.</small>
  </div></section>;
}

type PaymentImportPreview = {
  fileName:string; marketplace:string; totalRows:number; skippedRows:number;
  paymentRows:number; adRows:number; settlementRows:number; orderRows:number; failedRows:number;
  salePaise:number; refundPaise:number; paymentNetPaise:number; adsSpendPaise:number; settlementNetPaise:number;
  sampleRows:{orderId:string;itemId:string;lineType:string;salePaise:number;refundPaise:number;netPaise:number}[];
  failures:{row:number;reason:string}[];
};

function OrdersView() {
  const [rows,setRows]=useState<{id:string;externalOrderId:string;date:string|null;status:string;amountPaise:number;marketplace:string;sku:string;quantity:number}[]>([]);
  const [markets,setMarkets]=useState<{id:string;code:string;display_name:string}[]>([]);
  const [search,setSearch]=useState("");
  const [marketplace,setMarketplace]=useState("all");
  const [page,setPage]=useState(1);
  const [total,setTotal]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  useEffect(()=>{let active=true;setLoading(true);setError("");const params=new URLSearchParams({page:String(page),q:search,marketplace:marketplace==="all"?"":marketplace});fetch("/api/dashboard/orders?"+params.toString()).then(async response=>{const payload=await response.json();if(!response.ok)throw new Error(payload.error||"Could not load orders.");if(active){setRows(payload.data||[]);setTotal(payload.total||0);setMarkets(payload.marketplaces||[]);}}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not load orders.");}).finally(()=>{if(active)setLoading(false);});return ()=>{active=false;};},[page,search,marketplace]);
  const money=(paise:number)=>"₹"+(paise/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  const pages=Math.max(1,Math.ceil(total/50));
  return <section className="panel module-panel"><div className="panel-heading"><div><h2>Marketplace orders</h2><p>{total.toLocaleString("en-IN")} imported orders across your channels</p></div><button className="secondary-button" onClick={()=>{setSearch("");setMarketplace("all");setPage(1);}}><RefreshCw size={15}/> Reset filters</button></div>
    <div className="orders-toolbar"><label className="search-box"><Search size={16}/><input aria-label="Search order ID" placeholder="Search order ID…" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label><select aria-label="Filter marketplace" value={marketplace} onChange={e=>{setMarketplace(e.target.value);setPage(1);}}><option value="all">All marketplaces</option>{markets.map(m=><option key={m.id} value={m.code}>{m.display_name}</option>)}</select></div>
    {error&&<p className="auth-message" role="alert">{error}</p>}
    <div className="table-wrap"><table><thead><tr><th>ORDER ID</th><th>SKU / ITEM</th><th>CHANNEL</th><th>ORDER DATE</th><th>QTY</th><th>GROSS AMOUNT</th><th>STATUS</th></tr></thead><tbody>{rows.map(order=><tr key={order.id}><td className="order-id">{order.externalOrderId}</td><td>{order.sku||"—"}</td><td><span className="market-tag">{order.marketplace}</span></td><td className="muted-cell">{order.date?new Date(order.date).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"}):"—"}</td><td>{order.quantity||"—"}</td><td className="amount-cell">{money(order.amountPaise)}</td><td><span className="status"><i/>{order.status}</span></td></tr>)}{!loading&&!rows.length&&<tr><td colSpan={7} className="muted-cell">No matching orders found.</td></tr>}</tbody></table></div>
    <div className="table-footer"><span>{loading?"Loading orders…":("Showing "+(total?(page-1)*50+1:0)+"–"+Math.min(page*50,total)+" of "+total+" orders")}</span><div><button disabled={page<=1||loading} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={15}/></button><button>{page}</button><button disabled={page>=pages||loading} onClick={()=>setPage(p=>p+1)}><ChevronRight size={15}/></button></div></div><small>Amounts are gross order values from imported marketplace order reports. Payment settlements are shown separately.</small></section>;
}