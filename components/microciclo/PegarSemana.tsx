"use client";

/**
 * PEGAR LA HOJA DE LA SEMANA (29/11/2026). El analista: «poder copiar
 * directamente yo cosas así y directamente lo actualice (las fases, contenido
 * principal y secundario)». Se pega la hoja semanal del cuerpo técnico tal
 * cual (de la hoja de cálculo, con tabuladores, o de un chat) y se ve antes
 * qué cambia en cada tarea; se puede desmarcar lo que no convenza. Aplicar
 * cambia el micro abierto (se deshace con Ctrl+Z); se escribe en la hoja con
 * «Escribir», como siempre. La lógica, en lib/registro/pegar-semana.ts.
 */

import { useMemo, useState } from "react";
import { ClipboardPaste } from "lucide-react";

import { Button, Dialog } from "@/components/abp/ui";
import type { MicroNuevo } from "@/lib/registro/hoja";
import { NOMBRE_CAMPO, aplicaHojaSemana, leeHojaSemana } from "@/lib/registro/pegar-semana";

const fechaCorta = (iso: string) => (iso ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }) : "");
const COMO: Record<string, string> = { contenido: "mismo contenido", tipo: "mismo tipo de tarea", orden: "por orden (sólo rellena lo vacío)", especifico: "complementario → Específico (sólo si está vacío)" };

export function PegarSemana({ micro, onAplica }: { micro: MicroNuevo; onAplica: (nuevo: MicroNuevo, cuantos: number) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [quita, setQuita] = useState<Set<string>>(new Set());
  /* La temporada del micro («2026 - 2027») dice el año de «23-Nov». */
  /* «2026 - 2027» o «26/27» (revisión 29/11). */
  const inicio = Number(/(\d{4})/.exec(micro.temporada)?.[1]) || (/(\d{2})\s*[/-]\s*\d{2}/.test(micro.temporada) ? 2000 + Number(/(\d{2})\s*[/-]/.exec(micro.temporada)![1]) : new Date().getFullYear());
  const hoja = useMemo(() => (texto.trim() ? leeHojaSemana(texto, inicio) : null), [texto, inicio]);
  const vista = useMemo(() => (hoja ? aplicaHojaSemana(micro, hoja) : null), [hoja, micro]);
  const elegidos = vista ? vista.cambios.filter((c) => !quita.has(`${c.fecha}|${c.tarea}`)).length : 0;

  const cierra = () => {
    setAbierto(false);
    setTexto("");
    setQuita(new Set());
  };
  const aplica = () => {
    if (!hoja) return;
    const r = aplicaHojaSemana(micro, hoja, quita);
    onAplica(r.micro, elegidos);
    cierra();
  };

  return (
    <>
      <Button icon={ClipboardPaste} onClick={() => setAbierto(true)} title="Pega la hoja semanal del cuerpo técnico y se rellenan la fase y los contenidos de cada tarea">
        Pegar la hoja de la semana
      </Button>
      {abierto && (
        <Dialog
          title="Pegar la hoja de la semana"
          subtitle="Copia la hoja semanal (MESOCICLO · SEMANA · un bloque por tarea) y pégala aquí. Se cambian la fase, el contenido principal (CONTENIDO) y el secundario (COMPORTAMIENTO / CONDUCTA); el tipo, los tiempos y las cargas no se tocan."
          onClose={cierra}
          ancho
          footer={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button onClick={cierra}>Cancelar</Button>
              <Button tone="primary" onClick={aplica} disabled={!elegidos}>
                {elegidos ? `Aplicar ${elegidos} ${elegidos === 1 ? "tarea" : "tareas"}` : "Nada que aplicar"}
              </Button>
            </div>
          }
        >
          <textarea
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setQuita(new Set());
            }}
            placeholder={"MESOCICLO\tNOVIEMBRE\t20\tSEMANA\t23-Nov\n\tLUNES\tMARTES\t…\nCOMPORTAMIENTO / CONDUCTA\t…"}
            className="h-36 w-full rounded-xl border border-white/15 bg-black/30 p-3 font-mono text-[12px] text-white/90 outline-none focus:border-[#C8A96B]/70"
            aria-label="La hoja de la semana"
          />
          {hoja && (
            <div className="mt-3 grid gap-2 text-[13px] text-white/80">
              <p className="text-white/60">
                {hoja.lunes ? <>Semana del <b className="text-white">{fechaCorta(hoja.lunes)}</b></> : "Sin semana"}
                {hoja.numero != null ? ` · en la hoja, microciclo ${hoja.numero}` : ""} · en el editor, microciclo {micro.micro}
                {hoja.dias.filter((d) => d.descanso).length ? ` · descanso: ${hoja.dias.filter((d) => d.descanso).map((d) => d.letra).join(", ")}` : ""}
                {hoja.dias.find((d) => d.partido) ? ` · partido: ${hoja.dias.find((d) => d.partido)!.partido}` : ""}
              </p>
              {vista?.avisos.map((a) => (
                <p key={a} className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-amber-100">{a}</p>
              ))}
              {vista && vista.otrosDias.length > 0 && (
                <p className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-white/70">
                  {vista.otrosDias.map((d) => `${fechaCorta(d.fecha)} (${d.bloques})`).join(", ")}: no son de este microciclo. Abre el que los tiene y pega otra vez.
                </p>
              )}
              {vista && !vista.cambios.length && !vista.avisos.length && <p className="text-white/60">Todo coincide: no hay nada que cambiar.</p>}
              {vista && vista.cambios.length > 0 && (
                <ul className="grid max-h-[46vh] gap-1.5 overflow-y-auto pr-1">
                  {vista.cambios.map((c) => {
                    const clave = `${c.fecha}|${c.tarea}`;
                    const si = !quita.has(clave);
                    return (
                      <li key={clave} className={`rounded-xl border px-3 py-2 ${si ? "border-[#C8A96B]/40 bg-[#C8A96B]/[0.06]" : "border-white/10 bg-white/[0.02] opacity-60"}`}>
                        <label className="flex cursor-pointer items-start gap-2">
                          <input
                            type="checkbox"
                            checked={si}
                            onChange={() =>
                              setQuita((q) => {
                                const n = new Set(q);
                                if (n.has(clave)) n.delete(clave);
                                else n.add(clave);
                                return n;
                              })
                            }
                            className="mt-1"
                          />
                          <span className="min-w-0">
                            <span className="font-semibold text-white">{fechaCorta(c.fecha)} · {c.tarea}</span> <span className="text-white/55">({c.tipo || "sin tipo"}) ← {c.origen} · {COMO[c.como]}</span>
                            {c.campos.map((x) => (
                              <span key={x.campo} className="block text-[12.5px]">
                                <span className="text-white/55">{NOMBRE_CAMPO[x.campo]}:</span> {x.antes ? <s className="text-white/40">{x.antes}</s> : <span className="text-white/35">(vacío)</span>} → <b className="text-white">{x.despues}</b>
                              </span>
                            ))}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
              {vista && vista.sinTarea.length > 0 && (
                <p className="text-[12.5px] text-white/55">
                  Sin tarea en el registro ese día (no se crean): {vista.sinTarea.map((s) => `${fechaCorta(s.fecha)} — ${"complementario" in s.bloque ? `complementario «${s.bloque.complementario}»` : s.bloque.contenido || s.bloque.tarea || s.bloque.comportamiento}`).join(" · ")}
                </p>
              )}
            </div>
          )}
        </Dialog>
      )}
    </>
  );
}
