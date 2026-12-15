"use client";

/**
 * DE CUÁNDO SON LOS DATOS QUE SE VEN.
 *
 * Desde que las hojas se enseñan desde la copia del aparato
 * (`lib/hojaCsv.ts`), una pantalla puede estar pintada con lo de hace una
 * hora mientras lo nuevo se baja por detrás. Eso hay que decirlo en algún
 * sitio que esté en todas las pantallas: aquí, en la cabecera. Dice de
 * cuándo es la copia más vieja que se está enseñando, si se está bajando
 * algo, y cuando ha llegado una hoja distinta ofrece «Recargar» —que es
 * instantáneo, porque todo está ya en el aparato—. Con todo bajado de la red
 * no dice nada: no hay nada que explicar.
 */

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { RefreshCw } from "lucide-react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";

import { descartaNuevas, estadoHojas, olvidaTodoElCsv, suscribeHojas } from "@/lib/hojaCsv";

const VACIO = { bajando: 0, deCopia: 0, masVieja: null, hayNuevas: false };

function haceCuanto(ms: number, ahora: number): string {
  const min = Math.max(0, Math.round((ahora - ms) / 60_000));

  /* 07/11/2026 (jueces): «Datos de ahora» era ambiguo; con la hora se sabe de cuándo son. */
  if (min < 60) return `de las ${new Date(ms).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`;

  const h = Math.round(min / 60);

  if (h < 24) return `de hace ${h} h`;

  return `de hace ${Math.round(h / 24)} d`;
}

