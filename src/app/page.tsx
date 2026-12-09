"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Bell, Boxes, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, CreditCard, FileSpreadsheet, LayoutDashboard,
  Menu, Package, Plus, Search, Settings2, ShoppingBag, ShoppingCart, Sparkles,
  Tag, Truck, Wallet, X, IndianRupee, CalendarDays, Filter, Download, MoreHorizontal,
  RefreshCw, CheckCircle2, Clock3, AlertCircle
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
const kpis = [
  { label: "Gross sales", value: "₹1,84,650", change: "+12.8%", up: true, note: "vs previous period", icon: IndianRupee },
  { label: "Orders", value: "248", change: "+8.2%", up: true, note: "vs previous period", icon: ShoppingBag },
  { label: "Settled amount", value: "₹1,26,420", change: "68.5%", up: true, note: "of gross sales", icon: Wallet },
  { label: "Return rate", value: "4.8%", change: "-1.2%", up: true, note: "vs previous period", icon: RefreshCw },
];
const orders = [
  { id: "OD-784291", product: "Artificial Bonsai Plant Set", channel: "Flipkart", date: "09 Dec, 10:42 AM", amount: "₹649", status: "Processing" },
  { id: "ME-390182", product: "Decorative White Pebbles", channel: "Meesho", date: "09 Dec, 09:18 AM", amount: "₹249", status: "Shipped" },
  { id: "AM-928105", product: "Ceramic Table Planter", channel: "Amazon", date: "08 Dec, 06:34 PM", amount: "₹899", status: "Delivered" },
  { id: "OD-784166", product: "Artificial Bonsai Plant Set", channel: "Flipkart", date: "08 Dec, 04:12 PM", amount: "₹649", status: "Processing" },
  { id: "ME-390044", product: "Aquarium Black Stone Pack", channel: "Meesho", date: "08 Dec, 01:50 PM", amount: "₹199", status: "Returned" },
];
const bars = [36,48,42,62,54,72,60,84,66,78,91,74,88,68,96,80,70,86,62,76,92,72,84,100,78,90,72,86];

type OverviewData = {
  days:number; since:string; grossSalesPaise:number; refundPaise:number; settledPaise:number; adSpendPaise:number;
  orderCount:number; returnCount:number; returnRate:number;
  recentOrders:{id:string;date:string|null;status:string;marketplace:string;amountPaise:number;sku:string}[];
  dailySales:{date:string;amountPaise:number}[];
  marketplaces:{id:string;code:string;name:string}[];
};
const inr=(paise:number)=>"₹"+(paise/100).toLocaleString("en-IN",{maximumFractionDigits:2,minimumFractionDigits:2});

