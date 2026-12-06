
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET") {
      return new Response("SLOT HUNTER ESPAÑA activo", {
        status: 200
      });
    }

    if (request.method !== "POST") {
      return new Response("Method not allowed", {
        status: 405
      });
    }

    const secret = request.headers.get(
      "X-Telegram-Bot-Api-Secret-Token"
    );

    if (
      !env.TELEGRAM_WEBHOOK_SECRET ||
      secret !== env.TELEGRAM_WEBHOOK_SECRET
    ) {
      return new Response("Unauthorized", {
        status: 401
      });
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
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            chat_id: chatId,
            text: reply
          })
        }
      );

      if (!response.ok) {
        return new Response("Telegram API error", {
          status: 502
        });
      }

      return new Response("OK");
    } catch {
      return new Response("Invalid request", {
        status: 400
      });
    }
  }
};
