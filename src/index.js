
const TELEGRAM_API = "https://api.telegram.org";
const FUENTE_TOOLSGAMBLING = "https://toolsgambling.com/api/rtp/list";
const URL_CASINO777 = "https://www.casino777.es/todos-los-juegos";

const TAMANO_TANDA = 100;
const CLAVE_ESTADO = "catalogo:tools:estado";
const CLAVE_CHATS_ALERTAS = "alertas:chats";
const CLAVE_CASINO777 = "casino:casino777:coincidencias";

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

async function registrarChatAlertas(env, chatId) {
  if (!env.RTP_DB) {
    throw new Error("KV RTP_DB no está configurado");
  }

  const chats =
    await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, "json") || [];

  const lista = Array.isArray(chats) ? chats : [];
  const id = String(chatId);

  if (!lista.includes(id)) {
    lista.push(id);

    await env.RTP_DB.put(
      CLAVE_CHATS_ALERTAS,
      JSON.stringify(lista)
    );
  }

  return lista.length;
}

async function importarSiguienteTanda(env) {
  if (!env.RTP_DB) {
    throw new Error("KV RTP_DB no está configurado");
  }

  const anterior =
    await env.RTP_DB.get(CLAVE_ESTADO, "json");

  if (anterior?.completado) {
    return {
      completado: true,
      mensaje: "El catálogo ya está importado."
    };
  }

  const offset = Number(anterior?.siguienteOffset ?? 0);

  const respuesta = await fetch(
    `${FUENTE_TOOLSGAMBLING}?game_type=slot&limit=${TAMANO_TANDA}&sort=name&offset=${offset}`,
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
    throw new Error("La fuente no devolvió JSON válido");
  }

  if (!respuesta.ok) {
    throw new Error(`Error de la fuente: HTTP ${respuesta.status}`);
  }

  const juegos = Array.isArray(datos.items)
    ? datos.items
    : [];

  const totalFuente =
    Number(datos.meta?.filtered ?? anterior?.totalFuente ?? 0);

  if (juegos.length === 0) {
    const estadoFinal = {
      ...(anterior || {}),
      totalFuente,
      siguienteOffset: offset,
      completado: true,
      ultimaImportacion: new Date().toISOString(),
      mensaje: "No quedan más juegos.",
      atribucion: "ToolsGambling, CC BY 4.0"
    };

    await env.RTP_DB.put(
      CLAVE_ESTADO,
      JSON.stringify(estadoFinal)
    );

    return estadoFinal;
  }

  await env.RTP_DB.put(
    `catalogo:tools:${offset}`,
    JSON.stringify(juegos)
  );

  const siguienteOffset = offset + juegos.length;

  const estado = {
    totalFuente,
    juegosGuardadosEnEstaTanda: juegos.length,
    offset,
    siguienteOffset,
    completado:
      siguienteOffset >= totalFuente ||
      juegos.length < TAMANO_TANDA,
    ultimaImportacion: new Date().toISOString(),
    atribucion: "ToolsGambling, CC BY 4.0"
  };

  await env.RTP_DB.put(
    CLAVE_ESTADO,
    JSON.stringify(estado)
  );

  console.log("Importación:", estado);

  return estado;
}

async function obtenerEstado(env) {
  if (!env.RTP_DB) {
    throw new Error("Falta el binding RTP_DB");
  }

  return env.RTP_DB.get(CLAVE_ESTADO, "json");
}

