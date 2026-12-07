import { extractText } from "unpdf";
const CATALOGO = [
  "King's Mystery",
  "Mega Fire Blaze: Khonsu God of Moon PowerPlay Jackpot",
  "Giga Bass GigaBlox",
  "Purrrminator",
  "Rich Wilde and the Tome of Dead",
  "Jungle Pop",
  "4 Fantastic Fish GigaBlox",
  "Torrente Again",
  "Age of the Gods: Wheels of Olympus",
  "Spin O'Reely Gold Blitz",
  "Amazing Legends Olympus",
  "Pinata Explosivo",
  "Legion Gold Victory!",
  "Mystery Egg Surprise",
  "White Wolf Moon",
  "Kraken's Cove",
  "Flamenco Pasión",
  "Escape the Pyramid - Fire & Ice",
  "Living With Stan",
  "Fonzo's Feline Fortunes",
  "Aztec Gems Megaways",
  "Wild Wild Pearls",
  "Twister",
  "Piggies And The Bank Cash Collect & Link",
  "Valley of the Dead",
  "Wild Yield",
  "Hot Rod Racers",
  "Book Of Power",
  "Wild Hike",
  "Wild Chapo 2",
  "La Fiesta",
  "Top Dawg$",
  "Snake Arena",
  "Cluster Tumble",
  "Wild Chapo",
  "TNT Tumble",
  "Banana Town",
  "Templar Tumble",
  "Iron Bank",
  "Floating Dragon Megaways",
  "Black Bull",
  "The Dog House Megaways",
  "Book of the Fallen",
  "Gems Bonanza",
  "Wild Hop & Drop",
  "Fruit Party 2",
  "Hyper Strike Cash Megaways",
  "RainBalls",
  "Joker's Luck",
  "Buffalo Lightning",
  "Big Buffalo",
  "Wild Lava",
  "Alcatraz",
  "Football Glory",
  "8 Immortals: Divine Blossom",
  "Kingdoms Rise: Chasm of Fear",
  "Arévalo",
  "Reel Madness: Symbol Selector",
  "Cash Capacitor",
  "Escaping Salem",
  "Magic Forge",
  "Midnight Wilds",
  "Hainan Ice",
  "Aramís Fuster La Bruja",
  "Book of Ra deluxe 10",
  "Fire Blaze: Tsai Shen's Gift",
  "Fiesta Heatwave",
  "Aldo's Journey",
  "Ice Wolf",
  "Jesterprize 5000",
  "Dr Elemento’s Polar Plot",
  "Voodoo Gold",
  "Wild Chase: Tokyo Go",
  "Samurai vs Ninja",
  "Golden Egypt",
  "8 Immortals: Awaken the Dragon",
  "Lucky Tokyo Fortunes",
  "Hand of Anubis",
  "Dork Unit",
  "Boat Bonanza",
  "Lost Gold of the Seven Seas",
  "Raven Rising",
  "Ancient Gods: Apple of Discord",
  "Thunderstruck Stormchaser",
  "Big Scary Fortune",
  "Wheel of Fortune Elegant Emeralds",
  "Apocalypse Returns Infectious X",
  "Dragon's Clusterbuster",
  "Fire Blaze: Green Wizard",
  "Sticky Bandits Trail of Blood",
  "O'Reilly's Riches",
  "Witchin Winnin",
  "Mega Don",
  "Heavenly Gold",
  "777 Super BIG BuildUp Deluxe",
  "Untamed Gorilla: Ruby Rise",
  "Big Wheel Bonus",
  "Hawaii Five-O",
  "Gem Revolver",
  "Toshi Video Club",
  "8 Immortals: Zhang Guolao's Combat Quest",
  "Ancient Gods: Gilgamesh & Enkidu",
  "Vault Cracker",
  "Treasure Mine Power Reels",
  "Treasure Mine"
];

// Comprueba si ha cambiado el PDF oficial de pagos de Bet365.
// Esta función NO extrae los porcentajes RTP de los juegos.

