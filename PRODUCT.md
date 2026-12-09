# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Técnicos de mantenimiento** (rol `tecnico`): usan la app en el móvil, a pie de piscina, a menudo al sol, con prisa y a veces con las manos mojadas. Consultan sus piscinas asignadas, actualizan parámetros (cloro, pH, consumos), registran limpiezas, tareas y entradas del libro de registro, y anotan intervenciones en los equipos.
- **Administrador / gestor** (rol `administrador`, y `gestor` para tareas): trabaja en el ordenador. Da de alta piscinas y clientes, planifica, crea informes de estado, presupuestos (puntuales y de mantenimiento) y factura tareas.
- **Clientes** (rol `cliente`): consultan sus piscinas, su libro de registro y aceptan presupuestos. Uso ocasional, sobre todo móvil.

## Product Purpose

GestiPool es la herramienta interna de una empresa de mantenimiento de piscinas (EJL Piscinas) para llevar el día a día: qué piscinas hay, en qué estado están, qué hay que hacer, qué se ha hecho y qué se cobra. Éxito = el técnico registra lo que hace en segundos y el gestor genera informes y presupuestos listos para enviar sin rehacer trabajo.

## Positioning

Hecha a medida para el ciclo real de mantenimiento de piscinas en España: libro de registro oficial, temporadas verano/invierno, piscinas de comunidad y privadas, cuotas mensuales de mantenimiento y presupuestos con IVA.

## Operating Context

- Piscinas de comunidad y privadas; cada una con técnico asignado, cliente, cuota mensual y parámetros químicos.
- Frecuencia de limpieza distinta en verano e invierno (1 o 2 veces por semana, 2 veces o 1 vez al mes). Verano = mayo a septiembre por defecto (configurable).
- Equipos por piscina (filtro, bomba, clorador...) con historial de intervenciones.
- Documentos que salen de la app en PDF: informes de estado, presupuestos, presupuestos de mantenimiento (desde plantilla), libro de registro, QR de piscina.
- Datos en Firebase (Auth + Firestore). Sin Storage.

## Capabilities and Constraints

- Angular 21 standalone + signals, formularios con ngModel, jsPDF + jspdf-autotable.
- Roles: administrador, gestor, tecnico, cliente, invitado. Permisos de pantalla controlados en cliente.
- Interfaz en español. Fechas guardadas como texto ISO.
- Sin fotos de componentes por ahora (Storage no configurado).

## Brand Commitments

- Nombre del producto: GestiPool. Empresa: EJL Piscinas (logo `src/assets/images/logo-ejl.png`, usado en PDFs).
- Libertad visual total para el rediseño; la identidad anterior (degradado morado, Comfortaa) no es vinculante.

## Evidence on Hand

- Logo EJL en `src/assets/images/logo-ejl.png` y `logo.png`.
- Contacto: ejlpiscinas@gmail.com (footer actual).
- No hay testimonios, cifras ni datos de clientes reales que mostrar fuera de la app.

## Product Principles

1. El técnico en campo manda: cada acción frecuente debe poder hacerse con una mano en el móvil.
2. Lo urgente primero: estados fuera de rango, revisiones vencidas y tareas pendientes se ven sin buscar.
3. Escribir una vez: los datos de piscina y cliente rellenan informes y presupuestos.
4. Documentos que se pueden enviar tal cual: los PDF tienen aspecto profesional.

## Accessibility & Inclusion

WCAG 2.1 AA. Contraste alto para uso a pleno sol; zonas táctiles de al menos 44 px.
