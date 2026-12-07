# SLOT HUNTER ESPAÑA

Bot de Telegram desplegado en Cloudflare Workers.

## Estado real de esta versión

- Webhook de Telegram con validación de `TELEGRAM_WEBHOOK_SECRET`.
- Almacenamiento persistente mediante Cloudflare KV (`RTP_DB`).
- Importación por tandas del catálogo internacional de tragamonedas de ToolsGambling (atribución CC BY 4.0).
- Consulta paginada del catálogo mediante `/catalogo`.
- Lectura del catálogo público de tragamonedas de Casino777 España.
- Registro de chats para avisos y notificación de nuevas altas detectadas en Casino777.
- Ejecución programada cada cinco minutos; la importación avanza por tandas y, una vez completada, Casino777 se revisa como máximo cada seis horas.

## Lo que todavía NO hace

- No verifica la disponibilidad de los 6.318 juegos en todos los casinos españoles.
- No consulta ni mantiene automáticamente el registro de licencias de la DGOJ.
- No extrae todavía el RTP configurado por cada casino ni confirma volatilidades.
- No genera predicciones, señales de pago ni recomendaciones de apuesta.

Una coincidencia con un catálogo internacional no demuestra que un juego esté disponible en España. La presencia en una página pública del operador es evidencia de publicación en ese catálogo, pero no garantiza disponibilidad para todas las cuentas o territorios.

## Comandos de Telegram

- `/start` — iniciar y registrar el chat para avisos.
- `/ayuda` — ayuda.
- `/estado` — estado básico del bot.
- `/criterios` — explicación de RTP y criterios de fiabilidad.
- `/rtp` — estado de la extracción de RTP.
- `/catalogo [página]` — catálogo internacional, 20 juegos por página.
- `/importacion` — progreso de la importación.
- `/alertas` — estado del registro de avisos.
- `/kvtest` — comprobar KV.
- `/casino777` — últimos títulos guardados de Casino777.

## Rutas HTTP de diagnóstico

- `/` — comprobación básica del Worker.
- `/kv-test` — comprobar el binding KV.
- `/importacion-estado` — progreso de la importación.
- `/casino777-escanear` — ejecutar una lectura del catálogo público de Casino777.
- `/casino777-resultados` — consultar el último resultado guardado.

## Configuración de Cloudflare

El Worker utiliza `src/index.js`, el binding KV `RTP_DB` y los secretos:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`

El archivo raíz `wrangler.toml` define el binding KV y el cron `*/5 * * * *`.

Después de configurar los secretos y el binding, despliega el Worker y abre `/setup` una vez para registrar el webhook de Telegram.

## Fuentes y responsabilidad

- ToolsGambling: catálogo internacional, con atribución CC BY 4.0.
- Casino777 España: página pública de tragamonedas consultada por el Worker.
- DGOJ: el registro oficial de operadores y licencias deberá utilizarse para verificar qué operadores pueden ofrecer tragamonedas en España antes de ampliar el rastreo.

El RTP es una media teórica a largo plazo y no predice el resultado de una partida individual. Los resultados pasados no permiten saber cuándo pagará una tragamonedas. No se deben presentar datos ausentes o no verificados como confirmados.
