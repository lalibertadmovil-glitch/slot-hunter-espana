const TELEGRAM_API = "https://api.telegram.org";
const FUENTE_TOOLSGAMBLING = "https://toolsgambling.com/api/rtp/list";
const URL_CASINO777 = "https://www.casino777.es/tragaperras";
const URL_DGOJ_CASINO777 = "https://www.ordenacionjuego.es/operadores-juego/operadores-licencia/operadores/digital-distribution-management-iberica-sa";
const URL_DGOJ_REGISTRO = "https://www.ordenacionjuego.es/operadores-juego/operadores-licencia/operadores";
const OPERADORES_VERIFICADOS = [
  {
    nombre: "Casino777 España",
    razonSocial: "Digital Distribution Management Ibérica, S.A.",
    dominios: ["casino777.es", "bet777.es", "777.es"],
    licenciaSingular: "Máquinas de azar",
    estadoLicencia: "verificada_en_ficha_oficial_DGOJ",
    fuenteLicencia: URL_DGOJ_CASINO777,
    catalogoPublico: URL_CASINO777,
    escaneoAutomatico: true
  },
  {
    nombre: "FuegoCasino / PlatinCasino",
    razonSocial: "8PE España, PLC",
    dominios: ["fuegocasino.es", "platincasino.es"],
    licenciaSingular: "Máquinas de azar",
    estadoLicencia: "verificada_en_ficha_oficial_DGOJ",
    fuenteLicencia: "https://www.ordenacionjuego.es/operadores-juego/operadores-licencia/operadores/8pe-espana-plc",
    catalogosPublicos: ["https://www.fuegocasino.es/slots", "https://www.platincasino.es/lista-de-juegos"],
    escaneoAutomatico: true
  },
  {
    nombre: "Betway",
    razonSocial: "Betway Spain, S.A.",
    dominios: ["betway.es"],
    licenciaSingular: "Máquinas de azar",
    estadoLicencia: "verificada_en_ficha_oficial_DGOJ",
    fuenteLicencia: "https://www.ordenacionjuego.es/operadores-juego/operadores-licencia/operadores/betway-spain-sa",
    catalogosPublicos: ["https://betway.es/es/es/casino/slots"],
    escaneoAutomatico: true
  }
];

const TAMANO_TANDA = 100;
const CLAVE_ESTADO = "catalogo:tools:estado";
const CLAVE_CHATS_ALERTAS = "alertas:chats";
const CLAVE_CASINO777 = "casino:casino777:coincidencias";
const INTERVALO_ESCANEO = 60 * 60 * 1000;
const PRECIO_PREMIUM_STARS = 100;
const PERIODO_PREMIUM_SEGUNDOS = 2592000;
const DURACION_PRUEBA_MS = 24 * 60 * 60 * 1000;
async function obtenerAcceso(env, userId) {
  const id = String(userId ?? "").trim();
  const adminId = String(env.ADMIN_CHAT_ID ?? "").trim();
  if (adminId && id === adminId) return { tipo: "admin", activo: true };
  const registro = await env.RTP_DB?.get("premium:usuario:" + id, "json");
  if (registro?.expiraEn && registro.expiraEn > Date.now()) return { tipo: "premium", activo: true, expiraEn: registro.expiraEn };
  const prueba = await env.RTP_DB?.get("premium:prueba:" + id, "json");
  if (prueba?.expiraEn && prueba.expiraEn > Date.now()) return { tipo: "prueba", activo: true, expiraEn: prueba.expiraEn };
  return { tipo: "inactivo", activo: false, pruebaUsada: Boolean(prueba) };
}
async function iniciarPruebaGratis(env, userId) {
  if (!env.RTP_DB) throw new Error("KV RTP_DB no está configurado");
  const key = "premium:prueba:" + String(userId);
  let prueba = await env.RTP_DB.get(key, "json");
  if (!prueba) {
    prueba = { inicio: Date.now(), expiraEn: Date.now() + DURACION_PRUEBA_MS };
    await env.RTP_DB.put(key, JSON.stringify(prueba));
  }
  return prueba;
}
async function enviarFacturaPremium(env, chatId) {
  return telegram(env, "sendInvoice", {
    chat_id: chatId, title: "SLOT HOT ESPAÑA Premium",
    description: "Acceso Premium durante 30 días. Suscripción mensual en Telegram Stars.",
    payload: "slot_hot_premium_monthly:" + String(chatId), provider_token: "",
    currency: "XTR", prices: [{ label: "Premium mensual", amount: PRECIO_PREMIUM_STARS }],
    subscription_period: PERIODO_PREMIUM_SEGUNDOS
  });
}
async function procesarPagoExitoso(env, mensaje) {
  const pago = mensaje?.successful_payment;
  const chatId = mensaje?.chat?.id;
  const userId = mensaje?.from?.id;
  if (!pago || mensaje.chat?.type !== "private" || !chatId || !userId ||
      String(chatId) !== String(userId) || pago.currency !== "XTR" ||
      pago.total_amount !== PRECIO_PREMIUM_STARS ||
      pago.invoice_payload !== "slot_hot_premium_monthly:" + String(userId)) return;
  if (!env.RTP_DB) throw new Error("KV RTP_DB no está configurado");

  const chargeId = pago.telegram_payment_charge_id;
  const expiraEn = Number(pago.subscription_expiration_date) * 1000;
  if (!chargeId || !Number.isFinite(expiraEn) || expiraEn <= 0) {
    throw new Error("El pago no contiene identificadores o caducidad válidos");
  }
  const clavePago = "premium:pago:" + chargeId;
  if (await env.RTP_DB.get(clavePago)) return;

  const claveUsuario = "premium:usuario:" + String(userId);
  const anterior = await env.RTP_DB.get(claveUsuario, "json") || {};
  const expiraFinal = Math.max(Number(anterior.expiraEn || 0), expiraEn);
  const chargeInicial = pago.is_first_recurring
    ? chargeId
    : (anterior.subscriptionChargeId || chargeId);

  await env.RTP_DB.put("premium:pago_detalle:" + chargeId, JSON.stringify({
    userId: String(userId), chatId: String(chatId), invoicePayload: pago.invoice_payload,
    totalAmount: pago.total_amount, currency: pago.currency, procesadoEn: Date.now(),
    subscriptionChargeId: chargeInicial, subscriptionExpirationDate: expiraEn,
    isRecurring: Boolean(pago.is_recurring), isFirstRecurring: Boolean(pago.is_first_recurring)
  }));
  await env.RTP_DB.put(claveUsuario, JSON.stringify({
    ...anterior, tipo: "premium", expiraEn: expiraFinal,
    ultimoPago: Date.now(), ultimoPagoChargeId: chargeId,
    subscriptionChargeId: chargeInicial, telegramPaymentChargeId: chargeInicial,
    isRecurring: Boolean(pago.is_recurring), renovacionCancelada: false,
    estadoSuscripcion: "active"
  }));
  await env.RTP_DB.put(clavePago, "procesado");
  await enviarMensaje(env, chatId,
    "⭐ ¡Pago recibido! SLOT HOT ESPAÑA Premium está activo hasta " +
    new Date(expiraFinal).toISOString() + ". Para cancelar la próxima renovación usa /cancelarpremium.");
  const adminId = String(env.ADMIN_CHAT_ID ?? "").trim();
  if (adminId && adminId !== String(userId)) {
    try {
      await enviarMensaje(env, adminId,
        "💳 NUEVA SUSCRIPCIÓN — SLOT HOT ESPAÑA\\n\\n" +
        "Usuario: " + String(userId) + "\\n" +
        "Importe: " + pago.total_amount + " ⭐\\n" +
        "Caduca: " + new Date(expiraFinal).toLocaleString("es-ES", { timeZone: "Europe/Madrid" })
      );
    } catch (error) {
      console.error("No se pudo avisar al administrador del pago:", error);
    }
  }
}

async function procesarReembolso(env, mensaje) {
  const reembolso = mensaje?.refunded_payment;
  const chatId = mensaje?.chat?.id;
  const chargeId = reembolso?.telegram_payment_charge_id;
  if (!reembolso || reembolso.currency !== "XTR" || reembolso.total_amount !== PRECIO_PREMIUM_STARS ||
      !chatId || mensaje.chat?.type !== "private" || !chargeId || !env.RTP_DB) return;

  const detalle = await env.RTP_DB.get("premium:pago_detalle:" + chargeId, "json");
  if (!detalle || detalle.userId !== String(chatId) ||
      reembolso.invoice_payload !== "slot_hot_premium_monthly:" + String(chatId)) return;
  const claveReembolso = "premium:reembolso:" + chargeId;
  if (await env.RTP_DB.get(claveReembolso)) return;

  const claveUsuario = "premium:usuario:" + String(chatId);
  const accesoActual = await env.RTP_DB.get(claveUsuario, "json");
  const esPagoVigente = accesoActual?.ultimoPagoChargeId === chargeId;
  if (esPagoVigente) {
    accesoActual.expiraEn = Date.now();
    accesoActual.reembolsado = true;
    await env.RTP_DB.put(claveUsuario, JSON.stringify(accesoActual));
  }

  // Si se reembolsa el primer cargo, intentamos detener futuras renovaciones.
  if (detalle.subscriptionChargeId === chargeId && accesoActual?.subscriptionChargeId) {
    try {
      await telegram(env, "editUserStarSubscription", {
        user_id: Number(chatId),
        telegram_payment_charge_id: accesoActual.subscriptionChargeId,
        is_canceled: true
      });
    } catch (error) {
      console.error("No se pudo cancelar la renovación tras el reembolso:", error);
    }
  }

  await env.RTP_DB.put(claveReembolso, JSON.stringify({
    userId: String(chatId), totalAmount: reembolso.total_amount, fecha: Date.now(),
    revocoAcceso: Boolean(esPagoVigente)
  }));
  await enviarMensaje(env, chatId,
    esPagoVigente
      ? "↩️ Reembolso registrado. El acceso asociado a ese último pago ha sido desactivado."
      : "↩️ Reembolso registrado. Tu acceso actual se mantiene porque corresponde a un periodo de pago posterior."
  );
}