async function comprobarFuenteRTP(env) {
  if (!env.RTP_DB) {
    throw new Error("Falta configurar la base de datos RTP_DB");
  }

  const paginaUrl = "https://help.bet365.es/s/es-es/fair-payouts";
  const respuesta = await fetch(paginaUrl);

  if (!respuesta.ok) {
    throw new Error("No se pudo consultar la página de Bet365");
  }

  const html = await respuesta.text();
  const enlace = html.match(/href=["']([^"']+\.pdf[^"']*)["']/i);

  if (!enlace) {
    throw new Error("No se encontró el PDF oficial");
  }

  const pdfUrl = new URL(enlace[1], paginaUrl).href;
  const pdf = await fetch(pdfUrl);

  if (!pdf.ok) {
    throw new Error("No se pudo descargar el PDF");
  }

  const contenido = await pdf.arrayBuffer();

  const { text, totalPages } = await extractText(
    new Uint8Array(contenido),
    { mergePages: true }
  );

  if (typeof text !== "string" || text.trim().length === 0) {
    throw new Error("El PDF no contiene texto extraíble");
  }

  if (text.length > 500000) {
    throw new Error("El texto del PDF supera el límite de seguridad");
  }

  const hash = await crypto.subtle.digest("SHA-256", contenido);

  const huella = Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  const clave = "bet365:rtp:pdf_hash";
  const anterior = await env.RTP_DB.get(clave);

  await env.RTP_DB.put("bet365:rtp:pdf_text", text);
  await env.RTP_DB.put("bet365:rtp:pdf_hash", huella);
  await env.RTP_DB.put("bet365:rtp:pdf_url", pdfUrl);
  await env.RTP_DB.put(
    "bet365:rtp:ultima_revision",
    new Date().toISOString()
  );

  return {
    cambiado: anterior !== null && anterior !== huella,
    primeraRevision: anterior === null,
    textoExtraido: true,
    paginas: totalPages,
    caracteres: text.length,
    pdfUrl
  };
}

  if (!env.RTP_DB) {
    throw new Error("Falta configurar la base de datos RTP_DB");
  }

  const paginaUrl = "https://help.bet365.es/s/es-es/fair-payouts";
  const respuesta = await fetch(paginaUrl);

  if (!respuesta.ok) {
    throw new Error("No se pudo consultar la página de Bet365");
  }

  const html = await respuesta.text();
  const enlace = html.match(/href=["']([^"']+\.pdf[^"']*)["']/i);

  if (!enlace) {
    throw new Error("No se encontró el PDF oficial");
  }

  const pdfUrl = new URL(enlace[1], paginaUrl).href;
  const pdf = await fetch(pdfUrl);

  if (!pdf.ok) {
    throw new Error("No se pudo descargar el PDF");
  }

  const contenido = await pdf.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", contenido);

  const huella = Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  const clave = "bet365:rtp:pdf_hash";
  const anterior = await env.RTP_DB.get(clave);

  await env.RTP_DB.put(clave, huella);
  await env.RTP_DB.put("bet365:rtp:pdf_url", pdfUrl);
  await env.RTP_DB.put(
    "bet365:rtp:ultima_revision",
    new Date().toISOString()
  );

  return {
    cambiado: anterior !== null && anterior !== huella,
    primeraRevision: anterior === null,
    pdfUrl
  };
}

// Guarda un registro RTP cuando se dispone de una fuente verificable.
async function registrarRTP(env, registro) {
  if (!env.RTP_DB) {
    throw new Error("Falta configurar la base de datos RTP_DB");
  }

  const { juego, operador, rtp, fuente } = registro;

  if (!juego || !operador || !fuente) {
    throw new Error("Faltan datos del registro");
  }

  const valor = Number(rtp);

  if (!Number.isFinite(valor) || valor <= 0 || valor > 100) {
    throw new Error("RTP no válido");
  }

  const url = new URL(fuente);

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Fuente no válida");
  }

  const clave = `rtp:${encodeURIComponent(operador)}:${encodeURIComponent(juego)}`;
  const anterior = await env.RTP_DB.get(clave, "json");

  const nuevo = {
    juego,
    operador,
    rtp: valor,
    fuente,
    fecha: new Date().toISOString()
  };

  await env.RTP_DB.put(clave, JSON.stringify(nuevo));

  if (!anterior) {
    return { cambiado: false, motivo: "Primer registro" };
  }

  if (Number(anterior.rtp) === valor) {
    return { cambiado: false, motivo: "Sin cambios" };
  }

  const cambio = {
    juego,
    operador,
    rtpAnterior: anterior.rtp,
    rtpNuevo: valor,
    fuente,
    fecha: nuevo.fecha
  };

  const claveCambio = `cambio:${Date.now()}:${encodeURIComponent(juego)}`;
  await env.RTP_DB.put(claveCambio, JSON.stringify(cambio));

  return { cambiado: true, cambio };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Página principal
    if (request.method === "GET" && url.pathname === "/") {
      return new Response("SLOT HUNTER ESPAÑA activo");
    }

    // Formulario para configurar el webhook de Telegram
    if (request.method === "GET" && url.pathname === "/setup") {
      return new Response(`<!doctype html>
<html lang="es">
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Conectar Telegram</title>
</head>
<body>
<h2>Conectar SLOT HUNTER ESPAÑA</h2>
<form method="POST" action="/setup">
<label>Introduce el secreto de configuración:</label><br><br>
<input type="password" name="key" required>
<button type="submit">Conectar Telegram</button>
</form>
</body>
</html>`, {
        headers: { "Content-Type": "text/html; charset=UTF-8" }
      });
    }

    // Configuración del webhook
    if (request.method === "POST" && url.pathname === "/setup") {
      if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
        return new Response("Faltan secretos de configuración", {
          status: 500
        });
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
        return new Response(
          "Telegram no pudo configurar el webhook. Revisa los secretos.",
          { status: 502 }
        );
      }

      return new Response(
        "¡Telegram conectado correctamente! Ya puedes volver a tu bot."
      );
    }

    // Prueba de conexión con KV desde el navegador
    if (request.method === "GET" && url.pathname === "/kv-test") {
      try {
        if (!env.RTP_DB) {
          throw new Error("No existe el vínculo RTP_DB");
        }

        await env.RTP_DB.put("prueba", "conectado");
        const resultado = await env.RTP_DB.get("prueba");

        return new Response(
          resultado === "conectado"
            ? "KV conectado correctamente"
            : "Error KV",
          { status: resultado === "conectado" ? 200 : 500 }
        );
      } catch (error) {
        return new Response("Error KV: " + error.message, { status: 500 });
      }
    }

    // Telegram solo puede enviar actualizaciones mediante POST
    if (request.method !== "POST" || url.pathname !== "/") {
      return new Response("Not found", { status: 404 });
    }

    const secret = request.headers.get(
      "X-Telegram-Bot-Api-Secret-Token"
    );

    if (
      !env.TELEGRAM_WEBHOOK_SECRET ||
      secret !== env.TELEGRAM_WEBHOOK_SECRET
    ) {
      return new Response("Unauthorized", { status: 401 });
    }

    try {
      const update = await request.json();
      const message = update.message;

      if (!message?.text || !message.chat?.id) {
        return new Response("OK");
      }

      const chatId = message.chat.id;
      const command = message.text
        .trim()
        .split(/\s+/)[0]
        .toLowerCase()
        .split("@")[0];

      let reply;

      // Catálogo paginado
      const catalogMatch = command.match(/^\/catalogo(\d+)?$/);

      if (catalogMatch) {
        const numero = Number(catalogMatch[1]) || 1;
        const porPagina = 20;
        const totalPaginas = Math.ceil(CATALOGO.length / porPagina);

        if (numero < 1 || numero > totalPaginas) {
          reply = `Hay ${totalPaginas} páginas. Usa /catalogo hasta /catalogo${totalPaginas}.`;
        } else {
          const inicio = (numero - 1) * porPagina;
          const juegos = CATALOGO.slice(inicio, inicio + porPagina);

          reply =
            `🎰 CATÁLOGO RECOPILADO\n` +
            `Página ${numero} de ${totalPaginas}\n\n` +
            juegos.map((juego, i) => `${inicio + i + 1}. ${juego}`).join("\n") +
            `\n\nTotal recopilado: ${CATALOGO.length} juegos.` +
            (numero < totalPaginas
              ? `\nConsulta la siguiente página con /catalogo${numero + 1}.`
              : "");
        }
      } else {
        switch (command) {
          case "/start":
            reply =
              "🎰 SLOT HUNTER ESPAÑA\n\n" +
              "Bot conectado correctamente.\n\n" +
              "Escribe /ayuda para ver los comandos.";
            break;

          case "/ayuda":
            reply =
              "📋 COMANDOS DISPONIBLES\n\n" +
              "/start - Iniciar el bot\n" +
              "/catalogo - Ver las tragaperras recopiladas\n" +
              "/estado - Estado del servicio\n" +
              "/criterios - Criterios estadísticos\n" +
              "/kvtest - Comprobar la base de datos\n" +
              "/rtp - Consultar registros RTP\n\n" +
              "Este bot no predice premios ni garantiza ganancias.";
            break;

          case "/estado":
            reply =
              "🟢 Servicio activo.\n\n" +
              "La conexión con Telegram funciona. " +
              "Todavía no hay una fuente de datos de Bet365 conectada para obtener automáticamente los RTP de cada juego.";
            break;

          case "/criterios":
            reply =
              "📊 CRITERIOS ESTADÍSTICOS\n\n" +
              "Analizaremos únicamente datos públicos o autorizados y su calidad.\n\n" +
              "El RTP es una media teórica a largo plazo. " +
              "Las tiradas independientes no permiten predecir cuándo pagará una slot.";
            break;

          case "/kvtest":
            try {
              if (!env.RTP_DB) {
                throw new Error("No existe el vínculo RTP_DB");
              }

              await env.RTP_DB.put("prueba", "conectado");
              const resultado = await env.RTP_DB.get("prueba");

              reply = resultado === "conectado"
                ? "✅ KV FUNCIONA: puedo guardar y recuperar datos."
                : "❌ KV no ha devuelto el dato esperado.";
            } catch (error) {
              reply = "❌ Error al conectar con KV: " + error.message;
            }
            break;

          case "/rtp":
            try {
              if (!env.RTP_DB) {
                throw new Error("No existe el vínculo RTP_DB");
              }

              const datos = await env.RTP_DB.list({ prefix: "rtp:" });

              reply =
                `📊 REGISTRO RTP\n\n` +
                `Juegos con RTP guardado: ${datos.keys.length}\n\n` +
                "Los datos deben proceder de fuentes oficiales verificadas.";
            } catch (error) {
              reply = "❌ No se pudo consultar el registro RTP: " + error.message;
            }
            break;

          default:
            reply = "No reconozco ese comando. Escribe /ayuda.";
        }
      }

      // Enviar respuesta a Telegram
      const response = await fetch(
        `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: reply
          })
        }
      );

      if (!response.ok) {
        return new Response("Telegram API error", { status: 502 });
      }

      return new Response("OK");

    } catch (error) {
      console.error("Error procesando actualización:", error);
      return new Response("Invalid request", { status: 400 });
    }
  },

  // Revisión programada de la fuente oficial
  async scheduled(controller, env, ctx) {
    console.log(
      "Revisión programada iniciada:",
      new Date().toISOString()
    );

    try {
      const resultado = await comprobarFuenteRTP(env);
      console.log("Comprobación Bet365:", JSON.stringify(resultado));
    } catch (error) {
      console.error("Error en revisión Bet365:", error.message);
    }
  }
};
