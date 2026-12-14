/*
| DE LA CONCLUSIÓN A LA TAREA DEL MICROCICLO (14/12/2026, jueces, tercera vuelta)
|
| «Ver la tarea en el microciclo» llevaba a /abp-microciclo sin nada elegido.
| Ahora la conclusión de ABP a favor, en contra y saque de banda dice qué
| aspecto toca y el microciclo abre la tarea ya creada en la semana
| (`?aspecto=…&lado=…`, que lee app/abp-microciclo). Sólo se enseña con
| «Qué entrenar y microciclo» encendido: lo decide quien la pinta.
*/

import { ASPECTOS, type AbpLado, type AspectoKey } from "@/lib/abp/microciclo";

/** El aspecto del microciclo que nombra un texto de conclusión («Córner rinde menos…»). */
export function aspectoDeTexto(texto: string): AspectoKey | null {
  const t = texto.toLocaleLowerCase("es-ES");
  if (/c[oó]rner/.test(t)) return /corto|indirect/.test(t) ? "corner-indirecto" : "corner-directo";
  if (/falta lateral/.test(t)) return /indirect|corto/.test(t) ? "falta-lateral-indirecta" : "falta-lateral-directa";
  if (/falta (frontal|directa)|a porter[ií]a/.test(t)) return "falta-directa-porteria";
  if (/penalti/.test(t)) return "penalti";
  return null;
}

/** El enlace al microciclo con la tarea pedida; sin aspecto reconocible, sólo el microciclo. */
export function enlaceTareaAbp(aspecto: AspectoKey | null, lado: AbpLado): { href: string; rotulo: string } {
  const a = aspecto ? ASPECTOS.find((x) => x.key === aspecto) : undefined;
  if (!a) return { href: "/abp-microciclo", rotulo: "Ver la semana en el microciclo" };
  return {
    href: `/abp-microciclo?aspecto=${encodeURIComponent(a.key)}&lado=${lado}`,
    rotulo: `Crear tarea · ${a.label} ${lado}`,
  };
}
