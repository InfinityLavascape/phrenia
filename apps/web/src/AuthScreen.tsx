import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SignUpInput } from "@phrenia/shared";
import { authCall } from "./api";
import { useConfig } from "./queries";

export default function AuthScreen() {
  const qc = useQueryClient();
  const config = useConfig();
  const googleOn = config.data?.googleEnabled === true;
  const [mode, setMode] = useState<"in" | "up">("in");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const up = mode === "up";

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const f = new FormData(e.currentTarget);
    const values = { name: String(f.get("name") ?? ""), email: String(f.get("email") ?? ""), password: String(f.get("password") ?? "") };
    if (up) {
      const parsed = SignUpInput.safeParse(values);
      if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check the form");
    }
    setBusy(true);
    try {
      await authCall(up ? "/api/auth/sign-up/email" : "/api/auth/sign-in/email", up ? values : { email: values.email, password: values.password });
      await qc.invalidateQueries({ queryKey: ["me"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  }

  async function google() {
    setError("");
    try {
      const data = (await authCall("/api/auth/sign-in/social", { provider: "google", callbackURL: "/" })) as { url?: string };
      if (data.url) window.location.assign(data.url);
    } catch (err) { setError(err instanceof Error ? err.message : "Google sign-in failed"); }
  }

  return (
    <div className="page">
      <div className="nav"><span className="brand">phrenia</span></div>
      <main className="auth">
        <div className="box pad">
          <h1 className="title">{up ? "create your account" : "sign in"}</h1>
          <button type="button" className="wide" onClick={google} disabled={!googleOn} aria-describedby={googleOn ? undefined : "google-hint"}>
            continue with google
          </button>
          {!googleOn && <p id="google-hint" className="dim small" style={{ margin: "8px 0 0" }}>Google sign-in is not set up on this server yet. Use email below.</p>}
          <div className="or" aria-hidden="true"><i />or<i /></div>
          <form onSubmit={submit} noValidate>
            {up && <div className="field"><label htmlFor="name">name</label><input id="name" name="name" autoComplete="name" required /></div>}
            <div className="field"><label htmlFor="email">email</label><input id="email" name="email" type="email" autoComplete="email" required /></div>
            <div className="field">
              <label htmlFor="password">password</label>
              <input id="password" name="password" type="password" autoComplete={up ? "new-password" : "current-password"} required aria-describedby={up ? "pw-hint" : undefined} />
              {up && <span id="pw-hint" className="dim small">at least 8 characters</span>}
            </div>
            {error && <p role="alert" className="err">{error}</p>}
            <button type="submit" className="wide" disabled={busy}>{busy ? "one moment..." : up ? "create account" : "sign in"}</button>
          </form>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="lnk" onClick={() => { setMode(up ? "in" : "up"); setError(""); }}>
              {up ? "already have an account? sign in" : "no account yet? create one"}
            </button>
          </div>
        </div>
        <p className="dim small" style={{ marginTop: 12, lineHeight: 1.7 }}>
          google sign-in shares only your name and email with phrenia. phrenia never sees your google password.
        </p>
      </main>
    </div>
  );
}