async function procesarActualizacionSuscripcion(env, actualizacion) {
  const sub = actualizacion?.subscription;
  if (!sub?.user?.id || !sub.invoice_payload || !env.RTP_DB) return;
  const userId = String(sub.user.id);
  if (sub.invoice_payload !== "slot_hot_premium_monthly:" + userId) return;

  const clave = "premium:usuario:" + userId;
  const registro = await env.RTP_DB.get(clave, "json");
  if (!registro) return;

  const estadoAnterior = registro.estadoSuscripcion || "";
  if (sub.state === "canceled") {
    registro.renovacionCancelada = true;
    registro.estadoSuscripcion = "canceled";
  } else if (sub.state === "active") {
    registro.renovacionCancelada = false;
    registro.estadoSuscripcion = "active";
  } else if (sub.state === "failed") {
    registro.estadoSuscripcion = "failed";
  } else {
    return;
  }
  await env.RTP_DB.put(clave, JSON.stringify(registro));

  if (estadoAnterior === registro.estadoSuscripcion) return;
  const chatId = Number(userId);
  const mensajes = {
    canceled: "ℹ️ La renovación automática de Premium está cancelada. Mantendrás el acceso hasta la fecha ya pagada: " + new Date(registro.expiraEn).toISOString() + ".",
    active: "✅ La renovación automática de Premium está activa de nuevo.",
    failed: "⚠️ Telegram ha informado de que no se ha podido renovar Premium. Tu acceso actual se mantiene hasta la fecha ya pagada: " + new Date(registro.expiraEn).toISOString() + ". Revisa tu saldo de Stars y la suscripción en Telegram."
  };
  await enviarMensaje(env, chatId, mensajes[registro.estadoSuscripcion]);
}

async function cambiarRenovacionPremium(env, userId, cancelar) {
  const id = String(userId);
  const registro = await env.RTP_DB?.get("premium:usuario:" + id, "json");
  if (!registro || !registro.expiraEn || registro.expiraEn <= Date.now()) {
    return { ok: false, mensaje: "No encuentro una suscripción Premium activa que puedas gestionar." };
  }
  const chargeId = registro.subscriptionChargeId || registro.telegramPaymentChargeId;
  if (!chargeId) {
    return { ok: false, mensaje: "No encuentro el identificador de tu suscripción. Contacta con @slothotespana para que podamos revisarlo." };
  }
  await telegram(env, "editUserStarSubscription", {
    user_id: Number(id),
    telegram_payment_charge_id: chargeId,
    is_canceled: Boolean(cancelar)
  });
  registro.renovacionCancelada = Boolean(cancelar);
  registro.estadoSuscripcion = cancelar ? "canceled" : "active";
  await env.RTP_DB.put("premium:usuario:" + id, JSON.stringify(registro));
  return {
    ok: true,
    mensaje: cancelar
      ? "✅ Renovación automática cancelada. Seguirás teniendo Premium hasta " + new Date(registro.expiraEn).toISOString() + ". No se hará el siguiente cobro."
      : "✅ Renovación automática reactivada. La suscripción volverá a renovarse cada 30 días."
  };
}

async function procesarPreCheckout(env, query) {
  const payload = query.invoice_payload || "";
  const valido = env.PAYMENTS_ENABLED === "true" &&
    payload === "slot_hot_premium_monthly:" + String(query.from?.id) &&
    query.currency === "XTR" && query.total_amount === PRECIO_PREMIUM_STARS;
  await telegram(env, "answerPreCheckoutQuery", {
    pre_checkout_query_id: query.id, ok: Boolean(valido),
    ...(!valido ? { error_message: "La factura no es válida. Vuelve a solicitarla desde /premium." } : {})
  });
}


function esRutaAdminAutorizada(request, env) {
  const esperado = String(env.TELEGRAM_WEBHOOK_SECRET || "");
  const recibido = String(request.headers.get("Authorization") || "");
  return Boolean(esperado && recibido === "Bearer " + esperado);
}

async function guardarHistorialCambios(env, operador, cambios) {
  if (!env.RTP_DB || !Array.isArray(cambios) || cambios.length === 0) return;
  for (const cambio of cambios) {
    const claveJuego = normalizarNombre(cambio.nombre);
    if (!claveJuego) continue;
    const key = "historial:juego:" + claveJuego;
    const historial = await env.RTP_DB.get(key, "json") || [];
    const evento = {
      operador,
      tipo: cambio.tipo,
      nombre: cambio.nombre,
      anterior: cambio.anterior ?? null,
      actual: cambio.actual ?? null,
      fecha: new Date().toISOString()
    };
    historial.push(evento);
    await env.RTP_DB.put(key, JSON.stringify(historial.slice(-30)), { expirationTtl: 31536000 });
    const resumen = await env.RTP_DB.get("historial:resumen:reciente", "json") || [];
    resumen.push(evento);
    await env.RTP_DB.put("historial:resumen:reciente", JSON.stringify(resumen.slice(-200)), { expirationTtl: 7776000 });
  }
}

async function contarClavesKV(env, prefix) {
  let total = 0;
  let cursor;
  for (let pagina = 0; pagina < 5; pagina++) {
    const resultado = await env.RTP_DB.list({ prefix, limit: 1000, ...(cursor ? { cursor } : {}) });
    total += resultado.keys?.length || 0;
    if (resultado.list_complete || !resultado.cursor) break;
    cursor = resultado.cursor;
  }
  return total;
}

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

async function enviarAlertas(env, texto) {
  if (!env.RTP_DB) return;

  const chats =
    await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, "json") || [];

  if (!Array.isArray(chats)) return;

  for (const chatId of chats) {
    try {
      await enviarMensaje(env, chatId, texto);
    } catch (error) {
      console.error("Error enviando alerta:", error);
    }
  }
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

  if (!respuesta.ok) {
    throw new Error(`Error de la fuente: HTTP ${respuesta.status}`);
  }

  const datos = await respuesta.json();
  const juegos = Array.isArray(datos.items) ? datos.items : [];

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

function normalizarNombre(valor) {
  return String(valor || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/[^a-z0-9]/g, "");
}

function limpiarTextoHTML(valor) {
  return String(valor || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) =>
      String.fromCodePoint(parseInt(h, 16))
    )
    .replace(/&#(\d+);/g, (_, n) =>
      String.fromCodePoint(Number(n))
    )
    .replace(/\s+/g, " ")
    .trim();
}

/*
 * Extrae títulos de enlaces de la página pública.
 * Solo acepta enlaces cuyo texto cercano identifica un proveedor.
 * No inventa RTP ni volatilidad.
 */
function extraerCatalogoPublicadoCasino777(html) {
  const juegos = [];
  const vistos = new Set();

  const regex =
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>([\s\S]{0,250})/gi;

  let m;

  while ((m = regex.exec(html)) !== null) {
    const enlace = m[1];
    const nombre = limpiarTextoHTML(m[2]);
    const alrededor = limpiarTextoHTML(m[3]);

    const proveedorMatch = alrededor.match(
      /^\s*,?\s*de\s+([^:,.]{2,60})/i
    );

    if (
      !proveedorMatch ||
      nombre.length < 3 ||
      nombre.length > 90
    ) {
      continue;
    }

    const clave = normalizarNombre(nombre);

    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);

    juegos.push({
      nombre,
      proveedor: proveedorMatch[1].trim(),
      urlJuego: enlace.startsWith("http")
        ? enlace
        : new URL(enlace, URL_CASINO777).href,
      operador: "Casino777 España",
      fuente: URL_CASINO777,
      fechaDeteccion: new Date().toISOString(),
      rtp: null,
      volatilidad: null,
      estado: "publicado_en_catalogo_publico"
    });
  }

  return juegos;
}

async function crearIndiceCatalogoInternacional(env, totalFuente) {
  const indice = new Map();
  for (let offset = 0; offset < totalFuente; offset += TAMANO_TANDA) {
    const lote = await env.RTP_DB.get(`catalogo:tools:${offset}`, "json");
    if (!Array.isArray(lote)) continue;
    for (const juego of lote) {
      const clave = normalizarNombre(juego.canonical_name);
      if (clave && !indice.has(clave)) {
        indice.set(clave, {
          nombre: juego.canonical_name || null,
          proveedor: juego.provider_display || null,
          rtpFuenteInternacional: juego.stated_rtp ?? null
        });
      }
    }
  }
  return indice;
}

async function escanearCasino777(env) {
  if (!env.RTP_DB) {
    throw new Error("KV RTP_DB no está configurado");
  }

  const estado = await obtenerEstado(env);

  if (!estado || !estado.completado) {
    throw new Error(
      "El catálogo internacional todavía no está completo"
    );
  }

  const respuesta = await fetch(URL_CASINO777, {
    headers: {
      "Accept": "text/html",
      "User-Agent": "Mozilla/5.0 (compatible; SlotHunterEspana/1.0)"
    }
  });

  if (!respuesta.ok) {
    throw new Error(
      `Casino777 respondió HTTP ${respuesta.status}`
    );
  }

  const html = await respuesta.text();
  const juegosCatalogo =
    extraerCatalogoPublicadoCasino777(html);

  if (juegosCatalogo.length === 0) {
    throw new Error(
      "La página respondió, pero no se pudieron extraer títulos y proveedores. No se ha sustituido el catálogo anterior."
    );
  }

  const indiceInternacional = await crearIndiceCatalogoInternacional(
    env,
    Number(estado.totalFuente || 0)
  );
  for (const juego of juegosCatalogo) {
    const coincidencia = indiceInternacional.get(normalizarNombre(juego.nombre));
    juego.coincidenciaCatalogoInternacional = Boolean(coincidencia);
    juego.nombreCatalogoInternacional = coincidencia?.nombre || null;
    juego.proveedorCatalogoInternacional = coincidencia?.proveedor || null;
    juego.rtpFuenteInternacional = coincidencia?.rtpFuenteInternacional ?? null;
    juego.verificacionDisponibilidad = "publicado_en_catalogo_publico_del_operador";
  }

  const anterior = await env.RTP_DB.get(CLAVE_CASINO777, "json");
  const previos = new Map(
    (anterior?.juegosCatalogo || []).map(juego => [
      normalizarNombre(juego.nombre), juego
    ])
  );
  const nuevos = juegosCatalogo.filter(
    juego => !previos.has(normalizarNombre(juego.nombre))
  );
  const cambiosProveedor = juegosCatalogo.filter(juego => {
    const previo = previos.get(normalizarNombre(juego.nombre));
    return previo && previo.proveedor !== juego.proveedor;
  });

  await guardarHistorialCambios(env, "Casino777 España", [
    ...nuevos.map(j => ({ tipo: "alta", nombre: j.nombre, actual: { proveedor: j.proveedor } })),
    ...cambiosProveedor.map(j => ({ tipo: "cambio_proveedor", nombre: j.nombre, anterior: previos.get(normalizarNombre(j.nombre))?.proveedor, actual: j.proveedor }))
  ]);

  const resultado = {
    operador: "Casino777 España",
    url: URL_CASINO777,
    fechaRevision: new Date().toISOString(),
    estadoHTTP: respuesta.status,
    caracteresRecibidos: html.length,
    totalJuegosCatalogoPublico: juegosCatalogo.length,
    nuevasAltasCatalogo: nuevos.length,
    cambiosProveedor: cambiosProveedor.length,
    coincidenciasCatalogoInternacional: juegosCatalogo.filter(juego => juego.coincidenciaCatalogoInternacional).length,
    operadorVerificadoDGOJ: OPERADORES_VERIFICADOS[0],
    juegosCatalogo,
    nota:
      "La ficha oficial DGOJ acredita la licencia singular de Máquinas de azar del operador. Los títulos se han detectado en su catálogo público; esto no garantiza disponibilidad para todas las cuentas o territorios. La coincidencia con ToolsGambling es solo una referencia de catálogo. El RTP de esa fuente no es necesariamente el RTP configurado por el casino. RTP del operador y volatilidad no confirmados."
  };

  await env.RTP_DB.put(
    CLAVE_CASINO777,
    JSON.stringify(resultado)
  );

  if (anterior && (nuevos.length > 0 || cambiosProveedor.length > 0)) {
    const lineasNuevas = nuevos.slice(0, 8)
      .map(juego => `🆕 ${juego.nombre} — ${juego.proveedor}`);
    const lineasCambios = cambiosProveedor.slice(0, 5).map(juego => {
      const previo = previos.get(normalizarNombre(juego.nombre));
      return `🔄 ${juego.nombre}: ${previo?.proveedor || "sin dato"} → ${juego.proveedor}`;
    });
    await enviarAlertas(
      env,
      "🎰 SLOT HOT ESPAÑA\n\n" +
      (nuevos.length ? `Nuevos títulos: ${nuevos.length}\n` : "") +
      (cambiosProveedor.length ? `Cambios de proveedor: ${cambiosProveedor.length}\n` : "") +
      "\n" + [...lineasNuevas, ...lineasCambios].join("\n") +
      `\n\nFuente: ${URL_CASINO777}`
    );
  }

  return resultado;
}


