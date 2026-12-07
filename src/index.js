
import { extractText } from "unpdf";

const TELEGRAM_API = "https://api.telegram.org";
const FUENTE_BET365 = "https://www.bet365.es/#/HO/";
const FUENTE_TOOLSGAMBLING =
  "https://toolsgambling.com/api/rtp/list?game_type=slot&limit=5&sort=name";

const CATALOGO = [];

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

  if (!response.ok || !result.ok) {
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
    headers: { "User-Agent": "Mozilla/5.0" }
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
      mensaje: "No se encontró un enlace PDF."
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
  const comando = mensaje.text.trim().split(" ")[0].toLowerCase();

  if (comando === "/start") {
    await enviarMensaje(
      env,
      chatId,
      "🎰 SLOT HUNTER ESPAÑA\n\n" +
      "Comandos:\n" +
      "/ayuda\n/estado\n/criterios\n/rtp\n/catalogo\n/kvtest"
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
      "El RTP es un porcentaje teórico a largo plazo. " +
      "No permite predecir cuándo pagará una máquina. " +
      "Cada partida tiene un resultado independiente."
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
        : "❌ Error en KV."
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
      "Última revisión: " +
      (ultimaRevision || "Sin revisión registrada.") +
      "\n\nLa extracción de las tablas todavía no está automatizada."
    );
    return;
  }

  if (comando.startsWith("/catalogo")) {
    const numero = parseInt(
      comando.replace("/catalogo", ""),
      10
    ) || 1;

    const inicio = (numero - 1) * 20;
    const juegos = CATALOGO.slice(inicio, inicio + 20);

    if (!juegos.length) {
      await enviarMensaje(
        env,
        chatId,
        "El catálogo todavía está pendiente de importar."
      );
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

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("SLOT HUNTER ESPAÑA activo");
    }

    if (
      request.method === "GET" &&
      url.pathname === "/bet365-test"
    ) {
      try {
        const respuesta = await fetch(FUENTE_TOOLSGAMBLING, {
          headers: {
            "Accept": "application/json",
            "User-Agent": "Mozilla/5.0"
          }
        });

        const texto = await respuesta.text();
        const datos = JSON.parse(texto);

        if (!respuesta.ok) {
          return Response.json({
            estado: respuesta.status,
            error: datos
          });
        }

        const juegos = Array.isArray(datos.items)
          ? datos.items
          : [];

        return Response.json({
          estado: respuesta.status,
          total: datos.meta?.filtered ?? datos.meta?.total ?? null,
          juegosRecibidos: juegos.length,
          muestra: juegos.map(juego => ({
            nombre: juego.canonical_name,
            proveedor: juego.provider_display,
            rtp: juego.stated_rtp,
            variantes: juego.rtp_variants,
            fuente: juego.source_url
          })),
          atribucion: "Datos de ToolsGambling, licencia CC BY 4.0"
        });
      } catch (error) {
        return Response.json({
          error: error.message
        }, { status: 500 });
      }
    }

    if (
      request.method === "GET" &&
      url.pathname === "/importar"
    ) {
      try {
        if (!env.RTP_DB) {
          return Response.json({
            error: "KV RTP_DB no está configurado"
          }, { status: 500 });
        }

        const solicitado = Number(
          url.searchParams.get("offset") || 0
        );

        if (
          !Number.isInteger(solicitado) ||
          solicitado < 0
        ) {
          return Response.json({
            error: "El offset debe ser un número entero igual o mayor que cero"
          }, { status: 400 });
        }

        const offset = solicitado;

        const respuesta = await fetch(
          `https://toolsgambling.com/api/rtp/list?game_type=slot&limit=100&sort=name&offset=${offset}`,
          {
            headers: {
              "Accept": "application/json",
              "User-Agent": "Mozilla/5.0"
            }
          }
        );

        const texto = await respuesta.text();

        let datos;

        try {
          datos = JSON.parse(texto);
        } catch {
          return Response.json({
            error: "La fuente no devolvió JSON válido",
            muestra: texto.slice(0, 300)
          }, { status: 502 });
        }

        if (!respuesta.ok) {
          return Response.json({
            estado: respuesta.status,
            error: datos
          }, { status: respuesta.status });
        }

        const juegos = Array.isArray(datos.items)
          ? datos.items
          : [];

        if (juegos.length === 0) {
          return Response.json({
            mensaje: "No se recibieron juegos",
            offset
          });
        }

        await env.RTP_DB.put(
          `catalogo:tools:${offset}`,
          JSON.stringify(juegos)
        );

        const estado = {
          totalFuente: datos.meta?.filtered ?? null,
          juegosGuardadosEnEstaTanda: juegos.length,
          offset,
          siguienteOffset: offset + juegos.length,
          ultimaImportacion: new Date().toISOString(),
          atribucion: "ToolsGambling, CC BY 4.0"
        };

        await env.RTP_DB.put(
          "catalogo:tools:estado",
          JSON.stringify(estado)
        );

        return Response.json({
          correcto: true,
          ...estado
        });
      } catch (error) {
        return Response.json({
          error: error.message
        }, { status: 500 });
      }
    }

    if (
      request.method === "GET" &&
      url.pathname === "/kv-test"
    ) {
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
      const resultado = await telegram(env, "setWebhook", {
        url: `${url.origin}/`,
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
      comprobarFuenteRTP(env)
        .then(resultado => console.log("Revisión RTP:", resultado))
        .catch(error => console.error("Error RTP:", error))
    );
  }
};
