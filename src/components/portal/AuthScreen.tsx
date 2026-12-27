import { useState } from "react";
import { loginAccount, registerAccount, type PlayerProfile } from "@/lib/api";

type Props = {
  onAuthed: (user: PlayerProfile) => void;
};

export function AuthScreen({ onAuthed }: Props) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [discord, setDiscord] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user =
        mode === "register"
          ? await registerAccount(username, password, discord)
          : await loginAccount(username, password);
      onAuthed(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na autenticação.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm rounded-lg border border-neon-magenta/60 bg-panel p-5 shadow-neon-magenta">
        <div className="mb-5 text-center">
          <h1 className="font-pixel text-base text-neon-magenta drop-shadow-[0_0_14px_rgba(255,61,240,0.7)]">
            NEON DUNGEON
          </h1>
          <p className="mt-2 font-pixel text-[7px] leading-relaxed text-muted-foreground">
            Crie sua conta ou entre para salvar recordes, competir nos rankings e explorar a
            comunidade.
          </p>
        </div>

        <div className="mb-4 flex gap-2">
          {(["register", "login"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={`flex-1 rounded-sm border px-2 py-2 font-pixel text-[8px] uppercase ${
                mode === m
                  ? "border-neon-cyan bg-neon-cyan/15 text-neon-cyan"
                  : "border-muted text-muted-foreground"
              }`}
            >
              {m === "register" ? "Criar Conta" : "Entrar"}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="font-pixel text-[7px] uppercase text-neon-cyan">
              Nome de Usuário (único)
            </span>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="ex: CyberBeat99"
              maxLength={20}
              className="rounded-sm border border-neon-cyan/50 bg-background px-3 py-2.5 font-pixel text-[9px] text-foreground outline-none focus:border-neon-cyan"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="font-pixel text-[7px] uppercase text-neon-cyan">Senha</span>
            <input
              type="password"
              required
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              maxLength={72}
              className="rounded-sm border border-neon-cyan/50 bg-background px-3 py-2.5 font-pixel text-[9px] text-foreground outline-none focus:border-neon-cyan"
            />
          </label>

          {mode === "register" && (
            <label className="flex flex-col gap-1.5">
              <span className="font-pixel text-[7px] uppercase text-muted-foreground">
                Discord (opcional)
              </span>
              <input
                type="text"
                value={discord}
                onChange={(e) => setDiscord(e.target.value)}
                placeholder="ex: seu_discord"
                maxLength={64}
                className="rounded-sm border border-muted bg-background px-3 py-2 font-pixel text-[8px] text-foreground outline-none focus:border-neon-purple"
              />
            </label>
          )}

          {error && (
            <div className="rounded-sm border border-neon-red/60 bg-neon-red/10 px-3 py-2 font-pixel text-[7px] leading-relaxed text-neon-red">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-1 rounded-sm border border-neon-magenta bg-neon-magenta/20 px-4 py-3 font-pixel text-[9px] uppercase text-neon-magenta shadow-neon-magenta hover:bg-neon-magenta/30 disabled:opacity-40"
          >
            {loading ? "Carregando..." : mode === "register" ? "Criar Conta e Entrar" : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}