const ESCANEOS_ADICIONALES = [
  { slug: "fuegocasino", operador: "FuegoCasino España", url: "https://www.fuegocasino.es/slots", parser: "juega" },
  { slug: "platincasino", operador: "PlatinCasino España", url: "https://www.platincasino.es/lista-de-juegos", parser: "resenas" },
  { slug: "betway", operador: "Betway España", url: "https://betway.es/es/es/casino/slots", parser: "betwayRtp" }
];

function extraerCatalogoAdicional(html, config) {
  const resultados = [];
  const vistos = new Set();
  if (config.parser === "betwayRtp") {
    const filas = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let fila;
    while ((fila = filas.exec(html)) !== null) {
      const celdas = [...fila[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)]
        .map(x => limpiarTextoHTML(x[1]));
      if (celdas.length < 2) continue;
      const nombre = celdas[0].trim();
      const valor = celdas[1].match(/([0-9]{2,3}(?:[.,][0-9]{1,3})?)\s*%?/);
      if (!valor || nombre.length < 3 || nombre.length > 90) continue;
      const rtp = Number(valor[1].replace(",", "."));
      if (!Number.isFinite(rtp) || rtp < 50 || rtp > 100) continue;
      const clave = normalizarNombre(nombre);
      if (!clave || vistos.has(clave)) continue;
      vistos.add(clave);
      resultados.push({
        nombre, proveedor: null, urlJuego: null,
        operador: config.operador, fuente: config.url,
        fechaDeteccion: new Date().toISOString(),
        rtp, rtpFuente: "tabla de RTP teórico publicada en la página pública de Betway España",
        volatilidad: null, estado: "titulo_y_rtp_publicados_en_pagina_oficial"
      });
    }  } else if (config.parser === "juega") {
    const regex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = regex.exec(html)) !== null) {
      const texto = limpiarTextoHTML(m[2]);
      const titulo = texto.match(/^Juega\s+(.+)$/i);
      if (!titulo) continue;
      const nombre = titulo[1].trim();
      if (nombre.length < 3 || nombre.length > 90) continue;
      if (/^(ahora|aquí|mas información|más información)$/i.test(nombre)) continue;
      if (/\b(ruleta|roulette|blackjack|p[oó]ker|bingo)\b/i.test(nombre)) continue;
      const clave = normalizarNombre(nombre);
      if (!clave || vistos.has(clave)) continue;
      vistos.add(clave);
      let urlJuego = null;
      try { urlJuego = new URL(m[1], config.url).href; } catch (_) {}
      resultados.push({
        nombre: nombre,
        proveedor: null,
        urlJuego: urlJuego,
        operador: config.operador,
        fuente: config.url,
        fechaDeteccion: new Date().toISOString(),
        rtp: null,
        volatilidad: null,
        estado: "ejemplo_destacado_en_pagina_publica_no_catalogo_completo"
      });
    }
  } else if (config.parser === "resenas") {
    const regex = /<h[3-6]\b[^>]*>([\s\S]*?)<\/h[3-6]>([\s\S]{0,260})/gi;
    let m;
    while ((m = regex.exec(html)) !== null) {
      const nombre = limpiarTextoHTML(m[1]);
      const bloque = m[2];
      if (nombre.length < 3 || nombre.length > 90) continue;
      if (/^(lista de reseñas|buscar juego|juegos|información|ahora|inicio|casino)$/i.test(nombre)) continue;
      if (/\b(ruleta|roulette|blackjack|p[oó]ker|bingo)\b/i.test(nombre)) continue;
      const clave = normalizarNombre(nombre);
      if (!clave || vistos.has(clave)) continue;
      vistos.add(clave);
      const rm = bloque.match(/RTP\s*:?\s*([0-9]{1,3}(?:[.,][0-9]{1,3})?)/i);
      const rv = rm ? Number(rm[1].replace(",", ".")) : null;
      const rtp = Number.isFinite(rv) && rv >= 50 && rv <= 100 ? rv : null;
      const contexto = html.slice(Math.max(0, m.index - 500), m.index + m[0].length);
      const pm = contexto.match(/<img\b[^>]*alt=["']([^"']{2,60})["']/i);
      resultados.push({
        nombre: nombre,
        proveedor: pm ? limpiarTextoHTML(pm[1]) : null,
        urlJuego: null,
        operador: config.operador,
        fuente: config.url,
        fechaDeteccion: new Date().toISOString(),
        rtp: rtp,
        rtpFuente: rtp === null ? null : "ficha pública de reseña del operador",
        volatilidad: null,
        estado: "publicado_en_pagina_publica_del_operador"
      });
    }
  } else {
    const regex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>([\s\S]{0,300})/gi;
    let m;
    while ((m = regex.exec(html)) !== null) {
      const nombre = limpiarTextoHTML(m[2]);
      const alrededor = limpiarTextoHTML(m[3]);
      const pm = alrededor.match(/^\s*,?\s*de\s+([^:,.]{2,60})/i);
      if (nombre.length < 3 || nombre.length > 90 || !pm) continue;
      const clave = normalizarNombre(nombre);
      if (!clave || vistos.has(clave)) continue;
      vistos.add(clave);
      let urlJuego = null;
      try { urlJuego = new URL(m[1], config.url).href; } catch (_) {}
      resultados.push({
        nombre: nombre, proveedor: pm[1].trim(), urlJuego: urlJuego,
        operador: config.operador, fuente: config.url,
        fechaDeteccion: new Date().toISOString(), rtp: null,
        volatilidad: null, estado: "publicado_en_pagina_publica_del_operador"
      });
    }
  }
  return resultados;
}

async function escanearOperadorAdicional(env, config) {
  const respuesta = await fetch(config.url, {
    headers: { "Accept": "text/html", "User-Agent": "Mozilla/5.0 (compatible; SlotHunterEspana/1.0)" }
  });
  if (!respuesta.ok) throw new Error(config.operador + ": HTTP " + respuesta.status);
  const html = await respuesta.text();
  const juegos = extraerCatalogoAdicional(html, config);
  if (!juegos.length) throw new Error(config.operador + ": página accesible, pero no se extrajeron títulos con el formato esperado; se conservan los datos anteriores.");
  const clave = "casino:" + config.slug + ":catalogo";
  const anterior = await env.RTP_DB.get(clave, "json");
  const previos = new Map((anterior?.juegos || []).map(j => [normalizarNombre(j.nombre), j]));
  const nuevos = juegos.filter(j => !previos.has(normalizarNombre(j.nombre)));
  const cambiosProveedor = juegos.filter(j => {
    const previo = previos.get(normalizarNombre(j.nombre));
    return previo && previo.proveedor && j.proveedor && previo.proveedor !== j.proveedor;
  });
  const cambiosRtp = juegos.filter(j => {
    const previo = previos.get(normalizarNombre(j.nombre));
    return previo && previo.rtp != null && j.rtp != null && Number(previo.rtp) !== Number(j.rtp);
  });
  await guardarHistorialCambios(env, config.operador, [
    ...nuevos.map(j => ({ tipo: "alta", nombre: j.nombre, actual: { proveedor: j.proveedor, rtp: j.rtp } })),
    ...cambiosProveedor.map(j => ({ tipo: "cambio_proveedor", nombre: j.nombre, anterior: previos.get(normalizarNombre(j.nombre))?.proveedor, actual: j.proveedor })),
    ...cambiosRtp.map(j => ({ tipo: "cambio_rtp", nombre: j.nombre, anterior: previos.get(normalizarNombre(j.nombre))?.rtp, actual: j.rtp }))
  ]);
  const resultado = {
    operador: config.operador, url: config.url, estadoHTTP: respuesta.status,
    fechaRevision: new Date().toISOString(), totalJuegosPaginaPublica: juegos.length,
    nuevasAltas: nuevos.length, cambiosProveedor: cambiosProveedor.length,
    cambiosRtp: cambiosRtp.length, juegos: juegos,
    nota: config.parser === "juega" ? "Solo se extraen ejemplos destacados enlazados en el contenido editorial estático. La cuadrícula del catálogo se carga dinámicamente y no se ha podido leer completa; estos resultados no representan todo el catálogo. Disponibilidad por cuenta no confirmada." : config.parser === "betwayRtp" ? "Se extraen únicamente títulos y RTP teóricos que aparecen juntos en la tabla pública de Betway España. No representa el catálogo completo ni garantiza disponibilidad para todas las cuentas. Volatilidad no confirmada." : "Títulos encontrados en la página pública de reseñas. No garantiza acceso para todas las cuentas. El RTP mostrado es el publicado en esa reseña y no equivale necesariamente al RTP configurado en la sesión de juego. Volatilidad no confirmada."
  };
  await env.RTP_DB.put(clave, JSON.stringify(resultado));
  if (anterior && (nuevos.length || cambiosProveedor.length || cambiosRtp.length)) {
    const detalle = [
      ...nuevos.slice(0, 8).map(j => "🆕 " + j.nombre + (j.proveedor ? " — " + j.proveedor : "")),
      ...cambiosProveedor.slice(0, 5).map(j => "🔄 " + j.nombre + ": " + (previos.get(normalizarNombre(j.nombre))?.proveedor || "sin dato") + " → " + j.proveedor),
      ...cambiosRtp.slice(0, 8).map(j => "📊 " + j.nombre + ": RTP " + previos.get(normalizarNombre(j.nombre)).rtp + "% → " + j.rtp + "%")
    ];
    await enviarAlertas(env,
      "🎰 SLOT HOT ESPAÑA — " + config.operador + "\n\nNuevas altas: " + nuevos.length +
      "\nCambios de proveedor: " + cambiosProveedor.length +
      "\nCambios de RTP publicado: " + cambiosRtp.length + "\n\n" + detalle.join("\n") +
      "\n\nFuente: " + config.url
    );
  }
  return resultado;
}

