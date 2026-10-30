"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Phase = "checking" | "form" | "expired" | "sent";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("checking");
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const opened = useRef(false);

  useEffect(() => {
    // A reset code works once. React runs effects twice in development, so the second run would burn the code and show "expired".
    if (opened.current) return;
    opened.current = true;
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const query = new URLSearchParams(window.location.search);
    const errorCode = hash.get("error_code") || query.get("error_code");
    if (errorCode || hash.get("error") === "access_denied") {
      setPhase("expired");
      return;
    }

    const supabase = createClient();
    const code = query.get("code");
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");

    async function openSession() {
      // The Supabase client reads ?code= or the #tokens itself on startup. Wait for that first.
      // Swapping the code a second time here fails, because a code works once.
      const first = await supabase.auth.getSession();
      if (first.data.session) {
        setPhase("form");
        return;
      }
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        setPhase(exchangeError ? "expired" : "form");
        return;
      }
      if (accessToken && refreshToken) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        setPhase(sessionError ? "expired" : "form");
        return;
      }
      const { data } = await supabase.auth.getSession();
      setPhase(data.session ? "form" : "expired");
    }

    openSession();
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    setPending(true);
    setError("");
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setPending(false);
      setError(updateError.message);
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    await supabase.from("profiles").update({ must_change_password: false }).eq("id", user?.id ?? "");
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user?.id ?? "").maybeSingle();
    router.replace(profile?.role === "executive" ? "/field" : "/admin");
  }

  async function sendAgain(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setPending(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setPhase("sent");
  }

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col justify-center px-5 py-12">
      <p className="text-xs uppercase tracking-[0.22em] text-signal">Better City</p>
      <h1 className="mt-2 font-display text-4xl text-pine">Reset password</h1>
      {phase === "checking" ? <p className="mt-4 text-ink-soft">Checking the reset link…</p> : null}
      {phase === "form" ? (
        <form onSubmit={onSubmit} className="panel mt-6 space-y-4 p-5">
          <label className="block">
            <span className="field-label">New password</span>
            <input className="field-input" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error ? <p className="text-sm text-critical">{error}</p> : null}
          <button className="w-full rounded-xl bg-pine px-4 py-3 text-paper" disabled={pending} type="submit" style={{ color: "#fffaf3" }}>
            {pending ? "Saving…" : "Save password"}
          </button>
        </form>
      ) : null}
      {phase === "expired" ? (
        <form onSubmit={sendAgain} className="panel mt-6 space-y-4 p-5">
          <p className="text-ink-soft">This reset link is invalid or has expired. Enter your email and we will send a new one.</p>
          <label className="block">
            <span className="field-label">Email</span>
            <input className="field-input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          {error ? <p className="text-sm text-critical">{error}</p> : null}
          <button className="w-full rounded-xl bg-signal px-4 py-3" disabled={pending} type="submit" style={{ color: "#fffaf3" }}>
            {pending ? "Sending…" : "Send a new link"}
          </button>
        </form>
      ) : null}
      {phase === "sent" ? <p className="mt-6 text-ink-soft">Check your email for a new reset link. It expires after a short time, so open the newest one.</p> : null}
    </main>
  );
}
