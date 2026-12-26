/**
 * /api/radar (26/12/2026): el radar semanal de novedades (lib/radar.ts).
 * Sólo el administrador; los documentos `radar:*` están vetados en /api/docs.
 *
 * - GET `?semana=AAAA-WW` (sin ella, la última): el índice, la semana y, de
 *   los hallazgos pedidos con «Hazlo», cómo va su idea en `x:ideas`.
 * - POST `{ semana, id, accion }`: «interesa», «descartar», «recuperar» sólo
 *   cambian el hallazgo; «hazlo» lo mete como idea en `x:ideas` (cuenta
 *   «radar», ya en cola) y pide el encargo `x-idea` al vigía: lo programa
 *   scripts/x-idea-aplica.mjs y lo deja en la rama local `radar/<id>` SIN
 *   subir (viene de páginas de fuera: lo revisa el analista antes de integrarlo).
 *   Orden (26/12/2026): primero la idea y el encargo, y sólo entonces se marca
 *   el hallazgo; si un «hazlo» se queda sin idea, GET lo dice y vuelve a salir
 *   «Hazlo» («Volver a pedir»).
 */
import { NextRequest, NextResponse } from "next/server";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { cambiaDoc, readDoc } from "@/lib/docStore";
import { pideEncargo } from "@/lib/mantenimientoServidor";
import {
  ACCIONES_RADAR,
  CLAVE_RADAR_INDICE,
  CUENTA_RADAR,
  aplicaAccionRadar,
  claveRadarSemana,
  normalizaIndice,
  ideaIdDe,
  ideaPerdida,
  normalizaSemana,
  textoDeIdea,
  type AccionRadar,
  type Hallazgo,
  type IdeaDeHallazgo,
  type SemanaRadar,
} from "@/lib/radar";
import { CLAVE_X_IDEAS, accionesDe, anota, aplicaAccion, normalizaIdeas, type DocIdeas, type Idea } from "@/lib/x-ideas";

export const dynamic = "force-dynamic";

const QUIEN = "victor-cea";

const soloAdmin = () => NextResponse.json({ ok: false, error: "Sólo el administrador. Entra en Ajustes con su usuario." }, { status: 403 });

export async function GET(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) return soloAdmin();

  try {
    const indice = normalizaIndice((await readDoc(CLAVE_RADAR_INDICE)).data);
    const pedida = request.nextUrl.searchParams.get("semana") ?? "";
    const semana = /^\d{4}-\d{2}$/.test(pedida) ? pedida : indice.semanas[0]?.semana;
    const doc = semana ? normalizaSemana((await readDoc(claveRadarSemana(semana))).data) : null;

    let ideas: Record<string, IdeaDeHallazgo> = {};

    if (doc?.hallazgos.some((h) => h.ideaId || h.estado === "hazlo")) {
      const todas = normalizaIdeas((await readDoc(CLAVE_X_IDEAS)).data).ideas;
      const ids = new Set(doc.hallazgos.map((h) => h.ideaId).filter(Boolean));
      ideas = Object.fromEntries(
        todas.filter((i) => ids.has(i.id)).map((i) => [i.id, { id: i.id, estado: i.estado, enlace: i.enlace, fallo: i.fallo, resumen: i.resumen, ubicacion: i.ubicacion, rama: i.rama }]),
      );
    }

    /* Reconciliación: los «hazlo» cuya idea no está en `x:ideas` (la página ofrece «Volver a pedir»). */
    const perdidas = doc ? doc.hallazgos.filter((h) => ideaPerdida(h, ideas)).map((h) => h.id) : [];

    return NextResponse.json({ ok: true, indice, semana: doc, ideas, perdidas }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[radar] leer", error);

    return NextResponse.json({ ok: false, error: "No se ha podido leer." }, { status: 503 });
  }
}