export default function Home() {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [workspaceName, setWorkspaceName] = useState("ONS FAST FREIGHT");
  const [overview, setOverview] = useState<OverviewData|null>(null);
  const [overviewError, setOverviewError] = useState("");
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
  const [range, setRange] = useState("Last 30 days");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const filteredOrders = useMemo(() => (overview?.recentOrders || []).filter(o => (o.id + o.marketplace + o.status + o.sku).toLowerCase().includes(query.toLowerCase())), [overview, query]);
  const overviewKpis = [
    { label:"Gross sales", value:inr(overview?.grossSalesPaise||0), change:"", up:true, note:"Imported payment/order reports", icon:IndianRupee },
    { label:"Orders", value:(overview?.orderCount||0).toLocaleString("en-IN"), change:"", up:true, note:"Unique marketplace orders", icon:ShoppingBag },
    { label:"Settled amount", value:inr(overview?.settledPaise||0), change:"", up:true, note:"Net from payment reports", icon:Wallet },
    { label:"Return rate", value:(overview?.returnRate||0).toFixed(1)+"%", change:"", up:true, note:(overview?.returnCount||0)+" return payment lines", icon:RefreshCw },
  ];

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    setOverviewError("");
    fetch("/api/dashboard/overview?days=30").then(async response => {
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not load dashboard data.");
      if (active) setOverview(payload.data);
    }).catch(error => { if (active) setOverviewError(error instanceof Error ? error.message : "Could not load dashboard data."); });
    return () => { active = false; };
  }, [authReady]);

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
        <div className="welcome-row"><div><div className="eyebrow"><span className="live-dot"/> YOUR BUSINESS AT A GLANCE</div><h1>{section==="Overview"?"Good afternoon, Aswin":section}</h1><p>{section==="Overview"?"Here’s what’s happening across your marketplaces today.":"Manage and review your "+section.toLowerCase()+" in one place."}</p></div><div className="welcome-actions"><button className="secondary-button" onClick={()=>setRange(range==="Last 30 days"?"This month":"Last 30 days")}><CalendarDays size={15}/>{range}<ChevronDown size={14}/></button><button className="primary-button" onClick={()=>setSection("Imports")}><Plus size={16}/> Import data</button></div></div>
        {section==="Overview" ? <>
          {overviewError&&<p className="auth-message" role="alert">{overviewError}</p>}{!overview&&!overviewError&&<p className="muted-cell">Loading your real workspace figures…</p>}<div className="kpi-grid">{overviewKpis.map((k,i)=>{const Icon=k.icon;return <article className="kpi-card" key={k.label}><div className="kpi-top"><span>{k.label}</span><div className="kpi-icon"><Icon size={17}/></div></div><strong>{k.value}</strong><div className="kpi-foot"><span className="positive"><ArrowUpRight size={13}/>{k.change}</span><small>{k.note}</small></div></article>})}</div>
          <div className="content-grid"><article className="panel sales-panel"><div className="panel-heading"><div><h2>Sales overview</h2><p>Revenue performance across all channels</p></div><button className="select-button" onClick={()=>setRange(range==="Last 30 days"?"This month":"Last 30 days")}>{range}<ChevronDown size={14}/></button></div><div className="chart-summary"><strong>{inr(overview?.grossSalesPaise||0)}</strong><span className="positive"><ArrowUpRight size={14}/> Live</span><small>Imported reports · last 30 days</small></div><div className="bar-chart" aria-label="Imported daily sales">{(overview?.dailySales||[]).slice(-28).map((day,i)=>{const max=Math.max(1,...(overview?.dailySales||[]).map(x=>x.amountPaise));return <div className="bar-column" key={day.date} title={day.date+" · "+inr(day.amountPaise)}><div className="bar" style={{height:Math.max(3,day.amountPaise/max*100)+"%"}}/></div>;})}</div><div className="chart-labels"><span>{overview?.since||"—"}</span><span>Daily sales from imported reports</span><span>{new Date().toLocaleDateString("en-IN")}</span></div><div className="chart-legend"><span><i/> Gross sales</span><small>Live imported data</small></div></article>
            <article className="panel channel-panel"><div className="panel-heading"><div><h2>Marketplace mix</h2><p>Sales contribution by channel</p></div><button className="dots-button"><MoreHorizontal size={18}/></button></div><div className="donut-wrap"><div className="donut"><div className="donut-center"><strong>₹1.84L</strong><small>Total sales</small></div></div></div><div className="channel-list"><div><i className="channel-dot flipkart"/> <span>Flipkart</span><b>52%</b><small>₹95,?00</small></div><div><i className="channel-dot meesho"/> <span>Meesho</span><b>31%</b><small>₹57,242</small></div><div><i className="channel-dot amazon"/> <span>Amazon</span><b>17%</b><small>₹31,390</small></div></div><p className="demo-note">Illustrative values · not connected to marketplace accounts</p></article></div>
          <article className="panel orders-panel"><div className="panel-heading"><div><h2>Recent orders</h2><p>Latest activity from your marketplaces</p></div><button className="text-button" onClick={()=>setSection("Orders")}>View all orders <ArrowUpRight size={14}/></button></div><div className="table-wrap"><table><thead><tr><th>ORDER ID</th><th>SKU / ITEM</th><th>CHANNEL</th><th>ORDER DATE</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>{filteredOrders.slice(0,5).map((o,i)=><tr key={o.id+"-"+i}><td className="order-id">{o.id}</td><td>{o.sku||"—"}</td><td><span className="market-tag">{o.marketplace}</span></td><td className="muted-cell">{o.date?new Date(o.date).toLocaleDateString("en-IN"):"—"}</td><td className="amount-cell">{inr(o.amountPaise)}</td><td><span className={`status status-${o.status.toLowerCase().replace(/[^a-z]+/g,"-")}`}><i/>{o.status}</span></td></tr>)}</tbody></table></div><div className="table-footer"><span>Showing {Math.min(filteredOrders.length,5)} of {filteredOrders.length} imported orders</span><div><button disabled><ChevronLeft size={15}/></button><button>1</button><button disabled><ChevronRight size={15}/></button></div></div></article>
          <div className="bottom-grid"><article className="panel"><div className="panel-heading"><div><h2>Needs attention</h2><p>Items that may need your action</p></div><span className="count-pill">3</span></div><div className="attention-list"><div><span className="attention-icon amber"><AlertCircle size={16}/></span><div><b>12 orders need processing</b><small>Review pending orders across channels</small></div><ChevronRight size={16}/></div><div><span className="attention-icon blue"><Boxes size={16}/></span><div><b>4 products running low</b><small>Check stock before the next sale</small></div><ChevronRight size={16}/></div><div><span className="attention-icon purple"><Clock3 size={16}/></span><div><b>2 settlements to reconcile</b><small>Match payout reports with orders</small></div><ChevronRight size={16}/></div></div></article><article className="panel quick-panel"><div className="panel-heading"><div><h2>Quick actions</h2><p>Common tasks, one click away</p></div><Sparkles size={17} className="sparkle"/></div><div className="quick-actions"><button onClick={()=>setSection("Imports")}><span><FileSpreadsheet size={17}/></span><b>Import report</b><small>CSV or Excel</small></button><button onClick={()=>setSection("Products")}><span><Package size={17}/></span><b>Add product</b><small>New catalogue item</small></button><button onClick={()=>setSection("Expenses")}><span><Wallet size={17}/></span><b>Record expense</b><small>Track business costs</small></button></div></article></div>
        </> : <ModuleView section={section} onImport={()=>setSection("Imports")} />}
        <footer className="footer"><span>© 2026 ONS Business Hub</span><span><span className="footer-dot"/> Workspace ready <span className="footer-sep">·</span> Demo data only</span></footer>
      </div>
    </section>
  </main>;
}