async function escanearOperadoresAdicionales(env, forzar = false) {
  const resultados = [];
  for (const config of ESCANEOS_ADICIONALES) {
    try {
      const clave = "casino:" + config.slug + ":catalogo";
      const anterior = await env.RTP_DB.get(clave, "json");
      const ultima = anterior?.fechaRevision ? new Date(anterior.fechaRevision).getTime() : 0;
      if (!forzar && Date.now() - ultima < INTERVALO_ESCANEO) {
        resultados.push({ operador: config.operador, estado: "omitido_por_intervalo", ultimaRevision: anterior.fechaRevision, juegos: anterior.totalJuegosPaginaPublica || 0 });
        continue;
      }
      const r = await escanearOperadorAdicional(env, config);
      resultados.push({ operador: r.operador, estado: "correcto", juegos: r.totalJuegosPaginaPublica, nuevasAltas: r.nuevasAltas });
    } catch (error) {
      console.error("Error escaneando operador:", config.operador, error);
      resultados.push({ operador: config.operador, estado: "pendiente_o_error", error: error.message });
    }
  }
  return resultados;
}


async function obtenerCatalogoUnificado(env) {
  const porNombre = new Map();
  const agregar = (juego, operador, fuente, fechaRevision) => {
    const nombre = String(juego?.nombre || "").trim();
    const clave = normalizarNombre(nombre);
    if (!clave) return;
    if (!porNombre.has(clave)) porNombre.set(clave, { nombre, proveedores: [], operadores: [], rtpsPublicados: [], rtpFuenteInternacional: null, volatilidad: null, fuentes: [], fechasVerificacion: [] });
    const item = porNombre.get(clave);
    if (juego.proveedor && !item.proveedores.includes(juego.proveedor)) item.proveedores.push(juego.proveedor);
    if (operador && !item.operadores.includes(operador)) item.operadores.push(operador);
    if (juego.rtp != null && Number.isFinite(Number(juego.rtp)) && operador) {
      const dato = { operador, valor: Number(juego.rtp), tipo: juego.rtpFuente || "RTP publicado en página del operador" };
      if (!item.rtpsPublicados.some(x => x.operador === dato.operador && x.valor === dato.valor)) item.rtpsPublicados.push(dato);
    }
    if (juego.rtpFuenteInternacional != null && Number.isFinite(Number(juego.rtpFuenteInternacional))) {
      item.rtpFuenteInternacional = Number(juego.rtpFuenteInternacional);
    }
    if (fuente && !item.fuentes.includes(fuente)) item.fuentes.push(fuente);
    if (fechaRevision && operador && !item.fechasVerificacion.some(x => x.operador === operador && x.fecha === fechaRevision)) {
      item.fechasVerificacion.push({ operador, fecha: fechaRevision });
    }
  };

  // El catálogo internacional amplía la búsqueda, pero no se presenta como
  // disponibilidad en España ni como RTP configurado por un operador.
  const estado = await obtenerEstado(env);
  if (estado?.completado && Number(estado.totalFuente) > 0) {
    for (let offset = 0; offset < Number(estado.totalFuente); offset += TAMANO_TANDA) {
      const lote = await env.RTP_DB.get("catalogo:tools:" + offset, "json");
      if (!Array.isArray(lote)) continue;
      for (const juego of lote) {
        agregar({
          nombre: juego.canonical_name,
          proveedor: juego.provider_display,
          rtpFuenteInternacional: juego.stated_rtp
        }, null, "ToolsGambling (catálogo internacional, CC BY 4.0)", estado.ultimaImportacion);
      }
    }
  }

  const casino = await env.RTP_DB.get(CLAVE_CASINO777, "json");
  for (const juego of casino?.juegosCatalogo || []) agregar(juego, "Casino777 España", juego.fuente || URL_CASINO777, casino?.fechaRevision);
  for (const config of ESCANEOS_ADICIONALES) {
    const datos = await env.RTP_DB.get("casino:" + config.slug + ":catalogo", "json");
    for (const juego of datos?.juegos || []) agregar(juego, config.operador, juego.fuente || config.url, datos?.fechaRevision);
  }
  return [...porNombre.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

async function enviarRankingDiario(env, opciones = {}) {
  if (!env.IGAMING_API_KEY || !env.RTP_DB) {
    if (opciones.forzar) throw new Error('Falta IGAMING_API_KEY o RTP_DB');
    return;
  }
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const reloj = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  if (!opciones.forzar && (reloj.hour !== '09' || Number(reloj.minute) > 10)) return;
  const fecha = reloj.year + '-' + reloj.month + '-' + reloj.day;
  const chats = opciones.chatId ? [String(opciones.chatId)] : await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, 'json') || [];
  if (!Array.isArray(chats) || chats.length === 0) return;
  const pendientes = [];
  for (const chatId of chats) {
    const claveEnvio = 'ranking:demanda:enviado:' + fecha + ':' + String(chatId);
    if (opciones.forzar || !(await env.RTP_DB.get(claveEnvio))) pendientes.push({ chatId, claveEnvio });
  }
  if (pendientes.length === 0) return;
  const url = 'https://i-gaming.tools/api/v1/demand/?by=slot&country=ES&ordering=-volume_12m&page_size=5';
  const respuesta = await fetch(url, { headers: { Authorization: 'Token ' + env.IGAMING_API_KEY, Accept: 'application/json' } });
  const datos = await respuesta.json();
  if (!respuesta.ok) throw new Error('iGaming Tools HTTP ' + respuesta.status + ': ' + String(datos.detail || datos.error || 'respuesta no válida').slice(0, 180));
  if (datos?.meta?.by !== 'slot' || datos?.meta?.country !== 'ES' || !Array.isArray(datos.results)) throw new Error('Respuesta de demanda inesperada para el mercado ES');
  const top = datos.results.slice(0, 5).filter((fila) => fila?.slot?.name && Number.isFinite(Number(fila.volume_12m)));
  if (top.length !== 5) throw new Error('La fuente no ha devuelto cinco slots válidas para España');
  const ventana = datos.meta.window ? datos.meta.window.start + ' a ' + datos.meta.window.end : 'últimos 12 meses';
  const captura = datos.meta.coverage?.computed_at ? new Date(datos.meta.coverage.computed_at).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' }) : 'no indicada por la fuente';
  const lineas = top.map((fila, i) => {
    const proveedor = fila.slot.provider?.name || 'Proveedor no indicado';
    return (i + 1) + '. ' + fila.slot.name + ' — ' + proveedor + '\n   Demanda de búsqueda (12 meses): ' + Number(fila.volume_12m).toLocaleString('es-ES');
  });
  const recientes = await env.RTP_DB.get('historial:resumen:reciente', 'json') || [];
  const desde = Date.now() - 24 * 60 * 60 * 1000;
  const cambios24h = Array.isArray(recientes) ? recientes.filter(x => new Date(x.fecha).getTime() >= desde) : [];
  const resumenCambios = cambios24h.slice(-12).map(x =>
    (x.tipo === 'alta' ? '🆕 ' : x.tipo === 'cambio_rtp' ? '📊 ' : '🔄 ') +
    x.nombre + ' — ' + x.operador + (x.tipo === 'cambio_rtp' ? ': ' + x.anterior + '% → ' + x.actual + '%' : '')
  );
  const seccionCambios = cambios24h.length
    ? '\n\n📡 CAMBIOS DETECTADOS EN LAS ÚLTIMAS 24 H\n' + resumenCambios.join('\n')
    : '\n\n📡 Sin altas ni cambios de RTP/proveedor registrados en las últimas 24 horas.';
  const mensaje = '🔥 SLOT HOT ESPAÑA — TOP 5 POR DEMANDA\n' + '🇪🇸 Mercado: España\n' + '📊 Periodo medido: ' + ventana + '\n' + '🕒 Última captura de la fuente: ' + captura + '\n\n' + lineas.join('\n\n') + seccionCambios + '\n\n' + 'Fuente: iGaming Tools (i-gaming.tools).\n' + 'Ranking por volumen de búsquedas agregado; no representa partidas jugadas hoy, RTP ni probabilidades de ganar.';
  for (const destino of pendientes) {
    try {
      await enviarMensaje(env, destino.chatId, mensaje);
      if (!opciones.forzar) await env.RTP_DB.put(destino.claveEnvio, '1', { expirationTtl: 1209600 });
    } catch (error) {
      console.error('No se pudo enviar el ranking diario a ' + String(destino.chatId) + ':', error);
      if (opciones.forzar) throw error;
    }
  }
}


async function buscarGoogleGemini(env, consulta) {
  if (!env.GEMINI_API_KEY) return { error: "GEMINI_API_KEY no está configurada." };
  const consultaLimpia = String(consulta || "").trim().slice(0, 180);
  if (!consultaLimpia) return { error: "Escribe un título o término para buscar." };
  const cacheKey = "busqueda:google:" + normalizarNombre(consultaLimpia);
  if (env.RTP_DB) {
    const cache = await env.RTP_DB.get(cacheKey, "json");
    if (cache?.texto) return { ...cache, cache: true };
  }
  const prompt =
    "Busca en Google información web actual sobre esta tragamonedas o término: " + consultaLimpia + ". " +
    "Prioriza páginas oficiales de fabricantes/proveedores y páginas oficiales de casinos con licencia en España. " +
    "Resume en español, en un máximo de 5 viñetas y 1200 caracteres. Distingue claramente: nombre exacto del juego, proveedor, " +
    "páginas que lo mencionan y disponibilidad en casinos españoles solo si una página oficial lo confirma. " +
    "No inventes RTP, volatilidad, licencias ni disponibilidad; si no puedes verificar un dato, dilo. " +
    "No afirmes que una web tiene licencia DGOJ sin evidencia oficial. No recomiendes apostar ni prometas premios.";
  const respuesta = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent",
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        tools: [{ googleSearch: {} }],
        generationConfig: { temperature: 1, maxOutputTokens: 700 }
      })
    }
  );
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const detalle = datos?.error?.message || "respuesta no válida";
    throw new Error("Google Search/Gemini HTTP " + respuesta.status + ": " + String(detalle).slice(0, 220));
  }
  const candidato = datos?.candidates?.[0];
  const textoRespuesta = (candidato?.content?.parts || []).map(p => p.text || "").filter(Boolean).join("\n").trim();
  const grounding = candidato?.groundingMetadata || candidato?.grounding_metadata || {};
  const fuentes = [];
  for (const bloque of grounding.groundingChunks || grounding.grounding_chunks || []) {
    const web = bloque.web || {};
    if (web.uri && /^https?:\/\//i.test(web.uri) && !fuentes.some(x => x.url === web.uri)) {
      fuentes.push({ titulo: String(web.title || "Fuente web").slice(0, 120), url: web.uri });
    }
  }
  const sugerencias = (grounding.webSearchQueries || grounding.web_search_queries || [])
    .filter(x => typeof x === "string" && x.trim()).slice(0, 3);
  if (!textoRespuesta && !fuentes.length) throw new Error("Google no devolvió resultados fundamentados para esta búsqueda.");
  const resultado = { texto: textoRespuesta.slice(0, 1500), fuentes: fuentes.slice(0, 4), sugerencias, consultadoEn: new Date().toISOString() };
  if (env.RTP_DB) await env.RTP_DB.put(cacheKey, JSON.stringify(resultado), { expirationTtl: 21600 });
  return resultado;
}

