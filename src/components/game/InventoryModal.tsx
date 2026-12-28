import { useState } from "react";
import type { TrackId } from "@/lib/chiptune";
import {
  ALL_BLOCK_SPECS,
  TRACKS,
  VARIANTS,
  blockKey,
  blockTag,
  getBlockCount,
  type BlockInventory,
  type Variant,
} from "./tracks";
import {
  BLOCK_DETAIL_DESC,
  CONSUMABLE_DEFS,
  MAX_CONSUMABLES,
  RELIC_DEFS,
  getConsumable,
  getRelic,
  recycleValue,
  totalConsumables,
  type ConsumableId,
  type ConsumableInventory,
  type RelicId,
} from "./dungeon/items";

type Props = {
  consumables: ConsumableInventory;
  relics: Partial<Record<RelicId, number>>;
  blocks: BlockInventory;
  quickSlots: [ConsumableId | null, ConsumableId | null];
  coins: number;
  infiniteCoins?: boolean;
  infiniteBlocks?: boolean;
  onUseConsumable: (id: ConsumableId) => void;
  onAssignQuickSlot: (slotIndex: 0 | 1, id: ConsumableId | null) => void;
  onRecycleBlock: (track: TrackId, variant: Variant, rare: boolean) => void;
  onOpenMix: () => void;
  onClose: () => void;
};

type SelectedItem =
  | { kind: "consumable"; id: ConsumableId }
  | { kind: "relic"; id: RelicId }
  | { kind: "block"; track: TrackId; variant: Variant; rare: boolean };

