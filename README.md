# SLOT HOT ESPAÑA

Bot de Telegram sobre catálogos públicos de tragamonedas y datos informativos. Desplegado en Cloudflare Workers.

## Funciones en la rama de desarrollo

- Webhook de Telegram con validación de `TELEGRAM_WEBHOOK_SECRET`.
- Almacenamiento persistente mediante Cloudflare KV (`RTP_DB`).
- Importación por tandas del catálogo internacional de ToolsGambling (atribución CC BY 4.0).
- Consulta paginada del catálogo mediante `/catalogo`.
- Registro de chats para avisos.
- Lectura de catálogos públicos de Casino777, FuegoCasino, PlatinCasino y Betway, con alcance parcial según cada parser.
- Comparador de RTP publicado por título mediante `/comparar`.
- Ranking de operadores por RTP publicado mediante `/rankingcasinos`, solo cuando hay al menos 3 títulos por operador y 2 operadores comparables.
- Ranking diario de cinco tragamonedas por demanda de búsqueda en España, con iGaming Tools. La métrica es volumen agregado de búsquedas en una ventana de 12 meses, no partidas jugadas hoy.
- Búsqueda avanzada por nombre, RTP mínimo, operador y proveedor mediante `/buscar`.
- Historial de altas y cambios de proveedor/RTP detectados desde que la función esté activa mediante `/historial`.
- Información de licencias DGOJ del piloto mediante `/licencia`.
- Pausa voluntaria de consultas y recursos de juego responsable mediante `/pausa` y `/responsable`.
- Panel de administración con métricas disponibles en KV mediante `/adminpanel`.
- Escaneo programado cada cinco minutos; cada proceso respeta sus intervalos y ventanas horarias.

## Límites de datos y transparencia

El registro de operadores es parcial: no representa a todos los operadores con licencia de tragamonedas en España. La licencia singular de «Máquinas de azar» debe verificarse por entidad y dominio en el registro oficial DGOJ.

Una coincidencia con el catálogo internacional no demuestra disponibilidad en España. La presencia de un título en una página pública tampoco garantiza disponibilidad para todas las cuentas o territorios.

El RTP de una ficha internacional o de una página pública no necesariamente coincide con el RTP configurado por el operador en una sesión concreta. El RTP es una media teórica a largo plazo; no predice el resultado de una partida. No se deben presentar datos ausentes o no verificados como confirmados.

El ranking de demanda refleja búsquedas agregadas durante el periodo indicado por iGaming Tools. No representa partidas, apuestas, premios ni popularidad exacta del día. El ranking de operadores se basa en una muestra parcial de títulos con RTP publicado y nunca debe interpretarse como porcentaje de premios pagados por el casino.

La volatilidad solo se mostrará cuando exista un dato explícito y verificable. La búsqueda avanzada no filtra por volatilidad mientras los datos de operador no sean consistentes.

## Comandos de Telegram

- `/start` — iniciar y registrar el chat para avisos.
- `/ayuda` — ayuda.
- `/estado` — estado básico del bot.
- `/criterios` — explicación de RTP y criterios de fiabilidad.
- `/rtp` — estado de la extracción de RTP.
- `/catalogo [página]` — catálogo internacional, 20 juegos por página.
- `/importacion` — progreso de la importación.
- `/alertas` — estado del registro de avisos.
- `/operadores` y `/licencia [dominio]` — operadores y dominios incluidos en el piloto de licencias DGOJ.
- `/juegos nombre` — búsqueda por título.
- `/buscar [término] rtp>=96 casino=betway proveedor=...` — búsqueda avanzada.
- `/comparar nombre` — comparar RTP publicado del mismo título.
- `/rankingcasinos` — ranking RTP solo si hay muestra comparable suficiente.\n- `/probaranking` — prueba manual del ranking diario (solo administrador).
- `/historial nombre` — cambios detectados desde que se active el historial.
- `/responsable` — recursos de juego responsable.
- `/pausa [horas]` — pausa voluntaria de 1 a 168 horas (24 por defecto).
- `/adminpanel` — métricas administrativas (solo administrador).
- `/premium`, `/cancelarpremium`, `/reactivarpremium` — gestión de Premium.
- `/terms` y `/paysupport` — condiciones y soporte de pagos.

## Rutas HTTP de diagnóstico

- `/` — comprobación básica del Worker.
- `/importacion-estado` — progreso de importación.
- `/operadores-estado` — registro parcial de operadores.
- `/catalogo-unificado` — catálogo público unificado.
- `/operadores-catalogos` — últimos resultados de escaneo.
- `/casino777-resultados` — último resultado de Casino777.

Las rutas que ejecutan acciones administrativas (`/setup`, `/kv-test`, `/casino777-escanear` y `/operadores-escanear`) exigen la cabecera HTTP `Authorization: Bearer <TELEGRAM_WEBHOOK_SECRET>`. No envíes el secreto en URLs ni lo publiques.

## Configuración de Cloudflare

El Worker utiliza `src/index.js`, el binding KV `RTP_DB` y los secretos:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`
- `ADMIN_CHAT_ID`
- `IGAMING_API_KEY`
- `PAYMENTS_ENABLED` solo cuando se hayan completado y verificado las pruebas de pago.

El archivo raíz `wrangler.toml` define el binding KV y el cron `*/5 * * * *`. No cambies el binding ni el cron al desplegar.

## Fuentes

- ToolsGambling: catálogo internacional, atribución CC BY 4.0.
- iGaming Tools: datos de demanda agregada de búsquedas y fichas técnicas.
- DGOJ: registro oficial de operadores y licencias singulares.
- Páginas públicas de los operadores: evidencia parcial de títulos publicados y, cuando se indique, RTP mostrado en esas páginas.

## Estado de validación

Esta rama contiene cambios de desarrollo y una copia de referencia del módulo que estaba publicado en Cloudflare el 8 de diciembre de 2026. Los cambios de esta rama no se consideran desplegados ni verificados en producción hasta completar pruebas y una publicación controlada.
