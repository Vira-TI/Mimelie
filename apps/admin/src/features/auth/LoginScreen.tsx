import { useState } from "react";
import { BrandLockup, Button, Card, Field, Input, ThemeToggle } from "@mimelie/design-system";
import { useLogin } from "../../api/hooks";

export function LoginScreen() {
  const login = useLogin();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    login.mutate(password, {
      onError: (cause) => setError(cause instanceof Error ? cause.message : "Não foi possível entrar."),
    });
  };

  return (
    <main className="relative grid min-h-screen place-items-center bg-mist p-4 sm:p-8">
      <ThemeToggle className="absolute right-5 top-5" />
      <div className="grid w-full max-w-[980px] overflow-hidden rounded-[30px] border border-line bg-paper shadow-[0_20px_58px_rgba(28,35,52,.08)] md:grid-cols-[1.05fr_.95fr]">
        <section className="hidden min-h-[560px] flex-col justify-between bg-[var(--ui-shell)] p-9 md:flex">
          <BrandLockup href="/" size="lg" />
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-pine-soft px-2.5 py-1 text-[11px] font-semibold text-pine">
              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-75" />
              Painel Mimelie
            </span>
            <h1 className="mt-5 max-w-sm text-[40px] font-semibold leading-[1.03] tracking-[-.06em] text-ink">
              Promoções e loja em um só lugar.
            </h1>
            <p className="mt-5 max-w-sm text-sm leading-7 text-ink/58">
              Cadastre links de afiliado, produtos, categorias e promoções. A publicação aparece no site público na hora.
            </p>
          </div>
          <p className="text-xs text-ink/42">Mimelie · acesso restrito à equipe</p>
        </section>
        <Card className="rounded-none border-0 p-6 shadow-none sm:p-9">
          <h2 className="text-2xl font-semibold tracking-[-.04em]">Entrar no painel</h2>
          <p className="mt-2 text-sm leading-6 text-ink/55">Use a senha do painel configurada no servidor.</p>
          <form className="mt-7 grid gap-4" onSubmit={submit}>
            <Field label="Senha do painel">
              <Input
                autoComplete="current-password"
                autoFocus
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                type="password"
                value={password}
              />
            </Field>
            {error ? (
              <p className="rounded-[14px] border border-danger/15 bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">
                {error}
              </p>
            ) : null}
            <Button className="mt-1 w-full" disabled={login.isPending || !password} size="lg" type="submit">
              {login.isPending ? "Entrando…" : "Entrar com segurança"}
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
