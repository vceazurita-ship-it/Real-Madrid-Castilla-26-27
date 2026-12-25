"use client";

/**
 * LA SESIÓN DE YOUTUBE DEL ORDENADOR DEL CLUB (04/11/2026).
 *
 * Los subtítulos automáticos de los resúmenes oficiales sólo se dejan leer con
 * una cuenta dentro. De ellos sale el segundo exacto de cada acción a balón
 * parado («Ver el vídeo» salta ahí). La sesión vive en un perfil de Chrome
 * aparte (`.cache/chrome-youtube`) y la abre el analista una vez con el acceso
 * directo «YouTube · iniciar sesión» (`scripts\youtube-sesion.cmd`). Este
 * aviso lo escribe `scripts/abp-videos-youtube.mjs` en `mantenimiento:youtube`.
 */
import { AlertTriangle, Check } from "lucide-react";

import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import type { SesionYoutube as Sesion } from "@/lib/mantenimiento";

function cuando(iso?: string) {
  const t = Date.parse(iso ?? "");

  if (!Number.isFinite(t)) return "";

  return new Date(t).toLocaleString("es-ES", { timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** También lo usa el Resumen de Ajustes para la fila de YouTube. */
export const AVISO: Record<Exclude<Sesion["estado"], "ok">, string> = {
  caducada: "La sesión de YouTube ha caducado: abre «YouTube · iniciar sesión» y entra otra vez.",
  "sin-perfil": "Falta la sesión de YouTube: abre «YouTube · iniciar sesión» y entra una vez con tu cuenta.",
  comprobacion: "YouTube pide comprobar que no es un robot: abre «YouTube · iniciar sesión», haz la comprobación y cierra la ventana.",
  ocupado: "La ventana «YouTube · iniciar sesión» estaba abierta y no se ha podido leer nada: ciérrala cuando acabes.",
};

/**
 * 25/12/2026 (Ajustes en pestañas): bloque propio en «Plataformas y almacén»
 * (antes iba metido en el panel de Wyscout). `sesion` null = el script aún no
 * ha dejado el documento.
 */
export function SesionYoutube({ sesion }: { sesion: Sesion | null }) {
  /* El documento lo escribe un script: lo que no traiga no deja huecos («dentro ()», «Comprobado: .»). */
  const comprobado = cuando(sesion?.comprobadoEn);
  const bien = cuando(sesion?.bienEn);
  const ok = sesion?.estado === "ok";

  return (
    <Bloque
      id="youtube"
      titulo="Sesión de YouTube"
      frase={
        !sesion
          ? "Sin noticias del ordenador del club todavía"
          : ok
            ? `Dentro: los vídeos de ABP saltan al segundo de cada acción`
            : sesion.estado === "caducada"
              ? "Caducada: hay que volver a entrar"
              : sesion.estado === "sin-perfil"
                ? "Falta la sesión: hay que entrar una vez"
                : sesion.estado === "comprobacion"
                  ? "YouTube pide comprobar que no es un robot"
                  : "No se ha podido leer YouTube"
      }
      info="Los subtítulos automáticos de los resúmenes oficiales sólo se dejan leer con una cuenta dentro; de ellos sale el segundo exacto de cada acción a balón parado («Ver el vídeo» salta ahí). La sesión vive en un perfil de Chrome aparte del ordenador del club. Lo comprueba scripts/abp-videos-youtube.mjs."
      accion={
        sesion ? (
          <Pastilla color={ok ? ESTADO.bien : ESTADO.alto} titulo={comprobado ? `Comprobado ${comprobado}` : undefined}>
            {ok ? "Dentro" : "Hay que entrar"}
          </Pastilla>
        ) : undefined
      }
    >
      {!sesion ? (
        <p className="text-[12px] text-white/55">Lo deja el ordenador del club la primera vez que lee los resúmenes de YouTube.</p>
      ) : ok ? (
        <p className="flex items-start gap-1.5 text-[12px] leading-relaxed text-white/60">
          <Check size={13} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden />
          <span>
            {comprobado ? `Comprobado ${comprobado}` : "Comprobado"}
            {typeof sesion.leidos === "number" && sesion.leidos > 0 ? ` · ${sesion.leidos} resúmenes leídos en la última pasada` : ""}.
          </span>
        </p>
      ) : (
        <div className="text-[12px] leading-relaxed">
          <p className="flex items-start gap-1.5 text-white/80">
            <AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
            <span>{AVISO[sesion.estado as Exclude<Sesion["estado"], "ok">] ?? "No se ha podido leer YouTube con la sesión del ordenador del club: abre «YouTube · iniciar sesión» y entra otra vez."}</span>
          </p>

          <p className="mt-1.5 text-white/55">
            En el ordenador del club, doble clic en <code className="break-all text-white/70">scripts\youtube-sesion.cmd</code> (el acceso directo
            «YouTube · iniciar sesión» del escritorio). Se abre un Chrome aparte en YouTube: entra con tu cuenta y ciérralo. Mientras
            tanto «Ver el vídeo» abre el resumen entero.
            {bien ? ` Última vez dentro: ${bien}.` : ""}
            {comprobado ? ` Comprobado: ${comprobado}.` : ""}
          </p>
        </div>
      )}
    </Bloque>
  );
}
