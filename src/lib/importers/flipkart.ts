export type FlipkartRow = Record<string,string>;
export type FlipkartOrder = { externalOrderId:string; orderDate:string; status:string; amountPaise:number; sku:string; quantity:number; unitPricePaise:number; rawData:FlipkartRow };
export type FlipkartFailure = { row:number; reason:string; rawData:FlipkartRow };

export function detectFlipkartHeaders(headers:string[]) {
  return ["order_id","ordered_on","order_state","invoice_amount","quantity","sku","selling_price_per_item"].every(h=>headers.includes(h));
}
function parseDate(value:string):string|null {
  const m=value.trim().match(/^([A-Za-z]{3})\s+(\d{1,2}),\s*(\d{4})$/);
  if(!m)return null;
  const months:Record<string,string>={Jan:"01",Feb:"02",Mar:"03",Apr:"04",May:"05",Jun:"06",Jul:"07",Aug:"08",Sep:"09",Oct:"10",Nov:"11",Dec:"12"};
  const month=months[m[1][0].toUpperCase()+m[1].slice(1,3).toLowerCase()];
  return month?`${m[3]}-${month}-${m[2].padStart(2,"0")}T00:00:00+05:30`:null;
}
function paise(value:string):number|null {
  const v=value.trim().replace(/[₹,\s]/g,"");
  if(!/^-?\d+(\.\d{1,2})?$/.test(v))return null;
  const n=Number(v);return Number.isFinite(n)?Math.round(n*100):null;
}
export function parseFlipkartRow(rawData:FlipkartRow,row:number):{order?:FlipkartOrder;failure?:FlipkartFailure} {
  const externalOrderId=rawData.order_id?.trim()||"",orderDate=parseDate(rawData.ordered_on||"");
  const amount=paise(rawData.invoice_amount||""),unit=paise(rawData.selling_price_per_item||"");
  const quantity=Number.parseInt(rawData.quantity||"",10),reasons:string[]=[];
  if(!externalOrderId)reasons.push("Missing order_id");
  if(!orderDate)reasons.push("Invalid ordered_on; expected Oct 08, 2026");
  if(amount===null)reasons.push("Invalid invoice_amount");
  if(unit===null)reasons.push("Invalid selling_price_per_item");
  if(!Number.isInteger(quantity)||quantity<1)reasons.push("Invalid quantity");
  if(reasons.length)return {failure:{row,reason:reasons.join("; "),rawData}};
  return {order:{externalOrderId,orderDate:orderDate!,status:(rawData.order_state||"unknown").trim().toLowerCase(),amountPaise:amount!,sku:(rawData.sku||"").trim(),quantity,unitPricePaise:unit!,rawData}};
}