"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AuthPage() {
  const supabase = createClient();
  const router = useRouter();
  const [mode,setMode] = useState<"login"|"signup">("login");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const result = mode === "login"
      ? await supabase.auth.signInWithPassword({email,password})
      : await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+"/auth/callback"}});
    setBusy(false);
    if(result.error){setMessage(result.error.message);return;}
    if(mode==="signup" && !result.data.session){setMessage("Account created. Check your email to confirm your address, then sign in.");return;}
    router.replace("/"); router.refresh();
  }
  return <main className="auth-shell"><section className="auth-card">
    <div className="brand auth-brand"><div className="brand-mark">O</div><div><strong>ONS</strong><span>BUSINESS HUB</span></div></div>
    <div className="auth-copy"><div className="eyebrow">SELLER WORKSPACE</div><h1>{mode==="login"?"Welcome back":"Create your account"}</h1><p>Sign in to manage your marketplace operations securely.</p></div>
    <form onSubmit={submit} className="auth-form">
      <label>Email address<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@company.com"/></label>
      <label>Password<input type="password" autoComplete={mode==="login"?"current-password":"new-password"} minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 8 characters"/></label>
      {message && <p className="auth-message" role="status">{message}</p>}
      <button className="primary-button auth-submit" disabled={busy}>{busy?"Please wait…":mode==="login"?"Sign in":"Create account"}</button>
    </form>
    <p className="auth-switch">{mode==="login"?"New to ONS Business Hub?":"Already have an account?"} <button onClick={()=>{setMode(mode==="login"?"signup":"login");setMessage("");}}>{mode==="login"?"Create account":"Sign in"}</button></p>
    <Link href="/" className="auth-back">Back to workspace</Link>
  </section></main>;
}