// Normaliza los nombres para comparar diferencias de mayúsculas,
// acentos, espacios y signos de puntuación.
function normalizarNombre(valor) {
  return String(valor || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

// Lee el HTML y compara sus menciones con el catálogo guardado.
// No modifica las tandas originales.
async function escanearCasino777(env) {
  if (!env.RTP_DB) {
    throw new Error("KV RTP_DB no está configurado");
  }

  const estado = await obtenerEstado(env);

  if (!estado || !estado.completado) {
    throw new Error("El catálogo internacional todavía no está completo");
  }

  const respuesta = await fetch(URL_CASINO777, {
    headers: {
      "Accept": "text/html",
      "User-Agent": "Mozilla/5.0"
    }
  });

  if (!respuesta.ok) {
    throw new Error(`Casino777 respondió HTTP ${respuesta.status}`);
  }

  const html = await respuesta.text();
  const contenidoNormalizado = normalizarNombre(
    html
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&apos;/gi, "'")
      .replace(/&#39;/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/&amp;#39;/gi, "'")
  );

  const offsets = [];

  for (
    let offset = 0;
    offset < Number(estado.siguienteOffset || 0);
    offset += TAMANO_TANDA
  ) {
    offsets.push(offset);
  }

  const tandas = await Promise.all(
    offsets.map(offset =>
      env.RTP_DB.get(`catalogo:tools:${offset}`, "json")
    )
  );

  const coincidencias = [];
  let juegosRevisados = 0;

  for (const tanda of tandas) {
    if (!Array.isArray(tanda)) continue;

    for (const juego of tanda) {
      juegosRevisados++;

      const nombre = juego.canonical_name || "";
      const nombreNormalizado = normalizarNombre(nombre);

      // Evita coincidencias demasiado cortas y poco fiables.
      if (
        nombreNormalizado.length < 5 ||
        !contenidoNormalizado.includes(nombreNormalizado)
      ) {
        continue;
      }

      coincidencias.push({
        nombre,
        proveedor: juego.provider_display || null,
        rtp: juego.stated_rtp ?? null,
        fuenteRtp: juego.source_url || null,
        estado: "coincidencia_textual_pendiente_de_validacion"
      });
    }
  }

  const resultado = {
    operador: "Casino777 España",
    url: URL_CASINO777,
    fechaRevision: new Date().toISOString(),
    estadoHTTP: respuesta.status,
    bytesRecibidos: html.length,
    juegosRevisados,
    totalCoincidencias: coincidencias.length,
    coincidencias,
    criterio:
      "Coincidencia textual en el HTML. No confirma por sí sola disponibilidad para jugar."
  };

  await env.RTP_DB.put(
    CLAVE_CASINO777,
    JSON.stringify(resultado)
  );

  return resultado;
}

async function procesarMensaje(env, mensaje) {
  if (!mensaje?.text || !mensaje.chat?.id) return;

  const chatId = mensaje.chat.id;
  const texto = mensaje.text.trim();
  const comando = texto.split(/\s+/)[0].toLowerCase();

  if (comando === "/start") {
    let aviso = "";

    try {
      await registrarChatAlertas(env, chatId);
      aviso = "\n\n✅ Tu chat está registrado para futuras alertas.";
    } catch (error) {
      console.error("Error registrando chat:", error);
      aviso = "\n\n⚠️ No se pudo registrar el chat.";
    }

    await enviarMensaje(
      env,
      chatId,
      "🎰 SLOT HUNTER ESPAÑA\n\n" +
      "Bot de consulta de tragamonedas.\n\n" +
      "Comandos disponibles:\n" +
      "/ayuda\n/estado\n/criterios\n/rtp\n/catalogo\n/importacion\n/alertas\n/kvtest\n/casino777" +
      aviso
    );
    return;
  }

  if (comando === "/ayuda") {
    await enviarMensaje(
      env,
      chatId,
      "🎰 COMANDOS\n\n" +
      "/estado - Estado del bot\n" +
      "/criterios - Información sobre RTP\n" +
      "/rtp - Información RTP guardada\n" +
      "/catalogo - Ver juegos importados\n" +
      "/catalogo 2 - Ver otra página\n" +
      "/importacion - Progreso de importación\n" +
      "/alertas - Estado del registro de alertas\n" +
      "/kvtest - Comprobar almacenamiento\n" +
      "/casino777 - Ver última exploración"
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
      "📊 CRITERIOS RTP\n\n" +
      "El RTP es un porcentaje teórico a largo plazo. " +
      "No permite predecir cuándo pagará una máquina. " +
      "Cada partida tiene un resultado independiente.\n\n" +
      "El umbral previsto para destacar juegos será del 96,5 % " +
      "cuando sus datos estén verificados."
    );
    return;
  }

  if (comando === "/alertas") {
    if (!env.RTP_DB) {
      await enviarMensaje(env, chatId, "KV no está configurado.");
      return;
    }

    const chats =
      await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, "json") || [];

    const registrado =
      Array.isArray(chats) &&
      chats.includes(String(chatId));

    await enviarMensaje(
      env,
      chatId,
      registrado
        ? "✅ Tu chat está registrado para futuras alertas.\n\nLas comprobaciones y notificaciones automáticas todavía están pendientes de configurar."
        : "Tu chat todavía no está registrado. Envía /start para registrarlo."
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

  if (comando === "/importacion") {
    const estado = await obtenerEstado(env);

    if (!estado) {
      await enviarMensaje(
        env,
        chatId,
        "Todavía no hay información de importación."
      );
      return;
    }

    await enviarMensaje(
      env,
      chatId,
      "📦 PROGRESO DEL CATÁLOGO\n\n" +
      `Importados aproximadamente: ${estado.siguienteOffset || 0}\n` +
      `Total de la fuente: ${estado.totalFuente || "Desconocido"}\n` +
      `Siguiente posición: ${estado.siguienteOffset || 0}\n` +
      `Completado: ${estado.completado ? "Sí" : "No"}\n` +
      `Última tanda: ${estado.ultimaImportacion || "Sin datos"}`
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
      "\n\nLa extracción automática de las tablas RTP de Bet365 todavía no está completada."
    );
    return;
  }

  if (comando === "/casino777") {
    const resultado = await env.RTP_DB?.get(
      CLAVE_CASINO777,
      "json"
    );

    if (!resultado) {
      await enviarMensaje(
        env,
        chatId,
        "Todavía no hay ninguna exploración guardada de Casino777."
      );
      return;
    }

    const muestra = (resultado.coincidencias || [])
      .slice(0, 10)
      .map((juego, i) =>
        `${i + 1}. ${juego.nombre} — ${juego.proveedor || "Proveedor desconocido"}`
      )
      .join("\n");

    await enviarMensaje(
      env,
      chatId,
      "🔎 EXPLORACIÓN CASINO777\n\n" +
      `Juegos del catálogo revisados: ${resultado.juegosRevisados}\n` +
      `Coincidencias textuales: ${resultado.totalCoincidencias}\n` +
      `Fecha: ${resultado.fechaRevision}\n\n` +
      (muestra || "No se encontraron coincidencias.") +
      "\n\n⚠️ Las coincidencias necesitan validación; no confirman disponibilidad para jugar."
    );
    return;
  }

  if (comando === "/catalogo") {
    const numero =
      Number(texto.replace(/^\/catalogo/i, "").trim()) ||
      Number(texto.split(/\s+/)[1]) ||
      1;

    if (!Number.isInteger(numero) || numero < 1) {
      await enviarMensaje(
        env,
        chatId,
        "Usa /catalogo 1, /catalogo 2, etc."
      );
      return;
    }

    const estado = await obtenerEstado(env);
    const total = Number(estado?.totalFuente || 0);
    const inicio = (numero - 1) * 20;
    const fin = Math.min(inicio + 20, total);

    if (inicio >= total) {
      await enviarMensaje(
        env,
        chatId,
        "No hay más juegos en esa página."
      );
      return;
    }

    const cache = new Map();
    const lineas = [];

    for (let i = inicio; i < fin; i++) {
      const offset =
        Math.floor(i / TAMANO_TANDA) * TAMANO_TANDA;

      if (!cache.has(offset)) {
        const lote = await env.RTP_DB.get(
          `catalogo:tools:${offset}`,
          "json"
        );

        cache.set(offset, Array.isArray(lote) ? lote : []);
      }

      const lote = cache.get(offset);
      const juego = lote[i - offset];

      if (juego) {
        const nombre =
          juego.canonical_name || "Nombre no disponible";

        const proveedor =
          juego.provider_display || "Proveedor desconocido";

        const rtp =
          juego.stated_rtp != null
            ? ` | RTP: ${juego.stated_rtp}`
            : "";

        lineas.push(
          `${i + 1}. ${nombre}\n   ${proveedor}${rtp}`
        );
      }
    }

    if (lineas.length === 0) {
      await enviarMensaje(
        env,
        chatId,
        "Esa página todavía no está importada."
      );
      return;
    }

    await enviarMensaje(
      env,
      chatId,
      `🎰 CATÁLOGO - PÁGINA ${numero}\n\n` +
      lineas.join("\n\n") +
      `\n\nSiguiente página: /catalogo ${numero + 1}`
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
      url.pathname === "/importacion-estado"
    ) {
      const estado = await obtenerEstado(env);

      return Response.json(
        estado || {
          mensaje: "Todavía no hay importación registrada."
        }
      );
    }

    if (
      request.method === "GET" &&
      url.pathname === "/casino777-test"
    ) {
      try {
        const respuesta = await fetch(URL_CASINO777, {
          headers: {
            "Accept": "text/html",
            "User-Agent": "Mozilla/5.0"
          }
        });

        const html = await respuesta.text();

        const ejemplos = [
          "Big Bass Bonanza",
          "Book of Dead",
          "Gonzo's Quest",
          "Starburst"
        ];

        return Response.json({
          operador: "Casino777 España",
          estadoHTTP: respuesta.status,
          paginaAccesible: respuesta.ok,
          bytesRecibidos: html.length,
          juegosDetectados: ejemplos.filter(nombre =>
            html.toLowerCase().includes(nombre.toLowerCase())
          ),
          nota: "Prueba de acceso; todavía no importa juegos."
        });
      } catch (error) {
        return Response.json(
          { error: error.message },
          { status: 500 }
        );
      }
    }

    // Nueva ruta: explora el HTML y compara los títulos del catálogo.
    if (
      request.method === "GET" &&
      url.pathname === "/casino777-escanear"
    ) {
      try {
        const resultado = await escanearCasino777(env);

        return Response.json({
          operador: resultado.operador,
          estadoHTTP: resultado.estadoHTTP,
          juegosRevisados: resultado.juegosRevisados,
          totalCoincidencias: resultado.totalCoincidencias,
          muestra: resultado.coincidencias.slice(0, 30),
          fechaRevision: resultado.fechaRevision,
          nota: resultado.criterio
        });
      } catch (error) {
        console.error("Error escaneando Casino777:", error);

        return Response.json(
          { error: error.message },
          { status: 500 }
        );
      }
    }

    if (
      request.method === "GET" &&
      url.pathname === "/casino777-resultados"
    ) {
      const resultado = await env.RTP_DB?.get(
        CLAVE_CASINO777,
        "json"
      );

      return Response.json(
        resultado || {
          mensaje: "Todavía no hay resultados guardados."
        }
      );
    }

    if (
      request.method === "GET" &&
      url.pathname === "/bet365-test"
    ) {
      try {
        const respuesta = await fetch(
          `${FUENTE_TOOLSGAMBLING}?game_type=slot&limit=5&sort=name`,
          {
            headers: {
              "Accept": "application/json",
              "User-Agent": "Mozilla/5.0"
            }
          }
        );

        const datos = await respuesta.json();

        return Response.json({
          estado: respuesta.status,
          total: datos.meta?.filtered ?? null,
          juegosRecibidos: datos.items?.length || 0,
          muestra: (datos.items || []).map(juego => ({
            nombre: juego.canonical_name,
            proveedor: juego.provider_display,
            rtp: juego.stated_rtp,
            fuente: juego.source_url
          })),
          atribucion: "ToolsGambling, CC BY 4.0"
        });
      } catch (error) {
        return Response.json(
          { error: error.message },
          { status: 500 }
        );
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

    if (
      request.method === "GET" &&
      url.pathname === "/setup"
    ) {
      const resultado = await telegram(env, "setWebhook", {
        url: `${url.origin}/`,
        secret_token: env.TELEGRAM_WEBHOOK_SECRET
      });

      return Response.json(resultado);
    }

    if (
      request.method === "POST" &&
      url.pathname === "/"
    ) {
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

  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      importarSiguienteTanda(env)
        .then(resultado =>
          console.log("Importación automática:", resultado)
        )
        .catch(error =>
          console.error("Error de importación:", error)
        )
    );
  }
};
