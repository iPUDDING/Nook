"use client";

/**
 * Verificación de la página: el tilde azul de la wiki (informe #39).
 *
 * Cómo funciona
 * -------------
 * Una página se puede dar por buena: queda con **quién** la verificó, **cuándo** y,
 * si se elige, **hasta cuándo** vale. Pasada esa fecha la página no se rompe ni se
 * desverifica sola —la marca es un hecho, no un permiso—: se muestra en ámbar con
 * el aviso de que conviene revisarla. Sin servidor y sin usuarios reales, una
 * caducidad que borrara la marca sola obligaría a un proceso en segundo plano que
 * esta app no tiene.
 *
 * El estado vive en la página (`Page.verificado`), así que viaja en el respaldo,
 * aparece también en el árbol y no depende de ninguna base de datos.
 */

import { useState } from "react";
import Icon from "./Icon";
import { MenuItem, MenuSeparator, Popover } from "./ui";
import { useStore } from "@/lib/store";
import { PEOPLE, personById } from "@/lib/seed";
import { fechaCorta } from "@/lib/props";
import { cx, visibleBlocks } from "@/lib/utils";
import type { Page } from "@/lib/types";

/** Días que se ofrecen para el vencimiento. `null` = no caduca. */
const VALIDEZ: { dias: number | null; label: string }[] = [
  { dias: null, label: "Sin vencimiento" },
  { dias: 30, label: "Vence en 30 días" },
  { dias: 90, label: "Vence en 90 días" },
  { dias: 365, label: "Vence en un año" },
];

/** `true` si la verificación ya venció (comparación de fechas ISO como texto). */
export const vencidaDe = (page: Page): boolean => {
  const vence = page.verificado?.vence;
  return !!vence && vence < fechaCorta(Date.now());
};

export default function VerificacionPagina({ page }: { page: Page }) {
  const verificarPagina = useStore((s) => s.verificarPagina);
  const [open, setOpen] = useState(false);
  const [dias, setDias] = useState<number | null>(90);

  const ver = page.verificado;
  const persona = ver ? personById(ver.personaId) : undefined;
  const vencida = vencidaDe(page);

  /**
   * Un chip informativo cuando está verificada; sin verificar no se dibuja nada
   * (una página nueva no tiene por qué pedir permiso para leerse).
   */
  if (!ver) {
    return (
      <div className="mb-1 mt-1">
        <button
          type="button"
          data-verificar-pagina={page.id}
          onClick={() => setOpen(true)}
          className="flex items-center gap-1 rounded-[4px] px-1 py-0.5 text-[12px] text-fg-tenue transition-colors hover:bg-surface-hover hover:text-fg-tenue"
          title="Marcar esta página como verificada"
        >
          <Icon name="check" size={11} />
          Verificar página
        </button>
        <Popover open={open} onClose={() => setOpen(false)} width={250}>
          <MenuDeVerificacion
            dias={dias}
            setDias={setDias}
            onElegir={(personaId) => {
              verificarPagina(page.id, personaId, dias);
              setOpen(false);
            }}
          />
        </Popover>
      </div>
    );
  }

  return (
    <div className="mb-1 mt-1 flex flex-wrap items-center gap-1.5">
      <div className="relative">
        <button
          type="button"
          data-verificacion-pagina={page.id}
          data-vencida={vencida ? "" : undefined}
          onClick={() => setOpen(true)}
          title={
            `${persona?.name ?? "Alguien"} verificó esta página el ${ver.fecha}` +
            (ver.vence ? ` · vence el ${ver.vence}` : " · sin vencimiento")
          }
          className={cx(
            "flex max-w-full items-center gap-1.5 rounded-[4px] border px-1.5 py-[2px] text-[12px]",
            vencida
              ? "border-[#e0a23a]/50 bg-[#fbf3db]/60 text-[#8a6116] dark:bg-[#4a3f1f]/50 dark:text-[#e3c07b]"
              : "border-[#2383e2]/35 bg-[#2383e2]/[0.08] text-[#1f6dbf] dark:text-[#8ab9ec]",
          )}
        >
          <Icon name={vencida ? "alert" : "check"} size={11} strokeWidth={2.5} className="shrink-0" />
          <span className="truncate">
            {vencida ? `Verificación vencida el ${ver.vence}` : `Verificado por ${persona?.name ?? "alguien"}`}
          </span>
          {!vencida && ver.vence && (
            <span data-verificacion-vence className="shrink-0 opacity-70">
              · vence el {ver.vence}
            </span>
          )}
        </button>
        <Popover open={open} onClose={() => setOpen(false)} width={250}>
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
            Verificada por {persona?.name ?? "alguien"} el {ver.fecha}
          </div>
          <MenuDeVerificacion
            dias={dias}
            setDias={setDias}
            onElegir={(personaId) => {
              verificarPagina(page.id, personaId, dias);
              setOpen(false);
            }}
          />
          <MenuSeparator />
          <MenuItem
            data-verificacion-quitar
            icon={<Icon name="x" size={13} />}
            onClick={() => {
              verificarPagina(page.id, null);
              setOpen(false);
            }}
          >
            Quitar la verificación
          </MenuItem>
        </Popover>
      </div>
      {vencida && (
        <span data-verificacion-aviso className="text-[12px] text-fg-tenue">
          {visibleBlocks(page.blocks).length} bloques para revisar
        </span>
      )}
    </div>
  );
}

/** Lista de responsables + cuánto vale la verificación. */
function MenuDeVerificacion({
  dias,
  setDias,
  onElegir,
}: {
  dias: number | null;
  setDias: (d: number | null) => void;
  onElegir: (personaId: string) => void;
}) {
  return (
    <>
      <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Quién la verifica</div>
      {PEOPLE.map((p) => (
        <MenuItem key={p.id} data-verificar-persona={p.id} onClick={() => onElegir(p.id)}>
          {p.name}
        </MenuItem>
      ))}
      <MenuSeparator />
      <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">Cuánto vale</div>
      {VALIDEZ.map((v) => (
        <MenuItem key={String(v.dias)} data-validez={String(v.dias)} onClick={() => setDias(v.dias)}>
          {v.label}
          {dias === v.dias && <Icon name="check" size={13} className="ml-auto text-fg-tenue" />}
        </MenuItem>
      ))}
    </>
  );
}