/** La idea de `x:ideas` que sale de un hallazgo, ya en cola. */
function ideaDe(s: SemanaRadar, h: Hallazgo, id: string, en: string): Idea {
  return {
    id,
    titulo: h.titulo,
    idea: textoDeIdea(h),
    pantalla: h.seccion || "/",
    porque: h.porque || h.que,
    postId: `${s.semana}-${h.id}`,
    cuenta: CUENTA_RADAR,
    url: h.enlace,
    fecha: h.fecha || s.hasta,
    extracto: h.que.slice(0, 280),
    creadaEn: en,
    estado: "añadiendo",
    pedido: { accion: "añadir", en, por: QUIEN },
    log: [{ en, texto: `Del radar semanal (semana ${s.semana}): «Hazlo» pedido por ${QUIEN}` }],
  };
}

export async function POST(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) return soloAdmin();

  const cuerpo = (await request.json().catch(() => ({}))) as { semana?: unknown; id?: unknown; accion?: unknown };
  const semana = typeof cuerpo.semana === "string" && /^\d{4}-\d{2}$/.test(cuerpo.semana) ? cuerpo.semana : "";
  const id = typeof cuerpo.id === "string" ? cuerpo.id.slice(0, 40) : "";
  const accion = cuerpo.accion as AccionRadar;

  if (!semana || !id || !ACCIONES_RADAR.includes(accion)) return NextResponse.json({ ok: false, error: "Falta la semana, el hallazgo o el botón." }, { status: 400 });

  try {
    const en = new Date().toISOString();
    let sinIdea = false;

    /*
     * «Hazlo» (26/12/2026): primero la idea en `x:ideas` y el encargo; sólo
     * después se marca el hallazgo. Si algo falla antes, el hallazgo sigue con
     * su «Hazlo» y se puede volver a pulsar sin quedar «pedido» sin idea.
     */
    if (accion === "hazlo") {
      const s = normalizaSemana((await readDoc(claveRadarSemana(semana))).data);
      const h = s?.hallazgos.find((x) => x.id === id);

      if (!s || !h) return NextResponse.json({ ok: false, error: s ? "Ese hallazgo ya no está." : "Esa semana no está." }, { status: 409 });

      const ideaId = h.ideaId || ideaIdDe(s.semana, h);
      const ideas = normalizaIdeas((await readDoc(CLAVE_X_IDEAS)).data).ideas;
      sinIdea = !ideas.some((i) => i.id === ideaId);

      const prueba = aplicaAccionRadar(s, id, accion, QUIEN, en, sinIdea);
      if ("error" in prueba) return NextResponse.json({ ok: false, error: prueba.error }, { status: 409 });

      await cambiaDoc<DocIdeas>(CLAVE_X_IDEAS, "x", (actual) => {
        const d = normalizaIdeas(actual);
        const ya = d.ideas.find((i) => i.id === ideaId);

        if (!ya) return { ideas: [...d.ideas, ideaDe(s, h, ideaId, en)] };

        /* Ya estaba (falló o se deshizo): se vuelve a pedir si se puede; si ya está en cola o añadida, se deja. */
        if (!accionesDe(ya).includes("añadir")) return d;

        const r = aplicaAccion(d, ya.id, "añadir", QUIEN, en);

        return "error" in r ? d : { ideas: r.doc.ideas.map((i) => (i.id === ya.id ? anota(i, "Vuelta a pedir desde el radar semanal", en) : i)) };
      });

      await pideEncargo("x-idea", QUIEN);
    }

    let error = "";
    let hecho: Hallazgo | null = null;

    /* Escritura condicional: el script del lunes escribe el mismo documento. */
    const doc = await cambiaDoc<SemanaRadar | null>(claveRadarSemana(semana), "radar", (actual) => {
      const s = normalizaSemana(actual);

      if (!s) {
        error = "Esa semana no está.";
        return (actual as SemanaRadar | null) ?? null;
      }

      const r = aplicaAccionRadar(s, id, accion, QUIEN, en, sinIdea);

      if ("error" in r) {
        error = r.error;
        return s;
      }

      error = "";
      hecho = r.hallazgo;
      return r.semana;
    });

    if (error || !doc || !hecho) return NextResponse.json({ ok: false, error: error || "No se ha podido guardar." }, { status: 409 });

    return NextResponse.json({ ok: true, semana: doc });
  } catch (e) {
    console.error("[radar] botón", e);

    return NextResponse.json({ ok: false, error: "No se ha podido guardar. Inténtalo otra vez." }, { status: 503 });
  }
}
