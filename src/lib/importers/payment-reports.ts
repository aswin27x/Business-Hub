import * as XLSX from "xlsx";

export type PaymentLine = {
  externalOrderId: string; externalItemId: string; lineType: "order"|"return"|"other";
  orderDate: string|null; dueDate: string|null;
  sale: number; refund: number; commission: number; fixedFee: number; shipping: number;
  otherFees: number; taxOnFees: number; tcs: number; tds: number; netSettlement: number;
  rawData: Record<string,string>;
};
export type ParsedReport = {
  kind: "flipkart"|"meesho"|"amazon"; rows: number; skipped: number; failures: {row:number;reason:string}[];
  payments: PaymentLine[]; ads: {campaignName:string;spend:number;reportDate:string;rawData:Record<string,string>}[];
  settlements: {externalId:string;periodStart:string|null;periodEnd:string|null;payoutDate:string|null;net:number;rawData:Record<string,string>}[];
  orders: {externalOrderId:string;orderDate:string|null;status:string;gross:number;sku:string;quantity:number;rawData:Record<string,string>}[];
  totals: {sale:number;refund:number;paymentNet:number;adsSpend:number;settlementNet:number};
  preview: Record<string,unknown>[];
};
const norm=(s:unknown)=>String(s??"").toLowerCase().replace(/[^a-z0-9]/g,"");
const money=(v:unknown):number|null=>{
  if(v===null||v===undefined||String(v).trim()==="")return 0;
  const n=Number(String(v).replace(/[₹,\s]/g,""));
  return Number.isFinite(n)?Math.sign(n)*Math.round(Math.abs(n)*100):null;
};
const val=(r:Record<string,string>,...names:string[])=>{
  for(const name of names){const target=norm(name);const keys=Object.keys(r);const key=keys.find(x=>norm(x)===target)||keys.find(x=>norm(x).startsWith(target));if(key!==undefined)return r[key]??"";}return "";
};
const dateOnly=(v:unknown):string|null=>{
  const s=String(v??"").trim();if(!s)return null;
  if(/^\d{4}-\d{2}-\d{2}/.test(s))return s.slice(0,10);
  const m=s.match(/^(\d{2})\.(\d{2})\.(\d{4})/);if(m)return m[3]+"-"+m[2]+"-"+m[1];
  const d=new Date(s);return Number.isNaN(d.getTime())?null:d.toISOString().slice(0,10);
};
const dateTime=(v:unknown):string|null=>{
  const s=String(v??"").trim();if(!s)return null;
  const stamp=s.replace(/\s*UTC$/i,"").split(/\s+/);const parts=stamp[0]?.split(".");
  if(parts?.length===3&&parts.every(x=>/^\d+$/.test(x))){
    const time=stamp[1]?.split(":")||[];
    return new Date(Date.UTC(Number(parts[2]),Number(parts[1])-1,Number(parts[0]),Number(time[0]||0),Number(time[1]||0),Number(time[2]||0))).toISOString();
  }
  const d=new Date(s.replace(" UTC","Z"));return Number.isNaN(d.getTime())?null:d.toISOString();
};
const add=(...values:unknown[])=>values.reduce<number>((sum,v)=>sum+(money(v)??0),0);
function worksheetRows(ws:XLSX.WorkSheet){
  const rows:string[][]=[];const range=XLSX.utils.decode_range(ws["!ref"]||"A1:A1");
  for(let r=range.s.r;r<=range.e.r;r++){
    const cells:string[]=[];let formula=false;
    for(let c=range.s.c;c<=range.e.c;c++){
      const cell=ws[XLSX.utils.encode_cell({r,c})] as XLSX.CellObject|undefined;
      if(cell?.f)formula=true;
      cells.push(cell?String(cell.w??cell.v??"").trim():"");
    }
    if(!formula)rows.push(cells);
  }
  return rows;
}
function recordsForSheet(ws:XLSX.WorkSheet,required:string[]){
  const rows=worksheetRows(ws);const at=rows.findIndex(row=>{
    const set=new Set(row.map(norm));return required.every(h=>set.has(norm(h)));
  });
  if(at<0)return null;
  const headers=rows[at].map((h,i)=>norm(h)?String(h).trim():"blank_"+i);
  return rows.slice(at+1).map(row=>{
    const r:Record<string,string>={};headers.forEach((h,i)=>{if(!h.startsWith("blank_"))r[h]=String(row[i]??"").trim();});return r;
  }).filter(r=>Object.values(r).some(v=>v!==""));
}
function line(raw:Record<string,string>,id:string,item:string,type:PaymentLine["lineType"],fields:Partial<PaymentLine>={}):PaymentLine{
  return {externalOrderId:id,externalItemId:item,lineType:type,orderDate:null,dueDate:null,sale:0,refund:0,commission:0,fixedFee:0,shipping:0,otherFees:0,taxOnFees:0,tcs:0,tds:0,netSettlement:0,rawData:raw,...fields};
}
function parseFlipkart(wb:XLSX.WorkBook,out:ParsedReport){
  const sheet=wb.Sheets[wb.SheetNames.find(s=>norm(s)==="orders")||""];
  if(sheet){
    const rows=worksheetRows(sheet);const at=rows.findIndex(r=>r.some(c=>norm(c)==="orderitemid"));
    if(at>=0){
      const headers=rows[at].map((h,i)=>norm(h)?String(h).trim():"blank_"+i);
      for(let i=at+1;i<rows.length;i++){
        const raw:Record<string,string>={};headers.forEach((h,j)=>{if(!h.startsWith("blank_"))raw[h]=String(rows[i][j]??"").trim();});
        if(!Object.values(raw).some(Boolean))continue;
        const id=val(raw,"Order ID"),item=val(raw,"Order item ID");if(!id||!item){out.skipped++;continue;}
        const names=["Sale Amount (Rs.)","Refund (Rs.)","Commission (Rs.)","Fixed Fee (Rs.)","Shipping Fee (Rs.)","Reverse Shipping Fee (Rs.)","Collection Fee (Rs.)","Pick And Pack Fee (Rs.)","Taxes (Rs.)","TCS (Rs.)","TDS (Rs.)","Bank Settlement Value (Rs.)"];
        const p=names.map(n=>money(val(raw,n)));if(p.some(x=>x===null)){out.failures.push({row:i+1,reason:"Invalid numeric amount in Flipkart Orders"});continue;}
        const [sale,refund,commission,fixed,shipping,reverse,collection,pickpack,tax,tcs,tds,net]=p as number[];
        const extra=add("0",val(raw,"No Cost Emi Fee Reimbursement(Rs.)"),val(raw,"Installation Fee (Rs.)"),val(raw,"Tech Visit Fee (Rs.)"),val(raw,"Uninstallation & Packaging Fee (Rs.)"),val(raw,"Customer Add-ons Amount Recovery (Rs.)"),val(raw,"Franchise Fee (Rs.)"),val(raw,"Shopsy Marketing Fee (Rs.)"),val(raw,"Product Cancellation Fee (Rs.)"));
        out.payments.push(line(raw,id,item,refund!==0?"return":"order",{dueDate:dateOnly(val(raw,"Due Date")),sale,refund,commission,fixedFee:fixed,shipping:shipping+reverse,otherFees:collection+pickpack+extra,taxOnFees:tax,tcs,tds,netSettlement:net}));
      }
    }
  }
  const adsSheet=wb.Sheets[wb.SheetNames.find(s=>norm(s)==="ads")||""];
  const ads=adsSheet?recordsForSheet(adsSheet,["Due Date","Type","Campaign / Transaction ID","Wallet Redeem (Rs.)","Wallet Redeem Reversal (Rs.)"]):null;
  if(ads)for(const raw of ads){
    const type=val(raw,"Type").toLowerCase();if(!type||type==="topup")continue;
    const spend=(money(val(raw,"Wallet Redeem (Rs.)"))??0)-(money(val(raw,"Wallet Redeem Reversal (Rs.)"))??0);
    if(!spend)continue;const date=dateOnly(val(raw,"Due Date"));if(!date){out.failures.push({row:0,reason:"Flipkart Ads row has invalid Due Date"});continue;}
    out.ads.push({campaignName:(val(raw,"Type")+" "+val(raw,"Campaign / Transaction ID")).trim(),spend,reportDate:date,rawData:raw});
  }
}
function parseMeesho(wb:XLSX.WorkBook,out:ParsedReport){
  const orderSheet=wb.Sheets[wb.SheetNames.find(s=>norm(s)==="orderpayments")||""];
  const records=orderSheet?recordsForSheet(orderSheet,["Sub Order No","Order Date","Payment Date","Final Settlement Amount"]):null;
  if(records)for(let i=0;i<records.length;i++){
    const raw=records[i],id=val(raw,"Sub Order No");if(!id){out.skipped++;continue;}
    const names=["Total Sale Amount (Incl. Shipping & GST)","Total Sale Return Amount (Incl. Shipping & GST)","Meesho Commission (Incl. GST)","Fixed Fee (Incl. GST)","Shipping Charge (Incl. GST)","Return Shipping Charge (Incl. GST)","Final Settlement Amount","Listing Price (Incl. taxes)"];
    const p=names.map(n=>money(val(raw,n)));if(p.some(x=>x===null)){out.failures.push({row:i+4,reason:"Invalid numeric amount in Meesho Order Payments"});continue;}
    const [sale,refund,commission,fixed,ship,returnShip,net,listing]=p as number[];
    const extra=add(val(raw,"Warehousing fee (inc Gst)"),val(raw,"Return premium (incl GST)"),val(raw,"Meesho gold platform fee (Incl. GST)"),val(raw,"Meesho mall platform fee (Incl. GST)"),val(raw,"Other Support Service Charges (Excl. GST)"),val(raw,"Net Other Support Service Charges (Excl. GST)"),val(raw,"Waivers (Excl. GST)"),val(raw,"Claims"),val(raw,"Recovery"));
    const quantity=Math.max(1,Number.parseInt(val(raw,"Quantity")||"1",10)||1);
    const date=dateTime(val(raw,"Order Date"));
    out.payments.push(line(raw,id,"",refund!==0?"return":"order",{orderDate:date,dueDate:dateOnly(val(raw,"Payment Date")),sale,refund,commission,fixedFee:fixed,shipping:ship+returnShip,otherFees:extra,taxOnFees:add(val(raw,"GST on Net Other Support Service Charges")),tcs:money(val(raw,"TCS"))??0,tds:money(val(raw,"TDS"))??0,netSettlement:net}));
    out.orders.push({externalOrderId:id,orderDate:date,status:(val(raw,"Live Order Status")||"unknown").toLowerCase(),gross:(listing??0)*quantity,sku:val(raw,"Supplier SKU"),quantity,rawData:raw});
  }
  const adsSheet=wb.Sheets[wb.SheetNames.find(s=>norm(s)==="adscost")||""];
  const ads=adsSheet?recordsForSheet(adsSheet,["Deduction Date","Campaign ID","Total Ads Cost"]):null;
  if(ads)for(let i=0;i<ads.length;i++){
    const raw=ads[i];if(!val(raw,"Campaign ID")&&!val(raw,"Total Ads Cost")){out.skipped++;continue;}
    const spend=money(val(raw,"Total Ads Cost")),date=dateOnly(val(raw,"Deduction Date"));
    if(spend===null||!date){out.failures.push({row:i+4,reason:"Invalid Meesho Ads Cost amount or date"});continue;}
    if(spend)out.ads.push({campaignName:val(raw,"Campaign ID"),spend:Math.abs(spend),reportDate:date,rawData:raw});
  }
}
function parseAmazon(text:string,out:ParsedReport){
  const rows=text.replace(/^\uFEFF/,"").split(/\r?\n/).filter(r=>r.trim()).map(r=>r.split("\t"));
  if(!rows.length)throw new Error("The Amazon settlement file is empty.");
  const headers=rows[0].map(h=>h.trim()),set=new Set(headers.map(norm));
  if(!["settlementid","totalamount","transactiontype","orderid","amounttype","amountdescription","amount","orderitemcode"].every(h=>set.has(h)))throw new Error("Unrecognised Amazon settlement TXT. Expected the flat-file v2 settlement headers.");
  const records=rows.slice(1).map(values=>Object.fromEntries(headers.map((h,i)=>[h,String(values[i]??"").trim()])));
  const summary=records.find(r=>!val(r,"order-id")&&val(r,"settlement-id"));
  if(summary){const net=money(val(summary,"total-amount"));if(net===null)throw new Error("Invalid Amazon settlement total amount.");out.settlements.push({externalId:val(summary,"settlement-id"),periodStart:dateOnly(val(summary,"settlement-start-date")),periodEnd:dateOnly(val(summary,"settlement-end-date")),payoutDate:dateOnly(val(summary,"deposit-date")),net,rawData:summary});}
  const groups=new Map<string,Record<string,string>[]>();
  records.filter(r=>val(r,"order-id")).forEach(r=>{const type=val(r,"transaction-type").toLowerCase();const kind=type.includes("refund")?"return":type==="order"?"order":"other";const key=val(r,"order-id")+"::"+val(r,"order-item-code")+"::"+kind;groups.set(key,[...(groups.get(key)||[]),r]);});
  for(const group of groups.values()){
    const first=group[0],transaction=val(first,"transaction-type").toLowerCase(),kind:PaymentLine["lineType"]=transaction.includes("refund")?"return":transaction==="order"?"order":"other";
    let sale=0,refund=0,commission=0,fixedFee=0,shipping=0,otherFees=0,tax=0,net=0;
    for(const r of group){
      const amount=money(val(r,"amount"));if(amount===null){out.failures.push({row:0,reason:"Invalid Amazon line amount"});continue;}net+=amount;
      const type=val(r,"amount-type").toLowerCase(),desc=val(r,"amount-description").toLowerCase();
      if(type==="itemprice"&&desc==="principal"){if(kind==="return")refund+=Math.abs(amount);else sale+=amount;}
      else if(type==="itemfees"){
        if(desc.includes("commission"))commission+=amount;
        else if(desc.includes("fixed"))fixedFee+=amount;
        else if(/shipping|easy ship/.test(desc))shipping+=amount;
        else if(/igst|cgst|sgst/.test(desc))tax+=amount;
        else otherFees+=amount;
      }else if(/igst|cgst|sgst/.test(desc))tax+=amount;
      else if(/shipping|easy ship/.test(desc))shipping+=amount;
      else if(type==="promotion"||type==="other-transaction")otherFees+=amount;
    }
    const date=dateTime(val(first,"posted-date-time")||val(first,"posted-date"));
    out.payments.push(line(Object.assign({},...group),val(first,"order-id"),val(first,"order-item-code"),kind,{orderDate:date,sale,refund,commission,fixedFee,shipping,otherFees,taxOnFees:tax,netSettlement:net}));
  }
  out.rows=records.length;
}
export function parsePaymentReport(buffer:Buffer,fileName:string):ParsedReport{
  const ext=fileName.toLowerCase().split(".").pop();
  const out:ParsedReport={kind:"flipkart",rows:0,skipped:0,failures:[],payments:[],ads:[],settlements:[],orders:[],totals:{sale:0,refund:0,paymentNet:0,adsSpend:0,settlementNet:0},preview:[]};
  if(ext==="txt"||ext==="tsv"){out.kind="amazon";parseAmazon(buffer.toString("utf8"),out);}
  else if(["xlsx","xls"].includes(ext||"")){
    const wb=XLSX.read(buffer,{type:"buffer",raw:false,cellDates:false}),names=wb.SheetNames.map(norm);
    if(names.includes("orderpayments")&&names.includes("adscost")){out.kind="meesho";parseMeesho(wb,out);}
    else if(names.includes("orders")&&names.includes("ads")){out.kind="flipkart";parseFlipkart(wb,out);}
    else throw new Error("Unrecognised report workbook. Sheet names and headers do not match a supported Flipkart or Meesho payment report.");
    out.rows=out.payments.length+out.ads.length+out.skipped+out.failures.length;
  }else throw new Error("Supported payment report formats are XLSX, XLS, TSV and TXT.");
  out.totals.sale=out.payments.reduce((s,p)=>s+p.sale,0);
  out.totals.refund=out.payments.reduce((s,p)=>s+p.refund,0);
  out.totals.paymentNet=out.payments.reduce((s,p)=>s+p.netSettlement,0);
  out.totals.adsSpend=out.ads.reduce((s,a)=>s+a.spend,0);
  out.totals.settlementNet=out.settlements.reduce((s,a)=>s+a.net,0);
  out.preview=out.payments.slice(0,5).map(p=>({orderId:p.externalOrderId,itemId:p.externalItemId,lineType:p.lineType,salePaise:p.sale,refundPaise:p.refund,netPaise:p.netSettlement}));
  return out;
}
