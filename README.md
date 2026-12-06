# SLOT HUNTER ESPAÑA — versión inicial

Este proyecto es un esqueleto inicial para recibir comandos de Telegram mediante un webhook en Render.

## Qué hace ahora
- Responde a `/start`, `/ayuda`, `/estado` y `/criterios`.
- Expone `/health` para comprobar que la aplicación está viva.
- No recopila datos de Bet365 ni genera señales reales todavía.

## Despliegue en Render
1. Publica estos archivos en un repositorio **público** de GitHub (no incluyas tokens).
2. En Render, crea un **Web Service** desde `Public Git Repository` y pega la URL del repositorio.
3. En las variables de entorno añade `TELEGRAM_BOT_TOKEN` con el token de BotFather.
4. Añade `TELEGRAM_WEBHOOK_SECRET` con una cadena aleatoria larga.
5. Tras desplegar, abre `https://TU-SERVICIO.onrender.com/setup-webhook` una vez.
6. Comprueba `https://TU-SERVICIO.onrender.com/health` y envía `/estado` al bot.

## Importante
- Nunca subas el token a GitHub ni lo compartas en chats.
- El plan gratuito de Render puede suspender el servicio por inactividad. Por eso no garantiza alertas inmediatas ni funcionamiento continuo.
- Esta versión no está conectada a Bet365. Solo deben añadirse datos públicos y autorizados, respetando los términos aplicables.
- El RTP es una media teórica a largo plazo; los resultados pasados no predicen el siguiente giro.
