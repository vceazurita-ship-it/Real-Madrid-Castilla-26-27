"use client";

/**
 * IDENTIDAD Y CULTURA · el repositorio de documentos.
 *
 * Los documentos de cultura del Castilla vivían como HTML sueltos en `public/`
 * —uno por tema, montado a mano y exportado con el botón de imprimir del
 * navegador—, así que ninguno salía igual que el anterior y el contenido no se
 * podía tocar sin editar marcado. Esta pantalla es la estantería: la lista de
 * documentos publicados, la subida del bruto, la vista previa de cada
 * diapositiva tal y como va a salir, y las dos descargas —PDF y PowerPoint—
 * montadas desde ese mismo dibujo.
 *
 * La estantería es un componente (`RepositorioCultura`) y no vive aquí dentro
 * porque también se abre desde Dinámicas y Valores, que es donde el cuerpo
 * técnico trabaja el roadmap cultural. Las dos pantallas leen y escriben el
 * mismo repositorio.
 */

import { RepositorioCultura } from "@/components/cultura/RepositorioCultura";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useAntetitulo } from "@/components/ui/Migas";
import { InfoTip } from "@/components/ui/kit";
import { DOCUMENTO_VALORES } from "@/lib/cultura/documentos/valores";
import { conVotos } from "@/components/cultura/HojaCultura";
import { TOTAL_VOTOS_VALORES } from "@/components/cultura/ResumenValores";
import { TOTAL_VOTOS_ANTIVALORES, VALORES_INDICE, ValoresIndice, antivaloresDelValor } from "@/components/cultura/ValoresIndice";
import Link from "next/link";
import { ClipboardList, Route } from "lucide-react";

/*
| 08/11/2026: el titular dice la idea con el dato («Humildad, el más votado»)
| y sale del propio documento: si cambia el recuento, cambia el titular.
*/
const TITULAR = (() => {
  const portada = DOCUMENTO_VALORES.diapositivas.find((d) => d.tipo === "portada");
  const indice = portada && portada.tipo === "portada" ? portada.indice : [];
  const votos = (t: string) => Number(conVotos(t).match(/^\d+/)?.[0] ?? 0);
  const primero = [...indice].sort((a, b) => votos(b.votos) - votos(a.votos))[0];

  if (!primero || !votos(primero.votos)) return "Los valores que votó la plantilla";

  /* 10/11/2026: con su base, «9 de 32 votos». 27/11/2026 (guionista, ronda 9):
     la conclusión del gráfico va aquí, con lo que más rechaza el vestuario,
     y el gráfico ya no la repite.
     17/12/2026 (estilo visual común; los tres jueces): una línea de ≤ 15 palabras
     con las dos cifras («Humildad, 9 de 32 · Egoísmo, el más rechazado: 22 de 55»). */
  const anti = VALORES_INDICE.flatMap((v) => antivaloresDelValor(v).conVotos).sort((a, b) => b.votos - a.votos)[0];
  /* 27/12/2026 (guionista): la frase dice de qué son las cifras. */
  const min = (t: string) => t.charAt(0).toLocaleLowerCase("es-ES") + t.slice(1).toLocaleLowerCase("es-ES");
  const lidera = `Elegimos ${min(primero.titulo)} (${votos(primero.votos)} de ${TOTAL_VOTOS_VALORES} votos)`;

  return anti ? `${lidera} y rechazamos ${/a$/i.test(anti.nombre) ? "la" : "el"} ${min(anti.nombre)} (${anti.votos} de ${TOTAL_VOTOS_ANTIVALORES})` : lidera;
})();

/** Enlace corto de la cabecera (17/12/2026): icono + texto, en tinta. */
const ENLACE =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-xs font-semibold text-white/80 transition hover:border-[#C8A96B]/50 hover:text-white";

export default function IdentidadCulturaPage() {
  const antetitulo = useAntetitulo("RMCF Castilla · Identidad");

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            {/* 17/12/2026 (estilo visual común): titular de una línea con las cifras en
                mono; la entradilla, al ⓘ. A un toque, la hoja de ruta de los valores y el
                seguimiento (antes escondidos dentro del menú «Exportar»). */}
            <header className="min-w-0">
              <p className="hidden font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B] sm:block">{antetitulo}</p>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:mt-2">
                <h1 className="min-w-0 text-xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">{TITULAR}</h1>
                <InfoTip etiqueta="Qué es esta pantalla">
                  Cinco valores que eligió el vestuario, cada uno con lo que lo destruye y las conductas por las que se reconoce, dentro y fuera del campo. El
                  documento es el mismo que se proyecta en la charla y se descarga en PDF o PowerPoint.
                </InfoTip>
              </div>
            </header>

            {/* 17/11/2026 (marketing): una sola barra de acciones (descargas, la
                charla) sin la tarjeta del documento aparte; luego el índice de los
                cinco valores y la vista previa. Es el único recuento completo de la app.
                20/11/2026 (guionista): «Proyectar» es el único botón en oro; el resto, en «Exportar». */}
            <div className="mt-5">
              {/* 27/12/2026 (guionista): el gráfico de valores justo bajo el titular; enlaces, «Proyectar» y
                  «Exportar» en una sola fila, y «Ver el documento» detrás. «Hoja de ruta de la cultura»: la hoja
                  no fecha las etapas, así que no se promete «el de esta semana». */}
              <RepositorioCultura
                enlazaUrl
                barra={null}
                arriba={<ValoresIndice />}
                junto={
                  <>
                    <Link href="/team-values" className={ENLACE} title="La hoja de ruta de la cultura, etapa a etapa">
                      <Route className="h-4 w-4" aria-hidden />
                      Hoja de ruta de la cultura →
                    </Link>
                    <Link href="/individual_proc" className={ENLACE} title="Seguimiento de los jugadores (individual y grupal)">
                      <ClipboardList className="h-4 w-4" aria-hidden />
                      Seguimiento →
                    </Link>
                  </>
                }
              />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