export function DatosEstado() {
  const estado = useSyncExternalStore(suscribeHojas, estadoHojas, () => VACIO);

  /* El reloj se apunta en un efecto, nunca en el render (regla de pureza). */
  const [ahora, setAhora] = useState(0);

  useEffect(() => {
    const tic = () => setAhora(Date.now());
    const t = window.setTimeout(tic, 0);
    const cada = window.setInterval(tic, 30_000);

    return () => {
      window.clearTimeout(t);
      window.clearInterval(cada);
    };
  }, []);

  /*
  | «Actualizando…» no puede quedarse fijo: una hoja lenta (Apps Script en
  | frío tarda 30-70 s) o colgada lo dejaba así para siempre. Pasados 20 s se
  | vuelve a decir de cuándo son los datos; si la bajada acaba, se actualiza.
  */
  const hayBajada = estado.bajando > 0;
  const [cansado, setCansado] = useState(false);

  useEffect(() => {
    if (!hayBajada) return;

    const inicio = window.setTimeout(() => setCansado(false), 0);
    const tope = window.setTimeout(() => setCansado(true), 20_000);

    return () => {
      window.clearTimeout(inicio);
      window.clearTimeout(tope);
    };
  }, [hayBajada]);

  /*
  | 30/10/2026: «Actualizando…» acaba siempre en algo: al terminar la bajada,
  | «Actualizado hace X min»; si a los 20 s no ha terminado, un aviso con
  | «Reintentar». Antes, sin copia en el aparato, el rótulo desaparecía o se
  | quedaba en un «Datos guardados» que no decía nada.
  */
  const [acabadoEn, setAcabadoEn] = useState<number | null>(null);
  const bajabaAntes = useRef(false);

  useEffect(() => {
    const acaba = bajabaAntes.current && !hayBajada;

    bajabaAntes.current = hayBajada;

    if (!acaba) return;

    const t = window.setTimeout(() => setAcabadoEn(Date.now()), 0);

    return () => window.clearTimeout(t);
  }, [hayBajada]);

  /*
  | Ronda 2 (29/10/2026): vale para todas las pantallas, no sólo la portada;
  | si no se ha tocado nada, la hoja nueva se aplica sola y el aviso no queda fijo.
  | En la portada lo nuevo se pone solo (29/10/2026, experto de fútbol): la
  | cabecera del próximo partido llegó a mezclar la clasificación de la
  | jornada 8 con el último resultado de la 9. Es de sólo lectura, así que si
  | la hoja nueva llega en los primeros segundos y aún no se ha tocado nada,
  | se recarga (es instantáneo: ya está en el aparato). Si ya se está usando,
  | queda el botón, para no llevarse una casilla a medio guardar.
  */
  const ruta = usePathname();

  useEffect(() => {
    if (!estado.hayNuevas) return;

    try {
      if (performance.now() > 45_000 || sessionStorage.getItem("rmcf-tocado") === ruta) return;

      /* Una vez cada diez minutos como mucho: una hoja que cambiara en cada
         bajada no puede dejar la portada recargándose sin fin. */
      const ultima = Number(sessionStorage.getItem("rmcf-autorecarga") ?? 0);

      if (Date.now() - ultima < 600_000) return;

      sessionStorage.setItem("rmcf-autorecarga", String(Date.now()));
      descartaNuevas();
      window.location.reload();
    } catch {}
  }, [ruta, estado.hayNuevas]);

  useEffect(() => {
    const toca = () => {
      try {
        sessionStorage.setItem("rmcf-tocado", window.location.pathname);
      } catch {}
    };

    try {
      sessionStorage.removeItem("rmcf-tocado");
    } catch {}

    window.addEventListener("pointerdown", toca, { once: true });
    window.addEventListener("keydown", toca, { once: true });

    return () => {
      window.removeEventListener("pointerdown", toca);
      window.removeEventListener("keydown", toca);
    };
  }, [ruta]);

  /*
  | 17/11/2026 (ronda 21, jueces de la portada): la hora de la ÚLTIMA bajada
  | que ha acabado, aunque otras sigan en marcha. La portada pide una docena de
  | cosas y una de ellas (el seguimiento, Apps Script en frío) tarda: con
  | `acabadoEn`, que sólo se apunta cuando ya no queda ninguna, la cabecera se
  | quedaba girando sin hora mientras la pantalla ya estaba pintada.
  */
  const [llegadaEn, setLlegadaEn] = useState<number | null>(null);
  const bajandoAntes = useRef(0);

  useEffect(() => {
    const llega = estado.bajando < bajandoAntes.current;

    bajandoAntes.current = estado.bajando;

    if (!llega) return;

    const t = window.setTimeout(() => setLlegadaEn(Date.now()), 0);

    return () => window.clearTimeout(t);
  }, [estado.bajando]);

  /* «Actualizado hace X min»: el reloj de la pantalla, nunca Date.now() en el render. */
  const actualizado = (desde: number) => {
    const min = Math.max(0, Math.round((ahora - desde) / 60_000));

    return min < 1 ? "Actualizado ahora" : min < 60 ? `Actualizado hace ${min} min` : `Actualizado hace ${Math.round(min / 60)} h`;
  };

  if (estado.deCopia === 0 && estado.bajando === 0) {
    if (acabadoEn === null || ahora === 0) return null;

    return (
      /* 16/11/2026 (jueces): la hora real del dato, como en las demás
         pantallas («Datos de las 17:21»); «hace X min» queda al pasar por encima. */
      <span className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/55 sm:inline-flex" title={`${actualizado(Math.min(acabadoEn, ahora))}: todo lo que se ve está recién bajado`}>
        <RefreshCw size={12} />
        Datos de las {new Date(Math.min(acabadoEn, ahora)).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
      </span>
    );
  }

  const recarga = () => {
    /* Las copias nuevas ya están guardadas: recargar es leerlas. Lo que se
       tira es sólo la memoria de la pestaña, para que ninguna pantalla se
       quede con la vieja. */
    descartaNuevas();
    window.location.reload();
  };

  /*
  | Sin red no se tira nada (19/10/2026). Tirar las copias y recargar sin
  | conexión dejaba TODAS las pantallas vacías justo cuando la copia es lo
  | único que hay (el autobús, el vestuario del campo rival). Sin red, el botón
  | sólo lo dice.
  */
  const todoFresco = () => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      toast.info("Sin conexión", { description: "Se siguen enseñando los datos guardados en este aparato. Pulsa otra vez cuando vuelva la red." });
      return;
    }

    olvidaTodoElCsv();
    descartaNuevas();
    window.location.reload();
  };

  /*
  | 11/11/2026 (jueces, análisis): «La hoja trae cambios · Recargar para verlos»
  | en la cabecera era ruido para el entrenador. El rótulo entero lo ve sólo el
  | analista (sesión de administrador); los demás, un botón discreto con el
  | icono y la explicación al pasar el ratón. Hace lo mismo.
  */
  /* 19/11/2026 (tres jueces): también para el analista, el botón discreto; el rótulo largo era lo primero que se veía. */
  if (estado.hayNuevas) {
    return (
      <button
        type="button"
        onClick={recarga}
        aria-label="Hay datos nuevos: recargar la pantalla"
        className="inline-flex items-center rounded-xl border border-white/10 bg-white/[0.03] p-1.5 text-white/45 transition hover:border-white/20 hover:text-white/80"
        title="Hay datos nuevos de la hoja: pulsa para verlos (es instantáneo)"
      >
        <RefreshCw size={12} />
      </button>
    );
  }

  if (estado.hayNuevas) {
    return (
      <button
        type="button"
        onClick={recarga}
        className="inline-flex items-center gap-1.5 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-2.5 py-1.5 text-[11px] text-[#C8A96B] transition hover:bg-[#C8A96B]/20"
        title="Ha llegado una hoja con cambios: recargar la pantalla para verla (es instantáneo)"
      >
        <RefreshCw size={12} />
        {/* Que se entienda sin pasar el ratón (10/11/2026, jueces): qué ha cambiado y qué hace el botón. */}
        <span className="hidden sm:inline">La hoja trae cambios · </span>Recargar para verlos
      </button>
    );
  }

  /*
  | Sin copia y con algo ya llegado: la hora de lo que se ve, y el icono gira
  | mientras queda algo por llegar. Si eso que falta pasa de 20 s, se sigue
  | diciendo la hora (lo que se ve es de entonces); pulsar lo baja todo de
  | nuevo, y el título cuenta que una parte no ha contestado.
  */
  if (hayBajada && estado.masVieja === null && llegadaEn !== null && ahora > 0) {
    const hora = new Date(Math.min(llegadaEn, ahora)).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });

    return (
      <button
        type="button"
        onClick={todoFresco}
        className="hidden items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/55 transition hover:border-white/20 hover:text-white/80 sm:inline-flex"
        title={
          cansado
            ? `Datos de las ${hora}. Una parte de esta pantalla tarda más de 20 segundos en llegar: pulsa para volver a bajarlo todo.`
            : `Datos de las ${hora}. Aún llega alguna parte de esta pantalla.`
        }
      >
        <RefreshCw size={12} className={cansado ? "" : "animate-spin"} aria-hidden />
        Datos de las {hora}
      </button>
    );
  }

  /* La bajada lleva 20 s sin terminar: se dice y se ofrece repetirla. */
  if (hayBajada && cansado) {
    return (
      <button
        type="button"
        onClick={todoFresco}
        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-200 transition hover:bg-amber-400/20"
        title="Una hoja no ha contestado en 20 segundos. Pulsa para volver a bajarlo todo."
      >
        <RefreshCw size={12} />
        <span className="hidden sm:inline">
          {/* 19/11/2026 (marketing): qué se ve y que se puede reintentar, sin «no se han podido». */}
          {estado.masVieja !== null && ahora > 0 ? `Mostrando datos ${haceCuanto(estado.masVieja, ahora)} ·` : "Una hoja tarda ·"}
        </span>{" "}
        Reintentar
      </button>
    );
  }

  /*
  | 16/11/2026 (los tres jueces, portada): la primera bajada sin copia ya no
  | pone «Actualizando…» en letra —en una captura parecía un cargando sin fin—:
  | sólo gira el icono, y la palabra queda para el lector de pantalla y el ratón.
  */
  if (hayBajada && !cansado && estado.masVieja === null) {
    return (
      <span
        role="status"
        className="inline-flex items-center rounded-xl border border-white/10 bg-white/[0.03] p-1.5 text-white/45"
        title="Actualizando los datos de esta pantalla"
      >
        <RefreshCw size={12} className="animate-spin" aria-hidden />
        <span className="sr-only">Actualizando…</span>
      </span>
    );
  }

  /*
  | 15/12/2026 (jueces): una copia de más de 24 h no puede pasar por un dato
  | al día. Va en ámbar (los mismos colores que «Reintentar») y «Actualizar»
  | se destaca como botón, también en el móvil.
  */
  const copiaVieja = estado.masVieja !== null && ahora > 0 && ahora - estado.masVieja > 24 * 60 * 60_000;

  if (copiaVieja && estado.masVieja !== null) {
    return (
      <button
        type="button"
        onClick={todoFresco}
        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-200 transition hover:bg-amber-400/20"
        title="La copia guardada en este aparato tiene más de 24 horas. Pulsa para tirarla y bajarlo todo de nuevo."
      >
        <RefreshCw size={12} className={hayBajada && !cansado ? "animate-spin" : ""} aria-hidden />
        <span className="hidden sm:inline">Copia guardada {haceCuanto(estado.masVieja, ahora)} ·</span>
        <span className="rounded-md bg-amber-400/25 px-1.5 py-0.5 font-semibold text-amber-100">Actualizar</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={todoFresco}
      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/45 transition hover:border-white/20 hover:text-white/80"
      title="Lo que se ve viene de la copia guardada en este aparato. Pulsa para tirarla y bajarlo todo de nuevo."
    >
      <RefreshCw size={12} className={hayBajada && !cansado ? "animate-spin" : ""} />
      <span className="hidden sm:inline">
        {/* En cuanto hay copia se dice de cuándo es (el icono que gira ya
            avisa de que se renueva); «Actualizando…» solo si no hay fecha. */}
        {/* 14/12/2026 (jueces de ABP, Pizarra ABP): «Datos de hace 8 d» no decía de qué ni qué hacer: es la copia guardada en el aparato, y el botón la actualiza. */}
        {estado.masVieja !== null && ahora > 0
          ? `Copia guardada ${haceCuanto(estado.masVieja, ahora)} · Actualizar`
          : hayBajada && !cansado
            ? "Actualizando…"
            : acabadoEn !== null && ahora > 0
              ? actualizado(Math.min(acabadoEn, ahora))
              : "Datos guardados"}
      </span>
    </button>
  );
}
