"use client";

import { useState } from "react";
import Icon from "./Icon";
import PageIcon from "./PageIcon";
import { Avatar, MenuItem, MenuSeparator, Popover } from "./ui";
import { useStore } from "@/lib/store";
import { inferTitle, markdownToBlocks, pageToHtml, resolverSincronizados } from "@/lib/markdown";
import { htmlABloques } from "@/lib/importar";
import {
  MEMBER_ROLE_LABEL,
  MEMBER_ROLES,
  NIVELES_ACCESO,
  NIVEL_ACCESO_LABEL,
  type MemberRole,
  type NivelAcceso,
} from "@/lib/types";
import { AUDITORIA_LABEL } from "@/lib/types";
import { motivoSinPermiso, puedeAdministrar } from "@/lib/permisos";
import { LIMITES_DEL_ALCANCE, LIMITES_TOTAL } from "@/lib/alcance";
import { copiarTexto, cx, downloadFile, enlaceDePagina, relativeTime, safeFileName, uid } from "@/lib/utils";

export function Shell({
  title,
  subtitle,
  onClose,
  children,
  width = 520,
  ...rest
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
  /** atributos `data-*` que necesita la pantalla que envuelve (pruebas) */
  [data: `data-${string}`]: string | number | boolean | undefined;
}) {
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal
      aria-label={title}
      {...rest}
    >
      <div className="absolute inset-0 bg-black/30 fade-in" onClick={onClose} />
      <div
        className="pop-in relative flex max-h-[85vh] w-full flex-col overflow-hidden rounded-[10px] border border-line bg-surface-pop shadow-menu"
        style={{ maxWidth: width }}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-4">
          <div>
            <h2 className="text-[17px] font-semibold text-fg">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-fg-tenue">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Cerrar">
            <Icon name="x" size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-5 pt-3">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------- Compartir -------------------------------- */

/**
 * Miembros del workspace y compartir la página.
 *
 * **No hay límite de miembros**: la lista es abierta y se guarda en el estado
 * persistido. El propietario no se puede quitar (quedaría un workspace sin
 * dueño); el resto se puede invitar, cambiar de rol o sacar en cualquier momento.
 */
export function ShareModal() {
  const open = useStore((s) => s.shareOpen);
  const setUI = useStore((s) => s.setUI);
  const page = useStore((s) => s.pages[s.selectedId]);
  const members = useStore((s) => s.members);
  const inviteMember = useStore((s) => s.inviteMember);
  const setMemberRole = useStore((s) => s.setMemberRole);
  const removeMember = useStore((s) => s.removeMember);
  const teams = useStore((s) => s.teams);
  const yoId = useStore((s) => s.yoId);
  const setAccesoPagina = useStore((s) => s.setAccesoPagina);
  const setPageTeam = useStore((s) => s.setPageTeam);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("editor");
  const [roleOpen, setRoleOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [whoOpen, setWhoOpen] = useState<string | null>(null);
  const [publicado, setPublicado] = useState(false);

  if (!open || !page) return null;

  const invite = () => {
    if (!email.trim()) return;
    const res = inviteMember({ email, role });
    if (!res.ok) {
      setError(res.error ?? "No se pudo invitar.");
      return;
    }
    setError(null);
    setEmail("");
  };

  const copyLink = async () => {
    const copiado = await copiarTexto(enlaceDePagina(page.id));
    setCopied(copiado);
    if (copiado) setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Shell
      title="Compartir"
      subtitle={page.title || "Sin título"}
      onClose={() => setUI({ shareOpen: false })}
      width={580}
    >
      {/* ------------------------------ invitar ------------------------------ */}
      <div className="flex items-start gap-2">
        <input
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              invite();
            }
          }}
          placeholder="Invitá por correo…"
          aria-label="Correo del nuevo miembro"
          className="h-[36px] flex-1 rounded-[4px] border border-line bg-surface px-2.5 text-[14px] outline-none placeholder:text-fg-tenue focus:border-accent/60"
        />
        <div className="relative">
          <button
            type="button"
            onClick={() => setRoleOpen((v) => !v)}
            className="flex h-[36px] items-center gap-1 rounded-[4px] border border-line px-2.5 text-[13px] text-fg/75 hover:bg-surface-hover"
          >
            {MEMBER_ROLE_LABEL[role]}
            <Icon name="chevron-down" size={12} />
          </button>
          <Popover open={roleOpen} onClose={() => setRoleOpen(false)} align="end" width={200}>
            {MEMBER_ROLES.filter((r) => r !== "owner").map((r) => (
              <MenuItem
                key={r}
                active={r === role}
                onClick={() => {
                  setRole(r);
                  setRoleOpen(false);
                }}
              >
                {MEMBER_ROLE_LABEL[r]}
              </MenuItem>
            ))}
          </Popover>
        </div>
        <button
          type="button"
          data-invitar
          onClick={invite}
          disabled={!puedeAdministrar(members, yoId)}
          title={puedeAdministrar(members, yoId) ? "Invitar" : motivoSinPermiso(members, yoId)}
          className="h-[36px] rounded-[4px] bg-accent px-3 text-[13px] font-medium text-white hover:opacity-90 disabled:opacity-40"
        >
          Invitar
        </button>
      </div>
      {error && <div className="mt-1.5 text-[12px] text-[#eb5757]">{error}</div>}
      {!puedeAdministrar(members, yoId) && (
        <div data-sin-admin className="mt-1.5 text-[12px] text-fg-tenue">
          {motivoSinPermiso(members, yoId)}
        </div>
      )}

      {/* ---------------------------- con acceso ---------------------------- */}
      <div className="mb-4 mt-4 space-y-0.5">
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
            Con acceso
          </span>
          <span className="text-[11px] text-fg-tenue">
            {members.length} {members.length === 1 ? "miembro" : "miembros"} · sin límite
          </span>
        </div>

        <div className="max-h-[260px] overflow-y-auto pr-1">
          {members.map((m) => (
            <div key={m.id} className="group flex items-center gap-2 rounded-[4px] py-1 hover:bg-surface-hover/60">
              <Avatar person={m} size={24} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] text-fg/90">
                  {m.name}
                  {m.pending && <span className="ml-1.5 text-[11px] text-fg-tenue">invitado</span>}
                </span>
                <span className="block truncate text-[11.5px] text-fg-tenue">{m.email}</span>
              </span>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setWhoOpen((v) => (v === m.id ? null : m.id))}
                  className="flex items-center gap-1 rounded-[4px] px-1.5 py-0.5 text-[12.5px] text-fg-tenue hover:bg-surface-hover hover:text-fg/80"
                >
                  {MEMBER_ROLE_LABEL[m.role]}
                  {m.role !== "owner" && <Icon name="chevron-down" size={11} />}
                </button>
                {m.role !== "owner" && (
                  <Popover open={whoOpen === m.id} onClose={() => setWhoOpen(null)} align="end" width={190}>
                    {MEMBER_ROLES.filter((r) => r !== "owner").map((r) => (
                      <MenuItem
                        key={r}
                        active={r === m.role}
                        onClick={() => {
                          setMemberRole(m.id, r);
                          setWhoOpen(null);
                        }}
                      >
                        {MEMBER_ROLE_LABEL[r]}
                      </MenuItem>
                    ))}
                    <MenuSeparator />
                    <MenuItem
                      onClick={() => {
                        removeMember(m.id);
                        setWhoOpen(null);
                      }}
                    >
                      Quitar del workspace
                    </MenuItem>
                  </Popover>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ------------------------ acceso de la página (#47) ------------------ */}
      {(() => {
        /**
         * Acceso por página: nivel y a quiénes. Sin servidor no hay cuentas, así
         * que esto se aplica **contra el miembro activo** («Quién sos»), que es lo
         * que permite mirar el workspace como lo vería otra persona. Se dice en la
         * interfaz: el respaldo y el `localStorage` están en el equipo de cada uno.
         */
        const equipo = teams.find((t) => t.id === page.teamId);
        const nivel = page.acceso?.nivel ?? equipo?.acceso ?? "total";
        const conAcceso = page.acceso?.miembros?.length ? page.acceso.miembros : (equipo?.members ?? []);
        const cambiarNivel = (n: NivelAcceso) => setAccesoPagina(page.id, { nivel: n, miembros: conAcceso });
        const alternarMiembro = (id: string) => {
          const siguiente = conAcceso.includes(id) ? conAcceso.filter((x) => x !== id) : [...conAcceso, id];
          setAccesoPagina(page.id, { nivel, miembros: siguiente });
        };
        return (
          <div data-acceso-pagina className="mt-4 rounded-[6px] border border-line p-3">
            <div className="mb-2 flex items-baseline justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">
                Acceso a esta página
              </span>
              <span className="text-[11px] text-fg-tenue">
                {equipo ? `Hereda de «${equipo.name}»` : "Privada del workspace"}
              </span>
            </div>

            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              {NIVELES_ACCESO.map((n) => (
                <button
                  key={n}
                  type="button"
                  data-acceso-nivel-opcion={n}
                  aria-pressed={nivel === n}
                  onClick={() => cambiarNivel(n)}
                  className={cx(
                    "h-[26px] rounded-[4px] px-2 text-[12.5px]",
                    nivel === n ? "bg-accent/12 font-medium text-accent" : "text-fg-tenue hover:bg-surface-hover",
                  )}
                >
                  {NIVEL_ACCESO_LABEL[n]}
                </button>
              ))}
            </div>

            <div className="mb-1.5 flex items-center gap-1.5 text-[12px] text-fg-tenue">
              Equipo:
              <select
                data-acceso-equipo
                value={page.teamId ?? ""}
                onChange={(e) => setPageTeam(page.id, e.target.value || null)}
                className="h-[24px] rounded-[4px] border border-line bg-surface px-1 text-[12px] text-fg/75 outline-none"
              >
                <option value="">Sin equipo</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-acceso-miembro={m.id}
                  aria-pressed={conAcceso.includes(m.id)}
                  onClick={() => alternarMiembro(m.id)}
                  className={cx(
                    "flex h-[24px] items-center gap-1 rounded-[12px] border px-1.5 text-[12px]",
                    conAcceso.includes(m.id)
                      ? "border-accent/40 bg-accent/10 text-fg/85"
                      : "border-line text-fg-tenue hover:bg-surface-hover",
                  )}
                >
                  <Avatar person={m} size={16} />
                  {m.name}
                  {m.id === yoId && <span className="text-[10px] text-fg-tenue">· vos</span>}
                </button>
              ))}
            </div>

            <p data-acceso-nota className="mt-2 text-[11.5px] leading-snug text-fg-tenue">
              Sin servidor, el acceso se aplica en este dispositivo contra el miembro activo: quien
              no está en la lista no ve la página, y «puede comentar» o «puede ver» la dejan en sólo
              lectura. El respaldo JSON sigue estando en el equipo de cada uno.
            </p>
          </div>
        );
      })()}

      {/* ------------------- publicar: archivo autónomo ---------------------- */}
      {/**
       * Hasta la ola 44 acá había un interruptor de «Publicar en la web» que sólo
       * cambiaba de color: no publicaba nada, porque no hay servidor que sirva la
       * página en una URL. Se reemplazó por lo que sí funciona sin plataforma: un
       * **archivo HTML autónomo** con imágenes embebidas que se abre en cualquier
       * lado y se puede subir a donde sea. Quien tenga hosting tiene además el
       * botón de copiar el enlace `#/p/<id>`, que funciona dentro de este
       * workspace. Lo que no hay —y se dice acá— es dominio propio ni caducidad.
       */}
      <div className="rounded-[6px] border border-line p-3">
        <div className="flex items-center gap-2">
          <span className="flex h-[26px] w-[26px] items-center justify-center rounded-[4px] bg-surface-hover text-[13px]">🌐</span>
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-medium text-fg">Publicar fuera de la app</div>
            <div className="text-[12px] text-fg-tenue">
              Descarga la página como un archivo HTML con todo adentro: se abre en cualquier navegador y se
              puede subir a tu hosting. No hay dominio propio, caducidad ni búsqueda web.
            </div>
          </div>
          <button
            type="button"
            data-publicar-archivo
            onClick={() => {
              if (!page) return;
              // el mismo exportador del menú «Exportar HTML», sin las secciones plegadas
              const bloques = page.blocks.filter((b) => !b.collapsed);
              downloadFile(
                safeFileName(page.title || "pagina", "html"),
                new Blob(
                  [pageToHtml(page.title, bloques, { sincronizado: resolverSincronizados(useStore.getState().pages) })],
                  { type: "text/html;charset=utf-8" },
                ),
              );
              setPublicado(true);
            }}
            className="flex h-[28px] shrink-0 items-center gap-1.5 rounded-[4px] border border-line px-2.5 text-[12.5px] text-fg/75 hover:bg-surface-hover"
          >
            <Icon name="download" size={13} /> Descargar
          </button>
        </div>
        {publicado && (
          <div className="mt-2 text-[12px] text-fg-tenue" data-publicado-aviso>
            Listo: el archivo se descargó a tu equipo. Ese archivo no se actualiza solo — cada cambio pide una
            descarga nueva.
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={copyLink}
          className="flex h-[32px] items-center gap-1.5 rounded-[4px] border border-line px-2.5 text-[13px] text-fg/75 hover:bg-surface-hover"
        >
          <Icon name={copied ? "check" : "link"} size={14} />
          {copied ? "Enlace copiado" : "Copiar enlace"}
        </button>
        <span className="text-[12px] text-fg-tenue">Demo local: no se envía ningún correo.</span>
      </div>
    </Shell>
  );
}

/* ----------------------------- Pegar Markdown ------------------------------ */

/**
 * Pegar Markdown como texto, sin pasar por un archivo.
 *
 * Ruta rápida: el editor ya convierte el portapapeles al pegar (⌘V). Este modal
 * existe para cuando el texto lo tenés en otro lado (un chat, un ticket) y
 * querés revisarlo antes de insertarlo, o directamente crear una página nueva.
 */
export function PasteMarkdownModal() {
  const open = useStore((s) => s.pasteOpen);
  const setUI = useStore((s) => s.setUI);
  const page = useStore((s) => s.pages[s.selectedId]);
  const selectedId = useStore((s) => s.selectedId);
  const insertBlocks = useStore((s) => s.insertBlocks);
  const createPage = useStore((s) => s.createPage);
  const selectPage = useStore((s) => s.selectPage);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  /**
   * Modo «recorte de la web» (informe #56). El Web Clipper de Notion es una
   * extensión de navegador, y una extensión no se puede instalar desde acá: lo
   * que sí se puede es el paso de al lado —pegar el HTML de la página (Ver
   * código fuente → copiar) o el Markdown ya convertido— y dejarlo como página
   * con su origen anotado. Se dice en la pantalla, no se disimula.
   */
  const [modo, setModo] = useState<"markdown" | "web">("markdown");
  const [origen, setOrigen] = useState("");

  if (!open) return null;

  const parsed = () => {
    if (!text.trim()) return [];
    if (modo === "web") {
      try {
        return htmlABloques(text, () => uid("blk")).blocks;
      } catch {
        return [];
      }
    }
    return markdownToBlocks(text, () => uid("blk"));
  };

  const preview = text.trim() ? parsed() : [];
  const tables = preview.filter((b) => b.type === "table").length;

  const insertHere = () => {
    if (!page) return;
    const blocks = parsed();
    if (!blocks.length) {
      setError("Pegá algo de Markdown primero.");
      return;
    }
    insertBlocks(page.id, page.blocks[page.blocks.length - 1]?.id ?? null, blocks);
    setUI({ pasteOpen: false });
    setText("");
  };

  const createNewPage = () => {
    const blocks = parsed();
    if (!blocks.length) {
      setError("Pegá algo de Markdown primero.");
      return;
    }
    const cuerpo =
      modo === "web" && origen.trim()
        ? [...blocks, { id: uid("blk"), type: "paragraph" as const, html: `Recortado de ${origen.trim()}`, indent: 0 }]
        : blocks;
    /**
     * El título del recorte no puede ser el HTML crudo: `inferTitle` está pensado
     * para Markdown y no saca etiquetas, así que un `<h1>…</h1>` terminaba como
     * título literal (lo destapó la suite de la ola 46). Se toma el texto del
     * primer bloque y se recorta a 80 caracteres, que es lo que hace un clipper.
     */
    const sinEtiquetas = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    /**
     * `htmlABloques` no devuelve el `<h1>` como bloque (en el import de Word el
     * título de la página cumple ese papel), así que el título se busca en el HTML
     * original: primero el `<title>` de la pestaña, después el primer `<h1>`/`<h2>`
     * y recién ahí el texto del primer bloque.
     */
    const delDocumento =
      sinEtiquetas(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(text)?.[1] ?? "") ||
      sinEtiquetas(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/i.exec(text)?.[1] ?? "");
    const primerTexto = delDocumento || sinEtiquetas(cuerpo[0]?.html ?? "");
    const id = createPage(null, {
      title:
        modo === "web"
          ? primerTexto.slice(0, 80) || "Recorte de la web"
          : inferTitle(cuerpo, "Markdown pegado"),
      blocks: cuerpo,
    });
    selectPage(id);
    setUI({ pasteOpen: false });
    setText("");
    setOrigen("");
  };

  return (
    <Shell
      title={modo === "web" ? "Recortar una página web" : "Pegar Markdown"}
      subtitle={
        modo === "web"
          ? "Pegá el HTML de la página y se convierte en bloques reales."
          : "Se convierte en bloques reales: títulos, listas, citas, código y tablas."
      }
      onClose={() => setUI({ pasteOpen: false })}
      width={640}
    >
      <div className="mb-2 flex items-center gap-1" role="tablist">
        {([
          ["markdown", "Markdown"],
          ["web", "HTML de una web"],
        ] as const).map(([id, etiqueta]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={modo === id}
            data-recorte-modo={id}
            onClick={() => {
              setModo(id);
              setError(null);
            }}
            className={cx(
              "h-[26px] rounded-[4px] px-2 text-[12.5px]",
              modo === id ? "bg-surface-hover font-medium text-fg" : "text-fg-tenue hover:bg-surface-hover",
            )}
          >
            {etiqueta}
          </button>
        ))}
      </div>
      {modo === "web" && (
        <input
          value={origen}
          onChange={(e) => setOrigen(e.target.value)}
          placeholder="https://la-pagina-que-recortaste (opcional)"
          aria-label="Dirección de la página recortada"
          data-recorte-origen
          className="mb-2 h-[30px] w-full rounded-[6px] border border-line bg-surface px-2 text-[12.5px] text-fg outline-none placeholder:text-fg/25 focus:border-accent/60"
        />
      )}
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            insertHere();
          }
        }}
        placeholder={
          modo === "web"
            ? "<h1>Título de la nota</h1>\n<p>El texto tal cual viene del código fuente…</p>"
            : "# Título\n\nTexto con **negrita**.\n\n| Columna | Otra |\n| --- | --- |\n| a | b |"
        }
        aria-label={modo === "web" ? "HTML a convertir" : "Markdown a convertir"}
        className="h-[260px] w-full resize-none rounded-[6px] border border-line bg-surface px-3 py-2 font-mono text-[12.5px] leading-[1.6] text-fg outline-none placeholder:text-fg/25 focus:border-accent/60"
      />

      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-[12px] text-fg-tenue">
          {preview.length
            ? `${preview.length} bloque${preview.length === 1 ? "" : "s"}${tables ? ` · ${tables} tabla${tables === 1 ? "" : "s"}` : ""}`
            : error ?? "Nada para convertir todavía."}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={createNewPage}
            className="h-[32px] rounded-[4px] border border-line px-2.5 text-[13px] text-fg/75 hover:bg-surface-hover"
          >
            Crear página
          </button>
          <button
            type="button"
            onClick={insertHere}
            className="h-[32px] rounded-[4px] bg-accent px-3 text-[13px] font-medium text-white hover:opacity-90"
          >
            Insertar acá
          </button>
        </div>
      </div>

      <p className="mt-3 text-[12px] leading-relaxed text-fg-tenue">
        También podés pegar directo en el editor con ⌘V / Ctrl+V: si el texto parece Markdown, se
        convierte solo. Este panel es para revisarlo antes o crear una página nueva
        ({selectedId.slice(0, 6)}…).
      </p>
      {modo === "web" && (
        <p className="mt-1 text-[12px] leading-relaxed text-fg-tenue" data-recorte-limite>
          Esto no es la extensión del navegador: no hay botón en la barra de Chrome ni recorte de un
          clic. Es el paso de al lado, y funciona sin instalar nada.
        </p>
      )}
    </Shell>
  );
}