function ModuleView({section,onImport}:{section:Section;onImport:()=>void}) {
  const descriptions:Record<Section,string>={Overview:"",Orders:"Track orders from every connected marketplace.",Returns:"Monitor returns, refunds, and reverse logistics.",Inventory:"Keep stock levels accurate across your channels.",Settlements:"Reconcile marketplace payouts, fees, and deductions.",Expenses:"Record operating costs and understand your margins.",Ads:"Track campaign spend and advertising performance.",GST:"Organise tax data and prepare filing summaries.",Products:"Manage your product catalogue and SKU details.",Imports:"Upload marketplace order, payment, advertising and settlement exports into your private workspace."};
  return <div className="module-wrap"><div className="module-banner"><div className="module-symbol"><Activity size={22}/></div><div><h2>{section} workspace</h2><p>{descriptions[section]}</p></div></div>{section==="Imports"?<ImportOrders/>:<div className="panel module-panel"><div className="module-empty"><div className="empty-icon"><ShoppingBag size={25}/></div><h3>{section} data workflow</h3><p>This module will populate from your imported marketplace reports. Import orders first to start building your real operating data.</p><button className="primary-button" onClick={onImport}><Plus size={16}/>Go to imports</button><small>Only records from your signed-in workspace are visible.</small></div></div>}<div className="module-hints"><div><CheckCircle2 size={16}/><span>Private workspace data</span></div><div><CheckCircle2 size={16}/><span>Duplicate file detection</span></div><div><CheckCircle2 size={16}/><span>INR amounts stored as paise</span></div></div></div>;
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
function ImportPayments() {
  const [file,setFile]=useState<File|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState(false);
  const [preview,setPreview]=useState<PaymentImportPreview|null>(null);
  const money=(paise:number)=>"₹"+(paise/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  async function run(mode:"preview"|"commit") {
    if(!file){setError(true);setMessage("Choose a payment report file first.");return;}
    setBusy(true);setMessage("");setError(false);
    const body=new FormData();body.append("file",file);body.append("mode",mode);
    try {
      const response=await fetch("/api/import/payments",{method:"POST",body});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Payment report import failed.");
      if(mode==="preview"){setPreview(result.preview);setMessage("Preview ready. No database records have been written.");}
      else {setPreview(result.preview);setMessage(result.duplicate?"This exact file was already imported. No duplicate records were created.":"Saved "+result.imported+" records successfully.");setFile(null);const input=document.getElementById("payments-file") as HTMLInputElement|null;if(input)input.value="";}
    } catch(e){setError(true);setMessage(e instanceof Error?e.message:"Payment report import failed.");}
    finally{setBusy(false);}
  }
  return <section className="panel module-panel"><div className="module-empty import-content">
    <div className="empty-icon"><Wallet size={25}/></div><h3>Import payment & settlement reports</h3>
    <p>Upload Flipkart or Meesho Excel reports, or an Amazon settlement TXT/TSV. The file is detected from its sheet names and headers.</p>
    <form onSubmit={e=>{e.preventDefault();void run("preview");}} className="auth-form import-form">
      <label>Payment report<input id="payments-file" type="file" accept=".xlsx,.xls,.txt,.tsv" onChange={e=>{setFile(e.target.files?.[0]||null);setPreview(null);setMessage("");}} required/></label>
      <button className="primary-button auth-submit" disabled={busy}>{busy?"Checking…":"Preview payment report"}</button>
    </form>
    {message&&<p className={error?"auth-message":"import-success"} role="status">{message}</p>}
    {preview&&<div className="table-wrap">
      <h3>Payment report preview</h3><p>{preview.fileName} · {preview.marketplace} · {preview.totalRows} rows · {preview.failedRows} parse failures · {preview.skippedRows} skipped</p>
      <div className="kpi-grid">
        <article className="kpi-card"><span>Sale amount</span><strong>{money(preview.salePaise)}</strong><small>Payment lines</small></article>
        <article className="kpi-card"><span>Refund amount</span><strong>{money(preview.refundPaise)}</strong><small>Payment lines</small></article>
        <article className="kpi-card"><span>Payment net settlement</span><strong>{money(preview.paymentNetPaise)}</strong><small>{preview.paymentRows} payment lines</small></article>
        <article className="kpi-card"><span>Ads spend</span><strong>{money(preview.adsSpendPaise)}</strong><small>{preview.adRows} ad rows</small></article>
        <article className="kpi-card"><span>Settlement summary</span><strong>{money(preview.settlementNetPaise)}</strong><small>{preview.settlementRows} settlement rows</small></article>
      </div>
      {preview.sampleRows?.length>0&&<><h4>First five payment lines</h4><table><thead><tr><th>ORDER ID</th><th>ITEM ID</th><th>TYPE</th><th>SALE</th><th>REFUND</th><th>NET</th></tr></thead><tbody>{preview.sampleRows.map((r,i)=><tr key={i}><td>{r.orderId}</td><td>{r.itemId||"—"}</td><td>{r.lineType}</td><td>{money(r.salePaise)}</td><td>{money(r.refundPaise)}</td><td>{money(r.netPaise)}</td></tr>)}</tbody></table></>}
      {preview.failures?.length>0&&<div><h4>Rows that failed to parse</h4>{preview.failures.slice(0,10).map((f,i)=><p key={i}>Row {f.row||"—"}: {f.reason}</p>)}</div>}
      <button className="primary-button auth-submit" disabled={busy||preview.failedRows>0||(!preview.paymentRows&&!preview.adRows&&!preview.settlementRows&&!preview.orderRows)} onClick={()=>void run("commit")}>{busy?"Saving…":"Confirm and save report"}</button>
    </div>}
    <small>Supported: XLSX, XLS, TXT and TSV · maximum 20 MB · previews do not write to your workspace.</small>
  </div></section>;
}
