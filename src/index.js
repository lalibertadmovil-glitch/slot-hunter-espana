
import { extractText } from "unpdf";

const TELEGRAM_API = "https://api.telegram.org";
const FUENTE_BET365 =
  "https://www.bet365.es/#/HO/";

const CATALOGO = [
  // Aquí puedes volver a incorporar los nombres de juegos
  // de tu catálogo anterior.
];

async function telegram(env, method, data) {
  const response = await fetch(
    `${TELEGRAM_API}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    }
  );

  const result = await response.json();

  if (!result.ok) {
    throw new Error(result.description || "Error de Telegram");
  }

  return result;
}

async function enviarMensaje(env, chatId, texto) {
  return telegram(env, "sendMessage", {
    chat_id: chatId,
    text: texto
  });
}

async function comprobarFuenteRTP(env) {
  if (!env.RTP_DB) {
    throw new Error("No está configurado el espacio KV RTP_DB");
  }

  const pagina = await fetch(FUENTE_BET365, {
    headers: {
      "User-Agent": "Mozilla/5.0"
    }
  });

  if (!pagina.ok) {
    throw new Error("No se pudo consultar la página de Bet365");
  }

  const html = await pagina.text();

  const coincidencias = [
    ...html.matchAll(/https?:\/\/[^"' ]+\.pdf[^"' ]*/gi)
  ];

  const enlace = coincidencias[0]?.[0];

  if (!enlace) {
    return {
      ok: false,
      mensaje: "No se encontró un enlace PDF en la página consultada."
    };
  }

  const respuestaPDF = await fetch(enlace);

  if (!respuestaPDF.ok) {
    throw new Error("No se pudo descargar el PDF");
  }

  const contenido = await respuestaPDF.arrayBuffer();

  if (contenido.byteLength > 15 * 1024 * 1024) {
    throw new Error("El PDF supera el tamaño permitido");
  }

  const resultado = await extractText(
    new Uint8Array(contenido),
    { mergePages: true }
  );

  const texto = Array.isArray(resultado.text)
    ? resultado.text.join("\n")
    : resultado.text;

  if (!texto || !texto.trim()) {
    throw new Error("El PDF no contiene texto extraíble");
  }

  const hashBuffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(texto)
  );

  const hash = [...new Uint8Array(hashBuffer)]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");

  const hashAnterior = await env.RTP_DB.get("bet365:rtp:hash");

  await env.RTP_DB.put("bet365:rtp:pdf_text", texto);
  await env.RTP_DB.put("bet365:rtp:hash", hash);
  await env.RTP_DB.put("bet365:rtp:url", enlace);
  await env.RTP_DB.put(
    "bet365:rtp:ultima_revision",
    new Date().toISOString()
  );

  return {
    ok: true,
    cambiado: hashAnterior !== hash,
    caracteres: texto.length,
    paginas: resultado.totalPages || null,
    url: enlace
  };
}

async function registrarRTP(env, registro) {
  const clave = `rtp:${registro.operador}:${registro.juego}`
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñ]+/gi, "_");

  const anterior = await env.RTP_DB.get(clave, "json");

  const nuevo = {
    ...registro,
    fecha: new Date().toISOString()
  };

  await env.RTP_DB.put(clave, JSON.stringify(nuevo));

  if (anterior && anterior.rtp !== nuevo.rtp) {
    const historial = await env.RTP_DB.get(
      `${clave}:historial`,
      "json"
    ) || [];

    historial.push({
      fecha: nuevo.fecha,
      rtp_anterior: anterior.rtp,
      rtp_nuevo: nuevo.rtp
    });

    await env.RTP_DB.put(
      `${clave}:historial`,
      JSON.stringify(historial)
    );
  }

  return nuevo;
}

async function procesarMensaje(env, mensaje) {
  if (!mensaje?.text || !mensaje.chat?.id) return;

  const chatId = mensaje.chat.id;
  const texto = mensaje.text.trim();
  const comando = texto.split(" ")[0].toLowerCase();

  if (comando === "/start") {
    await enviarMensaje(
      env,
      chatId,
      "🎰 SLOT HUNTER ESPAÑA\n\n" +
      "Bot de consulta de información pública sobre juegos.\n\n" +
      "Comandos disponibles:\n" +
      "/ayuda\n" +
      "/estado\n" +
      "/criterios\n" +
      "/rtp\n" +
      "/catalogo\n" +
      "/kvtest"
    );
    return;
  }

  if (comando === "/ayuda") {
    await enviarMensaje(
      env,
      chatId,
      "COMANDOS\n\n" +
      "/estado - Estado del sistema\n" +
      "/criterios - Información sobre RTP\n" +
      "/rtp - Datos guardados\n" +
      "/catalogo - Lista de juegos\n" +
      "/kvtest - Prueba de almacenamiento"
    );
    return;
  }

  if (comando === "/estado") {
    await enviarMensaje(
      env,
      chatId,
      "🟢 SLOT HUNTER ESPAÑA está funcionando."
    );
    return;
  }

  if (comando === "/criterios") {
    await enviarMensaje(
      env,
      chatId,
      "El RTP es un porcentaje teórico calculado a largo plazo. " +
      "No permite predecir cuándo pagará una máquina. " +
      "Los resultados de cada partida son independientes."
    );
    return;
  }

  if (comando === "/kvtest") {
    if (!env.RTP_DB) {
      await enviarMensaje(env, chatId, "KV no está configurado.");
      return;
    }

    await env.RTP_DB.put("prueba_bot", "correcto");

    const valor = await env.RTP_DB.get("prueba_bot");

    await enviarMensaje(
      env,
      chatId,
      valor === "correcto"
        ? "✅ KV conectado correctamente."
        : "❌ No se pudo comprobar KV."
    );
    return;
  }

  if (comando === "/rtp") {
    const ultimaRevision = env.RTP_DB
      ? await env.RTP_DB.get("bet365:rtp:ultima_revision")
      : null;

    await enviarMensaje(
      env,
      chatId,
      "📊 INFORMACIÓN RTP\n\n" +
      "Última revisión de la fuente: " +
      (ultimaRevision || "Todavía no hay revisión registrada.") +
      "\n\nEl texto del PDF puede almacenarse, pero sus tablas " +
      "todavía no se interpretan automáticamente."
    );
    return;
  }

  if (comando.startsWith("/catalogo")) {
    const numero = parseInt(comando.replace("/catalogo", ""), 10) || 1;
    const porPagina = 20;
    const inicio = (numero - 1) * porPagina;
    const juegos = CATALOGO.slice(inicio, inicio + porPagina);

    if (!juegos.length) {
      await enviarMensaje(env, chatId, "No hay juegos en esta página.");
      return;
    }

    await enviarMensaje(
      env,
      chatId,
      `🎰 CATÁLOGO - PÁGINA ${numero}\n\n` +
      juegos.map((juego, i) => `${inicio + i + 1}. ${juego}`).join("\n") +
      `\n\nSiguiente página: /catalogo${numero + 1}`
    );
    return;
  }

  await enviarMensaje(
    env,
    chatId,
    "No reconozco ese comando. Escribe /ayuda."
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    
if (request.method === "GET" && url.pathname === "/bet365-test") {
  try {
    const respuesta = await fetch(
      "https://casino.bet365.es/slots/all",
      {
        headers: {
          "User-Agent": "Mozilla/5.0",
          "Accept-Language": "es-ES,es;q=0.9"
        }
      }
    );

    const html = await respuesta.text();

    const titulo = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

    return Response.json({
      estado: respuesta.status,
      caracteres: html.length,
      titulo: titulo ? titulo[1].trim() : "Sin título",
      contieneSlots: /slots|tragaperras/i.test(html),
      contieneJuegos: /gameName|game-name|gameTitle/i.test(html)
    });
  } catch (error) {
    return Response.json({
      error: error.message
    }, { status: 500 });
  }
}

      return new Response("SLOT HUNTER ESPAÑA activo");
    }

    if (request.method === "GET" && url.pathname === "/kv-test") {
      if (!env.RTP_DB) {
        return new Response("KV no configurado", { status: 500 });
      }

      await env.RTP_DB.put("test", "ok");

      return new Response(
        await env.RTP_DB.get("test") === "ok"
          ? "KV conectado correctamente"
          : "Error KV"
      );
    }

    if (request.method === "GET" && url.pathname === "/setup") {
      const webhook = `${url.origin}/`;

      const resultado = await telegram(env, "setWebhook", {
        url: webhook,
        secret_token: env.TELEGRAM_WEBHOOK_SECRET
      });

      return Response.json(resultado);
    }

    if (request.method === "POST" && url.pathname === "/") {
      const secreto = request.headers.get(
        "X-Telegram-Bot-Api-Secret-Token"
      );

      if (secreto !== env.TELEGRAM_WEBHOOK_SECRET) {
        return new Response("No autorizado", { status: 401 });
      }

      const actualizacion = await request.json();

      try {
        await procesarMensaje(env, actualizacion.message);
      } catch (error) {
        console.error("Error procesando mensaje:", error);

        if (actualizacion.message?.chat?.id) {
          await enviarMensaje(
            env,
            actualizacion.message.chat.id,
            "Ha ocurrido un error. Inténtalo de nuevo."
          );
        }
      }

      return new Response("OK");
    }

    return new Response("No encontrado", { status: 404 });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(
      comprobarFuenteRTP(env).then(resultado => {
        console.log("Revisión RTP:", resultado);
      }).catch(error => {
        console.error("Error en revisión RTP:", error);
      })
    );
  }
};
