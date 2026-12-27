"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BellOff, BellRing, CalendarCheck, ChevronRight, Loader2, Plus, RotateCw, TriangleAlert } from "lucide-react";

import ConfirmDialog from "@/components/season/ConfirmDialog";
import { aviso, confirmar } from "@/lib/avisos";
import { useAlertas } from "@/hooks/useAlertas";
import { nuevaAlerta, type Alerta } from "@/lib/alertas/modelo";
import DialogoAlerta from "./DialogoAlerta";
import {
  fechaLegible,
  proximoDesdeElPartido,
  saldriaSiSeReactiva,
  tituloLegible,
  type ContactoAgenda,
  type PartidoParaAlerta,
} from "@/lib/alertas/modelo";
import { CLAVE_CALENDARIO, comoNuestro, type PartidoCastilla } from "@/lib/castilla/calendario";
import ListaAlertas, { cuandoRelativo, dondeSeHace, listaDestino, nombresDestino } from "./ListaAlertas";
import { aJornada, buscaJornada, type FilaRival, type JornadaRival } from "@/lib/abp/jornada";
import { enlacesDelRival } from "@/components/rivals/EnlacesDelRival";
import { traeJson } from "@/lib/hojaCsv";
import { Anillo, Desplegable, ESTADO, InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";

/**
 * Todo el manejo de tareas con alerta, sin decidir dónde se pinta.
 *
 * Lo usan tal cual el panel del botón flotante y la página del módulo, para
 * que las dos entradas se comporten igual y no haya dos copias de la misma
 * lógica separándose con el tiempo.
 */

/**
 * `pantalla`: la página /alertas (no el panel del botón flotante). Sólo ahí
 * salen la línea de hoy y los enlaces al plan de partido con su rival.
 */
export default function GestorAlertas({ pantalla = false }: { pantalla?: boolean } = {}) {
  const {
    alertas,
    agenda,
    cargando,
    comprobando,
    motorCaido,
    fallo,
    reintentar,
    disparador,
    guardar,
    borrar,
    enviarAhora,
  } = useAlertas();

  /*
  | EL CALENDARIO, PARA LAS ALERTAS QUE VAN A TANTOS DÍAS DEL PARTIDO.
  |
  | La hoja no sabe cuándo se juega: el calendario vive en Supabase y lo
  | refresca el ordenador del club. Así que la fecha de esas alertas la calcula
  | la app —al guardarlas y cada vez que se abre esta pantalla— y la escribe en
  | la hoja como una fecha normal. El motor del Apps Script no se entera de
  | nada: manda lo que le digan y cuándo le digan.
  */
  const [partidos, setPartidos] = useState<PartidoParaAlerta[]>([]);

  /*
  | LO QUE IMPIDE UN BUCLE DE ESCRITURAS, Y NO ES PARANOIA.
  |
  | Guardar recarga la lista (`useAlertas.guardar` llama a `recargar`), así que
  | cada escritura devuelve un `alertas` nuevo y vuelve a disparar este efecto.
  | Para que pare hace falta que lo guardado vuelva IGUAL, y eso no está
  | garantizado: la fecha pasa por la hoja, que reinterpreta los valores
  | —Google convierte lo que le parece una fecha en un Date— y el Apps Script
  | la reescribe con `toISOString()` en SU huso. Basta con que vuelva
  | desplazada un segundo para que esto escribiera sin parar contra la hoja.
  |
  | Dos cinturones, porque el precio de equivocarse aquí es machacar la hoja:
  | se compara al minuto, no carácter a carácter, y cada alerta se reprograma
  | **una sola vez por sesión**.
  */
  const yaPuestas = useRef<Set<string>>(new Set());

  /* Las jornadas de la hoja RIVALES, para abrir el plan de partido con ?rival= (20/11/2026, ronda 7). Sólo en la pantalla. */
  const [jornadas, setJornadas] = useState<JornadaRival[]>([]);

  useEffect(() => {
    if (!pantalla) return;

    let vivo = true;

    traeJson<unknown>("/api/rivals?action=rivales")
      .then((data) => {
        if (!vivo || !Array.isArray(data)) return;
        setJornadas((data as FilaRival[]).filter((fila) => fila && typeof fila === "object").map(aJornada));
      })
      .catch(() => {
        /* Sin la hoja, el grupo sólo enlaza la plantilla del rival. */
      });

    return () => {
      vivo = false;
    };
  }, [pantalla]);

  useEffect(() => {
    let cancelado = false;

    fetch("/api/docs?key=" + encodeURIComponent(CLAVE_CALENDARIO), {
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((datos) => {
        if (cancelado) return;

        const lista = datos?.data?.partidos;

        setPartidos(Array.isArray(lista) ? lista : []);
      })
      .catch(() => {
        if (!cancelado) setPartidos([]);
      });

    return () => {
      cancelado = true;
    };
  }, []);

  /*
  | Y se reprograman solas al abrir la pantalla.
  |
  | El motor de la hoja no sabe rehacer la cuenta de una alerta «a X días del
  | partido» —no tiene el calendario—, así que después de mandarla la deja sin
  | fecha, como una de una sola vez. Quien la vuelve a poner en hora es esto:
  | se repasan al abrir, y la que esté sin fecha o con una ya pasada se apunta
  | al partido siguiente.
  |
  | Va con un `setTimeout` de cero porque guardar dispara estados del hook y
  | hacerlo en el cuerpo del efecto encadena renders (lo mismo que la tira de
  | alertas de la portada).
  */
  useEffect(() => {
    if (cargando || comprobando || partidos.length === 0) return;

    /*
    | Se recalculan TODAS, no sólo las vencidas.
    |
    | Antes sólo se tocaban las que ya habían pasado o no tenían fecha, y eso
    | dejaba fuera justo el caso que da sentido a esta periodicidad: que el
    | partido se mueva. Una jornada que pasa del domingo al miércoles deja un
    | MD-2 apuntando al viernes de antes —cinco días pronto—, y una adelantada
    | lo deja sonando DESPUÉS del partido. El formulario promete que «se mueve
    | solo», así que tiene que moverse.
    */
    const desfasadas = alertas.filter((alerta) => {
      if (!alerta.activa || alerta.repeticion !== "partido") return false;

      /* Una sola vez por alerta y por sesión: ver `yaPuestas`. */
      if (yaPuestas.current.has(alerta.id)) return false;

      const puesta = conFechaDePartido(alerta, partidos);

      return Boolean(puesta.proximoEnvio) && !mismoMinuto(puesta.proximoEnvio, alerta.proximoEnvio);
    });

    if (desfasadas.length === 0) return;

    const id = setTimeout(() => {
      for (const alerta of desfasadas) {
        const puesta = conFechaDePartido(alerta, partidos);

        if (!puesta.proximoEnvio) continue;

        yaPuestas.current.add(alerta.id);

        void guardar(puesta);
      }
    }, 0);

    return () => clearTimeout(id);
  }, [alertas, cargando, comprobando, guardar, partidos]);

  const [editando, setEditando] = useState<Alerta | null>(null);
  const [esNueva, setEsNueva] = useState(false);
  const [ocupada, setOcupada] = useState<string | null>(null);

  const abrirNueva = () => {
    setEditando(nuevaAlerta());
    setEsNueva(true);
  };

  const abrirExistente = (alerta: Alerta) => {
    setEditando(alerta);
    setEsNueva(false);
  };

  const alternarActiva = async (alerta: Alerta) => {
    /* 17/11/2026 (ronda 20, análisis y marketing): reactivar una pregunta antes, con la tarea y a quién avisa (manda correos de verdad). */
    if (!alerta.activa) {
      const sigue = await confirmar({
        titulo: `¿Reactivar «${tituloLegible(alerta.titulo.replace(/^RMCF\s*[-–—·:]\s*/i, ""))}»?`,
        texto: `Volverá a mandar el correo a ${nombresDestino(alerta.destinatarios, agenda, true)}.`,
        aceptar: "Reactivar",
      });
      if (!sigue) return;
    }
    setOcupada(alerta.id);
    const reactivando = !alerta.activa;
    const hecho = await guardar({ ...alerta, activa: reactivando });
    setOcupada(null);
    /* 27/12/2026 (análisis, sigue de la ronda anterior): el aviso al terminar, con cuándo sale y a cuántos. */
    if (!hecho) return;
    const nombre = tituloLegible(alerta.titulo.replace(/^RMCF\s*[-–—·:]\s*/i, ""));
    if (reactivando) {
      const sale = saldriaSiSeReactiva(alerta, partidos, new Date())?.cuando ?? (Number.isNaN(new Date(alerta.proximoEnvio).getTime()) ? null : new Date(alerta.proximoEnvio));
      aviso.exito(`${nombre} reactivada`, [sale ? `sale ${cuandoAviso(sale)}` : "", personas(alerta.destinatarios.length)].filter(Boolean).join(" a "));
    } else {
      aviso.exito(`${nombre} silenciada`, "No saldrá ningún correo hasta que la reactives.");
    }
  };

  /*
  | «Enviar ahora» desde la lista pregunta antes (19/10/2026): manda un correo
  | de verdad a todos los destinatarios, y en el móvil está a un dedo de
  | «Editar». Un correo mandado no se puede deshacer.
  */
  const [aEnviar, setAEnviar] = useState<Alerta | null>(null);

  const enviarSuelta = async (alerta: Alerta) => {
    setOcupada(alerta.id);
    await enviarAhora(alerta.id);
    setOcupada(null);
    setAEnviar(null);
  };

  /* La confirmación vive en la propia tarjeta (ListaAlertas): aquí ya llega
     confirmada. */
  const borrarConfirmada = async (alerta: Alerta) => {
    setOcupada(alerta.id);
    const hecho = await borrar(alerta.id);
    setOcupada(null);
    if (hecho) aviso.exito(`${tituloLegible(alerta.titulo.replace(/^RMCF\s*[-–—·:]\s*/i, ""))} borrada`, `Ya no avisará a ${personas(alerta.destinatarios.length)}.`);
  };

  /* El reloj se apunta en un efecto: mirarlo en el render es impuro. */
  const [ahora, setAhora] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => setAhora(Date.now()), 0);

    return () => clearTimeout(id);
  }, []);

  /* Sólo las que volverían a salir: reactivar una caducada no hace nada (30/10/2026). */
  const reactivarTodas = async () => {
    setOcupada("todas");
    const elegidas = alertas.filter((x) => !x.activa && reactivable(x) && !apartadas.has(x.id));
    let hechas = 0;
    for (const a of elegidas) {
      if (await guardar({ ...a, activa: true })) hechas += 1;
    }
    setOcupada(null);
    if (hechas > 0) {
      const gente = new Set(elegidas.flatMap((a) => a.destinatarios.map((d) => d.trim().toLowerCase()).filter(Boolean))).size;
      const primera = elegidas
        .map((a) => saldriaSiSeReactiva(a, partidos, new Date())?.cuando)
        .filter((d): d is Date => Boolean(d))
        .sort((x, y) => x.getTime() - y.getTime())[0];
      aviso.exito(
        hechas === 1 ? "1 tarea reactivada" : `${hechas} tareas reactivadas`,
        [primera ? `la primera sale ${cuandoAviso(primera)}` : "", personas(gente)].filter(Boolean).join(" a "),
      );
    }
    setConfirmaReactivar(false);
    setApartadas(new Set());
  };

  /* 20/11/2026 (ronda 7, análisis): «Revisar y reactivar» deja elegir cuáles; las desmarcadas se quedan silenciadas. */
  const [apartadas, setApartadas] = useState<Set<string>>(new Set());

  /* «Reactivar todas» pregunta antes, con qué tareas y a quién (30/10/2026):
     de un toque volvían a salir correos a varias personas. */
  const [confirmaReactivar, setConfirmaReactivar] = useState(false);

  const todasSilenciadas = !cargando && !fallo && alertas.length > 0 && !alertas.some((a) => a.activa);

  const resumen = (() => {
    const vivas = alertas.filter((a) => a.activa);

    if (vivas.length === 0) return null;

    const proxima =
      vivas
        .filter((a) => {
          const t = new Date(a.proximoEnvio).getTime();

          return Number.isFinite(t) && ahora > 0 && t >= ahora;
        })
        .sort((a, b) => a.proximoEnvio.localeCompare(b.proximoEnvio))[0] ?? null;

    return { activas: vivas.length, proxima };
  })();

  /*
  | Cuántas se pueden reactivar y cuántas están caducadas (30/10/2026): el
  | aviso decía «Las 4 tareas están silenciadas» y la lista enseñaba 3
  | silenciadas y 1 caducada. La regla es la de la lista (`ListaAlertas`).
  */
  const reactivable = (a: Alerta) => {
    if (ahora === 0) return true;

    if (saldriaSiSeReactiva(a, partidos, new Date(ahora))) return true;

    const t = new Date(a.proximoEnvio).getTime();

    return Number.isFinite(t) && t > ahora;
  };
  const nSilenciadas = alertas.filter((a) => !a.activa && reactivable(a)).length;
  /* 17/11/2026 (ronda 20, fútbol): las caducadas se cuentan en el aviso de arriba, que al pie no se veían. */
  const nCaducadas = ahora > 0 ? alertas.filter((a) => !a.activa && !reactivable(a)).length : 0;

  /* A cuántas personas distintas avisarían las que se pueden reactivar. */
  const personasAlReactivar = new Set(
    alertas
      .filter((a) => !a.activa && reactivable(a))
      .flatMap((a) => a.destinatarios.map((d) => d.trim().toLowerCase()).filter(Boolean)),
  ).size;

  /* Si todas están silenciadas: la que saldría antes al reactivarlas. */
  const primeraAlReactivar = (() => {
    if (ahora === 0) return null;

    const salidas = alertas
      .map((a) => ({ a, s: saldriaSiSeReactiva(a, partidos, new Date(ahora)) }))
      .filter((x): x is { a: Alerta; s: { cuando: Date; dias: number } } => Boolean(x.s))
      .sort((x, y) => x.s.cuando.getTime() - y.s.cuando.getTime());

    return salidas[0]
      ? { titulo: salidas[0].a.titulo.trim(), cuando: salidas[0].s.cuando, partido: partidoDeLaSalida(salidas[0].s.cuando, salidas[0].s.dias, partidos) }
      : null;
  })();
  /* 27/11/2026 (marketing, ronda 9): la jornada de las silenciadas, para que el titular sea la acción («3 recordatorios de la J15 silenciados»). */
  const jornadaSilenciadas = primeraAlReactivar?.partido?.jornada ? `J${primeraAlReactivar.partido.jornada}` : "";

  return (
    <div className="space-y-4">
      {/* --------------------- MOTOR CAÍDO --------------------- */}

      {motorCaido && (
        <div className="flex items-start gap-3 rounded-3xl bg-amber-500/10 px-4 py-3.5">
          <TriangleAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
            aria-hidden
          />

          <div className="min-w-0 text-[13px] leading-relaxed text-amber-200">
            <p className="font-semibold">El motor de envío no responde.</p>

            <p className="mt-1 text-amber-200/80">
              Puedes seguir usando la pantalla, pero no saldrá ningún correo
              hasta instalar el Apps Script de las alertas en la hoja. Los pasos
              están en <code>scripts/apps-script/README.md</code>.
            </p>

            <p className="mt-1.5 text-amber-300/60">{motorCaido}</p>
          </div>
        </div>
      )}

      {/* -------------------- SIN DISPARADOR -------------------- */}

      {/*
      | El fallo silencioso del montaje.
      |
      | Con la hoja contestando, todo aparenta ir bien: se guarda, se lista y
      | «enviar ahora» manda el correo, porque eso lo dispara la propia
      | petición. Lo que no existe es quien repase el calendario, así que
      | ninguna alarma programada suena — y hasta ahora no había forma de
      | notarlo desde la pantalla, sólo esperar un aviso que no llegaba.
      */}
      {!motorCaido && disparador === false && (
        <div className="flex items-start gap-3 rounded-3xl bg-amber-500/10 px-4 py-3.5">
          <TriangleAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
            aria-hidden
          />

          <div className="min-w-0 text-[13px] leading-relaxed text-amber-200">
            <p className="font-semibold">
              Nadie está repasando el calendario.
            </p>

            <p className="mt-1 text-amber-200/80">
              La hoja guarda las tareas y «Enviar ahora» funciona, pero{" "}
              <b>las alarmas programadas no van a sonar</b>: falta el disparador
              horario. Se pone en un minuto desde el editor de la hoja
              —Extensiones ▸ Apps Script—, eligiendo la función{" "}
              <code>instalarDisparadorDeAlertas</code> y pulsando Ejecutar.
              El paso 3 de <code>scripts/apps-script/README.md</code> lo cuenta
              entero.
            </p>
          </div>
        </div>
      )}

      {/* ------------------------ HOY ------------------------ */}

      {/*
      | 20/11/2026 (ronda 7, análisis y fútbol): el día de partido la pantalla
      | saltaba a la semana siguiente sin decir nada del de hoy. Una línea con
      | hoy —y su partido si lo hay— y cuántas alertas salen hoy, con enlace a
      | «Tu día» en la portada.
      */}
      {pantalla && ahora > 0 && !cargando && !fallo
        ? (() => {
            const clave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            const hoy = new Date(ahora);
            const deHoy = partidos.find((p) => String(p.cuando).slice(0, 10) === clave(hoy)) as (PartidoParaAlerta & Partial<PartidoCastilla>) | undefined;
            const nuestro = deHoy && deHoy.local && deHoy.visitante ? comoNuestro(deHoy as PartidoCastilla) : null;
            const salenHoy = alertas.filter((a) => a.activa && a.proximoEnvio && !Number.isNaN(new Date(a.proximoEnvio).getTime()) && clave(new Date(a.proximoEnvio)) === clave(hoy)).length;
            const fecha = hoy.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "");

            /* 27/11/2026 (jueces): sin partido hoy y sin nada que salga, el panel de estado de debajo ya lo dice con «Hoy»: una franja, no dos. */
            if (salenHoy === 0 && !nuestro && !resumen && alertas.length > 0) return null;

            return (
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-[13.5px] leading-snug text-white/75">
                <CalendarCheck className="h-4 w-4 shrink-0 text-[#C8A96B]" aria-hidden />
                <span className="min-w-0">
                  <b className="font-semibold text-white/90">
                    Hoy, {fecha}
                    {nuestro ? ` · ${nuestro.jornada ? `J${nuestro.jornada} ` : ""}${nuestro.lado === "casa" ? "vs" : "en"} ${nuestro.rival}` : ""}
                  </b>
                  {": "}
                  {salenHoy === 0 ? "ninguna alerta sale hoy" : salenHoy === 1 ? "sale 1 alerta hoy" : `salen ${salenHoy} alertas hoy`}
                </span>
                <Link href="/" className="inline-flex min-h-9 items-center gap-1 font-semibold text-[#C8A96B] underline-offset-4 hover:underline">
                  Tu día, en la portada
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </Link>
              </p>
            );
          })()
        : null}

      {/* ---------------------- RESUMEN ------------------------ */}

      {/* Lo que dice la pantalla en cinco segundos. Sin alertas con fecha, no sale. */}
      {!cargando && !fallo && !resumen && alertas.length > 0 && (
        /*
        | 10/11/2026 (análisis y marketing): un panel de estado con una frase y
        | una sola acción principal. El recuento por tipo ya lo dan los
        | títulos de «Silenciadas (3)» y «Caducadas (1)», debajo.
        */
        /* 17/11/2026 (fútbol): es lo único urgente de la pantalla; con borde, icono y titular, no el mismo peso que el resto. */
        /*
        | 20/11/2026 (ronda 4, los tres jueces): un solo estado, en neutro y
        | sin el titular de alarma («Ahora no sale ningún correo»): cuántas
        | están silenciadas, cuántos correos saldrían a cuántas personas y
        | cuándo el primero. Sin repetir el nombre de la primera tarea, que ya
        | está en su tarjeta.
        */
        pantalla ? (
          /*
            17/12/2026 (estilo visual común, los tres jueces): en la pantalla, el
            estado es un bloque del kit: Anillo (salen / con fecha), un titular de
            una línea con la cifra, Pastillas de estado y un solo botón en oro.
            Lo que explica (qué son, cuándo sale la primera, las caducadas), al ⓘ.
          */
          (() => {
            const activas = alertas.filter((a) => a.activa).length;
            const total = activas + nSilenciadas;
            const fechaHoy = ahora > 0 ? new Date(ahora).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "") : "";
            /*
              27/12/2026 (marketing): «hoy no sale ninguno» confundía (ninguno tocaba hoy).
              La cifra, el día en que saldrían y la hora del primero: «3 correos del jue 31
              silenciados · el primero saldría a las 06:15».
            */
            const diasSilenciadas = new Set(
              ahora > 0
                ? alertas
                    .filter((a) => !a.activa && reactivable(a))
                    .map((a) => saldriaSiSeReactiva(a, partidos, new Date(ahora))?.cuando)
                    .filter((d): d is Date => Boolean(d))
                    .map((d) => d.toDateString())
                : [],
            ).size;
            const diaPrimera = primeraAlReactivar
              ? primeraAlReactivar.cuando.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }).replace(/\./g, "").replace(",", "")
              : "";
            const horaPrimera = primeraAlReactivar ? primeraAlReactivar.cuando.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "";
            const titular =
              nSilenciadas > 0
                ? `${nSilenciadas === 1 ? "1 correo" : `${nSilenciadas} correos`}${diaPrimera ? ` ${diasSilenciadas > 1 ? "desde el" : "del"} ${diaPrimera}` : jornadaSilenciadas ? ` de la ${jornadaSilenciadas}` : ""} ${nSilenciadas === 1 ? "silenciado" : "silenciados"}${horaPrimera ? ` · ${nSilenciadas === 1 ? "saldría" : "el primero saldría"} a las ${horaPrimera}` : ""}`
                : fechaHoy
                  ? `Hoy, ${fechaHoy}: no sale ningún correo`
                  : "No sale ningún correo";
            return (
              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5">
                <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                  {/* 27/12/2026 (marketing): con 0 que salen, el anillo «0/3» repetía titular y pastilla; sólo sale si alguno sale. */}
                  {total > 0 && activas > 0 ? (
                    <Anillo pct={(activas / total) * 100} color={ORO_CP} dentro={`${activas}/${total}`} etiqueta={`${activas} de ${total} correos con fecha salen`} />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Estado de los correos</h2>
                      <InfoTip etiqueta="Cómo se lee el estado de los correos">
                        Recordatorios que salen solos por correo, aunque no tengas la app abierta, hasta que los silencies. El anillo: cuántos de los correos con fecha van a salir.
                        {primeraAlReactivar ? ` Si las reactivas, la primera sale ${cuandoRelativo(primeraAlReactivar.cuando, ahora)}.` : ""}
                        {nSilenciadas > 0 ? ` Reactivarlas manda ${nSilenciadas === 1 ? "1 correo" : `${nSilenciadas} correos`} a ${personasAlReactivar === 1 ? "1 persona" : `${personasAlReactivar} personas`}.` : " Las caducadas necesitan fecha nueva para volver a salir."}
                        {nCaducadas > 0 ? (nCaducadas === 1 ? " 1 caducada, al pie." : ` ${nCaducadas} caducadas, al pie.`) : ""}
                      </InfoTip>
                    </div>
                    <p className="mt-1 text-base font-semibold leading-snug text-white sm:text-lg">{titular}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {activas > 0 ? <Pastilla color={ESTADO.bien}>{`${activas} ${activas === 1 ? "sale" : "salen"}`}</Pastilla> : null}
                      {/* 27/12/2026 (marketing): la pastilla «3 silenciadas» repetía el titular. */}
                      {nCaducadas > 0 ? <Pastilla color={ESTADO.medio}>{`${nCaducadas} ${nCaducadas === 1 ? "caducada" : "caducadas"}`}</Pastilla> : null}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {nSilenciadas > 0 ? (
                    <button
                      type="button"
                      onClick={() => setConfirmaReactivar(true)}
                      disabled={ocupada !== null || comprobando}
                      title={`${nSilenciadas === 1 ? "1 correo" : `${nSilenciadas} correos`} a ${personasAlReactivar === 1 ? "1 persona" : `${personasAlReactivar} personas`}`}
                      className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-xl bg-[#C8A96B] px-4 text-[13.5px] font-semibold text-[#0B0F14] transition hover:brightness-110 disabled:opacity-40"
                    >
                      <BellRing className="h-4 w-4 shrink-0" aria-hidden />
                      {nSilenciadas === 1 ? "Revisar y reactivar la silenciada" : `Revisar y reactivar las ${nSilenciadas}`}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={abrirNueva}
                    className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-white/15 px-3 text-[13px] font-medium text-white/80 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    <Plus className="h-4 w-4" aria-hidden />
                    Nueva tarea con alerta
                  </button>
                </div>
              </section>
            );
          })()
        ) : (
        <div className="rounded-2xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-4 py-3.5 text-[14px] leading-relaxed text-white/80">
          {/*
            27/11/2026 (marketing, ronda 11): una sola frase, sin el «·» que
            quedaba colgando al partir la línea: «3 correos de la J15
            silenciados · hoy no sale ninguno». El texto fluye (no es flex) y
            el punto va pegado con un espacio duro.
          */}
          <p className="flex items-start gap-2 text-[15px] font-bold text-white/90">
            <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-[#C8A96B]" aria-hidden />
            <span className="min-w-0">
              {pantalla && nSilenciadas > 0
                ? `${nSilenciadas === 1 ? "1 correo" : `${nSilenciadas} correos`}${jornadaSilenciadas ? ` de la ${jornadaSilenciadas}` : ""} ${nSilenciadas === 1 ? "silenciado" : "silenciados"}`
                : pantalla && ahora > 0
                  ? `Hoy, ${new Date(ahora).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "")}: no sale ningún correo`
                  : "No sale ningún correo"}
              <span className="font-semibold text-white/80">
                {" · "}
                {/* 11/12/2026 (análisis): el próximo envío, en la primera línea (antes, en la segunda y en condicional). */}
                {pantalla && nSilenciadas > 0
                  ? primeraAlReactivar
                    ? `hoy no sale ninguno · si las reactivas, la primera sale ${cuandoRelativo(primeraAlReactivar.cuando, ahora)}`
                    : "hoy no sale ninguno"
                  : nSilenciadas > 0
                    ? `${nSilenciadas} ${nSilenciadas === 1 ? "silenciada" : "silenciadas"}`
                    : nCaducadas === 1
                      ? "1 caducada"
                      : `${nCaducadas} caducadas`}
              </span>
            </span>
          </p>
          <p className="mt-1">
            {nSilenciadas > 0 ? (
              <>
                {/* 27/11/2026 (fútbol, ronda 11): «3 correos a 4 personas» va sólo dentro del botón. */}
                {primeraAlReactivar && !pantalla ? (
                  <>
                    Si las reactivas, la primera sale{" "}
                    <b className="font-semibold text-white/90">{cuandoRelativo(primeraAlReactivar.cuando, ahora)}</b>.
                  </>
                ) : null}
              </>
            ) : (
              "Necesitan fecha nueva para volver a salir."
            )}
            {nCaducadas > 0 && nSilenciadas > 0 ? (
              <span>{nCaducadas === 1 ? " 1 caducada, al pie." : ` ${nCaducadas} caducadas, al pie.`}</span>
            ) : null}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
          {nSilenciadas > 0 ? (
          <button
            type="button"
            onClick={() => setConfirmaReactivar(true)}
            disabled={ocupada !== null || comprobando}
            className="inline-flex max-w-full items-center gap-2 rounded-2xl bg-[#C8A96B] px-4 py-2 text-left text-[13.5px] font-semibold leading-tight text-[#0B0F14] transition hover:brightness-110 disabled:opacity-40"
          >
            <BellRing className="h-4 w-4 shrink-0" aria-hidden />
            {/*
              20/11/2026 (ronda 5, marketing): a quién llega, en el propio botón.
              20/11/2026 (ronda 7, fútbol y análisis): en dos renglones para que
              no se corte a 390 px —«Revisar y reactivar las 3» y, debajo, los
              correos y las personas— y abre la lista para elegir cuáles.
            */}
            <span className="min-w-0">
              <span className="block">{nSilenciadas === 1 ? "Revisar y reactivar la silenciada" : `Revisar y reactivar las ${nSilenciadas}`}</span>
              <span className="block text-[12px] font-medium opacity-80">
                {`${nSilenciadas === 1 ? "1 correo" : `${nSilenciadas} correos`} a ${personasAlReactivar === 1 ? "1 persona" : `${personasAlReactivar} personas`}`}
              </span>
            </span>
          </button>
          ) : null}
          {/* 20/11/2026 (ronda 5, análisis): un solo botón principal; «Nueva tarea con alerta» baja al pie de la lista. */}
          {/* 27/11/2026 (análisis, ronda 9): y también aquí, en segundo plano, para que el vacío de la semana sea una acción. */}
          {pantalla ? (
            <button
              type="button"
              onClick={abrirNueva}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-white/20 px-3 text-[13px] font-medium text-white/80 transition hover:bg-white/[0.06] hover:text-white"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Nueva tarea con alerta
            </button>
          ) : null}
          {/* 27/11/2026 (fútbol, ronda 11): fuera «Tu día, en la portada»; ya está bajo el título de la página. */}
          </div>
        </div>
        )
      )}

      {!cargando && resumen && (
        <p className="rounded-2xl bg-[#C8A96B]/10 px-4 py-3 text-[13px] leading-relaxed text-white/70">
          <b className="font-semibold text-[#C8A96B]">
            {resumen.activas} {resumen.activas === 1 ? "alerta activa" : "alertas activas"}
          </b>
          {resumen.proxima && (
            <>
              {" · "}próximo aviso: {resumen.proxima.titulo},{" "}
              {fechaLegible(resumen.proxima.proximoEnvio)}
            </>
          )}
        </p>
      )}

      {/* ----------------------- NUEVA ------------------------- */}

      {/* Con el panel de estado a la vista, «Nueva tarea» va dentro de él. */}
      {!(!cargando && !fallo && !resumen && alertas.length > 0) && (
      <button
        type="button"
        onClick={abrirNueva}
        className={
          /* 29/10/2026: con todo silenciado el botón principal es «Reactivar todas»; el de nueva tarea baja de jerarquía. */
          todasSilenciadas
            ? "flex w-full items-center justify-center gap-2 rounded-2xl border border-white/15 px-4 py-3 text-sm font-medium text-white/80 transition hover:bg-white/[0.06] hover:text-white @3xl:inline-flex @3xl:w-auto"
            : "flex w-full items-center justify-center gap-2 rounded-2xl bg-[#C8A96B] px-4 py-3 text-sm font-semibold text-[#0B0F14] transition hover:brightness-110 @3xl:inline-flex @3xl:w-auto"
        }
      >
        <Plus className="h-4 w-4" aria-hidden />
        Nueva tarea con alerta
      </button>
      )}

      {/* ----------------------- LISTA ------------------------- */}

      {comprobando && (
        <p
          role="status"
          className="flex items-center gap-2 text-xs text-white/50"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          Esto es lo último que se vio. Comprobando con la hoja…
        </p>
      )}

      {cargando ? (
        <div
          role="status"
          aria-label="Cargando las tareas"
          className="space-y-3"
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-3xl border border-white/10 bg-white/[0.04]"
            />
          ))}

          <p className="text-center text-xs text-white/50">
            Pidiendo las tareas a la hoja. Si tarda, podrás reintentar.
          </p>
        </div>
      ) : fallo ? (
        <div className="rounded-3xl border border-dashed border-white/10 px-6 py-8 text-center">
          <p className="text-sm text-white/60">
            {fallo} Las tareas ya guardadas siguen en la hoja.
          </p>

          <button
            type="button"
            onClick={reintentar}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-[#C8A96B]/50 px-4 py-2 text-sm font-medium text-[#C8A96B] transition hover:bg-[#C8A96B]/10"
          >
            <RotateCw className="h-4 w-4" aria-hidden />
            Reintentar
          </button>
        </div>
      ) : (
        <>
        <SemanaDeAlertas
          alertas={alertas}
          partidos={partidos}
          ahora={ahora}
          agenda={agenda}
          /* 06/12/2026 (marketing, segunda vuelta): «Reactivar» en cada silenciada de la línea, con la misma pregunta (tarea y a quién). */
          onReactivar={(alerta) => void alternarActiva(alerta)}
          ocupada={ocupada}
          jornadas={jornadas}
        />
        <ListaAlertas
          alertas={alertas}
          comprobando={comprobando}
          onEditar={abrirExistente}
          onEnviarAhora={setAEnviar}
          onAlternarActiva={(alerta) => void alternarActiva(alerta)}
          onBorrar={(alerta) => void borrarConfirmada(alerta)}
          ocupada={ocupada}
          partidos={partidos}
          agenda={agenda}
          jornadas={jornadas}
        />
        {/* Con el panel de estado arriba, la nueva tarea va aquí, como acción secundaria. */}
        {!pantalla && !resumen && alertas.length > 0 ? (
          <button
            type="button"
            onClick={abrirNueva}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-[13px] font-medium text-white/75 underline decoration-white/30 underline-offset-4 transition hover:text-white"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Nueva tarea con alerta
          </button>
        ) : null}
        </>
      )}

      {/* ---------------------- DIÁLOGOS ----------------------- */}

      {editando && (
        <DialogoAlerta
          alerta={editando}
          agenda={agenda}
          esNueva={esNueva}
          partidos={partidos}
          onGuardar={(alerta) => guardar(conFechaDePartido(alerta, partidos))}
          onEnviarAhora={(alerta) => enviarAhora(alerta.id)}
          onCerrar={() => setEditando(null)}
        />
      )}

      {confirmaReactivar && (
        <div className="modal-veil fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Revisar y reactivar" onClick={() => setConfirmaReactivar(false)}>
          <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#11161D] p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-[16px] font-semibold text-white">Elige cuáles reactivar</p>
            <p className="mt-1 text-[13px] leading-relaxed text-white/60">Las que dejes sin marcar siguen silenciadas. Cada una vuelve a mandar su correo.</p>
            <ul className="mt-3 space-y-2">
              {alertas
                .filter((a) => !a.activa && reactivable(a))
                .map((a) => {
                  const sale = ahora > 0 ? saldriaSiSeReactiva(a, partidos, new Date(ahora)) : null;
                  const marcada = !apartadas.has(a.id);

                  return (
                    <li key={a.id}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 px-3 py-2.5 text-[13px] leading-snug text-white/75 hover:bg-white/[0.04]">
                        <input
                          type="checkbox"
                          checked={marcada}
                          onChange={() =>
                            setApartadas((s) => {
                              const n = new Set(s);
                              if (n.has(a.id)) n.delete(a.id);
                              else n.add(a.id);
                              return n;
                            })
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#C8A96B]"
                        />
                        <span className="min-w-0">
                          <b className="block font-semibold text-white/90">{tituloLegible(a.titulo.replace(/^RMCF\s*[-–—·:]\s*/i, ""))}</b>
                          {sale ? <span className="block">Sale <b className="font-semibold text-white/85">{cuandoRelativo(sale.cuando, ahora)}</b></span> : null}
                          <span className="block">A {nombresDestino(a.destinatarios, agenda, true)}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => setConfirmaReactivar(false)} className="min-h-10 rounded-full px-4 text-[13px] font-medium text-white/70 hover:bg-white/[0.06] hover:text-white">
                Cancelar
              </button>
              {(() => {
                const n = alertas.filter((a) => !a.activa && reactivable(a) && !apartadas.has(a.id)).length;

                return (
                  <button
                    type="button"
                    onClick={() => void reactivarTodas()}
                    disabled={n === 0 || ocupada === "todas"}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#C8A96B] px-4 text-[13px] font-semibold text-[#0B0F14] transition hover:brightness-110 disabled:opacity-40"
                  >
                    {ocupada === "todas" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <BellRing className="h-4 w-4" aria-hidden />}
                    {ocupada === "todas" ? "Reactivando…" : n === 1 ? "Reactivar 1" : `Reactivar ${n}`}
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(aEnviar)}
        title="Enviar el aviso ahora"
        description={
          aEnviar
            ? `«${aEnviar.titulo}» sale ya por correo a ${aEnviar.destinatarios.length} ${
                aEnviar.destinatarios.length === 1 ? "persona" : "personas"
              }.`
            : undefined
        }
        confirmLabel="Enviar"
        loadingLabel="Enviando…"
        loading={Boolean(aEnviar && ocupada === aEnviar.id)}
        onConfirm={() => aEnviar && void enviarSuelta(aEnviar)}
        onCancel={() => setAEnviar(null)}
      />
    </div>
  );
}

/** «el jue 31 a las 09:00», para los avisos al terminar. */
function cuandoAviso(d: Date) {
  const dia = d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }).replace(/\./g, "").replace(",", "");
  return `el ${dia} a las ${d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`;
}

function personas(n: number) {
  return n === 1 ? "1 persona" : `${n} personas`;
}

/** ¿Son la misma hora, al minuto? Lo que vuelve de la hoja puede venir con
 *  otros segundos o con el huso del script, y eso no es un cambio. */
function mismoMinuto(a: string, b: string) {
  const uno = new Date(a).getTime();
  const otro = new Date(b).getTime();

  if (!Number.isFinite(uno) || !Number.isFinite(otro)) return false;

  return Math.abs(uno - otro) < 60_000;
}

/**
 * Pone la fecha del próximo aviso cuando la alerta va a X días del partido.
 *
 * Se hace al guardar y no al vencer porque el motor de la hoja no tiene el
 * calendario: para él ésta es una alerta con una fecha y ya está. Lo que la
 * hace seguir al partido es que la app la recalcula cada vez que se abre esta
 * pantalla, que es a diario.
 *
 * Si no hay partido por delante se deja sin fecha: una alerta sin `proximoEnvio`
 * no se manda, que es mejor que mandarla en una fecha inventada.
 */
function conFechaDePartido(
  alerta: Alerta,
  partidos: PartidoParaAlerta[],
): Alerta {
  if (alerta.repeticion !== "partido") return alerta;

  /*
  | Sin calendario, no se toca la fecha.
  |
  | El calendario llega por su propia petición y tarda un momento; si alguien
  | guardaba en ese hueco, `proximoDesdeElPartido` no encontraba ningún partido
  | y la alerta se escribía con `proximoEnvio` vacío. El formulario ya la había
  | dado por buena porque TENÍA fecha, y el motor no manda las que no la
  | tienen: quedaba guardada y no sonaba nunca.
  */
  if (partidos.length === 0) return alerta;

  /* La hora que el usuario dejó puesta arriba, que es la que quiere. */
  const previa = new Date(alerta.proximoEnvio);

  const hora = Number.isNaN(previa.getTime())
    ? { horas: 9, minutos: 0 }
    : { horas: previa.getHours(), minutos: previa.getMinutes() };

  const cuando = proximoDesdeElPartido(
    partidos,
    alerta.diasAntesDelPartido ?? 2,
    hora,
    new Date(),
  );

  return { ...alerta, proximoEnvio: cuando ? cuando.toISOString() : "" };
}

/**
 * LA SEMANA DE LAS ALERTAS (17/11/2026, ronda 20; rehecha el 20/11/2026,
 * ronda 4, los tres jueces): una línea de tiempo con SÓLO los días que tienen
 * alguna tarea atada al partido —antes eran siete columnas y seis vacías— y
 * el partido al final. Cada pastilla lleva la hora a la que sale y abre su
 * tarjeta. La silenciada, con borde discontinuo y la campana tachada. Sale
 * también en el móvil (antes se escondía por debajo de 3xl).
 */
function SemanaDeAlertas({
  alertas,
  partidos,
  ahora,
  agenda = [],
  onReactivar,
  ocupada = null,
  jornadas = [],
}: {
  alertas: Alerta[];
  partidos: PartidoParaAlerta[];
  ahora: number;
  agenda?: ContactoAgenda[];
  onReactivar?: (alerta: Alerta) => void;
  ocupada?: string | null;
  /** La hoja RIVALES: da el ID con el que abren el plan y la pizarra ABP con el rival elegido. */
  jornadas?: JornadaRival[];
}) {
  const delPartido = alertas.filter((a) => a.repeticion === "partido");

  if (!delPartido.length) return null;

  const nombre = (a: Alerta) => tituloLegible(a.titulo.replace(/^RMCF\s*[-–—·:]\s*/i, ""));
  const diasDe = (a: Alerta) => Math.max(0, Math.round(a.diasAntesDelPartido ?? 2));

  /* Cuándo sale: la viva, su fecha; la silenciada, la que tendría al reactivarla. */
  const salida = (a: Alerta): Date | null => {
    if (a.activa) {
      const d = new Date(a.proximoEnvio);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return ahora > 0 ? saldriaSiSeReactiva(a, partidos, new Date(ahora))?.cuando ?? null : null;
  };
  const hora = (d: Date | null) => (d ? d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" }) : "");
  const dia = (d: Date | null) =>
    d ? d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "") : "";

  /*
  | 20/11/2026 (ronda 5, análisis y marketing): los siete días, de MD-6 al
  | partido, como el calendario de la portada, cada aviso en su día; y el
  | rótulo dice de qué partido es esa semana («J14 vs Rayo Majadahonda»), que
  | no tiene por qué ser el de hoy. En el móvil sólo salen los días con aviso
  | y el partido.
  */
  const clave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const primera = delPartido
    .map((a) => ({ a, s: salida(a) }))
    .filter((x): x is { a: Alerta; s: Date } => x.s !== null)
    .sort((x, y) => x.s.getTime() - y.s.getTime())[0];
  const diaPartido = (() => {
    if (!primera) return null;
    const d = new Date(primera.s.getTime());
    d.setDate(d.getDate() + diasDe(primera.a));
    d.setHours(12, 0, 0, 0);
    return d;
  })();
  const partido = diaPartido
    ? (partidos.find((p) => String(p.cuando).slice(0, 10) === clave(diaPartido)) as (PartidoParaAlerta & Partial<PartidoCastilla>) | undefined)
    : undefined;
  const nuestro = partido && partido.local && partido.visitante ? comoNuestro(partido as PartidoCastilla) : null;
  const rotulo = nuestro
    ? `${nuestro.jornada ? `J${nuestro.jornada} ` : ""}${nuestro.lado === "casa" ? "vs" : "en"} ${nuestro.rival}${diaPartido ? ` (${dia(diaPartido)})` : ""}`
    : "";

  /*
  | LA SEMANA DE AHORA, PRIMERO (27/11/2026, los tres jueces, ronda 9). El
  | viernes MD-2 de la J14, con los avisos de ese día ya pasados, la línea
  | saltaba a «Semana del siguiente partido · J15 vs Real Jaén» y chocaba con
  | la portada, que trabaja la J14. Si el próximo partido es anterior al de
  | los avisos, se dice: «J14 en Rayo Majadahonda: no queda ningún aviso por
  | salir» y, debajo, la semana siguiente con correos.
  */
  const hoyClave = ahora > 0 ? clave(new Date(ahora)) : "";
  const proximo = hoyClave
    ? ([...partidos]
        .filter((p) => String(p.cuando).slice(0, 10) >= hoyClave)
        .sort((a, b) => String(a.cuando).localeCompare(String(b.cuando)))[0] as (PartidoParaAlerta & Partial<PartidoCastilla>) | undefined)
    : undefined;
  const proximoNuestro = proximo && proximo.local && proximo.visitante ? comoNuestro(proximo as PartidoCastilla) : null;
  const saltaUno = Boolean(proximoNuestro && diaPartido && String(proximo?.cuando).slice(0, 10) < clave(diaPartido));
  const rotuloAhora =
    saltaUno && proximoNuestro && proximo
      ? `${proximoNuestro.jornada ? `J${proximoNuestro.jornada} ` : ""}${proximoNuestro.lado === "casa" ? "vs" : "en"} ${proximoNuestro.rival} (${dia(new Date(`${String(proximo.cuando).slice(0, 10)}T12:00:00`))})`
      : "";

  const maxDias = Math.max(6, ...delPartido.map(diasDe));
  const semana = Array.from({ length: maxDias + 1 }, (_, i) => maxDias - i);
  const fechaDe = (md: number) => {
    if (!diaPartido) return null;
    const d = new Date(diaPartido.getTime());
    d.setDate(d.getDate() - md);
    return d;
  };

  /*
  | 17/12/2026 (estilo visual común, fútbol: «el lunes 14 sale como MD-6 aquí y
  | como MD+2 en la portada»): la misma regla que la tira de la portada; los dos
  | días siguientes a un partido son MD+1 y MD+2 (si el próximo queda a más de
  | dos días); de ahí en adelante, la cuenta atrás MD-n.
  */
  const rotuloMD = (d: number) => {
    if (d === 0) return "MD";
    const f = fechaDe(d);
    if (f && d > 2) {
      for (const k of [1, 2]) {
        const antes = new Date(f.getTime());
        antes.setDate(antes.getDate() - k);
        if (partidos.some((p) => String(p.cuando).slice(0, 10) === clave(antes))) return `MD+${k}`;
      }
    }
    return `MD-${d}`;
  };

  /* Los días agrupados: cada día con avisos (y el del partido) va solo; los vacíos seguidos, juntos. */
  /* 11/12/2026 (fútbol y marketing: «el MD sin avisos ocupa media rejilla»): el día del partido sin avisos también va a la línea «Sin avisos», en su propio trozo. */
  const tramos = semana.reduce<{ vacios: boolean; dias: number[] }[]>((acc, d) => {
    const vacio = !delPartido.some((a) => diasDe(a) === d);
    const ultimo = acc[acc.length - 1];
    if (vacio && ultimo?.vacios && d !== 0 && !ultimo.dias.includes(0)) ultimo.dias.push(d);
    else acc.push({ vacios: vacio, dias: [d] });
    return acc;
  }, []);

  /* Los tramos vacíos, en una frase: «dom 6 – mié 9, vie 11» (con MD-n si no hay fecha). */
  const conAvisos = tramos.filter((t) => !t.vacios);
  const vaciosTexto = tramos
    .filter((t) => t.vacios)
    .map((t) => {
      const desde = t.dias[0];
      const hasta = t.dias[t.dias.length - 1];
      const f1 = dia(fechaDe(desde)) || `MD-${desde}`;
      const f2 = dia(fechaDe(hasta)) || `MD-${hasta}`;
      if (desde === 0) return `MD ${dia(fechaDe(0)) ?? ""}${nuestro ? ` ${nuestro.lado === "casa" ? "vs" : "en"} ${nuestro.rival}` : ""}`.replace(/\s+/g, " ").trim();
      return desde === hasta ? f1 : `${f1} – ${f2}`;
    })
    .join(", ");

  /* Lleva a la tarjeta, abriendo su grupo plegado si hace falta. */
  const abrir = (a: Alerta) => {
    const el = document.getElementById(`alerta-${a.id}`);
    if (!el) return;
    const grupo = el.closest("details");
    if (grupo && !grupo.open) grupo.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    /* 05/12/2026 (fútbol): y se resalta un momento, para ver cuál es entre las demás. */
    el.classList.add("ring-2", "ring-[#C8A96B]");
    window.setTimeout(() => el.classList.remove("ring-2", "ring-[#C8A96B]"), 2500);
  };

  return (
    <section aria-label="Las tareas atadas al partido, día a día">
      {/* 05/12/2026 (marketing): el aviso aparte «Esta semana · …: no queda ningún aviso» repetía el estado de arriba; ahora va en esta misma línea. */}
      <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-white/60">
        {rotulo ? (
          <>
            {/* 20/11/2026 (ronda 7, análisis): «Semana del siguiente partido» y la fecha de hoy, para que se vea que la de hoy ya no es esta. */}
            {rotuloAhora ? "Semana siguiente con avisos" : "Semana del próximo partido"} · <span className="normal-case tracking-normal text-white/85">{rotulo}</span>
            {/* 17/12/2026 (estilo visual común): la leyenda de la tira, al ⓘ. */}
            <InfoTip etiqueta="Cómo se lee la semana de las alertas">
              <span className="flex flex-col gap-1">
                <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[#C8A96B]" aria-hidden /> sale</span>
                <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full border border-[#C8A96B]" aria-hidden /> silenciada</span>
                <span>Toca un día para ir a su tarjeta. MD = día de partido; MD+1 y MD+2, los dos días después del anterior.</span>
              </span>
            </InfoTip>
            {ahora > 0 ? (
              <span className="normal-case tracking-normal text-white/60">
                {" · hoy "}
                {new Date(ahora).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "")}
              </span>
            ) : null}
            {rotuloAhora ? (
              /* 06/12/2026 (fútbol y marketing, segunda vuelta): sin paréntesis dentro de paréntesis y con enlace a esa semana en el microciclo (abre en el micro de hoy). */
              <span className="block normal-case tracking-normal font-medium text-white/65 [overflow-wrap:anywhere]">
                {`La de esta semana, ${rotuloAhora}, ya no tiene avisos por salir. `}
                <Link href="/microcycles" className="inline-flex min-h-9 items-center gap-0.5 font-semibold underline-offset-2 hover:underline" style={{ color: "var(--rmcf-gold-ink)" }}>
                  {`Ver la ${proximoNuestro?.jornada ? `J${proximoNuestro.jornada}` : "semana"} en el microciclo`}
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </Link>
              </span>
            ) : null}
          </>
        ) : (
          "La semana del partido · cuándo sale cada una"
        )}
      </p>
      {/* 06/12/2026 (marketing y fútbol, segunda vuelta): los días sin avisos, juntos en UNA línea, no columnas vacías; el ancho, para los que tienen. */}
      {/*
      | 14/12/2026 (análisis y marketing): la semana de un vistazo, MD-6 … MD,
      | con un punto por correo (relleno si sale, hueco si está silenciado).
      | Sustituye a la frase «Sin avisos: …», que queda para el lector de pantalla.
      */}
      <ol className="mb-3 grid grid-cols-7 gap-1" aria-label={vaciosTexto ? `Sin avisos: ${vaciosTexto}` : "La semana del partido"}>
        {semana.map((d) => {
          const del = delPartido.filter((a) => diasDe(a) === d);
          const f = fechaDe(d);
          const esPartido = d === 0;
          const esHoy = f && hoyClave ? clave(f) === hoyClave : false;
          return (
            <li key={d} className="min-w-0">
              <button
                type="button"
                disabled={!del.length}
                onClick={() => del[0] && abrir(del[0])}
                title={`${rotuloMD(d)}${f ? ` · ${dia(f)}` : ""} · ${del.length ? del.map((a) => `${nombre(a)}${a.activa ? "" : " (silenciada)"}`).join(", ") : "sin avisos"}`}
                className={`flex min-h-14 w-full min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-0.5 py-1.5 text-center transition ${
                  esPartido ? "border-[#C8A96B]/60 bg-[#C8A96B]/10" : del.length ? "border-white/20 bg-white/[0.04] hover:border-white/40" : "border-white/[0.08]"
                } ${esHoy ? "ring-2 ring-white/60" : ""}`}
              >
                <span className={`font-mono text-[11px] font-bold uppercase leading-none tracking-[0.02em] ${esPartido ? "text-[#C8A96B]" : "text-white/70"}`}>{rotuloMD(d)}</span>
                {/* 17/12/2026 (estilo visual común): hoy, dicho y no sólo con el aro. */}
                <span className={`text-[11px] leading-none ${esHoy ? "font-bold uppercase text-white" : "text-white/60"}`}>{esHoy ? "hoy" : f ? f.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }).replace(/\./g, "").replace(",", "") : ""}</span>
                {/* 27/12/2026 (análisis): el número bajo cada día (relleno = salen, hueco = silenciados); «0» tenue si no hay ninguno. */}
                {(() => {
                  const salen = del.filter((a) => a.activa).length;
                  const mudos = del.length - salen;
                  if (!del.length) return <span className="font-mono text-[12px] leading-none tabular-nums text-white/35">0</span>;
                  return (
                    <span className="flex flex-wrap items-center justify-center gap-x-1 font-mono text-[12px] font-bold leading-none tabular-nums text-white/85">
                      {salen ? <span className="inline-flex items-center gap-0.5"><span className="inline-block h-2 w-2 rounded-full bg-[#C8A96B]" aria-hidden />{salen}</span> : null}
                      {mudos ? <span className="inline-flex items-center gap-0.5"><span className="inline-block h-2 w-2 rounded-full border border-[#C8A96B]" aria-hidden />{mudos}</span> : null}
                    </span>
                  );
                })()}
              </button>
            </li>
          );
        })}
      </ol>
      {/* 27/12/2026 (análisis): la tira, dicha en palabras: «3 silenciados el jue 31 (MD-2) · el resto de días, 0». */}
      {(() => {
        const partes = semana
          .map((d) => {
            const del = delPartido.filter((a) => diasDe(a) === d);
            if (!del.length) return "";
            const salen = del.filter((a) => a.activa).length;
            const mudos = del.length - salen;
            const cifras = [salen ? `${salen} ${salen === 1 ? "sale" : "salen"}` : "", mudos ? `${mudos} ${mudos === 1 ? "silenciado" : "silenciados"}` : ""].filter(Boolean).join(" y ");
            const f = fechaDe(d);
            return `${cifras} ${f ? `el ${f.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }).replace(/\./g, "").replace(",", "")} ` : ""}(${rotuloMD(d)})`;
          })
          .filter(Boolean);
        return partes.length ? (
          <p className="-mt-1.5 mb-3 text-[12.5px] leading-snug text-white/65">
            {partes.join(" · ")}
            {partes.length < semana.length ? " · el resto de días, 0" : ""}
          </p>
        ) : null;
      })()}
      {/* 14/12/2026 (los tres jueces): lo que completan estos correos, con el rival ya elegido. */}
      {nuestro ? (
        /*
          27/12/2026 (análisis y fútbol, sigue de la ronda anterior): todo con el rival ya
          elegido (enlacesDelRival, como en /general), «Su balón parado» y «Pizarra ABP»
          a la vista y el resto en «Más ▾»; «Mis tareas» abre la pestaña (/?tareas=1).
        */
        (() => {
          const fechaMD = diaPartido ? clave(diaPartido) : undefined;
          const delRival = enlacesDelRival(jornadas, nuestro.rival, fechaMD);
          const de = (texto: string) => delRival.find((e) => e.texto === texto)?.href;
          const idFila = buscaJornada(jornadas, { rival: nuestro.rival, fecha: fechaMD })?.id ?? "";
          const pizarra = idFila ? `/abp-pizarra?rival=${encodeURIComponent(idFila)}` : "/abp-pizarra";
          const balon = de("Su balón parado") ?? `/scout-rival-abp?equipo=${encodeURIComponent(nuestro.rival)}`;
          const jn = nuestro.jornada ? `J${nuestro.jornada}` : "";
          const claseBoton =
            "inline-flex min-h-10 items-center gap-1 rounded-xl border border-white/15 bg-white/[0.03] px-3 text-[13px] font-semibold text-white/85 transition hover:bg-white/[0.06] hover:text-white";
          return (
            <nav aria-label={`Preparar ${nuestro.rival}`} className="mb-3 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">{`Preparar ${nuestro.rival}`}</span>
              <Link href={balon} className={claseBoton}>
                Su balón parado
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden />
              </Link>
              <Link href={pizarra} className={claseBoton}>
                Pizarra ABP
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden />
              </Link>
              <Desplegable etiqueta={`Más para preparar ${jn || nuestro.rival}`.trim()} boton={<>Más ▾</>} lado="izquierda" ancho={260}>
                {(cierra) => (
                  <ul className="grid gap-0.5">
                    {[
                      { href: de("Ficha del rival") ?? `/rivals?equipo=${encodeURIComponent(nuestro.rival)}`, texto: `Ficha del ${nuestro.rival}` },
                      { href: de("Plan de partido") ?? "/match-preparation", texto: jn ? `Plan de partido ${jn}` : "Plan de partido" },
                      { href: de("Sus goles en vídeo") ?? "", texto: "Sus goles en vídeo" },
                      { href: "/microcycles?informe=previa", texto: jn ? `Informe previa ${jn}` : "Informe previa" },
                      { href: "/?tareas=1", texto: "Mis tareas" },
                    ]
                      .filter((e) => e.href)
                      .map((e) => (
                        <li key={e.texto}>
                          <Link href={e.href} onClick={cierra} role="menuitem" className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2.5 text-[13px] font-medium text-white/85 hover:bg-white/[0.06] hover:text-white">
                            {e.texto}
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden />
                          </Link>
                        </li>
                      ))}
                  </ul>
                )}
              </Desplegable>
            </nav>
          );
        })()
      ) : null}
      {/* 20/11/2026 (ronda 7, análisis y marketing): los días con avisos, el doble de anchos (las horas se partían, «06:1 / 5»). */}
      <ol
        className="grid grid-cols-1 items-start gap-1.5 @3xl:[grid-template-columns:var(--columnas)]"
        /* 27/11/2026 (jueces): los días sin alertas, franja estrecha con la fecha; el ancho, para los que tienen. */
        /* 27/11/2026 (fútbol, ronda 11): y los días seguidos sin avisos, juntos en UNA franja baja («MD-6 a MD-3»), sin estirarse al alto del día con avisos. */
        style={{ "--columnas": conAvisos.map(() => "minmax(0,1fr)").join(" ") } as React.CSSProperties}
      >
        {conAvisos.map((t) => {
          const d = t.dias[0];
          const del = delPartido
            .filter((a) => diasDe(a) === d)
            .sort((x, y) => (salida(x)?.getTime() ?? Infinity) - (salida(y)?.getTime() ?? Infinity));
          const fecha = dia(fechaDe(d) ?? (del[0] ? salida(del[0]) : null));
          const esPartido = d === 0;

          return (
            <li
              key={d}
              /* 01/12/2026 (S23): el mismo radio, borde y fondo que las tarjetas de «Silenciadas». */
              className={`min-w-0 rounded-3xl border p-3 ${
                esPartido ? "border-[#C8A96B]/50 bg-[#C8A96B]/10" : del.length ? "border-white/10 bg-white/[0.03]" : "hidden border-white/[0.06] @3xl:block"
              }`}
            >
              <p className={`text-[12px] font-bold uppercase tracking-[0.08em] ${esPartido ? "text-[#C8A96B]" : del.length ? "text-white/75" : "text-white/50"}`}>
                {rotuloMD(d)}
                {fecha ? <span className="ml-1.5 font-semibold normal-case tracking-normal text-white/60">{fecha}</span> : null}
              </p>
              {esPartido && nuestro ? (
                <p className="mt-1 text-[12.5px] font-semibold leading-tight text-white/85">{`${nuestro.lado === "casa" ? "vs" : "en"} ${nuestro.rival}`}</p>
              ) : null}
              {/* 27/12/2026 (fútbol): con un solo día de avisos, sus tarjetas en rejilla de tres desde lg (antes, tres filas casi vacías a todo el ancho). */}
              {del.length ? (
                <ul className={`mt-1.5 grid grid-cols-1 gap-1.5 ${conAvisos.length === 1 ? "@3xl:grid-cols-2 lg:grid-cols-3" : ""}`}>
                  {del.map((a) => (
                    /* 11/12/2026 (fútbol: «Reactivar parece de la tarjeta siguiente»): dentro de su tarjeta, en la fila de la hora, a la derecha. */
                    <li key={a.id} className="relative min-w-0">
                      <button
                        type="button"
                        onClick={() => abrir(a)}
                        title={a.activa ? "Va a salir · abrir su tarjeta" : "Silenciada · abrir su tarjeta"}
                        className={`flex min-h-9 w-full min-w-0 flex-col items-start gap-0.5 rounded-xl px-2.5 py-1.5 text-left text-[13px] font-semibold leading-tight transition ${
                          a.activa
                            ? "bg-[#C8A96B] text-[#0B0F14] hover:brightness-110"
                            : "border border-dashed border-white/30 text-white/70 hover:border-white/50 hover:text-white/85"
                        }`}
                      >
                        {/* La hora, entera y en negrita, en su renglón; el título debajo; y a quién llega, con sus iniciales. */}
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          {a.activa ? <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden /> : <BellOff className="h-3.5 w-3.5 shrink-0" aria-hidden />}
                          {hora(salida(a)) ? <b className="font-mono font-bold tabular-nums">{hora(salida(a))}</b> : null}
                        </span>
                        <span className="min-w-0 [overflow-wrap:anywhere]">{nombre(a)}</span>
                        {(() => {
                          const d = listaDestino(a.destinatarios, agenda);
                          /* 27/11/2026 (marketing, ronda 9): las iniciales no se entendían; el nombre de pila, y el completo al pasar o tocar. */
                          /* 27/11/2026 (marketing, ronda 11): «+1» no decía nada; «1 externo», y la letra a 12 px. */
                          /* 06/12/2026 (marketing, segunda vuelta): «1 externo» no decía quién; el correo (lo de antes de la @), y entero al pasar. */
                          const quienes = [...d.nombres.map((n) => n.split(/\s+/).filter(Boolean)[0] ?? ""), ...d.correos.map((c) => c.split("@")[0])];
                          const enteros = [...d.nombres, ...d.correos];

                          return quienes.length ? (
                            <span className="mt-0.5 flex flex-wrap gap-1" aria-label={`A ${enteros.join(", ")}`}>
                              {quienes.map((q, i) => (
                                <span key={i} className="inline-flex h-5 min-w-5 max-w-full items-center justify-center truncate rounded-full border border-current px-1.5 text-[12px] font-semibold opacity-85" title={enteros[i]}>
                                  {q}
                                </span>
                              ))}
                            </span>
                          ) : null;
                        })()}
                        {a.activa ? null : <span className="sr-only">(silenciada)</span>}
                      </button>
                      {/* 27/12/2026 (fútbol y análisis): debajo, dónde se hace la tarea (dondeSeHace, como en su ficha) y «Reactivar» escrito. */}
                      {(() => {
                        const donde = dondeSeHace(a, nuestro?.rival ?? "");
                        const reactivar = !a.activa && onReactivar && salida(a);
                        if (!donde && !reactivar) return null;
                        return (
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                            {donde ? (
                              <Link href={donde.href} className="inline-flex min-h-9 min-w-0 items-center gap-0.5 text-[12.5px] font-semibold underline-offset-2 hover:underline" style={{ color: "var(--rmcf-gold-ink)" }}>
                                <span className="min-w-0 [overflow-wrap:anywhere]">{donde.texto}</span>
                                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
                              </Link>
                            ) : null}
                            {reactivar ? (
                              <button
                                type="button"
                                onClick={() => onReactivar(a)}
                                disabled={ocupada !== null}
                                title={`Reactivar «${nombre(a)}»`}
                                className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#C8A96B]/50 px-3 text-[12.5px] font-semibold text-white/85 transition hover:bg-[#C8A96B]/10 disabled:opacity-40"
                              >
                                <BellRing className="h-4 w-4 shrink-0" aria-hidden />
                                Reactivar
                              </button>
                            ) : null}
                          </div>
                        );
                      })()}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** El partido al que va atada una salida («cuándo» + los días antes), como lo cuenta la portada. */
function partidoDeLaSalida(cuando: Date, dias: number, partidos: PartidoParaAlerta[]) {
  const d = new Date(cuando.getTime());
  d.setDate(d.getDate() + dias);
  const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const p = partidos.find((x) => String(x.cuando).slice(0, 10) === k) as (PartidoParaAlerta & Partial<PartidoCastilla>) | undefined;

  return p && p.local && p.visitante ? comoNuestro(p as PartidoCastilla) : null;
}