/* --------------------------------- Atajos --------------------------------- */
export function ShortcutsModal() {
  const open = useStore((s) => s.shortcutsOpen);
  const setUI = useStore((s) => s.setUI);

  const groups: { title: string; rows: [string, string][] }[] = [
    {
      title: "General",
      rows: [
        ["⌘ K", "Buscar o ejecutar un comando"],
        ["⌘ \\", "Mostrar u ocultar la barra lateral"],
        ["⌘ ⇧ L", "Modo oscuro"],
        ["⌘ ⇧ .", "Texto pequeño en esta página"],
        ["⌘ V", "Pegar Markdown: se convierte en bloques (y tablas) solo"],
        ["F11", "Pantalla completa"],
        ["Esc", "Cerrar menú o diálogo"],
      ],
    },
    {
      title: "Lectura y foco",
      rows: [
        ["⌘ ⇧ R", "Leer la página en voz alta"],
        ["Clic derecho", "Empezar a leer desde ese párrafo"],
        ["Espacio", "Pausar o reanudar la voz"],
        ["⌘ ⇧ E", "Modo lectura (papel)"],
        ["⌘ ⇧ O", "Índice de la página"],
        ["⌘ ⇧ M", "Mapa mental de la página"],
        ["⌘ ⇧ P", "Abrir Pomodoro"],
      ],
    },
    {
      title: "Editor",
      rows: [
        ["/", "Abrir menú de bloques"],
        ["⌘ B / I / U", "Negrita, itálica, subrayado"],
        ["⌘ E", "Código inline"],
        ["⌘ ⇧ 7 / 8 / 9", "Lista numerada / viñetas / tareas"],
        ["Tab / ⇧ Tab", "Indentar / desindentar"],
        ["Enter", "Nuevo bloque"],
        ["⌫ al inicio", "Unir con el bloque anterior"],
        ["↑ / ↓", "Navegar entre bloques"],
      ],
    },
  ];

  if (!open) return null;

  return (
    <Shell title="Atajos de teclado" onClose={() => setUI({ shortcutsOpen: false })} width={560}>
      <div className="grid gap-6 sm:grid-cols-2">
        {groups.map((g) => (
          <div key={g.title}>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-tenue">{g.title}</div>
            <div className="space-y-1">
              {g.rows.map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-3 py-0.5">
                  <span className="text-[13px] text-fg/70">{v}</span>
                  <kbd className="shrink-0 rounded-[3px] border border-line bg-surface-side px-1.5 py-0.5 text-[11px] text-fg-tenue">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

/* --------------------------- Registro de auditoría -------------------------- */

/**
 * Registro de auditoría (informe #50).
 *
 * Lo que pasó, quién y cuándo, de lo más nuevo a lo más viejo. Se puede filtrar
 * por tipo y vaciar. Como todo lo demás de administración en Nook, es **local**:
 * vive en el workspace y viaja en el respaldo; no hay servidor que lo firme.
 */
/**
 * «Qué no hay, y por qué» (ola 48).
 *
 * El informe comparativo cierra con ocho funciones que esta app no puede dar sin
 * servidor o sin tiendas de aplicaciones. Esto las pone **en el producto**, con el
 * motivo y con lo que hay en su lugar, en vez de dejarlas en un archivo aparte que
 * nadie abre. Sin «próximamente»: nada de esto está en camino.
 */
export function AlcanceModal() {
  const open = useStore((s) => s.alcanceOpen);
  const setUI = useStore((s) => s.setUI);

  if (!open) return null;

  return (
    <Shell
      title="Qué no hay, y por qué"
      subtitle={`${LIMITES_TOTAL} funciones de la app de referencia que no entran en una app local`}
      onClose={() => setUI({ alcanceOpen: false })}
      width={620}
    >
      <p className="mb-3 text-[12.5px] leading-relaxed text-fg-tenue">
        Todo lo demás de este workspace funciona en tu equipo, sin cuenta y sin red. Estas ocho cosas no:
        cada una necesita algo que una app local no tiene —un servidor que responda, una cuenta que se pueda
        verificar, o una tienda de aplicaciones—. Abajo está qué haría falta y qué hay en su lugar.
      </p>
      <div className="flex flex-col gap-2" data-alcance-lista>
        {LIMITES_DEL_ALCANCE.map((l) => (
          <div
            key={l.informe}
            data-alcance-item={l.informe}
            className="rounded-[6px] border border-line px-3 py-2"
          >
            <div className="flex items-center gap-2">
              <span className="text-[14px]">{l.icono}</span>
              <span className="text-[13px] font-medium text-fg">{l.titulo}</span>
              <span className="ml-auto text-[11px] tabular-nums text-fg-tenue">{l.informe}</span>
            </div>
            <p className="mt-1 text-[12px] leading-snug text-fg-tenue">{l.falta}</p>
            {l.enSuLugar && (
              <p className="mt-1 text-[12px] leading-snug text-fg/70" data-alcance-en-su-lugar>
                <span className="text-fg-tenue">En su lugar: </span>
                {l.enSuLugar}
              </p>
            )}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11.5px] leading-snug text-fg-tenue">
        Ninguna de estas ocho está en camino: no hay servidor en el plan de esta app, así que tampoco hay
        fecha para tenerlas.
      </p>
    </Shell>
  );
}

export function AuditoriaModal() {
  const open = useStore((s) => s.auditoriaOpen);
  const setUI = useStore((s) => s.setUI);
  const auditoria = useStore((s) => s.auditoria);
  const members = useStore((s) => s.members);
  const limpiarAuditoria = useStore((s) => s.limpiarAuditoria);
  const [filtro, setFiltro] = useState<string>("");

  if (!open) return null;

  const tipos = [...new Set(auditoria.map((e) => e.tipo))];
  const lista = filtro ? auditoria.filter((e) => e.tipo === filtro) : auditoria;

  return (
    <Shell
      title="Registro de auditoría"
      subtitle={`${auditoria.length} ${auditoria.length === 1 ? "evento" : "eventos"} · se guardan los últimos 400`}
      onClose={() => setUI({ auditoriaOpen: false })}
      width={600}
    >
      <div className="mb-2 flex flex-wrap items-center gap-1">
        <button
          type="button"
          data-auditoria-filtro=""
          aria-pressed={filtro === ""}
          onClick={() => setFiltro("")}
          className={cx(
            "h-[24px] rounded-[12px] border px-2 text-[11.5px]",
            filtro === "" ? "border-accent/40 bg-accent/10 text-fg/85" : "border-line text-fg-tenue hover:bg-surface-hover",
          )}
        >
          Todo
        </button>
        {tipos.map((t) => (
          <button
            key={t}
            type="button"
            data-auditoria-filtro={t}
            aria-pressed={filtro === t}
            onClick={() => setFiltro(t)}
            className={cx(
              "h-[24px] rounded-[12px] border px-2 text-[11.5px]",
              filtro === t ? "border-accent/40 bg-accent/10 text-fg/85" : "border-line text-fg-tenue hover:bg-surface-hover",
            )}
          >
            {AUDITORIA_LABEL[t] ?? t}
          </button>
        ))}
      </div>

      <div className="max-h-[420px] overflow-y-auto">
        {lista.length === 0 && (
          <p className="px-1 py-6 text-center text-[13px] text-fg-tenue">
            No hay eventos{filtro ? " de ese tipo" : " todavía"}: se registran las acciones importantes
            (crear o borrar páginas, invitar gente, cambiar roles, equipos, accesos, importar, restaurar).
          </p>
        )}
        {lista.map((e) => {
          const quien = members.find((m) => m.id === e.quien);
          return (
            <div
              key={e.id}
              data-auditoria-evento={e.id}
              data-auditoria-tipo={e.tipo}
              className="flex items-start gap-2 border-b border-line py-1.5 text-[12.5px] last:border-0"
            >
              <span className="w-[128px] shrink-0 text-fg-tenue">
                {new Date(e.at).toLocaleString("es-AR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              <span className="min-w-0 flex-1">
                <span className="mr-1.5 font-medium text-fg/80">{AUDITORIA_LABEL[e.tipo] ?? e.tipo}</span>
                <span className="text-fg-tenue">{e.detalle}</span>
              </span>
              <span className="shrink-0 text-fg-tenue">{quien?.name ?? "—"}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11.5px] text-fg-tenue">
          Local: el registro vive en este workspace y viaja en el respaldo. No hay servidor que lo firme.
        </span>
        <button
          type="button"
          data-auditoria-limpiar
          onClick={limpiarAuditoria}
          disabled={auditoria.length === 0}
          className="h-[28px] rounded-[4px] border border-line px-2 text-[12.5px] text-fg/70 hover:bg-surface-hover disabled:opacity-40"
        >
          Vaciar registro
        </button>
      </div>
    </Shell>
  );
}

/* -------------------------------- Papelera -------------------------------- */
export function TrashModal() {
  const open = useStore((s) => s.trashOpen);
  const setUI = useStore((s) => s.setUI);
  const pages = useStore((s) => s.pages);
  const restorePage = useStore((s) => s.restorePage);
  const deletePermanently = useStore((s) => s.deletePermanently);
  const emptyTrash = useStore((s) => s.emptyTrash);

  if (!open) return null;
  const trashed = Object.values(pages).filter((p) => p.trashed);

  return (
    <Shell
      title="Papelera"
      subtitle="Las páginas eliminadas se pueden restaurar en cualquier momento."
      onClose={() => setUI({ trashOpen: false })}
      width={600}
    >
      {trashed.length === 0 ? (
        <div className="py-10 text-center text-[13px] text-fg-tenue">La papelera está vacía.</div>
      ) : (
        <>
          <div className="divide-y divide-line rounded-[6px] border border-line">
            {trashed.map((p) => (
              <div key={p.id} className="flex items-center gap-2 px-2.5 py-2">
                <span className="flex items-center text-[14px]">
                  {p.icon ? <PageIcon icon={p.icon} size={15} /> : "📄"}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] text-fg">{p.title || "Sin título"}</div>
                  <div className="text-[11.5px] text-fg-tenue">Eliminada {relativeTime(p.updatedAt)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => restorePage(p.id)}
                  className="rounded-[4px] px-2 py-1 text-[12.5px] text-fg/70 hover:bg-surface-hover"
                >
                  Restaurar
                </button>
                <button
                  type="button"
                  onClick={() => deletePermanently(p.id)}
                  className="rounded-[4px] px-2 py-1 text-[12.5px] text-[#eb5757] hover:bg-surface-hover"
                >
                  Eliminar
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (confirm("¿Vaciar la papelera? Esta acción no se puede deshacer.")) emptyTrash();
            }}
            className="mt-3 h-[32px] rounded-[4px] border border-line px-2.5 text-[13px] text-[#eb5757] hover:bg-surface-hover"
          >
            Vaciar papelera
          </button>
        </>
      )}
    </Shell>
  );
}
