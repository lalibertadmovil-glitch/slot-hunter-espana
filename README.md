# SLOT HUNTER ESPAÑA

Bot de Telegram desplegado en Cloudflare Workers.

## Funciones implementadas

- Webhook de Telegram con validación de `TELEGRAM_WEBHOOK_SECRET`.
- Almacenamiento persistente mediante Cloudflare KV (`RTP_DB`).
- Importación por tandas del catálogo internacional de tragamonedas de ToolsGambling (atribución CC BY 4.0).
- Consulta paginada del catálogo mediante `/catalogo`.
- Registro de chats para avisos.
- Lectura del catálogo público de Casino777 España.
- Cruce de los títulos publicados por Casino777 con el catálogo internacional importado.
- Avisos de nuevas altas y cambios de proveedor detectados en el catálogo público de Casino777.
- Registro de operadores con licencia singular de «Máquinas de azar» verificada en ficha oficial DGOJ: Casino777 (Digital Distribution Management Ibérica, S.A.), FuegoCasino/PlatinCasino (8PE España, PLC) y Betway (Betway Spain, S.A.).
- Ejecución programada cada cinco minutos; la importación avanza por tandas y, una vez completada, Casino777 se revisa como máximo cada seis horas.

## Alcance y límites importantes

Solo Casino777 tiene actualmente un escaneo automático de catálogo. FuegoCasino/PlatinCasino y Betway están incluidos en el registro de operadores con licencia verificada, pero sus catálogos todavía no se rastrean.

El registro de operadores es parcial: no representa a todos los operadores con licencia de tragamonedas en España. La DGOJ exige la licencia singular correspondiente al tipo de juego; tener una licencia de casino genérica o aparecer en el registro de operadores no basta para afirmar que un operador puede ofrecer tragamonedas.

Una coincidencia con el catálogo internacional no demuestra disponibilidad en España. La presencia de un título en la página pública de Casino777 es evidencia de publicación en ese catálogo, pero no garantiza disponibilidad para todas las cuentas o territorios.

El RTP de ToolsGambling es un dato de una fuente internacional y no necesariamente el RTP configurado por un casino. El Worker no extrae todavía el RTP configurado por operador ni confirma volatilidades. No genera predicciones, señales de pago ni recomendaciones de apuesta.

## Comandos de Telegram

- `/start` — iniciar y registrar el chat para avisos.
- `/ayuda` — ayuda.
- `/estado` — estado básico del bot.
- `/criterios` — explicación de RTP y criterios de fiabilidad.
- `/rtp` — estado de la extracción de RTP.
- `/catalogo [página]` — catálogo internacional, 20 juegos por página.
- `/importacion` — progreso de la importación.
- `/alertas` — estado del registro de avisos.
- `/operadores` — operadores incluidos en el registro de licencias verificadas.
- `/kvtest` — comprobar KV.
- `/casino777` — títulos detectados en el catálogo público de Casino777.

## Rutas HTTP de diagnóstico

- `/` — comprobación básica del Worker.
- `/kv-test` — comprobar el binding KV.
- `/importacion-estado` — progreso de la importación.
- `/operadores-estado` — registro parcial de operadores verificados.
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
- DGOJ: fichas oficiales de operadores y licencias singulares.
- Casino777 España: página pública de tragamonedas consultada por el Worker.

El RTP es una media teórica a largo plazo y no predice el resultado de una partida individual. Los resultados pasados no permiten saber cuándo pagará una tragamonedas. No se deben presentar datos ausentes o no verificados como confirmados.
