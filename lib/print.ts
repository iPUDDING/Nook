/**
 * Exportar a PDF.
 *
 * Cómo
 * ----
 * Sin dependencias: no se genera un PDF a mano ni se empaqueta un motor de
 * render. Se arma el **mismo HTML autónomo** que ya usa «Exportar HTML» (con las
 * imágenes embebidas como `data:` URI) y se manda a imprimir en un `iframe`
 * oculto. El usuario elige «Guardar como PDF» en el diálogo del sistema, que es
 * el único motor de PDF que ya está en la máquina —el de Chromium, también
 * dentro del `.exe`—, con tipografía y saltos de página resueltos de verdad.
 *
 * Por qué un `iframe` y no `window.open`
 * -------------------------------------
 * Una ventana emergente la bloquea el navegador salvo que venga de un gesto muy
 * directo, y en el `.exe` abre una ventana de verdad que hay que cerrar a mano.
 * El `iframe` con `srcdoc`/`document.write` es del mismo origen, se imprime sin
 * diálogo de permisos y se retira solo.
 *
 * El evento `nook:pdf` se dispara con el HTML ya armado: sirve para que la
 * exportación sea comprobable de punta a punta sin abrir el diálogo del sistema
 * (en un entorno sin impresoras `print()` no hace nada visible).
 */

/** `iframe` de impresión: se marca para poder retirarlo y para las pruebas. */
const SELECTOR = "iframe[data-print-frame]";

export function imprimirDocumento(html: string, titulo: string): boolean {
  if (typeof document === "undefined" || !html) return false;

  // si quedó uno colgado de una exportación anterior, se descarta
  document.querySelector(SELECTOR)?.remove();

  const marco = document.createElement("iframe");
  marco.setAttribute("data-print-frame", "");
  marco.setAttribute("aria-hidden", "true");
  marco.setAttribute("title", `Imprimir ${titulo || "página"}`);
  marco.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(marco);

  const ventana = marco.contentWindow;
  if (!ventana) {
    marco.remove();
    return false;
  }

  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();

  window.dispatchEvent(new CustomEvent("nook:pdf", { detail: { titulo, html } }));

  const imprimir = () => {
    try {
      ventana.focus();
      ventana.print();
    } catch {
      // un navegador puede negarse sin interacción; el HTML ya está en el iframe
    }
    // se retira después: si se quita en el acto, algunos Chromium cancelan el
    // diálogo de impresión que acaban de abrir
    window.setTimeout(() => marco.remove(), 1500);
  };

  // el documento recién escrito está listo en el tick siguiente; las imágenes
  // son `data:` URI, así que no hay red que esperar
  window.setTimeout(imprimir, 60);
  return true;
}