async function procesarMensaje(env, mensaje) {
  if (!mensaje?.chat?.id) return;
  if (mensaje.refunded_payment) {
    await procesarReembolso(env, mensaje);
    return;
  }
  if (mensaje.successful_payment) {
    await procesarPagoExitoso(env, mensaje);
    return;
  }
  if (!mensaje.text) return;

  const chatId = mensaje.chat.id;
  const userId = mensaje.from?.id || chatId;
  const texto = mensaje.text.trim();
  const comando = texto.split(/\s+/)[0].toLowerCase();

  if (comando === "/miid") {
    await enviarMensaje(env, chatId, "Tu ID numérico de Telegram es: " + String(userId));
    return;
  }
  if (comando === "/simularprueba") {
    const accesoSolicitante = await obtenerAcceso(env, userId);
    if (accesoSolicitante.tipo !== "admin") {
      await enviarMensaje(env, chatId, "Este comando es solo para el administrador.");
      return;
    }
    const usuarioSimulado = "simulacion:" + String(userId).trim();
    const prueba = await iniciarPruebaGratis(env, usuarioSimulado);
    const accesoSimulado = await obtenerAcceso(env, usuarioSimulado);
    await enviarMensaje(env, chatId,
      "🧪 SIMULACIÓN DE PRUEBA GRATUITA\\n\\n" +
      "Usuario de prueba independiente: creado.\\n" +
      "Acceso: " + (accesoSimulado.activo && accesoSimulado.tipo === "prueba" ? "ACTIVO" : "ERROR") + "\\n" +
      "Duración configurada: 24 horas.\\n" +
      "Caduca: " + new Date(prueba.expiraEn).toISOString() + "\\n\\n" +
      "No se ha realizado ningún cobro ni se ha modificado tu acceso de administrador."
    );
    return;
  }
  if (comando === "/simularcaducidad") {
    const accesoSolicitante = await obtenerAcceso(env, userId);
    if (accesoSolicitante.tipo !== "admin") {
      await enviarMensaje(env, chatId, "Este comando es solo para el administrador.");
      return;
    }
    if (!env.RTP_DB) {
      await enviarMensaje(env, chatId, "Error: KV RTP_DB no está configurado.");
      return;
    }
    const ahora = Date.now();
    const usuarioSimulado = "simulacion-caducada:" + String(userId).trim();
    await env.RTP_DB.put("premium:prueba:" + usuarioSimulado, JSON.stringify({
      inicio: ahora - DURACION_PRUEBA_MS,
      expiraEn: ahora - 1000
    }));
    const accesoSimulado = await obtenerAcceso(env, usuarioSimulado);
    await enviarMensaje(env, chatId,
      "🧪 COMPROBACIÓN DE CADUCIDAD\\n\\n" +
      "Usuario de prueba independiente: caducado.\\n" +
      "Acceso: " + (!accesoSimulado.activo && accesoSimulado.pruebaUsada ? "BLOQUEADO CORRECTAMENTE" : "ERROR") + "\\n" +
      "La fecha de caducidad está en el pasado.\\n\\n" +
      "No se ha modificado tu cuenta ni se ha realizado ningún cobro."
    );
    return;
  }
  if (comando === "/start") {
    try { await iniciarPruebaGratis(env, userId); }
    catch (error) { console.error("No se pudo iniciar prueba:", error); }
  }
  if (comando === "/premium" || comando === "/estadoacceso") {
    const acceso = await obtenerAcceso(env, userId);
    if (comando === "/estadoacceso") {
      const detalle = acceso.activo
        ? (acceso.tipo === "admin" ? "Acceso de administrador activo." : (acceso.tipo === "prueba" ? "Prueba gratuita activa hasta " : "Premium activo hasta ") + new Date(acceso.expiraEn).toISOString())
        : "Tu acceso gratuito ha terminado. Premium cuesta 100 Stars cada 30 días.\\n\\nComprobación técnica: variable ADMIN_CHAT_ID " + (String(env.ADMIN_CHAT_ID ?? "").trim() ? "detectada, pero no coincide con el usuario." : "no detectada en este entorno.");
      await enviarMensaje(env, chatId, "🎰 ESTADO DE ACCESO\n\n" + detalle);
      return;
    }
    if (acceso.tipo === "admin") {
      await enviarMensaje(env, chatId, "👑 Tienes acceso de administrador.");
      return;
    }
    if (acceso.tipo === "prueba") {
      await enviarMensaje(env, chatId, "🎁 Tu prueba gratuita de 24 horas está activa hasta " + new Date(acceso.expiraEn).toISOString() + ". Después podrás contratar Premium por 100 Stars cada 30 días.");
      return;
    }
    if (acceso.tipo === "premium") {
      await enviarMensaje(env, chatId, "⭐ Ya tienes Premium activo hasta " + new Date(acceso.expiraEn).toISOString() + ".\nRenovación: " + (acceso.renovacionCancelada ? "cancelada" : "automática") + ".\nUsa /cancelarpremium para cancelar o /reactivarpremium para reactivar.");
      return;
    }
    if (env.PAYMENTS_ENABLED !== "true") {
      await enviarMensaje(env, chatId, "💎 Premium cuesta 100 Stars cada 30 días. Los pagos siguen desactivados mientras terminamos las pruebas; no se realizará ningún cobro.");
      return;
    }
    await enviarFacturaPremium(env, chatId);
    return;
  }
  if (comando === "/cancelarpremium" || comando === "/reactivarpremium") {
    if (mensaje.chat?.type !== "private" || String(chatId) !== String(userId)) {
      await enviarMensaje(env, chatId, "Por seguridad, gestiona la suscripción desde el chat privado con el bot.");
      return;
    }
    try {
      const resultado = await cambiarRenovacionPremium(env, userId, comando === "/cancelarpremium");
      await enviarMensaje(env, chatId, resultado.mensaje);
    } catch (error) {
      console.error("Error gestionando suscripción:", error);
      await enviarMensaje(env, chatId, "No se pudo actualizar la renovación en Telegram. No hemos cambiado tu acceso. Contacta con @slothotespana si vuelve a ocurrir.");
    }
    return;
  }

  if (env.ADMIN_CHAT_ID && String(userId) !== String(env.ADMIN_CHAT_ID)) {
    const acceso = await obtenerAcceso(env, userId);
    if (!acceso.activo && !["/ayuda", "/start", "/terms", "/paysupport", "/responsable", "/pausa", "/licencia"].includes(comando)) {
      await enviarMensaje(env, chatId, "⏳ Tu prueba gratuita de 24 horas ha terminado. Usa /premium para contratar el acceso mensual.");
      return;
    }
  }

  if (comando === "/start") {
    let aviso = "";

    try {
      await registrarChatAlertas(env, chatId);
      aviso =
        "\n\n✅ Tu chat está registrado para futuras alertas.";
    } catch (error) {
      console.error("Error registrando chat:", error);
      aviso = "\n\n⚠️ No se pudo registrar el chat.";
    }

    await enviarMensaje(
      env,
      chatId,
      "🎰 SLOT HOT ESPAÑA\n\n" +
      "🎁 Prueba gratuita de 24 horas. Usa /premium para ver tu acceso.\n\n" +
      "Comandos:\n" +
      "/ayuda\n/estado\n/criterios\n/rtp\n/catalogo\n/importacion\n/catalogos\n/juegos nombre\n/buscar\n/comparar juego\n/rankingcasinos\n/probaranking\n/historial juego\n/licencia\n/responsable\n/pausa\n/alertas\n/probaralerta\n/operadores\n/kvtest\n/casino777" +
      aviso
    );
    return;
  }

  if (comando === "/terms") {
    await enviarMensaje(env, chatId,
      "📄 CONDICIONES DE SLOT HOT ESPAÑA PREMIUM\n\n" +
      "1. Servicio: Premium ofrece funciones informativas del bot, catálogos públicos y avisos sobre cambios detectados.\n\n" +
      "2. Prueba: prueba gratuita de 24 horas por cuenta de Telegram. No implica ningún cobro.\n\n" +
      "3. Precio: 100 Telegram Stars (XTR) por periodo de 30 días. El precio se muestra antes de confirmar el pago.\n\n" +
      "4. Renovación: se renueva automáticamente cada 30 días hasta que se cancele. Para evitar el siguiente cobro, cancela desde la gestión de suscripciones de Telegram o solicita ayuda en @slothotespana.\n\n" +
      "5. Pagos y reembolsos: para problemas con cobros, renovaciones, cancelaciones o reembolsos, contacta con @slothotespana. Las solicitudes se revisarán conforme a las normas de Telegram y la legislación aplicable.\n\n" +
      "6. Juego responsable: el RTP es una media teórica a largo plazo y no predice resultados ni garantiza premios. Cada partida tiene un resultado independiente. El bot no ofrece señales de ganancias ni asesoramiento para apostar.\n\n" +
      "7. Catálogos: las fuentes públicas pueden ser parciales o cambiar. La presencia de un juego no garantiza que esté disponible para todas las cuentas.\n\n" +
      "Soporte: @slothotespana. Usa /paysupport para ayuda con pagos."
    );
    return;
  }

  if (comando === "/paysupport") {
    await enviarMensaje(env, chatId,
      "💳 AYUDA CON PAGOS\n\n" +
      "Para consultas sobre cobros, renovaciones, cancelaciones o reembolsos de Premium, contacta con @slothotespana.\n\n" +
      "Incluye la fecha del pago y una breve descripción del problema. No compartas contraseñas ni códigos de acceso.\n\n" +
      "Condiciones: /terms"
    );
    return;
  }

  if (comando === "/ayuda") {
    await enviarMensaje(
      env,
      chatId,
      "🎰 COMANDOS\n\n" +
      "/estado - Estado del bot\n" +
      "/criterios - Información RTP\n" +
      "/rtp - Información RTP guardada\n" +
      "/catalogo - Ver juegos importados\n" +
      "/catalogo 2 - Ver otra página\n" +
      "/importacion - Progreso de importación\n" +
      "/alertas - Estado de alertas\n" +
      "/operadores - Operadores verificados en DGOJ\n" +
      "/kvtest - Comprobar almacenamiento\n" +
      "/casino777 - Catálogo público detectado\n" +
      "/catalogos - Resumen de catálogos públicos\n" +
      "/juegos nombre - Buscar un juego en los catálogos\n" +
      "/buscar - Búsqueda avanzada\n" +
      "/comparar juego - Comparar RTP publicado\n" +
      "/rankingcasinos - Ranking RTP con muestra verificable\n" +
      "/probaranking - Prueba del ranking diario (admin)\n" +
      "/historial juego - Historial de cambios\n" +
      "/licencia [dominio] - Comprobar dominio en el piloto DGOJ\n" +
      "/responsable y /pausa - Herramientas de juego responsable\n" +
      "/adminpanel - Panel del administrador\n" +
      "/probaralerta - Enviar un aviso de prueba a este chat\n" +
      "/premium - Ver o contratar acceso Premium\n" +
      "/terms - Consultar condiciones de Premium\n" +
      "/paysupport - Ayuda con pagos\n" +
      "/cancelarpremium - Cancelar próxima renovación\n" +
      "/reactivarpremium - Reactivar renovación\n" +
      "/estadoacceso - Consultar tu acceso\n" +
      "/miid - Mostrar tu ID de Telegram" +
      "/juegos nombre - Buscar en catálogos públicos"
    );
    return;
  }

  if (comando === "/estado") {
    await enviarMensaje(
      env,
      chatId,
      "🟢 SLOT HOT ESPAÑA está funcionando."
    );
    return;
  }

  if (comando === "/criterios") {
    await enviarMensaje(
      env,
      chatId,
      "📊 CRITERIOS RTP\n\n" +
      "El RTP es una media teórica a largo plazo. " +
      "No predice cuándo pagará una máquina. " +
      "Cada partida tiene un resultado independiente.\n\n" +
      "No se mostrarán como confirmados RTP o volatilidades sin fuentes fiables."
    );
    return;
  }

  const clavePausa = "responsable:pausa:" + String(userId);
  const pausaActiva = await env.RTP_DB?.get(clavePausa, "json");
  const comandosPermitidosEnPausa = ["/responsable", "/pausa", "/ayuda", "/terms", "/paysupport", "/start", "/premium", "/estadoacceso", "/cancelarpremium", "/reactivarpremium", "/adminpanel", "/licencia"];
  if (pausaActiva?.hasta > Date.now() && !comandosPermitidosEnPausa.includes(comando)) {
    await enviarMensaje(env, chatId,
      "⏸️ Tienes activada una pausa voluntaria hasta " +
      new Date(pausaActiva.hasta).toLocaleString("es-ES", { timeZone: "Europe/Madrid" }) +
      ". Durante ese periodo no atenderé búsquedas ni consultas de tragamonedas. Usa /responsable para ver recursos de ayuda."
    );
    return;
  }

  if (comando === "/pausa") {
    const horas = Number(texto.split(/\s+/)[1] || 24);
    if (!Number.isInteger(horas) || horas < 1 || horas > 168) {
      await enviarMensaje(env, chatId, "Usa /pausa [horas], entre 1 y 168. Si no indicas duración, se activa durante 24 horas.");
      return;
    }
    const hasta = Date.now() + horas * 60 * 60 * 1000;
    await env.RTP_DB.put(clavePausa, JSON.stringify({ inicio: Date.now(), hasta, horas }));
    await enviarMensaje(env, chatId, "⏸️ Pausa voluntaria activada durante " + horas + " horas. No recibirás respuestas sobre tragamonedas hasta que termine.");
    return;
  }

  if (comando === "/responsable") {
    await enviarMensaje(env, chatId,
      "🛡️ JUEGO RESPONSABLE\n\n" +
      "Slot Hot es una herramienta informativa: no predice premios ni recomienda recuperar pérdidas. Puedes activar una pausa con /pausa 24 (entre 1 y 168 horas).\n\n" +
      "Si jugar deja de ser una actividad de ocio o te causa problemas, detente y busca ayuda. En España puedes consultar los recursos oficiales de la DGOJ y el servicio de ayuda 024 no es un servicio específico de juego; para orientación sobre juego problemático consulta FEJAR: https://fejar.org/ .\n\n" +
      "Registro de Autoprohibidos del Juego (RGIAJ): información oficial en https://ordenacionjuego.es/participantes-juego/juego-seguro/rgiaj . La inscripción impide el acceso a operadores sujetos al registro.\n\n" +
      "La pausa del bot no sustituye la autoexclusión oficial ni los límites de los operadores."
    );
    return;
  }

  if (comando === "/licencia") {
    const dominio = texto.slice("/licencia".length).trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
    if (dominio) {
      const operador = OPERADORES_VERIFICADOS.find(o => (o.dominios || []).some(d => d.toLowerCase() === dominio));
      await enviarMensaje(env, chatId,
        operador
          ? "✅ DOMINIO INCLUIDO EN EL PILOTO DGOJ\n\nDominio: " + dominio + "\nOperador: " + operador.nombre + "\nLicencia singular: " + operador.licenciaSingular + "\nFicha oficial: " + operador.fuenteLicencia + "\n\nLa lista local puede quedar desactualizada. Confirma el dominio vigente en el registro oficial: " + URL_DGOJ_REGISTRO
          : "⚠️ DOMINIO NO ENCONTRADO EN EL PILOTO\n\n" + dominio + " no figura en la lista local parcial del bot. Esto no demuestra por sí solo que sea ilegal. Comprueba el titular y el dominio en el registro oficial DGOJ: " + URL_DGOJ_REGISTRO
      );
      return;
    }
    const lineas = OPERADORES_VERIFICADOS.map(o =>
      "• " + o.nombre + " — " + o.licenciaSingular + " (" + o.estadoLicencia + ")\n  Dominios del piloto: " + (o.dominios || []).join(", ") + "\n  " + o.fuenteLicencia
    );
    await enviarMensaje(env, chatId,
      "🏛️ COMPROBACIÓN DGOJ\n\n" + lineas.join("\n\n") +
      "\n\nEste registro del bot es parcial y no representa todos los operadores autorizados en España. Consulta siempre la ficha y los dominios vigentes en el registro oficial: " + URL_DGOJ_REGISTRO
    );
    return;
  }

  if (comando === "/historial") {
    const termino = texto.slice("/historial".length).trim();
    if (termino.length < 2) {
      await enviarMensaje(env, chatId, "Indica un título. Ejemplo: /historial Starburst");
      return;
    }
    const historial = await env.RTP_DB?.get("historial:juego:" + normalizarNombre(termino), "json") || [];
    const lineas = historial.slice(-10).reverse().map(x =>
      "• " + new Date(x.fecha).toLocaleString("es-ES", { timeZone: "Europe/Madrid" }) +
      " — " + x.operador + " — " + x.tipo +
      (x.anterior != null ? "\n  Antes: " + JSON.stringify(x.anterior) : "") +
      (x.actual != null ? "\n  Ahora: " + JSON.stringify(x.actual) : "")
    );
    await enviarMensaje(env, chatId,
      "🕘 HISTORIAL — " + termino + "\n\n" +
      (lineas.length ? lineas.join("\n\n") : "No hay cambios históricos guardados para ese título.") +
      "\n\nEl historial empieza a acumularse desde que esta función esté activa."
    );
    return;
  }

  if (comando === "/buscar") {
    const partes = texto.slice("/buscar".length).trim().split(/\s+/).filter(Boolean);
    let rtpMin = null, casino = "", proveedor = "", pagina = 1;
    const termino = [];
    for (const parte of partes) {
      const rtpMatch = parte.match(/^rtp>=([0-9]{1,3}(?:[.,][0-9]+)?)$/i);
      const casinoMatch = parte.match(/^casino=(.+)$/i);
      const proveedorMatch = parte.match(/^proveedor=(.+)$/i);
      const paginaMatch = parte.match(/^pagina=(\d+)$/i);
      if (rtpMatch) rtpMin = Number(rtpMatch[1].replace(",", "."));
      else if (casinoMatch) casino = casinoMatch[1].toLowerCase();
      else if (proveedorMatch) proveedor = proveedorMatch[1].toLowerCase();
      else if (paginaMatch) pagina = Number(paginaMatch[1]);
      else termino.push(parte);
    }
    const consulta = termino.join(" ").trim();
    if (consulta.length < 2) {
      await enviarMensaje(env, chatId, "Indica un título o término. Ejemplo: /buscar Twin Spin. Buscaré en el catálogo local y también en Google.");
      return;
    }
    if (rtpMin !== null && (!Number.isFinite(rtpMin) || rtpMin < 50 || rtpMin > 100)) {
      await enviarMensaje(env, chatId, "El filtro RTP debe estar entre 50 y 100. Ejemplo: /buscar starburst rtp>=96");
      return;
    }
    if (!Number.isInteger(pagina) || pagina < 1) {
      await enviarMensaje(env, chatId, "El número de página debe ser 1 o superior. Ejemplo: /buscar twin-spin pagina=2");
      return;
    }
    const catalogo = await obtenerCatalogoUnificado(env);
    const normalizarTokens = valor => String(valor || "").toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
    const q = normalizarTokens(consulta);
    const resultados = catalogo.filter(j => {
      const nombre = normalizarTokens(j.nombre);
      const coincideNombre = (" " + nombre + " ").includes(" " + q + " ");
      return coincideNombre &&
        (!casino || (j.operadores || []).some(x => x.toLowerCase().includes(casino))) &&
        (!proveedor || (j.proveedores || []).some(x => x.toLowerCase().includes(proveedor))) &&
        (rtpMin === null || (j.rtpsPublicados || []).some(x => Number(x.valor) >= rtpMin));
    });
    const porPagina = 6;
    const totalPaginas = Math.max(1, Math.ceil(resultados.length / porPagina));
    const inicio = (pagina - 1) * porPagina;
    const paginaResultados = resultados.slice(inicio, inicio + porPagina);
    const lineas = paginaResultados.map((j, i) =>
      (inicio + i + 1) + ". " + j.nombre + "\n   Casinos: " + ((j.operadores || []).join(", ") || "No confirmado en operadores españoles") +
      "\n   Proveedor: " + ((j.proveedores || []).join(", ") || "No confirmado") +
      "\n   RTP publicado: " + ((j.rtpsPublicados || []).map(x => x.operador + " " + x.valor + "%").join("; ") || "No confirmado por operador") +
      (j.rtpFuenteInternacional != null ? "\n   RTP de referencia internacional: " + j.rtpFuenteInternacional + "% (no atribuido a casinos españoles)" : "")
    );
    let web = null;
    let errorWeb = "";
    try {
      web = await buscarGoogleGemini(env, consulta + (casino ? " casino " + casino : "") + (proveedor ? " proveedor " + proveedor : ""));
    } catch (error) {
      console.error("Error en búsqueda web Google:", error);
      errorWeb = "Google no está disponible: " + String(error?.message || error || "error desconocido").slice(0, 240) + ". Se muestran los resultados del catálogo local.";
    }
    const secciones = [];
    secciones.push("🔎 CATÁLOGO SLOT HOT — " + resultados.length + " coincidencia(s)" + (resultados.length ? " · página " + pagina + "/" + totalPaginas : ""));
    if (lineas.length) secciones.push(lineas.join("\n\n"));
    else secciones.push("Catálogo local: sin coincidencias exactas con esos filtros.");
    if (web?.texto) {
      secciones.push("🌐 BÚSQUEDA WEB EN GOOGLE\n" + web.texto);
      if (web.fuentes?.length) secciones.push("Fuentes consultadas:\n" + web.fuentes.slice(0, 4).map((f, i) => (i + 1) + ". " + f.titulo + "\n" + f.url).join("\n"));
      else secciones.push("Google no devolvió enlaces de fuente verificables para mostrar.");
    } else {
      secciones.push("🌐 BÚSQUEDA WEB\n" + (errorWeb || "No se han obtenido resultados web."));
    }
    if (pagina < totalPaginas) {
      secciones.push("Más resultados locales: /buscar " + consulta + (casino ? " casino=" + casino : "") +
        (proveedor ? " proveedor=" + proveedor : "") + (rtpMin !== null ? " rtp>=" + rtpMin : "") + " pagina=" + (pagina + 1));
    }
    secciones.push("La búsqueda web no confirma por sí sola disponibilidad ni licencia en España. El RTP solo se atribuye a un operador cuando aparece publicado en su fuente; el RTP internacional es una referencia separada.");
    const mensajeRespuesta = secciones.join("\n\n").slice(0, 3900);
    const teclado = (web?.sugerencias || []).slice(0, 3).map(qs => [{
      text: ("Buscar en Google: " + qs).slice(0, 60),
      url: "https://www.google.com/search?q=" + encodeURIComponent(qs)
    }]);
    if (teclado.length) {
      await telegram(env, "sendMessage", { chat_id: chatId, text: mensajeRespuesta, reply_markup: { inline_keyboard: teclado } });
    } else {
      await enviarMensaje(env, chatId, mensajeRespuesta);
    }
    return;
  }

  if (comando === "/adminpanel") {
    const accesoAdmin = await obtenerAcceso(env, userId);
    if (accesoAdmin.tipo !== "admin") {
      await enviarMensaje(env, chatId, "Este panel es solo para el administrador.");
      return;
    }
    const [premium, pruebas, estado, chats] = await Promise.all([
      contarClavesKV(env, "premium:usuario:"),
      contarClavesKV(env, "premium:prueba:"),
      obtenerEstado(env),
      env.RTP_DB.get(CLAVE_CHATS_ALERTAS, "json")
    ]);
    const casino = await env.RTP_DB.get(CLAVE_CASINO777, "json");
    const lineas = [];
    for (const cfg of ESCANEOS_ADICIONALES) {
      const dato = await env.RTP_DB.get("casino:" + cfg.slug + ":catalogo", "json");
      lineas.push(cfg.operador + ": " + (dato?.totalJuegosPaginaPublica ?? "sin datos") + " — " + (dato?.fechaRevision || "sin revisión"));
    }
    await enviarMensaje(env, chatId,
      "🧰 PANEL ADMIN SLOT HOT\n\n" +
      "Suscripciones Premium registradas: " + premium + "\n" +
      "Pruebas gratuitas registradas: " + pruebas + "\n" +
      "Chats de alertas: " + (Array.isArray(chats) ? chats.length : 0) + "\n" +
      "Catálogo ToolsGambling: " + (estado?.siguienteOffset || 0) + "/" + (estado?.totalFuente || "?") + " — " + (estado?.completado ? "completo" : "pendiente") + "\n" +
      "Casino777: " + (casino?.totalJuegosCatalogoPublico ?? "sin datos") + " — " + (casino?.fechaRevision || "sin revisión") + "\n" +
      lineas.join("\n") +
      "\n\nEl panel muestra métricas de KV disponibles; no incluye métricas de entrega de Telegram ni errores históricos que aún no estén instrumentados."
    );
    return;
  }

  if (comando === "/comparar") {
    const termino = texto.slice("/comparar".length).trim();
    if (termino.length < 2) {
      await enviarMensaje(env, chatId, "Indica el nombre de una tragamonedas. Ejemplo: /comparar Starburst");
      return;
    }
    const catalogo = await obtenerCatalogoUnificado(env);
    const clave = normalizarNombre(termino);
    const juego = catalogo.find(j => normalizarNombre(j.nombre) === clave);
    if (!juego) {
      await enviarMensaje(env, chatId, "No encuentro ese título en los catálogos públicos rastreados. Prueba /juegos " + termino);
      return;
    }
    const valores = juego.rtpsPublicados || [];
    const lineas = valores.map(x => "• " + x.operador + ": " + x.valor + "% (" + x.tipo + ")");
    await enviarMensaje(env, chatId,
      "📊 COMPARADOR RTP — " + juego.nombre + "\n\n" +
      (lineas.length ? lineas.join("\n") : "No hay RTP publicado por operador para este título.") +
      "\n\nFuentes: " + ((juego.fuentes || []).join(", ") || "No disponible") +
      " — Revisado: " + ((juego.fechasVerificacion || []).map(x => x.operador + " " + x.fecha).join("; ") || "fecha no disponible") +
      "\nOperadores donde aparece: " + (juego.operadores || []).join(", ") +
      "\n\nLos valores publicados pueden corresponder a una configuración concreta y no garantizan el RTP de cada sesión. Fuente y fecha deben comprobarse en cada ficha."
    );
    return;
  }

  if (comando === "/probaranking") {
    const accesoAdmin = await obtenerAcceso(env, userId);
    if (accesoAdmin.tipo !== "admin") {
      await enviarMensaje(env, chatId, "Este comando es solo para el administrador.");
      return;
    }
    try {
      await enviarRankingDiario(env, { forzar: true, chatId: String(chatId) });
      await enviarMensaje(env, chatId, "✅ Prueba del ranking completada. Si la fuente o Telegram falla, recibirás el detalle del error.");
    } catch (error) {
      console.error("Error en prueba del ranking:", error);
      await enviarMensaje(env, chatId, "❌ No se pudo enviar el ranking de prueba: " + error.message);
    }
    return;
  }

  if (comando === "/rankingcasinos") {
    const catalogo = await obtenerCatalogoUnificado(env);
    const acumulado = new Map();
    for (const juego of catalogo) {
      for (const dato of juego.rtpsPublicados || []) {
        if (!Number.isFinite(Number(dato.valor))) continue;
        if (!acumulado.has(dato.operador)) acumulado.set(dato.operador, new Map());
        acumulado.get(dato.operador).set(normalizarNombre(juego.nombre), Number(dato.valor));
      }
    }
    const ranking = [...acumulado.entries()]
      .map(([operador, juegos]) => ({
        operador,
        muestra: juegos.size,
        media: [...juegos.values()].reduce((a, b) => a + b, 0) / juegos.size
      }))
      .filter(x => x.muestra >= 3)
      .sort((a, b) => b.media - a.media);
    if (ranking.length < 2) {
      await enviarMensaje(env, chatId,
        "🏛️ RANKING RTP DE OPERADORES\n\nTodavía no hay datos comparables suficientes para publicar un Top 5 fiable. Se necesitan al menos 3 títulos con RTP publicado por operador y datos de 2 operadores como mínimo.\n\nNo se rellenan huecos con RTP internacional ni con estimaciones."
      );
      return;
    }
    const lineas = ranking.slice(0, 5).map((x, i) =>
      (i + 1) + ". " + x.operador + " — media " + x.media.toFixed(2) + "% (" + x.muestra + " juegos)"
    );
    await enviarMensaje(env, chatId,
      "🏛️ TOP OPERADORES POR RTP PUBLICADO\n\n" + lineas.join("\n") +
      "\n\nMuestra parcial de títulos con RTP visible en páginas públicas. No mide cuánto paga el casino en general, no equivale a RTP configurado para todas las cuentas y no predice resultados. Solo se mostrará cuando haya al menos 3 títulos por operador y 2 operadores comparables."
    );
    return;
  }

  if (comando === "/catalogos") {
    const lineas = [];
    const casino = await env.RTP_DB?.get(CLAVE_CASINO777, "json");
    lineas.push("Casino777: " + (casino ? casino.totalJuegosCatalogoPublico + " títulos detectados" : "sin exploración guardada"));
    for (const config of ESCANEOS_ADICIONALES) {
      const resultado = await env.RTP_DB?.get("casino:" + config.slug + ":catalogo", "json");
      lineas.push(config.operador + ": " + (resultado ? resultado.totalJuegosPaginaPublica + " títulos detectados" : "pendiente de primera exploración"));
    }
    const betway = await env.RTP_DB?.get("casino:betway:catalogo", "json");
    lineas.push("Betway: " + (betway ? betway.totalJuegosPaginaPublica + " títulos con RTP publicado" : "pendiente de primera exploración"));
    await enviarMensaje(env, chatId, "🎰 CATÁLOGOS PÚBLICOS\\n\\n" + lineas.join("\\n") + "\\n\\nLos títulos detectados no garantizan disponibilidad para todas las cuentas. RTP y volatilidad solo se muestran cuando hay una fuente específica.");
    return;
  }


  if (comando === "/juegos") {
    const termino = texto.slice("/juegos".length).trim();
    if (termino.length < 2) {
      await enviarMensaje(env, chatId, "Escribe al menos dos letras. Ejemplo: /juegos starburst");
      return;
    }
    const catalogo = await obtenerCatalogoUnificado(env);
    const clave = normalizarNombre(termino);
    const coincidencias = catalogo.filter(j => normalizarNombre(j.nombre).includes(clave)).slice(0, 12);
    const lineas = coincidencias.map((j, i) => {
      const rtp = j.rtpsPublicados.length
        ? j.rtpsPublicados.map(x => x.operador + ": " + x.valor + "% (publicado)").join("; ")
        : "RTP no confirmado";
      return (i + 1) + ". " + j.nombre + "\n   Casinos: " + j.operadores.join(", ") +
        "\n   Proveedor: " + (j.proveedores.join(", ") || "No confirmado") +
        "\n   " + rtp;
    });
    await enviarMensaje(env, chatId, coincidencias.length
      ? "🔎 RESULTADOS (" + coincidencias.length + ")\n\n" + lineas.join("\n\n") + "\n\nVolatilidad no confirmada."
      : "No encontré coincidencias para: " + termino);
    return;
  }

  if (comando === "/operadores") {
    const lista = OPERADORES_VERIFICADOS.map((operador, i) =>
      `${i + 1}. ${operador.nombre}\n   Titular: ${operador.razonSocial}\n   Licencia singular: ${operador.licenciaSingular}\n   Catálogo rastreado automáticamente: ${operador.escaneoAutomatico ? "Sí" : "No"}\n   Catálogo público: ${(operador.catalogoPublico ? [operador.catalogoPublico] : (operador.catalogosPublicos || [])).join(", ") || "Pendiente"}\n   Ficha DGOJ: ${operador.fuenteLicencia}`
    ).join("\n\n");
    await enviarMensaje(
      env,
      chatId,
      "🏛️ OPERADORES VERIFICADOS\n\n" + lista +
      "\n\nEsta es una lista piloto; no representa todos los operadores con licencia de tragamonedas en España. La licencia se verifica por operador y la presencia de cada juego se comprueba por separado."
    );
    return;
  }

  if (comando === "/probaralerta") {
    try {
      await enviarMensaje(
        env,
        chatId,
        "🧪 PRUEBA DE ALERTAS\n\nEl bot puede enviarte mensajes directos. Las alertas automáticas se enviarán cuando los próximos escaneos detecten altas o cambios en las fuentes públicas."
      );
    } catch (error) {
      console.error("Error en prueba de alerta:", error);
      await enviarMensaje(env, chatId, "No se pudo enviar la prueba de alerta: " + error.message);
    }
    return;
  }

  if (comando === "/alertas") {
    const chats = env.RTP_DB
      ? await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, "json") || []
      : [];

    const registrado =
      Array.isArray(chats) &&
      chats.includes(String(chatId));

    await enviarMensaje(
      env,
      chatId,
      registrado
        ? "✅ Tu chat está registrado para avisos de nuevos títulos y cambios de proveedor en los catálogos rastreados, y cambios de RTP cuando la fuente pública permite compararlos. No hay datos fiables de volatilidad ni alertas de volatilidad."
        : "Envía /start para registrar este chat para alertas."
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
      "📦 CATÁLOGO INTERNACIONAL\n\n" +
      `Importados: ${estado.siguienteOffset || 0}\n` +
      `Total de la fuente: ${estado.totalFuente || "Desconocido"}\n` +
      `Completado: ${estado.completado ? "Sí" : "No"}\n` +
      `Última tanda: ${estado.ultimaImportacion || "Sin datos"}\n` +
      "Fuente: ToolsGambling, CC BY 4.0"
    );
    return;
  }

  if (comando === "/rtp") {
    await enviarMensaje(
      env,
      chatId,
      "📊 RTP\n\n" +
      "La extracción automática de las tablas RTP de Bet365 todavía no está configurada.\n" +
      "Los valores de proveedores no se presentan como RTP configurado por el casino."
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
        "Todavía no hay una exploración guardada de Casino777."
      );
      return;
    }

    const muestra = (resultado.juegosCatalogo || [])
      .slice(0, 15)
       .map((juego, i) => {
        const cruce = juego.coincidenciaCatalogoInternacional
          ? " | coincide con catálogo internacional"
          : "";
        const rtpFuente = juego.rtpFuenteInternacional != null
          ? ` | RTP fuente internacional: ${juego.rtpFuenteInternacional}`
          : "";
        return `${i + 1}. ${juego.nombre} — ${juego.proveedor}${cruce}${rtpFuente}`;
      })
      .join("\n");

    await enviarMensaje(
      env,
      chatId,
      "🎰 CATÁLOGO PÚBLICO CASINO777\n\n" +
      `Juegos detectados: ${resultado.totalJuegosCatalogoPublico}\n` +
      `Nuevas altas: ${resultado.nuevasAltasCatalogo || 0}\n` +
      `Coincidencias con catálogo internacional: ${resultado.coincidenciasCatalogoInternacional || 0}\n` +
      `Cambios de proveedor: ${resultado.cambiosProveedor || 0}\n` +
      `Fecha: ${resultado.fechaRevision}\n\n` +
      (muestra || "No hay títulos guardados.") +
      "\n\nRTP y volatilidad no confirmados."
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
            ? ` | RTP de fuente: ${juego.stated_rtp}`
            : "";

        lineas.push(
          `${i + 1}. ${nombre}\n   ${proveedor}${rtp}`
        );
      }
    }

    await enviarMensaje(
      env,
      chatId,
      `🎰 CATÁLOGO INTERNACIONAL - PÁGINA ${numero}\n\n` +
      (lineas.join("\n\n") || "No hay juegos en esta página.") +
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

    const rutasAdministrativas = new Set([
      "/setup",
      "/kv-test",
      "/casino777-escanear",
      "/operadores-escanear"
    ]);
    if (rutasAdministrativas.has(url.pathname) && !esRutaAdminAutorizada(request, env)) {
      return new Response("No autorizado", { status: 401 });
    }

    if (request.method === "GET" && url.pathname === "/") {
      return new Response("SLOT HOT ESPAÑA activo");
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
      url.pathname === "/casino777-escanear"
    ) {
      try {
        const resultado = await escanearCasino777(env);

        return Response.json({
          operador: resultado.operador,
          estadoHTTP: resultado.estadoHTTP,
          totalJuegosCatalogoPublico:
            resultado.totalJuegosCatalogoPublico,
          nuevasAltasCatalogo: resultado.nuevasAltasCatalogo,
          muestra: resultado.juegosCatalogo.slice(0, 30),
          fechaRevision: resultado.fechaRevision,
          nota: resultado.nota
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
      url.pathname === "/operadores-escanear"
    ) {
      if (!env.RTP_DB) return Response.json({ error: "KV RTP_DB no está configurado" }, { status: 500 });
      const resultados = await escanearOperadoresAdicionales(env, true);
      return Response.json({
        resultados,
        nota: "Se exploran las páginas públicas de FuegoCasino, PlatinCasino y Betway. Betway solo aporta los títulos que aparecen en su tabla pública de RTP; no es su catálogo completo."
      });
    }

    if (request.method === "GET" && url.pathname === "/catalogo-unificado") {
      const juegos = await obtenerCatalogoUnificado(env);
      return Response.json({
        totalJuegosUnicosDetectados: juegos.length,
        fechaConsulta: new Date().toISOString(),
        juegos,
        nota: "Catálogos públicos parciales. La presencia pública no garantiza disponibilidad para todas las cuentas. Los RTP son valores publicados por la fuente indicada, no necesariamente el RTP configurado en cada sesión. Volatilidad no confirmada."
      });
    }

    if (
      request.method === "GET" &&
      url.pathname === "/operadores-catalogos"
    ) {
      const resultados = [];
      for (const config of ESCANEOS_ADICIONALES) {
        resultados.push({ operador: config.operador, resultado: await env.RTP_DB?.get("casino:" + config.slug + ":catalogo", "json") });
      }
      return Response.json({ casino777: await env.RTP_DB?.get(CLAVE_CASINO777, "json"), operadoresAdicionales: resultados });
    }

    if (
      request.method === "GET" &&
      url.pathname === "/operadores-estado"
    ) {
      return Response.json({
        fuente: URL_DGOJ_REGISTRO,
        operadoresVerificadosConLicenciaDeMaquinasDeAzar: OPERADORES_VERIFICADOS,
        totalEnEstePiloto: OPERADORES_VERIFICADOS.length,
        nota: "Piloto parcial. No representa el listado completo de operadores autorizados por DGOJ."
      });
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
        secret_token: env.TELEGRAM_WEBHOOK_SECRET,
        allowed_updates: ["message", "pre_checkout_query", "subscription"]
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
        if (actualizacion.pre_checkout_query) {
          await procesarPreCheckout(env, actualizacion.pre_checkout_query);
        } else if (actualizacion.subscription) {
          await procesarActualizacionSuscripcion(env, actualizacion);
        } else if (actualizacion.message) {
          await procesarMensaje(env, actualizacion.message);
        }
      } catch (error) {
        console.error("Error procesando actualización:", error);
        const chatId = actualizacion.message?.chat?.id;
        if (chatId) await enviarMensaje(env, chatId, "Ha ocurrido un error. Inténtalo de nuevo.");
      }

      return new Response("OK");
    }

    return new Response("No encontrado", { status: 404 });
  },

  async scheduled(controller, env, ctx) {
    ctx.waitUntil((async () => {
      try {
        const estado = await obtenerEstado(env);

        if (!estado?.completado) {
          const resultado = await importarSiguienteTanda(env);
          console.log("Importación automática:", resultado);
          return;
        }

        await enviarRankingDiario(env);

        const adicionales = await escanearOperadoresAdicionales(env);
        console.log("Exploración adicional:", adicionales);

        const anterior = await env.RTP_DB.get(
          CLAVE_CASINO777,
          "json"
        );

        const ultimaFecha = anterior?.fechaRevision
          ? new Date(anterior.fechaRevision).getTime()
          : 0;

        if (
          Date.now() - ultimaFecha >= INTERVALO_ESCANEO
        ) {
          const resultado = await escanearCasino777(env);

          console.log("Exploración Casino777:", {
            juegos: resultado.totalJuegosCatalogoPublico,
            nuevasAltas: resultado.nuevasAltasCatalogo
          });
        }


      } catch (error) {
        console.error("Error en tarea automática:", error);
      }
    })());
  }
};