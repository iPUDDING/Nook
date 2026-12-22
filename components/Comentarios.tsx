"use client";

/**
 * Panel de comentarios (informe #44).
 *
 * Tres niveles en una sola lista, porque en la práctica así se leen: el hilo de
 * la página, el de un bloque (con el texto del bloque citado) y el de un
 * fragmento (con el texto seleccionado citado). Se puede responder, resolver y
 * borrar; los resueltos no desaparecen —quedan plegados— porque «ya está» también
 * es información.
 *
 * El autor es *Vos* (`AUTOR_LOCAL`): no hay miembros activos en el modelo y
 * firmar con otro nombre sería mentir.
 */

import { useMemo, useState } from "react";
import Icon from "./Icon";
import { useStore } from "@/lib/store";
import { AUTOR_LOCAL, personById } from "@/lib/seed";
import { htmlToText } from "@/lib/speech";
import { cx } from "@/lib/utils";
import type { Block, Comentario, Page } from "@/lib/types";

/** «hace 3 min», «ayer», «12 de nov»: la hora del comentario, en corto. */
function cuando(ms: number): string {
  const diff = Date.now() - ms;
  const min = Math.round(diff / 60000);
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const horas = Math.round(min / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.round(horas / 24);
  if (dias === 1) return "ayer";
  if (dias < 7) return `hace ${dias} días`;
  return new Date(ms).toLocaleDateString("es", { day: "numeric", month: "short" });
}

export default function Comentarios({ page }: { page: Page }) {
  const setUI = useStore((s) => s.setUI);
  const addComentario = useStore((s) => s.addComentario);
  const responderComentario = useStore((s) => s.responderComentario);
  const resolverComentario = useStore((s) => s.resolverComentario);
  const borrarComentario = useStore((s) => s.borrarComentario);
  const ancla = useStore((s) => s.comentarioAncla);

  const [nuevo, setNuevo] = useState("");
  const [respuestas, setRespuestas] = useState<Record<string, string>>({});
  const [verResueltos, setVerResueltos] = useState(false);
  const [soloEsteBloque, setSoloEsteBloque] = useState(false);

  const todos = page.comentarios ?? [];
  const abiertos = todos.filter((c) => !c.resuelto);
  const resueltos = todos.filter((c) => c.resuelto);
  const lista = useMemo(() => {
    const base = verResueltos ? resueltos : abiertos;
    const filtrada = soloEsteBloque && ancla?.blockId ? base.filter((c) => c.blockId === ancla.blockId) : base;
    // los últimos primero: un comentario viejo ya se leyó
    return [...filtrada].sort((a, b) => b.fecha - a.fecha);
  }, [abiertos, resueltos, verResueltos, soloEsteBloque, ancla?.blockId]);

  const bloque = (blockId?: string): Block | undefined =>
    blockId ? page.blocks.find((b) => b.id === blockId) : undefined;

  const enviar = () => {
    if (!nuevo.trim()) return;
    addComentario(page.id, nuevo, { blockId: ancla?.blockId, fragmento: ancla?.fragmento });
    setNuevo("");
  };

  const cerrar = () => setUI({ comentariosOpen: false, comentarioAncla: null });

  return (
    <>
      <div className="fixed inset-0 z-[80] bg-black/5" onClick={cerrar} />
      <aside
        data-comentarios
        role="complementary"
        aria-label="Comentarios"
        className="pop-in fixed right-0 top-0 z-[81] flex h-full w-[340px] max-w-[92vw] flex-col border-l border-line bg-surface shadow-menu"
      >
        {/* ------------------------------- cabecera ------------------------------ */}
        <header className="flex items-center gap-2 border-b border-line px-3 py-2">
          <Icon name="comment" size={14} className="text-fg-tenue" />
          <h2 className="text-[13.5px] font-medium text-fg">Comentarios</h2>
          <span data-comentarios-cuenta className="rounded-[3px] bg-fg/[0.06] px-1 text-[11.5px] tabular-nums text-fg-tenue">
            {abiertos.length}
          </span>
          <div className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              data-comentarios-resueltos
              aria-pressed={verResueltos}
              onClick={() => setVerResueltos((v) => !v)}
              className={cx(
                "rounded-[3px] px-1.5 py-[2px] text-[11.5px]",
                verResueltos ? "bg-accent/10 text-accent" : "text-fg-tenue hover:bg-surface-hover hover:text-fg/70",
              )}
            >
              Resueltos {resueltos.length}
            </button>
            <button
              type="button"
              aria-label="Cerrar comentarios"
              data-comentarios-cerrar
              onClick={cerrar}
              className="flex h-[22px] w-[22px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
            >
              <Icon name="x" size={13} />
            </button>
          </div>
        </header>

        {/* ------------------------------ formulario ---------------------------- */}
        <div className="border-b border-line px-3 py-2.5">
          {ancla?.blockId && (
            <div className="mb-2 flex items-start gap-1.5 rounded-[4px] border border-line bg-fg/[0.03] px-2 py-1.5">
              <Icon name="quote" size={11} className="mt-[3px] shrink-0 text-fg-tenue" />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[11.5px] leading-[1.4] text-fg-tenue">
                  {ancla.fragmento ||
                    htmlToText(bloque(ancla.blockId)?.html ?? "") ||
                    "Bloque sin texto"}
                </p>
              </div>
              <button
                type="button"
                data-comentarios-soltar
                aria-label="Comentar en la página en vez de en el bloque"
                onClick={() => setUI({ comentarioAncla: null })}
                className="shrink-0 text-[11px] text-fg-tenue hover:text-fg/70"
              >
                quitar
              </button>
            </div>
          )}
          <textarea
            data-comentarios-input
            rows={2}
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) enviar();
              if (e.key === "Escape") cerrar();
            }}
            placeholder={ancla?.blockId ? "Comentar este bloque…" : "Comentar la página…"}
            className="w-full resize-y rounded-[4px] border border-line bg-surface px-2 py-1.5 text-[13px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
          />
          <div className="mt-1.5 flex items-center gap-2">
            <button
              type="button"
              data-comentarios-enviar
              disabled={!nuevo.trim()}
              onClick={enviar}
              className="h-[26px] rounded-[4px] bg-accent px-2.5 text-[12.5px] font-medium text-white disabled:opacity-40"
            >
              Comentar
            </button>
            <span className="text-[11px] text-fg-tenue">⌘↵ envía</span>
          </div>
        </div>

        {/* -------------------------------- lista ------------------------------- */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {ancla?.blockId && abiertos.some((c) => c.blockId === ancla.blockId) && (
            <button
              type="button"
              data-comentarios-solo-bloque
              aria-pressed={soloEsteBloque}
              onClick={() => setSoloEsteBloque((v) => !v)}
              className={cx(
                "mb-2 rounded-[3px] px-1.5 py-[2px] text-[11.5px]",
                soloEsteBloque ? "bg-accent/10 text-accent" : "text-fg-tenue hover:bg-surface-hover hover:text-fg/70",
              )}
            >
              {soloEsteBloque ? "Ver todos" : "Ver sólo los de este bloque"}
            </button>
          )}

          {lista.length === 0 ? (
            <p data-comentarios-vacio className="py-8 text-center text-[12.5px] text-fg-tenue">
              {verResueltos ? "No hay comentarios resueltos." : "No hay comentarios todavía."}
            </p>
          ) : (
            <ul className="space-y-2.5">
              {lista.map((c) => (
                <Hilo
                  key={c.id}
                  comentario={c}
                  cita={c.fragmento || (c.blockId ? htmlToText(bloque(c.blockId)?.html ?? "") : "")}
                  respuesta={respuestas[c.id] ?? ""}
                  setRespuesta={(v) => setRespuestas((r) => ({ ...r, [c.id]: v }))}
                  onResponder={() => {
                    responderComentario(page.id, c.id, respuestas[c.id] ?? "");
                    setRespuestas((r) => ({ ...r, [c.id]: "" }));
                  }}
                  onResolver={() => resolverComentario(page.id, c.id)}
                  onBorrar={() => borrarComentario(page.id, c.id)}
                />
              ))}
            </ul>
          )}
        </div>

        <footer className="border-t border-line px-3 py-1.5 text-[11px] text-fg-tenue">
          Comentás como {personById(AUTOR_LOCAL)?.name ?? "Vos"} · todo queda en este equipo
        </footer>
      </aside>
    </>
  );
}

