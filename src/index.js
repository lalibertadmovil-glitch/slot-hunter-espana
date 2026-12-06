export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Página principal: comprobar que el Worker está activo
    if (request.method === "GET" && url.pathname === "/") {
      return new Response("SLOT HUNTER ESPAÑA activo");
    }

    // Formulario privado para configurar el webhook
    if (request.method === "GET" && url.pathname === "/setup") {
      return new Response(`<!doctype html>
<html lang="es">
<head><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Conectar Telegram</title></head>
<body>
<h2>Conectar SLOT HUNTER ESPAÑA</h2>
<form method="POST" action="/setup">
<label>Introduce el secreto de configuración:</label><br><br>
<input type="password" name="key" required>
<button type="submit">Conectar Telegram</button>
</form>
</body></html>`, {
        headers: { "Content-Type": "text/html; charset=UTF-8" }
      });
    }

    // Configurar el webhook sin poner el token en el navegador
    if (request.method === "POST" && url.pathname === "/setup") {
      if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
        return new Response("Faltan secretos de configuración", { status: 500 });
      }

      const form = await request.formData();
      const key = form.get("key");

      if (key !== env.TELEGRAM_WEBHOOK_SECRET) {
        return new Response("Secreto incorrecto", { status: 401 });
      }

      const telegramResponse = await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/setWebhook`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: url.origin + "/",
            secret_token: env.TELEGRAM_WEBHOOK_SECRET
          })
        }
      );

      const result = await telegramResponse.json();

      if (!telegramResponse.ok || !result.ok) {
        return new Response("Telegram no pudo configurar el webhook. Revisa los secretos.", {
          status: 502
        });
      }

      return new Response("¡Telegram conectado correctamente! Ya puedes volver a tu bot.");
    }

    // Telegram solo puede enviar actualizaciones mediante POST
    if (request.method !== "POST" || url.pathname !== "/") {
      return new Response("Not found", { status: 404 });
    }

    const secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token");

    if (!env.TELEGRAM_WEBHOOK_SECRET || secret !== env.TELEGRAM_WEBHOOK_SECRET) {
      return new Response("Unauthorized", { status: 401 });
    }

    try {
      const update = await request.json();
      const message = update.message;

      if (!message?.text || !message.chat?.id) {
        return new Response("OK");
      }

      const chatId = message.chat.id;
      const command = message.text.trim().split(/\s+/)[0].toLowerCase();

      let reply;

      switch (command) {
        case "/start":
          reply = "🎰 SLOT HUNTER ESPAÑA\n\nBot conectado correctamente.\n\nEscribe /ayuda para ver los comandos.";
          break;
        case "/ayuda":
          reply = "📋 COMANDOS DISPONIBLES\n\n/start - Iniciar el bot\n/estado - Estado del servicio\n/criterios - Criterios estadísticos\n\nEste bot no predice premios ni garantiza ganancias.";
          break;
        case "/estado":
          reply = "🟢 Servicio activo.\n\nLa conexión con Telegram funciona. Todavía no hay una fuente de datos de Bet365 conectada.";
          break;
        case "/criterios":
          reply = "📊 CRITERIOS ESTADÍSTICOS\n\nAnalizaremos únicamente datos públicos o autorizados y su calidad.\n\nEl RTP es una media teórica a largo plazo. Las tiradas independientes no permiten predecir cuándo pagará una slot.";
          break;
        default:
          reply = "No reconozco ese comando. Escribe /ayuda.";
      }

      const response = await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text: reply })
        }
      );

      if (!response.ok) {
        return new Response("Telegram API error", { status: 502 });
      }

      return new Response("OK");
    } catch {
      return new Response("Invalid request", { status: 400 });
    }
  }
};
