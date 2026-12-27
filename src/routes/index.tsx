import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { NeonDungeon } from "@/components/game/NeonDungeon";
import { AuthScreen } from "@/components/portal/AuthScreen";
import { PortalHub } from "@/components/portal/PortalHub";
import { fetchMe, submitRun, type PlayerProfile, type RunSubmission } from "@/lib/api";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Neon Dungeon — Roguelike Rítmico Pixel Art" },
      {
        name: "description",
        content:
          "Masmorra cyberpunk 8-bit: crie sua conta, suba nos rankings e domine o sequenciador de 16 passos.",
      },
      { property: "og:title", content: "Neon Dungeon — Roguelike Rítmico Pixel Art" },
      {
        property: "og:description",
        content:
          "Roguelike rítmico pixel art com rankings globais, comunidade e sequenciador chiptune.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [checking, setChecking] = useState(true);
  const [user, setUser] = useState<PlayerProfile | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    fetchMe()
      .then((u) => setUser(u))
      .finally(() => setChecking(false));
  }, []);

  const handleRunFinish = (run: RunSubmission) => {
    void submitRun(run)
      .then((res) => {
        if (res.user) setUser(res.user);
      })
      .catch(() => {
        /* ignore offline/transient errors */
      });
  };

  if (checking) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-background p-4">
        <span className="font-pixel text-[10px] uppercase text-neon-cyan">
          Carregando Neon Dungeon...
        </span>
      </main>
    );
  }

  if (!user) {
    return <AuthScreen onAuthed={(u) => setUser(u)} />;
  }

  if (!playing) {
    return (
      <PortalHub
        user={user}
        onUserChange={(u) => {
          setUser(u);
          if (!u) setPlaying(false);
        }}
        onPlay={() => setPlaying(true)}
      />
    );
  }

  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-background p-2 sm:gap-6 sm:p-6">
      <NeonDungeon onRunFinish={handleRunFinish} onExitToHub={() => setPlaying(false)} />
    </main>
  );
}
