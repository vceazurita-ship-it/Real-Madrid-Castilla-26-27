# Estilo visual de la plataforma

Nació en el área Condicional (16/12/2026: nota visual de los jueces 6,98 → 9,42) y desde el 17/12/2026 es el denominador común de todas las secciones, a petición del analista: «se entiende y visualiza muchísimo mejor… más usable, estilosa y funcional».

La idea en una línea: **cada bloque es un titular de una línea con la cifra clave y un gráfico; todo lo que explica va al ⓘ.**

## El kit: `components/ui/kit.tsx` (obligatorio)

| Pieza | Para qué |
|---|---|
| `Bloque` | Tarjeta de sección: título en versalitas mono oro + ⓘ + UNA frase de conclusión + el gráfico. `accion` para el botón de la esquina. |
| `InfoTip` | El ⓘ: reglas, bases, definiciones, «cómo se calcula», n y rangos. Se abre al pasar, enfocar o tocar. |
| `Heroe` | Cifra protagonista: etiqueta, número grande en Geist Mono, `Delta` y `Micro` (micrográfico de la serie). |
| `Micro` | Barras mini de la serie: el actual en oro, raya discontinua en la media de los otros. |
| `Delta` | ▲/▼ con %; neutro (gris) salvo que más sea claramente mejor o peor. |
| `Anillo` | Proporción de un vistazo (15/17, % logrado). |
| `Pastilla` | Estado o decisión: punto de color + texto en tinta. |
| `Segmentos` | El único estilo de filtro o selector. |
| `BarraBanda` | % frente a 100 con la banda normal sombreada. |
| `fondoCalor` | Celda de mapa de calor para tablas. |
| `Desplegable` | Menú de botón («⋯», «Ir a ▾», «PDF ▾»). |
| `FilaConFundido` | Fila que se desliza con fundido en el borde (chips, pestañas en móvil). |
| `ORO_CP`, `ESTADO` | Oro = lo nuestro / lo abierto; `ESTADO.*` sólo para estados. |

¿Falta una pieza común? Se añade al final de `kit.tsx`, no se inventa otro estilo en la pantalla.

## Las reglas de cada pantalla

1. **Titular de cada bloque**: una línea, ≤ 15 palabras, con la cifra clave. Nada de titulares de tres líneas.
2. **Texto explicativo al ⓘ** (o al `title` / `<title>` del SVG): reglas, bases, definiciones, notas de pie. Meta: ≤ 3 frases visibles por pantalla de escritorio fuera de los titulares.
3. **Lo que se puede dibujar, se dibuja**: tablas largas → mapa de calor o rejilla de fichas; listas de cifras → barras; proporciones → anillo; series → micrográfico.
4. **Cifras protagonistas en `Heroe`**, con su serie y su comparación con la media cuando la hay.
5. **Color con intención**: oro = lo nuestro / lo abierto; `ESTADO` sólo para estados; nunca texto de color sobre fondo claro (contraste ≥ 4,5 en modo día: texto en tinta, el color en el punto, el borde o el fondo suave).
6. **Acciones repetidas** → icono o menú «⋯», no tres botones con texto. Un solo botón principal en oro por pantalla.
7. **Nada se pierde**: lo que sale del flujo pasa al ⓘ o a un plegable. No se quitan datos, enlaces, filtros ni exportes; se les cambia la forma.
8. **Cada cifra dice su base** («7 de 14 por encima de lo suyo»), y la misma cifra se cuenta igual en todas las pestañas. Con muestra pequeña, `Pastilla` gris «tendencia».
9. **Móvil 390 px**: nada cortado ni desbordado (`min-w-0`, `w-full`, una columna por debajo de `lg`); carruseles con fundido; tablas con columna fija o fichas.
10. **Modo día es el de por defecto**: usa las clases que traduce `app/globals.css` (`text-white/NN`, `bg-white/[0.03]`, `border-white/10`, `bg-[#121820]`); un color inventado en `className` no se traduce.
11. **Cifras en `font-mono`** (Geist Mono) con `tabular-nums`.

Las herramientas de lienzo (pizarras, coding, sala de tele, montaje de vídeo) aplican el kit a su marco (cabecera, paneles, filtros), no al lienzo.

## Cómo se comprueba

`node scripts/agentes/captura-areas.cjs <grupo>` con el servidor en marcha y `node scripts/agentes/red.mjs areas --grupo <grupo> --forzar --enfoque "<revisión visual>"`: los tres jueces puntúan por pantalla (9 = producto tecnológico de élite que se entiende sin leer).
