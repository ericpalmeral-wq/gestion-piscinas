---
version: 1
slug: "src-app-app-html"
primary_target: "src/app/app.html"
related_targets: []
---

# GestiPool — app completa (Operate)

## Scope

Toda la aplicación autenticada (shell, inicio, piscinas, tareas, informes, presupuestos, libros, usuarios, ajustes, perfil) más login y página pública de piscina. Modo: Operate. Construcción en código (code-led).

## Audience and job

Técnicos en el móvil a pie de piscina (registrar parámetros, limpiezas, tareas, intervenciones en equipos) y administrador/gestor en escritorio (piscinas, informes, presupuestos, facturación). Ver PRODUCT.md.

## Direction contract

THESIS: El panel es el fondo del vaso: cada piscina, cada parámetro y cada equipo es una tesela de gresite cuyo color es su estado. Rechaza el panel SaaS gris de KPIs con un acento azul.

OWN-WORLD: Gresite vítreo de 2,5 cm con juntas blancas. Shell en turquesa profundo #0E6E78 con una línea de calle negra (#0B1F24) como trazo estructural; fondo agua clara #F4FAFA; tarjetas blancas; teselas aqua #7FD1D8 = correcto, ámbar = revisar, rojo = fuera de rango/vencido, gris pizarra = cerrada/inactiva. Turquesa solo para marca, navegación y acción primaria. Figtree como única familia, cifras tabulares. Radios pequeños (3–8 px), retícula de 8 px.

STORY: El técnico abre la app y ve sus piscinas como mosaico: lo rojo primero, toca, registra y vuelve. El gestor ve el estado de toda la cartera en una superficie, y de ahí baja a piscina, informe o presupuesto, que salen listos para enviar.

FIRST VIEWPORT: Escritorio: barra lateral turquesa (marca, navegación por rol) con línea de calle negra en su borde; cabecera de página con fecha y temporada actual; franja de avisos (revisiones vencidas, parámetros fuera de rango); mosaico de piscinas coloreadas por estado con leyenda; columna lateral con tareas/visitas de hoy. Acción primaria arriba a la derecha. Móvil: cabecera turquesa con línea de calle, mosaico de 4 columnas, barra inferior de navegación.

FORM: Gresite (candidato 1 de 7 de la lista propia, elegido como IMPECCABLE’S PICK). seed:a51b0b1a9f798b17. Disciplinas incorporadas de los descartados: verano/invierno como dos teselas fijas emparejadas; retícula estricta de 8 px; pH y cloro siempre sobre la misma escala fija; una sola familia con cifras tabulares; un color, un significado.

SIGNATURE MOVE: El mosaico de estado: rejilla de teselas con junta blanca de 4 px. Aparece en el mosaico de piscinas del inicio, en la tira de parámetros de cada piscina, en el estado de los componentes y en el par verano/invierno. Movimiento: al cargar, las teselas aparecen en cascada corta (≤ 300 ms total), desactivado con prefers-reduced-motion.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Sin capturas de navegador (el usuario eligió verificar solo con compilación): la revisión final se hace sobre código.
