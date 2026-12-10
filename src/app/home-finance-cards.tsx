"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AlertRow = {
  severity: string;
  alert_type: string;
  title: string;
  detail: string;
  sort_order: number;
};

type PnlRow = {
  month: string;
  sale_paise: number;
  refund_paise: number;
  fees_paise: number;
  net_settlement_paise: number;
  cogs_paise: number;
  packing_paise: number;
  ads_paise: number;
  expenses_paise: number;
  net_profit_paise: number;
};

const inr = (paise: number | null | undefined) =>
  "₹" + (Number(paise || 0) / 100).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });

const currentMonth = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());

export default function HomeFinanceCards() {
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [pnl, setPnl] = useState<PnlRow | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return;
    const { data: member, error: memberError } = await supabase
      .from("workspace_members")
      .select("workspace_id")
      .eq("user_id", auth.user.id)
      .limit(1)
      .maybeSingle();
    if (memberError) {
      setError(memberError.message);
      return;
    }
    if (!member?.workspace_id) return;
    const [alertResult, pnlResult] = await Promise.all([
      supabase
        .from("v_alerts")
        .select("severity,alert_type,title,detail,sort_order")
        .eq("workspace_id", member.workspace_id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("v_pnl_monthly")
        .select("month,sale_paise,refund_paise,fees_paise,net_settlement_paise,cogs_paise,packing_paise,ads_paise,expenses_paise,net_profit_paise")
        .eq("workspace_id", member.workspace_id)
        .eq("month", currentMonth() + "-01")
        .maybeSingle(),
    ]);
    if (alertResult.error) setError(alertResult.error.message);
    else setAlerts(alertResult.data || []);
    if (pnlResult.error) setError(pnlResult.error.message);
    else setPnl(pnlResult.data as PnlRow | null);
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("ons-data-imported", refresh);
    return () => window.removeEventListener("ons-data-imported", refresh);
  }, [load]);

  const fields: [string, keyof PnlRow][] = [
    ["Sale", "sale_paise"],
    ["Refunds", "refund_paise"],
    ["Fees", "fees_paise"],
    ["Net settlement", "net_settlement_paise"],
    ["COGS", "cogs_paise"],
    ["Packing", "packing_paise"],
    ["Ads", "ads_paise"],
    ["Expenses", "expenses_paise"],
    ["Net profit", "net_profit_paise"],
  ];

  return (
    <div className="home-finance-cards">
      <section className="panel home-alerts">
        <div className="panel-heading">
          <div>
            <h2>Alerts</h2>
            <p>Items that need your attention</p>
          </div>
          <span className="count-pill">{alerts.length}</span>
        </div>
        {error && <p className="auth-message" role="alert">{error}</p>}
        {alerts.length === 0 ? (
          <p className="muted-cell home-alert-empty">No active alerts.</p>
        ) : (
          <div className="home-alert-list">
            {alerts.map((alert, index) => {
              const severity = alert.severity.toLowerCase();
              return (
                <article
                  className={"home-alert-row " + (severity === "high" ? "alert-high" : severity === "medium" ? "alert-medium" : "")}
                  key={alert.alert_type + "-" + index}
                >
                  <span className="home-alert-severity">{severity}</span>
                  <div>
                    <b>{alert.title}</b>
                    <p>{alert.detail}</p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel home-pnl">
        <div className="panel-heading">
          <div>
            <h2>Profit and loss</h2>
            <p>Current month · India time</p>
          </div>
          <span className="market-tag">{currentMonth()}</span>
        </div>
        {!pnl ? (
          <p className="muted-cell home-alert-empty">No P&amp;L data for this month yet.</p>
        ) : (
          <div className="home-pnl-grid">
            {fields.map(([label, key]) => (
              <div className={key === "net_profit_paise" && Number(pnl[key]) < 0 ? "home-pnl-net loss-text" : key === "net_profit_paise" ? "home-pnl-net" : ""} key={key}>
                <small>{label}</small>
                <b>{inr(pnl[key] as number)}</b>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
