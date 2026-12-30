/*
| COMO EN LA TELE (30/12/2026). El analista: «que los mapas 2D, cuando se ven
| al lado de los vídeos reales, tengan la misma direccionalidad que el vídeo en
| todas las secciones donde aplique».
|
| Nuestros campos 2D dibujan siempre al Castilla atacando a la derecha; en la
| tele, según la parte y el campo que le tocó, ataca a un lado o a otro. Opta
| no lo da por la consulta (el inicio de cada parte, calificador 127, llega
| vacío), pero el motor de visión sí lo sabe: en cada corte que lee cruza a los
| jugadores con Opta y saca la homografía metros → píxeles. Con un corte basta
| para todo el partido: la cámara no se mueve y en el descanso se cambia de
| campo. scripts/decisiones-video.mjs lo guarda en el doc `sentido-tele`
| ({ partidos: { <id>: { "1": "der" | "izq", "2": ... } } }, lado al que ataca
| el Castilla en la imagen).
|
| Donde no hay dato (partidos sin corte leído), el botón «⇄» lo deja a mano y se
| recuerda en este aparato por partido y parte.
*/
"use client";

import { useCallback, useEffect, useState } from "react";

export type Lado = "der" | "izq";
type DocSentido = { partidos?: Record<string, Record<string, Lado>> };

let cache: Promise<DocSentido> | null = null;
function leeSentidos(): Promise<DocSentido> {
  cache ??= fetch("/api/docs?key=sentido-tele")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j?.data ?? {}) as DocSentido)
    .catch(() => ({}));
  return cache;
}

const claveLocal = (partido: string, parte: number, deRival: boolean) => `sentido-tele:${partido}:${parte}:${deRival ? "r" : "n"}`;
const otro = (l: Lado): Lado => (l === "der" ? "izq" : "der");

/** Lado de la tele de una parte a partir de lo guardado (la otra parte, al revés). */
export function ladoDeParte(sent: Record<string, Lado> | undefined, parte: number): Lado | null {
  if (!sent) return null;
  if (sent[String(parte)]) return sent[String(parte)];
  const p = parte === 1 ? 2 : parte === 2 ? 1 : null;
  return p && sent[String(p)] ? otro(sent[String(p)]) : null;
}

/**
 * ¿Hay que girar el campo 2D (Castilla a la derecha) para que se vea como en la tele?
 * `deRival`: el campo dibuja al rival atacando a la derecha (entonces es al revés).
 * Sin dato del vídeo no se gira nunca solo; «⇄» lo cambia a mano (este aparato).
 */
export function useComoTele(partido: string | null | undefined, parte: number | null | undefined, deRival = false) {
  const clave = partido && parte ? claveLocal(partido, parte, deRival) : null;
  const [auto, setAuto] = useState<{ clave: string | null; lado: Lado | null }>({ clave: null, lado: null });
  const [mano, setMano] = useState<{ clave: string | null; espejo: boolean | null }>({ clave: null, espejo: null });
  useEffect(() => {
    let vivo = true;
    if (!clave || !partido || !parte) return;
    let guardado: boolean | null = null;
    try {
      const v = localStorage.getItem(clave);
      guardado = v === "si" ? true : v === "no" ? false : null;
    } catch {
      /* sin almacenamiento */
    }
    void leeSentidos().then((d) => {
      if (!vivo) return;
      setMano({ clave, espejo: guardado });
      setAuto({ clave, lado: ladoDeParte(d.partidos?.[partido], parte) });
    });
    return () => {
      vivo = false;
    };
  }, [clave, partido, parte]);
  const lado = auto.clave === clave ? auto.lado : null;
  const aMano = mano.clave === clave ? mano.espejo : null;
  const espejoAuto = lado ? (deRival ? lado === "der" : lado === "izq") : false;
  const espejo = aMano ?? espejoAuto;
  const conmuta = useCallback(() => {
    if (!clave) return;
    const nuevo = !espejo;
    setMano({ clave, espejo: nuevo });
    try {
      if (nuevo === espejoAuto) localStorage.removeItem(clave);
      else localStorage.setItem(clave, nuevo ? "si" : "no");
    } catch {
      /* nada */
    }
  }, [clave, espejo, espejoAuto]);
  return { espejo, conmuta, origen: aMano != null ? ("a mano" as const) : lado ? ("del vídeo" as const) : ("sin dato" as const) };
}

export type ComoTele = ReturnType<typeof useComoTele>;
