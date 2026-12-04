import { useEffect, useState, type ReactNode } from "react";
import { apiFetch } from "./api";
import { Button } from "@/components/ui/button";

export function AccessPanel({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    void apiFetch("/api/auth").then((response) => {
      if (active && response.ok) setReady(true);
    }).catch(() => { if (active) setError("Servidor indisponível. Tente novamente em instantes."); });
    return () => { active = false; };
  }, []);
  if (ready) return children;
  return <main className="shell">
    <section className="surface panel" style={{ marginTop: 60, maxWidth: 460 }}>
      <h1>ERLMatador</h1>
      <form onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setError("");
        sessionStorage.setItem("erlmatador-access", password);
        try {
          const response = await apiFetch("/api/auth");
          if (!response.ok) throw new Error(response.status === 401 ? "Senha incorreta ou acesso ainda não configurado." : "Servidor indisponível.");
          setReady(true);
        } catch (cause) {
          sessionStorage.removeItem("erlmatador-access");
          setError(cause instanceof Error ? cause.message : "Não foi possível entrar.");
        } finally { setPending(false); }
      }}>
        <label className="speech-field">Senha do painel
          <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        <div className="goal-actions"><Button type="submit" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</Button></div>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </section>
  </main>;
}