export function InventoryModal({
  consumables,
  relics,
  blocks,
  quickSlots,
  coins,
  infiniteCoins = false,
  infiniteBlocks = false,
  onUseConsumable,
  onAssignQuickSlot,
  onRecycleBlock,
  onOpenMix,
  onClose,
}: Props) {
  const [tab, setTab] = useState<"consumables" | "relics" | "blocks">("consumables");
  const [msg, setMsg] = useState<string | null>(null);
  const [selected, setSelected] = useState<SelectedItem | null>(null);
  const [shortcutPickerFor, setShortcutPickerFor] = useState<ConsumableId | null>(null);

  const ownedConsumables = CONSUMABLE_DEFS.filter((c) => (consumables[c.id] ?? 0) > 0);
  const totalCons = totalConsumables(consumables);
  const ownedRelics = RELIC_DEFS.filter((r) => (relics[r.id] ?? 0) > 0);
  const ownedBlocks = TRACKS.flatMap((t) =>
    ALL_BLOCK_SPECS.map(({ variant, rare }) => ({
      track: t,
      variant,
      rare,
      count: getBlockCount(blocks, t.id, variant, rare),
    })),
  ).filter((b) => b.count > 0);

  return (
    <div className="safe-mobile-shell absolute inset-0 z-40 flex items-center justify-center bg-background/95 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-md flex-col gap-3 overflow-hidden rounded-lg border border-neon-yellow/60 bg-panel p-4">
        <div className="flex shrink-0 items-center justify-between gap-2">
          <div>
            <h2 className="font-pixel text-xs uppercase text-neon-yellow drop-shadow-[0_0_10px_rgba(255,226,61,0.6)]">
              Inventário
            </h2>
            <p className="mt-1 font-pixel text-[7px] text-neon-yellow">
              ♪ {infiniteCoins ? "∞" : coins}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMix}
              className="rounded-sm border border-neon-magenta px-2.5 py-1.5 font-pixel text-[7px] uppercase text-neon-magenta"
            >
              Ir pro MIX
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-sm border border-neon-cyan px-3 py-1.5 font-pixel text-[8px] uppercase text-neon-cyan"
            >
              Fechar
            </button>
          </div>
        </div>

        <div className="grid shrink-0 grid-cols-3 gap-1.5">
          {(
            [
              {
                id: "consumables",
                label: `Itens (${totalCons}${totalCons <= MAX_CONSUMABLES ? `/${MAX_CONSUMABLES}` : ""})`,
              },
              { id: "relics", label: `Relíquias (${ownedRelics.length})` },
              { id: "blocks", label: "Blocos" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setMsg(null);
              }}
              className={`rounded-sm border px-2 py-2 font-pixel text-[6px] uppercase sm:text-[7px] ${
                tab === t.id
                  ? "border-neon-yellow bg-neon-yellow/15 text-neon-yellow"
                  : "border-muted text-muted-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {msg && <p className="shrink-0 font-pixel text-[7px] text-neon-cyan">{msg}</p>}

        <p className="shrink-0 font-pixel text-[6px] text-muted-foreground">
          Toque em qualquer item ou bloco para ver detalhes e ações.
        </p>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === "consumables" &&
            (ownedConsumables.length === 0 ? (
              <p className="py-6 text-center font-pixel text-[7px] leading-relaxed text-muted-foreground">
                Nenhum consumível na mochila. Compre itens ativos nas Lojas ($)!
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {ownedConsumables.map((def) => {
                  const count = consumables[def.id] ?? 0;
                  const slotTag =
                    quickSlots[0] === def.id
                      ? "AT1"
                      : quickSlots[1] === def.id
                        ? "AT2"
                        : null;
                  return (
                    <button
                      key={def.id}
                      type="button"
                      onClick={() => setSelected({ kind: "consumable", id: def.id })}
                      className="flex w-full items-center justify-between gap-2 rounded-md border bg-background/70 p-2.5 text-left transition-colors hover:bg-background"
                      style={{ borderColor: `${def.color}66` }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-pixel text-[8px]" style={{ color: def.color }}>
                          <span>{def.icon}</span>
                          <span className="truncate">{def.name}</span>
                          <span className="text-neon-yellow">x{count}</span>
                          {slotTag && (
                            <span className="rounded-xs border border-neon-cyan/60 px-1 py-0.5 text-[5px] text-neon-cyan">
                              {slotTag}
                            </span>
                          )}
                        </div>
                        <div className="mt-1 truncate font-pixel text-[6px] text-muted-foreground">
                          {def.desc}
                        </div>
                      </div>
                      <span className="shrink-0 font-pixel text-[7px] text-muted-foreground">›</span>
                    </button>
                  );
                })}
              </div>
            ))}

          {tab === "relics" &&
            (ownedRelics.length === 0 ? (
              <p className="py-6 text-center font-pixel text-[7px] leading-relaxed text-muted-foreground">
                Nenhuma relíquia passiva ainda. Encontre passivos permanentes nas Lojas ($)!
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {ownedRelics.map((r) => {
                  const count = relics[r.id] ?? 0;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelected({ kind: "relic", id: r.id })}
                      className="flex w-full items-center justify-between gap-2 rounded-md border bg-background/70 p-2.5 text-left transition-colors hover:bg-background"
                      style={{ borderColor: `${r.color}66` }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 font-pixel text-[8px]" style={{ color: r.color }}>
                          <span>
                            {r.icon} {r.name}
                          </span>
                          {count > 1 && <span className="text-neon-yellow">x{count}</span>}
                        </div>
                        <p className="mt-1 truncate font-pixel text-[6px] text-muted-foreground">
                          {r.desc}
                        </p>
                      </div>
                      <span className="shrink-0 font-pixel text-[7px] text-muted-foreground">›</span>
                    </button>
                  );
                })}
              </div>
            ))}

          {tab === "blocks" &&
            (ownedBlocks.length === 0 ? (
              <p className="py-6 text-center font-pixel text-[7px] leading-relaxed text-muted-foreground">
                {infiniteBlocks
                  ? "CM1 ativo: todos os 24 blocos estão infinitos no Channel Rack (MIX)."
                  : "Nenhum bloco reserva na mochila."}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {ownedBlocks.map(({ track, variant, rare, count }) => {
                  const tag = blockTag(variant, rare);
                  return (
                    <button
                      key={`${track.id}-${variant}-${rare ? 1 : 0}`}
                      type="button"
                      onClick={() =>
                        setSelected({ kind: "block", track: track.id, variant, rare })
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-md border bg-background/70 p-2 text-left transition-colors hover:bg-background"
                      style={{ borderColor: rare ? "#ffffff66" : `${track.color}55` }}
                    >
                      <div className="min-w-0">
                        <div className="font-pixel text-[8px]" style={{ color: track.color }}>
                          {track.short} {tag}{" "}
                          <span className="text-neon-yellow">x{count}</span>
                        </div>
                        <div className="mt-0.5 truncate font-pixel text-[6px] text-muted-foreground">
                          {VARIANTS[track.id][variant]}
                        </div>
                      </div>
                      <span className="shrink-0 font-pixel text-[7px] text-muted-foreground">›</span>
                    </button>
                  );
                })}
              </div>
            ))}
        </div>
      </div>

      {/* Modal de Detalhes do Item / Reliquia / Bloco */}
      {selected && (
        <DetailModal
          selected={selected}
          consumables={consumables}
          relics={relics}
          blocks={blocks}
          quickSlots={quickSlots}
          onUseConsumable={(id) => {
            onUseConsumable(id);
            const left = (consumables[id] ?? 0) - 1;
            setMsg(`Usado: ${getConsumable(id).name}`);
            if (left <= 0) setSelected(null);
          }}
          onOpenShortcutPicker={(id) => setShortcutPickerFor(id)}
          onEquipBlock={() => {
            setSelected(null);
            onOpenMix();
          }}
          onRecycleBlock={(tr, v, r) => {
            onRecycleBlock(tr, v, r);
            const left = getBlockCount(blocks, tr, v, r) - 1;
            setMsg(`Reciclado ${tr.toUpperCase()} ${blockTag(v, r)} (+${recycleValue(v, r)} ♪)`);
            if (left <= 0) setSelected(null);
          }}
          onClose={() => setSelected(null)}
        />
      )}

      {/* Sub-modal para escolher Atalho 1 ou Atalho 2 */}
      {shortcutPickerFor && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/90 p-4 backdrop-blur-sm">
          <div className="flex w-full max-w-xs flex-col gap-3 rounded-lg border border-neon-cyan/70 bg-panel p-4">
            <h3 className="font-pixel text-[9px] uppercase text-neon-cyan">
              Escolher Atalho
            </h3>
            <p className="font-pixel text-[6px] leading-relaxed text-muted-foreground">
              Atribuir{" "}
              <span className="text-neon-yellow">{getConsumable(shortcutPickerFor).name}</span> a
              qual slot ao redor do joystick de ataque?
            </p>
            {([0, 1] as const).map((slotIdx) => {
              const cur = quickSlots[slotIdx];
              const curDef = cur ? getConsumable(cur) : null;
              return (
                <button
                  key={slotIdx}
                  type="button"
                  onClick={() => {
                    onAssignQuickSlot(slotIdx, shortcutPickerFor);
                    setMsg(
                      `${getConsumable(shortcutPickerFor).name} definido no Atalho ${slotIdx + 1}!`,
                    );
                    setShortcutPickerFor(null);
                  }}
                  className="flex items-center justify-between rounded-md border border-neon-cyan/50 bg-background/80 p-3 text-left font-pixel text-[8px] uppercase text-neon-cyan hover:bg-neon-cyan/15"
                >
                  <span>Atalho {slotIdx + 1}</span>
                  <span className="text-[6px] text-muted-foreground">
                    {curDef ? `Atual: ${curDef.icon} ${curDef.name}` : "Vazio"}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShortcutPickerFor(null)}
              className="rounded-sm border border-muted px-3 py-2 font-pixel text-[7px] uppercase text-muted-foreground"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailModal({
  selected,
  consumables,
  relics,
  blocks,
  quickSlots,
  onUseConsumable,
  onOpenShortcutPicker,
  onEquipBlock,
  onRecycleBlock,
  onClose,
}: {
  selected: SelectedItem;
  consumables: ConsumableInventory;
  relics: Partial<Record<RelicId, number>>;
  blocks: BlockInventory;
  quickSlots: [ConsumableId | null, ConsumableId | null];
  onUseConsumable: (id: ConsumableId) => void;
  onOpenShortcutPicker: (id: ConsumableId) => void;
  onEquipBlock: () => void;
  onRecycleBlock: (track: TrackId, variant: Variant, rare: boolean) => void;
  onClose: () => void;
}) {
  if (selected.kind === "consumable") {
    const def = getConsumable(selected.id);
    const count = consumables[selected.id] ?? 0;
    const assignedSlot =
      quickSlots[0] === selected.id ? "Atalho 1" : quickSlots[1] === selected.id ? "Atalho 2" : "Nenhum";
    return (
      <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-xs">
        <div
          className="flex w-full max-w-xs flex-col gap-3 rounded-lg border bg-panel p-4"
          style={{ borderColor: def.color }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel text-[10px]" style={{ color: def.color }}>
              {def.icon} {def.name}
            </span>
            <span className="font-pixel text-[8px] text-neon-yellow">x{count}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 font-pixel text-[6px] uppercase">
            <span className="rounded-xs border border-muted px-1.5 py-0.5 text-muted-foreground">
              Consumível
            </span>
            <span className="rounded-xs border border-neon-cyan/50 px-1.5 py-0.5 text-neon-cyan">
              Atalho: {assignedSlot}
            </span>
          </div>
          <p className="font-pixel text-[7px] leading-relaxed text-foreground/90">{def.desc}</p>
          <div className="mt-1 flex flex-col gap-2">
            <button
              type="button"
              disabled={count <= 0}
              onClick={() => onUseConsumable(selected.id)}
              className="rounded-sm border px-3 py-2 font-pixel text-[8px] uppercase disabled:opacity-40"
              style={{ borderColor: def.color, color: def.color }}
            >
              Consumir / Usar
            </button>
            <button
              type="button"
              onClick={() => onOpenShortcutPicker(selected.id)}
              className="rounded-sm border border-neon-cyan bg-neon-cyan/10 px-3 py-2 font-pixel text-[8px] uppercase text-neon-cyan"
            >
              Add no Atalho (1 / 2)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-sm border border-muted px-3 py-1.5 font-pixel text-[7px] uppercase text-muted-foreground"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (selected.kind === "relic") {
    const def = getRelic(selected.id);
    const count = relics[selected.id] ?? 0;
    return (
      <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-xs">
        <div
          className="flex w-full max-w-xs flex-col gap-3 rounded-lg border bg-panel p-4"
          style={{ borderColor: def.color }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-pixel text-[10px]" style={{ color: def.color }}>
              {def.icon} {def.name}
            </span>
            <span className="font-pixel text-[8px] text-neon-yellow">x{count}</span>
          </div>
          <div className="flex flex-wrap gap-1.5 font-pixel text-[6px] uppercase">
            <span className="rounded-xs border border-muted px-1.5 py-0.5 text-muted-foreground">
              Relíquia Passiva
            </span>
            <span className="rounded-xs border border-[#3dff9e]/60 px-1.5 py-0.5 text-[#3dff9e]">
              Ativo Permanentemente
            </span>
          </div>
          <p className="font-pixel text-[7px] leading-relaxed text-foreground/90">{def.desc}</p>
          <button
            type="button"
            onClick={onClose}
            className="mt-1 rounded-sm border border-neon-cyan px-3 py-2 font-pixel text-[8px] uppercase text-neon-cyan"
          >
            Fechar
          </button>
        </div>
      </div>
    );
  }

  const tr = TRACKS.find((t) => t.id === selected.track)!;
  const k = blockKey(selected.track, selected.variant, selected.rare);
  const detail = BLOCK_DETAIL_DESC[k];
  const count = getBlockCount(blocks, selected.track, selected.variant, selected.rare);
  const val = recycleValue(selected.variant, selected.rare);
  const tag = blockTag(selected.variant, selected.rare);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/85 p-4 backdrop-blur-xs">
      <div
        className="flex w-full max-w-xs flex-col gap-3 rounded-lg border bg-panel p-4"
        style={{ borderColor: selected.rare ? "#ffffff" : tr.color }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-pixel text-[9px]" style={{ color: tr.color }}>
            {detail?.title ?? `${tr.short} ${tag}`}
          </span>
          <span className="font-pixel text-[8px] text-neon-yellow">x{count}</span>
        </div>
        <div className="flex flex-wrap gap-1.5 font-pixel text-[6px] uppercase">
          {(detail?.traits ?? [`Trilha: ${tr.short}`, `Versão: ${tag}`]).map((trait) => (
            <span
              key={trait}
              className="rounded-xs border border-muted px-1.5 py-0.5 text-muted-foreground"
            >
              {trait}
            </span>
          ))}
        </div>
        <p className="font-pixel text-[7px] leading-relaxed text-foreground/90">
          {detail?.effect ?? VARIANTS[selected.track][selected.variant]}
        </p>
        <div className="mt-1 flex flex-col gap-2">
          <button
            type="button"
            onClick={onEquipBlock}
            className="rounded-sm border border-neon-magenta bg-neon-magenta/10 px-3 py-2 font-pixel text-[8px] uppercase text-neon-magenta"
          >
            Equipar no MIX
          </button>
          <button
            type="button"
            disabled={count <= 0}
            onClick={() => onRecycleBlock(selected.track, selected.variant, selected.rare)}
            className="rounded-sm border border-neon-yellow/80 px-3 py-2 font-pixel text-[8px] uppercase text-neon-yellow disabled:opacity-40"
          >
            Reciclar (+{val} ♪)
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm border border-muted px-3 py-1.5 font-pixel text-[7px] uppercase text-muted-foreground"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