function Hilo({
  comentario,
  cita,
  respuesta,
  setRespuesta,
  onResponder,
  onResolver,
  onBorrar,
}: {
  comentario: Comentario;
  cita: string;
  respuesta: string;
  setRespuesta: (v: string) => void;
  onResponder: () => void;
  onResolver: () => void;
  onBorrar: () => void;
}) {
  const [respondiendo, setRespondiendo] = useState(false);
  const autor = personById(comentario.autorId);

  return (
    <li
      data-comentario={comentario.id}
      data-comentario-resuelto={comentario.resuelto ? "" : undefined}
      className={cx(
        "group/cmt rounded-[5px] border border-line px-2.5 py-2",
        comentario.resuelto && "bg-fg/[0.02] opacity-70",
      )}
    >
      {cita && (
        <p data-comentario-cita className="mb-1.5 border-l-2 border-line pl-1.5 text-[11.5px] leading-[1.4] text-fg-tenue">
          {cita.length > 120 ? `${cita.slice(0, 119)}…` : cita}
        </p>
      )}
      <div className="flex items-center gap-1.5">
        <span
          className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[9px] font-semibold text-white"
          style={{ background: autor ? `var(--pill-${autor.color}, #787774)` : "#787774" }}
        >
          {autor?.initials ?? "YO"}
        </span>
        <span className="text-[12.5px] font-medium text-fg/80">{autor?.name ?? "Vos"}</span>
        <span className="text-[11px] text-fg-tenue">{cuando(comentario.fecha)}</span>
        <div className="ml-auto flex items-center gap-0.5 opacity-0 transition-opacity group-hover/cmt:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            data-comentario-resolver={comentario.id}
            aria-label={comentario.resuelto ? "Reabrir" : "Marcar como resuelto"}
            title={comentario.resuelto ? "Reabrir" : "Marcar como resuelto"}
            onClick={onResolver}
            className="flex h-[20px] w-[20px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-[#448361]"
          >
            <Icon name="check" size={12} />
          </button>
          <button
            type="button"
            data-comentario-borrar={comentario.id}
            aria-label="Borrar comentario"
            title="Borrar comentario"
            onClick={onBorrar}
            className="flex h-[20px] w-[20px] items-center justify-center rounded-[3px] text-fg-tenue hover:bg-surface-hover hover:text-[#eb5757]"
          >
            <Icon name="trash" size={12} />
          </button>
        </div>
      </div>
      <p className="mt-1 whitespace-pre-wrap text-[13px] leading-[1.5] text-fg/85">{comentario.texto}</p>

      {comentario.respuestas.length > 0 && (
        <ul data-comentario-respuestas className="mt-2 space-y-1.5 border-l border-line pl-2">
          {comentario.respuestas.map((r) => {
            const a = personById(r.autorId);
            return (
              <li key={r.id}>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-medium text-fg/75">{a?.name ?? "Vos"}</span>
                  <span className="text-[11px] text-fg-tenue">{cuando(r.fecha)}</span>
                </div>
                <p className="whitespace-pre-wrap text-[12.5px] leading-[1.45] text-fg/70">{r.texto}</p>
              </li>
            );
          })}
        </ul>
      )}

      {respondiendo ? (
        <div className="mt-2">
          <input
            data-comentario-respuesta-input={comentario.id}
            autoFocus
            value={respuesta}
            onChange={(e) => setRespuesta(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                onResponder();
                setRespondiendo(false);
              }
              if (e.key === "Escape") setRespondiendo(false);
            }}
            placeholder="Responder…"
            className="w-full rounded-[4px] border border-line bg-surface px-2 py-1 text-[12.5px] text-fg outline-none placeholder:text-fg-tenue focus:border-accent/60"
          />
        </div>
      ) : (
        !comentario.resuelto && (
          <button
            type="button"
            data-comentario-responder={comentario.id}
            onClick={() => setRespondiendo(true)}
            className="mt-1.5 text-[11.5px] text-fg-tenue hover:text-fg/70"
          >
            Responder
          </button>
        )
      )}
    </li>
  );
}
