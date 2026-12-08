// Snapshot del módulo compilado obtenido del Worker activo slot-hunter-espana el 2026-12-08.
// Copia de seguridad de referencia; no sustituye src/index.js ni debe desplegarse directamente.
var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
var TELEGRAM_API = "https://api.telegram.org";
var FUENTE_TOOLSGAMBLING = "https://toolsgambling.com/api/rtp/list";
var URL_CASINO777 = "https://www.casino777.es/tragaperras";
var URL_DGOJ_CASINO777 = "https://www.ordenacionjuego.es/operadores-juego/operadores-licencia/operadores/digital-distribution-management-iberica-sa";
var URL_DGOJ_REGISTRO = "https://www.ordenacionjuego.es/operadores-juego/operadores-licencia/operadores";
var OPERADORES_VERIFICADOS = [
  {
    nombre: "Casino777 Espa\xF1a",
    razonSocial: "Digital Distribution Management Ib\xE9rica, S.A.",
    dominios: ["casino777.es", "bet777.es", "777.es"],
    licenciaSingular: "M\xE1quinas de azar",
    estadoLicencia: "verificada_en_ficha_oficial_DGOJ",
    fuenteLicencia: URL_DGOJ_CASINO777,
    catalogoPublico: URL_CASINO777,
    escaneoAutomatico: true
  },
  {
    nombre: "FuegoCasino / PlatinCasino",
    razonSocial: "8PE Espa\xF1a, PLC",
    dominios: ["fuegocasino.es", "platincasino.es"],
    licenciaSingular: "M\xE1quinas de azar",
    estadoLicencia: "verificada_en_ficha_oficial_DGOJ",
    fuenteLicencia: "https://www.ordenacionjuego.es/operadores-juego/operadores-licencia/operadores/8pe-espana-plc",
    catalogosPublicos: ["https://www.fuegocasino.es/slots", "https://www.platincasino.es/lista-de-juegos"],
    escaneoAutomatico: true
  },
  {
    nombre: "Betway",
    razonSocial: "Betway Spain, S.A.",
    dominios: ["betway.es"],
    licenciaSingular: "M\xE1quinas de azar",
    estadoLicencia: "verificada_en_ficha_oficial_DGOJ",
    fuenteLicencia: "https://www.ordenacionjuego.es/operadores-juego/operadores-licencia/operadores/betway-spain-sa",
    catalogosPublicos: ["https://betway.es/es/es/casino/slots"],
    escaneoAutomatico: true
  }
];
var TAMANO_TANDA = 100;
var CLAVE_ESTADO = "catalogo:tools:estado";
var CLAVE_CHATS_ALERTAS = "alertas:chats";
var CLAVE_CASINO777 = "casino:casino777:coincidencias";
var INTERVALO_ESCANEO = 60 * 60 * 1e3;
var PRECIO_PREMIUM_STARS = 100;
var PERIODO_PREMIUM_SEGUNDOS = 2592e3;
var DURACION_PRUEBA_MS = 24 * 60 * 60 * 1e3;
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
__name(obtenerAcceso, "obtenerAcceso");
async function iniciarPruebaGratis(env, userId) {
  if (!env.RTP_DB) throw new Error("KV RTP_DB no est\xE1 configurado");
  const key = "premium:prueba:" + String(userId);
  let prueba = await env.RTP_DB.get(key, "json");
  if (!prueba) {
    prueba = { inicio: Date.now(), expiraEn: Date.now() + DURACION_PRUEBA_MS };
    await env.RTP_DB.put(key, JSON.stringify(prueba));
  }
  return prueba;
}
__name(iniciarPruebaGratis, "iniciarPruebaGratis");
async function enviarFacturaPremium(env, chatId) {
  return telegram(env, "sendInvoice", {
    chat_id: chatId,
    title: "SLOT HOT ESPA\xD1A Premium",
    description: "Acceso Premium durante 30 d\xEDas. Suscripci\xF3n mensual en Telegram Stars.",
    payload: "slot_hot_premium_monthly:" + String(chatId),
    provider_token: "",
    currency: "XTR",
    prices: [{ label: "Premium mensual", amount: PRECIO_PREMIUM_STARS }],
    subscription_period: PERIODO_PREMIUM_SEGUNDOS
  });
}
__name(enviarFacturaPremium, "enviarFacturaPremium");
async function procesarPagoExitoso(env, mensaje) {
  const pago = mensaje?.successful_payment;
  const chatId = mensaje?.chat?.id;
  const userId = mensaje?.from?.id;
  if (!pago || mensaje.chat?.type !== "private" || !chatId || !userId || String(chatId) !== String(userId) || pago.currency !== "XTR" || pago.total_amount !== PRECIO_PREMIUM_STARS || pago.invoice_payload !== "slot_hot_premium_monthly:" + String(userId)) return;
  if (!env.RTP_DB) throw new Error("KV RTP_DB no est\xE1 configurado");
  const chargeId = pago.telegram_payment_charge_id;
  const expiraEn = Number(pago.subscription_expiration_date) * 1e3;
  if (!chargeId || !Number.isFinite(expiraEn) || expiraEn <= 0) {
    throw new Error("El pago no contiene identificadores o caducidad v\xE1lidos");
  }
  const clavePago = "premium:pago:" + chargeId;
  if (await env.RTP_DB.get(clavePago)) return;
  const claveUsuario = "premium:usuario:" + String(userId);
  const anterior = await env.RTP_DB.get(claveUsuario, "json") || {};
  const expiraFinal = Math.max(Number(anterior.expiraEn || 0), expiraEn);
  const chargeInicial = pago.is_first_recurring ? chargeId : anterior.subscriptionChargeId || chargeId;
  await env.RTP_DB.put("premium:pago_detalle:" + chargeId, JSON.stringify({
    userId: String(userId),
    chatId: String(chatId),
    invoicePayload: pago.invoice_payload,
    totalAmount: pago.total_amount,
    currency: pago.currency,
    procesadoEn: Date.now(),
    subscriptionChargeId: chargeInicial,
    subscriptionExpirationDate: expiraEn,
    isRecurring: Boolean(pago.is_recurring),
    isFirstRecurring: Boolean(pago.is_first_recurring)
  }));
  await env.RTP_DB.put(claveUsuario, JSON.stringify({
    ...anterior,
    tipo: "premium",
    expiraEn: expiraFinal,
    ultimoPago: Date.now(),
    ultimoPagoChargeId: chargeId,
    subscriptionChargeId: chargeInicial,
    telegramPaymentChargeId: chargeInicial,
    isRecurring: Boolean(pago.is_recurring),
    renovacionCancelada: false,
    estadoSuscripcion: "active"
  }));
  await env.RTP_DB.put(clavePago, "procesado");
  await enviarMensaje(
    env,
    chatId,
    "\u2B50 \xA1Pago recibido! SLOT HOT ESPA\xD1A Premium est\xE1 activo hasta " + new Date(expiraFinal).toISOString() + ". Para cancelar la pr\xF3xima renovaci\xF3n usa /cancelarpremium."
  );
  const adminId = String(env.ADMIN_CHAT_ID ?? "").trim();
  if (adminId && adminId !== String(userId)) {
    try {
      await enviarMensaje(
        env,
        adminId,
        "\u{1F4B3} NUEVA SUSCRIPCI\xD3N \u2014 SLOT HOT ESPA\xD1A\\n\\nUsuario: " + String(userId) + "\\nImporte: " + pago.total_amount + " \u2B50\\nCaduca: " + new Date(expiraFinal).toLocaleString("es-ES", { timeZone: "Europe/Madrid" })
      );
    } catch (error) {
      console.error("No se pudo avisar al administrador del pago:", error);
    }
  }
}
__name(procesarPagoExitoso, "procesarPagoExitoso");
async function procesarReembolso(env, mensaje) {
  const reembolso = mensaje?.refunded_payment;
  const chatId = mensaje?.chat?.id;
  const chargeId = reembolso?.telegram_payment_charge_id;
  if (!reembolso || reembolso.currency !== "XTR" || reembolso.total_amount !== PRECIO_PREMIUM_STARS || !chatId || mensaje.chat?.type !== "private" || !chargeId || !env.RTP_DB) return;
  const detalle = await env.RTP_DB.get("premium:pago_detalle:" + chargeId, "json");
  if (!detalle || detalle.userId !== String(chatId) || reembolso.invoice_payload !== "slot_hot_premium_monthly:" + String(chatId)) return;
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
  if (detalle.subscriptionChargeId === chargeId && accesoActual?.subscriptionChargeId) {
    try {
      await telegram(env, "editUserStarSubscription", {
        user_id: Number(chatId),
        telegram_payment_charge_id: accesoActual.subscriptionChargeId,
        is_canceled: true
      });
    } catch (error) {
      console.error("No se pudo cancelar la renovaci\xF3n tras el reembolso:", error);
    }
  }
  await env.RTP_DB.put(claveReembolso, JSON.stringify({
    userId: String(chatId),
    totalAmount: reembolso.total_amount,
    fecha: Date.now(),
    revocoAcceso: Boolean(esPagoVigente)
  }));
  await enviarMensaje(
    env,
    chatId,
    esPagoVigente ? "\u21A9\uFE0F Reembolso registrado. El acceso asociado a ese \xFAltimo pago ha sido desactivado." : "\u21A9\uFE0F Reembolso registrado. Tu acceso actual se mantiene porque corresponde a un periodo de pago posterior."
  );
}
__name(procesarReembolso, "procesarReembolso");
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
    canceled: "\u2139\uFE0F La renovaci\xF3n autom\xE1tica de Premium est\xE1 cancelada. Mantendr\xE1s el acceso hasta la fecha ya pagada: " + new Date(registro.expiraEn).toISOString() + ".",
    active: "\u2705 La renovaci\xF3n autom\xE1tica de Premium est\xE1 activa de nuevo.",
    failed: "\u26A0\uFE0F Telegram ha informado de que no se ha podido renovar Premium. Tu acceso actual se mantiene hasta la fecha ya pagada: " + new Date(registro.expiraEn).toISOString() + ". Revisa tu saldo de Stars y la suscripci\xF3n en Telegram."
  };
  await enviarMensaje(env, chatId, mensajes[registro.estadoSuscripcion]);
}
__name(procesarActualizacionSuscripcion, "procesarActualizacionSuscripcion");
async function cambiarRenovacionPremium(env, userId, cancelar) {
  const id = String(userId);
  const registro = await env.RTP_DB?.get("premium:usuario:" + id, "json");
  if (!registro || !registro.expiraEn || registro.expiraEn <= Date.now()) {
    return { ok: false, mensaje: "No encuentro una suscripci\xF3n Premium activa que puedas gestionar." };
  }
  const chargeId = registro.subscriptionChargeId || registro.telegramPaymentChargeId;
  if (!chargeId) {
    return { ok: false, mensaje: "No encuentro el identificador de tu suscripci\xF3n. Contacta con @slothotespana para que podamos revisarlo." };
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
    mensaje: cancelar ? "\u2705 Renovaci\xF3n autom\xE1tica cancelada. Seguir\xE1s teniendo Premium hasta " + new Date(registro.expiraEn).toISOString() + ". No se har\xE1 el siguiente cobro." : "\u2705 Renovaci\xF3n autom\xE1tica reactivada. La suscripci\xF3n volver\xE1 a renovarse cada 30 d\xEDas."
  };
}
__name(cambiarRenovacionPremium, "cambiarRenovacionPremium");
async function procesarPreCheckout(env, query) {
  const payload = query.invoice_payload || "";
  const valido = env.PAYMENTS_ENABLED === "true" && payload === "slot_hot_premium_monthly:" + String(query.from?.id) && query.currency === "XTR" && query.total_amount === PRECIO_PREMIUM_STARS;
  await telegram(env, "answerPreCheckoutQuery", {
    pre_checkout_query_id: query.id,
    ok: Boolean(valido),
    ...!valido ? { error_message: "La factura no es v\xE1lida. Vuelve a solicitarla desde /premium." } : {}
  });
}
__name(procesarPreCheckout, "procesarPreCheckout");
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
__name(telegram, "telegram");
async function enviarMensaje(env, chatId, texto) {
  return telegram(env, "sendMessage", {
    chat_id: chatId,
    text: texto
  });
}
__name(enviarMensaje, "enviarMensaje");
async function enviarAlertas(env, texto) {
  if (!env.RTP_DB) return;
  const chats = await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, "json") || [];
  if (!Array.isArray(chats)) return;
  for (const chatId of chats) {
    try {
      await enviarMensaje(env, chatId, texto);
    } catch (error) {
      console.error("Error enviando alerta:", error);
    }
  }
}
__name(enviarAlertas, "enviarAlertas");
async function registrarChatAlertas(env, chatId) {
  if (!env.RTP_DB) {
    throw new Error("KV RTP_DB no est\xE1 configurado");
  }
  const chats = await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, "json") || [];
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
__name(registrarChatAlertas, "registrarChatAlertas");
async function importarSiguienteTanda(env) {
  if (!env.RTP_DB) {
    throw new Error("KV RTP_DB no est\xE1 configurado");
  }
  const anterior = await env.RTP_DB.get(CLAVE_ESTADO, "json");
  if (anterior?.completado) {
    return {
      completado: true,
      mensaje: "El cat\xE1logo ya est\xE1 importado."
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
  const totalFuente = Number(datos.meta?.filtered ?? anterior?.totalFuente ?? 0);
  if (juegos.length === 0) {
    const estadoFinal = {
      ...anterior || {},
      totalFuente,
      siguienteOffset: offset,
      completado: true,
      ultimaImportacion: (/* @__PURE__ */ new Date()).toISOString(),
      mensaje: "No quedan m\xE1s juegos.",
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
    completado: siguienteOffset >= totalFuente || juegos.length < TAMANO_TANDA,
    ultimaImportacion: (/* @__PURE__ */ new Date()).toISOString(),
    atribucion: "ToolsGambling, CC BY 4.0"
  };
  await env.RTP_DB.put(
    CLAVE_ESTADO,
    JSON.stringify(estado)
  );
  console.log("Importaci\xF3n:", estado);
  return estado;
}
__name(importarSiguienteTanda, "importarSiguienteTanda");
async function obtenerEstado(env) {
  if (!env.RTP_DB) {
    throw new Error("Falta el binding RTP_DB");
  }
  return env.RTP_DB.get(CLAVE_ESTADO, "json");
}
__name(obtenerEstado, "obtenerEstado");
function normalizarNombre(valor) {
  return String(valor || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"').replace(/[^a-z0-9]/g, "");
}
__name(normalizarNombre, "normalizarNombre");
function limpiarTextoHTML(valor) {
  return String(valor || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"').replace(
    /&#x([0-9a-f]+);/gi,
    (_, h) => String.fromCodePoint(parseInt(h, 16))
  ).replace(
    /&#(\d+);/g,
    (_, n) => String.fromCodePoint(Number(n))
  ).replace(/\s+/g, " ").trim();
}
__name(limpiarTextoHTML, "limpiarTextoHTML");
function extraerCatalogoPublicadoCasino777(html) {
  const juegos = [];
  const vistos = /* @__PURE__ */ new Set();
  const regex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>([\s\S]{0,250})/gi;
  let m;
  while ((m = regex.exec(html)) !== null) {
    const enlace = m[1];
    const nombre = limpiarTextoHTML(m[2]);
    const alrededor = limpiarTextoHTML(m[3]);
    const proveedorMatch = alrededor.match(
      /^\s*,?\s*de\s+([^:,.]{2,60})/i
    );
    if (!proveedorMatch || nombre.length < 3 || nombre.length > 90) {
      continue;
    }
    const clave = normalizarNombre(nombre);
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    juegos.push({
      nombre,
      proveedor: proveedorMatch[1].trim(),
      urlJuego: enlace.startsWith("http") ? enlace : new URL(enlace, URL_CASINO777).href,
      operador: "Casino777 Espa\xF1a",
      fuente: URL_CASINO777,
      fechaDeteccion: (/* @__PURE__ */ new Date()).toISOString(),
      rtp: null,
      volatilidad: null,
      estado: "publicado_en_catalogo_publico"
    });
  }
  return juegos;
}
__name(extraerCatalogoPublicadoCasino777, "extraerCatalogoPublicadoCasino777");
async function crearIndiceCatalogoInternacional(env, totalFuente) {
  const indice = /* @__PURE__ */ new Map();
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
__name(crearIndiceCatalogoInternacional, "crearIndiceCatalogoInternacional");
async function escanearCasino777(env) {
  if (!env.RTP_DB) {
    throw new Error("KV RTP_DB no est\xE1 configurado");
  }
  const estado = await obtenerEstado(env);
  if (!estado || !estado.completado) {
    throw new Error(
      "El cat\xE1logo internacional todav\xEDa no est\xE1 completo"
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
      `Casino777 respondi\xF3 HTTP ${respuesta.status}`
    );
  }
  const html = await respuesta.text();
  const juegosCatalogo = extraerCatalogoPublicadoCasino777(html);
  if (juegosCatalogo.length === 0) {
    throw new Error(
      "La p\xE1gina respondi\xF3, pero no se pudieron extraer t\xEDtulos y proveedores. No se ha sustituido el cat\xE1logo anterior."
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
    (anterior?.juegosCatalogo || []).map((juego) => [
      normalizarNombre(juego.nombre),
      juego
    ])
  );
  const nuevos = juegosCatalogo.filter(
    (juego) => !previos.has(normalizarNombre(juego.nombre))
  );
  const cambiosProveedor = juegosCatalogo.filter((juego) => {
    const previo = previos.get(normalizarNombre(juego.nombre));
    return previo && previo.proveedor !== juego.proveedor;
  });
  const resultado = {
    operador: "Casino777 Espa\xF1a",
    url: URL_CASINO777,
    fechaRevision: (/* @__PURE__ */ new Date()).toISOString(),
    estadoHTTP: respuesta.status,
    caracteresRecibidos: html.length,
    totalJuegosCatalogoPublico: juegosCatalogo.length,
    nuevasAltasCatalogo: nuevos.length,
    cambiosProveedor: cambiosProveedor.length,
    coincidenciasCatalogoInternacional: juegosCatalogo.filter((juego) => juego.coincidenciaCatalogoInternacional).length,
    operadorVerificadoDGOJ: OPERADORES_VERIFICADOS[0],
    juegosCatalogo,
    nota: "La ficha oficial DGOJ acredita la licencia singular de M\xE1quinas de azar del operador. Los t\xEDtulos se han detectado en su cat\xE1logo p\xFAblico; esto no garantiza disponibilidad para todas las cuentas o territorios. La coincidencia con ToolsGambling es solo una referencia de cat\xE1logo. El RTP de esa fuente no es necesariamente el RTP configurado por el casino. RTP del operador y volatilidad no confirmados."
  };
  await env.RTP_DB.put(
    CLAVE_CASINO777,
    JSON.stringify(resultado)
  );
  if (anterior && (nuevos.length > 0 || cambiosProveedor.length > 0)) {
    const lineasNuevas = nuevos.slice(0, 8).map((juego) => `\u{1F195} ${juego.nombre} \u2014 ${juego.proveedor}`);
    const lineasCambios = cambiosProveedor.slice(0, 5).map((juego) => {
      const previo = previos.get(normalizarNombre(juego.nombre));
      return `\u{1F504} ${juego.nombre}: ${previo?.proveedor || "sin dato"} \u2192 ${juego.proveedor}`;
    });
    await enviarAlertas(
      env,
      "\u{1F3B0} SLOT HOT ESPA\xD1A\n\n" + (nuevos.length ? `Nuevos t\xEDtulos: ${nuevos.length}
` : "") + (cambiosProveedor.length ? `Cambios de proveedor: ${cambiosProveedor.length}
` : "") + "\n" + [...lineasNuevas, ...lineasCambios].join("\n") + `

Fuente: ${URL_CASINO777}`
    );
  }
  return resultado;
}
__name(escanearCasino777, "escanearCasino777");
var ESCANEOS_ADICIONALES = [
  { slug: "fuegocasino", operador: "FuegoCasino Espa\xF1a", url: "https://www.fuegocasino.es/slots", parser: "juega" },
  { slug: "platincasino", operador: "PlatinCasino Espa\xF1a", url: "https://www.platincasino.es/lista-de-juegos", parser: "resenas" },
  { slug: "betway", operador: "Betway Espa\xF1a", url: "https://betway.es/es/es/casino/slots", parser: "betwayRtp" }
];
function extraerCatalogoAdicional(html, config) {
  const resultados = [];
  const vistos = /* @__PURE__ */ new Set();
  if (config.parser === "betwayRtp") {
    const filas = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let fila;
    while ((fila = filas.exec(html)) !== null) {
      const celdas = [...fila[1].matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((x) => limpiarTextoHTML(x[1]));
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
        nombre,
        proveedor: null,
        urlJuego: null,
        operador: config.operador,
        fuente: config.url,
        fechaDeteccion: (/* @__PURE__ */ new Date()).toISOString(),
        rtp,
        rtpFuente: "tabla de RTP te\xF3rico publicada en la p\xE1gina p\xFAblica de Betway Espa\xF1a",
        volatilidad: null,
        estado: "titulo_y_rtp_publicados_en_pagina_oficial"
      });
    }
  } else if (config.parser === "juega") {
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
      try {
        urlJuego = new URL(m[1], config.url).href;
      } catch (_) {
      }
      resultados.push({
        nombre,
        proveedor: null,
        urlJuego,
        operador: config.operador,
        fuente: config.url,
        fechaDeteccion: (/* @__PURE__ */ new Date()).toISOString(),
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
        nombre,
        proveedor: pm ? limpiarTextoHTML(pm[1]) : null,
        urlJuego: null,
        operador: config.operador,
        fuente: config.url,
        fechaDeteccion: (/* @__PURE__ */ new Date()).toISOString(),
        rtp,
        rtpFuente: rtp === null ? null : "ficha p\xFAblica de rese\xF1a del operador",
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
      try {
        urlJuego = new URL(m[1], config.url).href;
      } catch (_) {
      }
      resultados.push({
        nombre,
        proveedor: pm[1].trim(),
        urlJuego,
        operador: config.operador,
        fuente: config.url,
        fechaDeteccion: (/* @__PURE__ */ new Date()).toISOString(),
        rtp: null,
        volatilidad: null,
        estado: "publicado_en_pagina_publica_del_operador"
      });
    }
  }
  return resultados;
}
__name(extraerCatalogoAdicional, "extraerCatalogoAdicional");
async function escanearOperadorAdicional(env, config) {
  const respuesta = await fetch(config.url, {
    headers: { "Accept": "text/html", "User-Agent": "Mozilla/5.0 (compatible; SlotHunterEspana/1.0)" }
  });
  if (!respuesta.ok) throw new Error(config.operador + ": HTTP " + respuesta.status);
  const html = await respuesta.text();
  const juegos = extraerCatalogoAdicional(html, config);
  if (!juegos.length) throw new Error(config.operador + ": p\xE1gina accesible, pero no se extrajeron t\xEDtulos con el formato esperado; se conservan los datos anteriores.");
  const clave = "casino:" + config.slug + ":catalogo";
  const anterior = await env.RTP_DB.get(clave, "json");
  const previos = new Map((anterior?.juegos || []).map((j) => [normalizarNombre(j.nombre), j]));
  const nuevos = juegos.filter((j) => !previos.has(normalizarNombre(j.nombre)));
  const cambiosProveedor = juegos.filter((j) => {
    const previo = previos.get(normalizarNombre(j.nombre));
    return previo && previo.proveedor && j.proveedor && previo.proveedor !== j.proveedor;
  });
  const cambiosRtp = juegos.filter((j) => {
    const previo = previos.get(normalizarNombre(j.nombre));
    return previo && previo.rtp != null && j.rtp != null && Number(previo.rtp) !== Number(j.rtp);
  });
  const resultado = {
    operador: config.operador,
    url: config.url,
    estadoHTTP: respuesta.status,
    fechaRevision: (/* @__PURE__ */ new Date()).toISOString(),
    totalJuegosPaginaPublica: juegos.length,
    nuevasAltas: nuevos.length,
    cambiosProveedor: cambiosProveedor.length,
    cambiosRtp: cambiosRtp.length,
    juegos,
    nota: config.parser === "juega" ? "Solo se extraen ejemplos destacados enlazados en el contenido editorial est\xE1tico. La cuadr\xEDcula del cat\xE1logo se carga din\xE1micamente y no se ha podido leer completa; estos resultados no representan todo el cat\xE1logo. Disponibilidad por cuenta no confirmada." : config.parser === "betwayRtp" ? "Se extraen \xFAnicamente t\xEDtulos y RTP te\xF3ricos que aparecen juntos en la tabla p\xFAblica de Betway Espa\xF1a. No representa el cat\xE1logo completo ni garantiza disponibilidad para todas las cuentas. Volatilidad no confirmada." : "T\xEDtulos encontrados en la p\xE1gina p\xFAblica de rese\xF1as. No garantiza acceso para todas las cuentas. El RTP mostrado es el publicado en esa rese\xF1a y no equivale necesariamente al RTP configurado en la sesi\xF3n de juego. Volatilidad no confirmada."
  };
  await env.RTP_DB.put(clave, JSON.stringify(resultado));
  if (anterior && (nuevos.length || cambiosProveedor.length || cambiosRtp.length)) {
    const detalle = [
      ...nuevos.slice(0, 8).map((j) => "\u{1F195} " + j.nombre + (j.proveedor ? " \u2014 " + j.proveedor : "")),
      ...cambiosProveedor.slice(0, 5).map((j) => "\u{1F504} " + j.nombre + ": " + (previos.get(normalizarNombre(j.nombre))?.proveedor || "sin dato") + " \u2192 " + j.proveedor),
      ...cambiosRtp.slice(0, 8).map((j) => "\u{1F4CA} " + j.nombre + ": RTP " + previos.get(normalizarNombre(j.nombre)).rtp + "% \u2192 " + j.rtp + "%")
    ];
    await enviarAlertas(
      env,
      "\u{1F3B0} SLOT HOT ESPA\xD1A \u2014 " + config.operador + "\n\nNuevas altas: " + nuevos.length + "\nCambios de proveedor: " + cambiosProveedor.length + "\nCambios de RTP publicado: " + cambiosRtp.length + "\n\n" + detalle.join("\n") + "\n\nFuente: " + config.url
    );
  }
  return resultado;
}
__name(escanearOperadorAdicional, "escanearOperadorAdicional");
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
__name(escanearOperadoresAdicionales, "escanearOperadoresAdicionales");
async function obtenerCatalogoUnificado(env) {
  const porNombre = /* @__PURE__ */ new Map();
  const agregar = /* @__PURE__ */ __name((juego, operador, fuente) => {
    const nombre = String(juego?.nombre || "").trim();
    const clave = normalizarNombre(nombre);
    if (!clave) return;
    if (!porNombre.has(clave)) porNombre.set(clave, { nombre, proveedores: [], operadores: [], rtpsPublicados: [], volatilidad: null, fuentes: [] });
    const item = porNombre.get(clave);
    if (juego.proveedor && !item.proveedores.includes(juego.proveedor)) item.proveedores.push(juego.proveedor);
    if (!item.operadores.includes(operador)) item.operadores.push(operador);
    if (juego.rtp != null && Number.isFinite(Number(juego.rtp))) {
      const dato = { operador, valor: Number(juego.rtp), tipo: juego.rtpFuente || "RTP publicado en p\xE1gina del operador" };
      if (!item.rtpsPublicados.some((x) => x.operador === dato.operador && x.valor === dato.valor)) item.rtpsPublicados.push(dato);
    }
    if (fuente && !item.fuentes.includes(fuente)) item.fuentes.push(fuente);
  }, "agregar");
  const casino = await env.RTP_DB.get(CLAVE_CASINO777, "json");
  for (const juego of casino?.juegosCatalogo || []) agregar(juego, "Casino777 Espa\xF1a", juego.fuente || URL_CASINO777);
  for (const config of ESCANEOS_ADICIONALES) {
    const datos = await env.RTP_DB.get("casino:" + config.slug + ":catalogo", "json");
    for (const juego of datos?.juegos || []) agregar(juego, config.operador, juego.fuente || config.url);
  }
  return [...porNombre.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
__name(obtenerCatalogoUnificado, "obtenerCatalogoUnificado");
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
    await enviarMensaje(env, chatId, "Tu ID num\xE9rico de Telegram es: " + String(userId));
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
    await enviarMensaje(
      env,
      chatId,
      "\u{1F9EA} SIMULACI\xD3N DE PRUEBA GRATUITA\\n\\nUsuario de prueba independiente: creado.\\nAcceso: " + (accesoSimulado.activo && accesoSimulado.tipo === "prueba" ? "ACTIVO" : "ERROR") + "\\nDuraci\xF3n configurada: 24 horas.\\nCaduca: " + new Date(prueba.expiraEn).toISOString() + "\\n\\nNo se ha realizado ning\xFAn cobro ni se ha modificado tu acceso de administrador."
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
      await enviarMensaje(env, chatId, "Error: KV RTP_DB no est\xE1 configurado.");
      return;
    }
    const ahora = Date.now();
    const usuarioSimulado = "simulacion-caducada:" + String(userId).trim();
    await env.RTP_DB.put("premium:prueba:" + usuarioSimulado, JSON.stringify({
      inicio: ahora - DURACION_PRUEBA_MS,
      expiraEn: ahora - 1e3
    }));
    const accesoSimulado = await obtenerAcceso(env, usuarioSimulado);
    await enviarMensaje(
      env,
      chatId,
      "\u{1F9EA} COMPROBACI\xD3N DE CADUCIDAD\\n\\nUsuario de prueba independiente: caducado.\\nAcceso: " + (!accesoSimulado.activo && accesoSimulado.pruebaUsada ? "BLOQUEADO CORRECTAMENTE" : "ERROR") + "\\nLa fecha de caducidad est\xE1 en el pasado.\\n\\nNo se ha modificado tu cuenta ni se ha realizado ning\xFAn cobro."
    );
    return;
  }
  if (comando === "/start") {
    try {
      await iniciarPruebaGratis(env, userId);
    } catch (error) {
      console.error("No se pudo iniciar prueba:", error);
    }
  }
  if (comando === "/premium" || comando === "/estadoacceso") {
    const acceso = await obtenerAcceso(env, userId);
    if (comando === "/estadoacceso") {
      const detalle = acceso.activo ? acceso.tipo === "admin" ? "Acceso de administrador activo." : (acceso.tipo === "prueba" ? "Prueba gratuita activa hasta " : "Premium activo hasta ") + new Date(acceso.expiraEn).toISOString() : "Tu acceso gratuito ha terminado. Premium cuesta 100 Stars cada 30 d\xEDas.\\n\\nComprobaci\xF3n t\xE9cnica: variable ADMIN_CHAT_ID " + (String(env.ADMIN_CHAT_ID ?? "").trim() ? "detectada, pero no coincide con el usuario." : "no detectada en este entorno.");
      await enviarMensaje(env, chatId, "\u{1F3B0} ESTADO DE ACCESO\n\n" + detalle);
      return;
    }
    if (acceso.tipo === "admin") {
      await enviarMensaje(env, chatId, "\u{1F451} Tienes acceso de administrador.");
      return;
    }
    if (acceso.tipo === "prueba") {
      await enviarMensaje(env, chatId, "\u{1F381} Tu prueba gratuita de 24 horas est\xE1 activa hasta " + new Date(acceso.expiraEn).toISOString() + ". Despu\xE9s podr\xE1s contratar Premium por 100 Stars cada 30 d\xEDas.");
      return;
    }
    if (acceso.tipo === "premium") {
      await enviarMensaje(env, chatId, "\u2B50 Ya tienes Premium activo hasta " + new Date(acceso.expiraEn).toISOString() + ".\nRenovaci\xF3n: " + (acceso.renovacionCancelada ? "cancelada" : "autom\xE1tica") + ".\nUsa /cancelarpremium para cancelar o /reactivarpremium para reactivar.");
      return;
    }
    if (env.PAYMENTS_ENABLED !== "true") {
      await enviarMensaje(env, chatId, "\u{1F48E} Premium cuesta 100 Stars cada 30 d\xEDas. Los pagos siguen desactivados mientras terminamos las pruebas; no se realizar\xE1 ning\xFAn cobro.");
      return;
    }
    await enviarFacturaPremium(env, chatId);
    return;
  }
  if (comando === "/cancelarpremium" || comando === "/reactivarpremium") {
    if (mensaje.chat?.type !== "private" || String(chatId) !== String(userId)) {
      await enviarMensaje(env, chatId, "Por seguridad, gestiona la suscripci\xF3n desde el chat privado con el bot.");
      return;
    }
    try {
      const resultado = await cambiarRenovacionPremium(env, userId, comando === "/cancelarpremium");
      await enviarMensaje(env, chatId, resultado.mensaje);
    } catch (error) {
      console.error("Error gestionando suscripci\xF3n:", error);
      await enviarMensaje(env, chatId, "No se pudo actualizar la renovaci\xF3n en Telegram. No hemos cambiado tu acceso. Contacta con @slothotespana si vuelve a ocurrir.");
    }
    return;
  }
  if (env.ADMIN_CHAT_ID && String(userId) !== String(env.ADMIN_CHAT_ID)) {
    const acceso = await obtenerAcceso(env, userId);
    if (!acceso.activo && !["/ayuda", "/start", "/terms", "/paysupport"].includes(comando)) {
      await enviarMensaje(env, chatId, "\u23F3 Tu prueba gratuita de 24 horas ha terminado. Usa /premium para contratar el acceso mensual.");
      return;
    }
  }
  if (comando === "/start") {
    let aviso = "";
    try {
      await registrarChatAlertas(env, chatId);
      aviso = "\n\n\u2705 Tu chat est\xE1 registrado para futuras alertas.";
    } catch (error) {
      console.error("Error registrando chat:", error);
      aviso = "\n\n\u26A0\uFE0F No se pudo registrar el chat.";
    }
    await enviarMensaje(
      env,
      chatId,
      "\u{1F3B0} SLOT HOT ESPA\xD1A\n\n\u{1F381} Prueba gratuita de 24 horas. Usa /premium para ver tu acceso.\n\nComandos:\n/ayuda\n/estado\n/criterios\n/rtp\n/catalogo\n/importacion\n/catalogos\n/juegos nombre\n/alertas\n/probaralerta\n/operadores\n/kvtest\n/casino777" + aviso
    );
    return;
  }
  if (comando === "/terms") {
    await enviarMensaje(
      env,
      chatId,
      "\u{1F4C4} CONDICIONES DE SLOT HOT ESPA\xD1A PREMIUM\n\n1. Servicio: Premium ofrece funciones informativas del bot, cat\xE1logos p\xFAblicos y avisos sobre cambios detectados.\n\n2. Prueba: prueba gratuita de 24 horas por cuenta de Telegram. No implica ning\xFAn cobro.\n\n3. Precio: 100 Telegram Stars (XTR) por periodo de 30 d\xEDas. El precio se muestra antes de confirmar el pago.\n\n4. Renovaci\xF3n: se renueva autom\xE1ticamente cada 30 d\xEDas hasta que se cancele. Para evitar el siguiente cobro, cancela desde la gesti\xF3n de suscripciones de Telegram o solicita ayuda en @slothotespana.\n\n5. Pagos y reembolsos: para problemas con cobros, renovaciones, cancelaciones o reembolsos, contacta con @slothotespana. Las solicitudes se revisar\xE1n conforme a las normas de Telegram y la legislaci\xF3n aplicable.\n\n6. Juego responsable: el RTP es una media te\xF3rica a largo plazo y no predice resultados ni garantiza premios. Cada partida tiene un resultado independiente. El bot no ofrece se\xF1ales de ganancias ni asesoramiento para apostar.\n\n7. Cat\xE1logos: las fuentes p\xFAblicas pueden ser parciales o cambiar. La presencia de un juego no garantiza que est\xE9 disponible para todas las cuentas.\n\nSoporte: @slothotespana. Usa /paysupport para ayuda con pagos."
    );
    return;
  }
  if (comando === "/paysupport") {
    await enviarMensaje(
      env,
      chatId,
      "\u{1F4B3} AYUDA CON PAGOS\n\nPara consultas sobre cobros, renovaciones, cancelaciones o reembolsos de Premium, contacta con @slothotespana.\n\nIncluye la fecha del pago y una breve descripci\xF3n del problema. No compartas contrase\xF1as ni c\xF3digos de acceso.\n\nCondiciones: /terms"
    );
    return;
  }
  if (comando === "/ayuda") {
    await enviarMensaje(
      env,
      chatId,
      "\u{1F3B0} COMANDOS\n\n/estado - Estado del bot\n/criterios - Informaci\xF3n RTP\n/rtp - Informaci\xF3n RTP guardada\n/catalogo - Ver juegos importados\n/catalogo 2 - Ver otra p\xE1gina\n/importacion - Progreso de importaci\xF3n\n/alertas - Estado de alertas\n/operadores - Operadores verificados en DGOJ\n/kvtest - Comprobar almacenamiento\n/casino777 - Cat\xE1logo p\xFAblico detectado\n/catalogos - Resumen de cat\xE1logos p\xFAblicos\n/juegos nombre - Buscar un juego en los cat\xE1logos\n/probaralerta - Enviar un aviso de prueba a este chat\\n/premium - Ver o contratar acceso Premium\\n/terms - Consultar condiciones de Premium\\n/paysupport - Ayuda con pagos\\n/cancelarpremium - Cancelar pr\xF3xima renovaci\xF3n\\n/reactivarpremium - Reactivar renovaci\xF3n\\n/estadoacceso - Consultar tu acceso\\n/miid - Mostrar tu ID de Telegram/juegos nombre - Buscar en cat\xE1logos p\xFAblicos"
    );
    return;
  }
  if (comando === "/estado") {
    await enviarMensaje(
      env,
      chatId,
      "\u{1F7E2} SLOT HOT ESPA\xD1A est\xE1 funcionando."
    );
    return;
  }
  if (comando === "/criterios") {
    await enviarMensaje(
      env,
      chatId,
      "\u{1F4CA} CRITERIOS RTP\n\nEl RTP es una media te\xF3rica a largo plazo. No predice cu\xE1ndo pagar\xE1 una m\xE1quina. Cada partida tiene un resultado independiente.\n\nNo se mostrar\xE1n como confirmados RTP o volatilidades sin fuentes fiables."
    );
    return;
  }
  if (comando === "/catalogos") {
    const lineas = [];
    const casino = await env.RTP_DB?.get(CLAVE_CASINO777, "json");
    lineas.push("Casino777: " + (casino ? casino.totalJuegosCatalogoPublico + " t\xEDtulos detectados" : "sin exploraci\xF3n guardada"));
    for (const config of ESCANEOS_ADICIONALES) {
      const resultado = await env.RTP_DB?.get("casino:" + config.slug + ":catalogo", "json");
      lineas.push(config.operador + ": " + (resultado ? resultado.totalJuegosPaginaPublica + " t\xEDtulos detectados" : "pendiente de primera exploraci\xF3n"));
    }
    const betway = await env.RTP_DB?.get("casino:betway:catalogo", "json");
    lineas.push("Betway: " + (betway ? betway.totalJuegosPaginaPublica + " t\xEDtulos con RTP publicado" : "pendiente de primera exploraci\xF3n"));
    await enviarMensaje(env, chatId, "\u{1F3B0} CAT\xC1LOGOS P\xDABLICOS\\n\\n" + lineas.join("\\n") + "\\n\\nLos t\xEDtulos detectados no garantizan disponibilidad para todas las cuentas. RTP y volatilidad solo se muestran cuando hay una fuente espec\xEDfica.");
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
    const coincidencias = catalogo.filter((j) => normalizarNombre(j.nombre).includes(clave)).slice(0, 12);
    const lineas = coincidencias.map((j, i) => {
      const rtp = j.rtpsPublicados.length ? j.rtpsPublicados.map((x) => x.operador + ": " + x.valor + "% (publicado)").join("; ") : "RTP no confirmado";
      return i + 1 + ". " + j.nombre + "\n   Casinos: " + j.operadores.join(", ") + "\n   Proveedor: " + (j.proveedores.join(", ") || "No confirmado") + "\n   " + rtp;
    });
    await enviarMensaje(env, chatId, coincidencias.length ? "\u{1F50E} RESULTADOS (" + coincidencias.length + ")\n\n" + lineas.join("\n\n") + "\n\nVolatilidad no confirmada." : "No encontr\xE9 coincidencias para: " + termino);
    return;
  }
  if (comando === "/operadores") {
    const lista = OPERADORES_VERIFICADOS.map(
      (operador, i) => `${i + 1}. ${operador.nombre}
   Titular: ${operador.razonSocial}
   Licencia singular: ${operador.licenciaSingular}
   Cat\xE1logo rastreado autom\xE1ticamente: ${operador.escaneoAutomatico ? "S\xED" : "No"}
   Cat\xE1logo p\xFAblico: ${(operador.catalogoPublico ? [operador.catalogoPublico] : operador.catalogosPublicos || []).join(", ") || "Pendiente"}
   Ficha DGOJ: ${operador.fuenteLicencia}`
    ).join("\n\n");
    await enviarMensaje(
      env,
      chatId,
      "\u{1F3DB}\uFE0F OPERADORES VERIFICADOS\n\n" + lista + "\n\nEsta es una lista piloto; no representa todos los operadores con licencia de tragamonedas en Espa\xF1a. La licencia se verifica por operador y la presencia de cada juego se comprueba por separado."
    );
    return;
  }
  if (comando === "/probaralerta") {
    try {
      await enviarMensaje(
        env,
        chatId,
        "\u{1F9EA} PRUEBA DE ALERTAS\n\nEl bot puede enviarte mensajes directos. Las alertas autom\xE1ticas se enviar\xE1n cuando los pr\xF3ximos escaneos detecten altas o cambios en las fuentes p\xFAblicas."
      );
    } catch (error) {
      console.error("Error en prueba de alerta:", error);
      await enviarMensaje(env, chatId, "No se pudo enviar la prueba de alerta: " + error.message);
    }
    return;
  }
  if (comando === "/alertas") {
    const chats = env.RTP_DB ? await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, "json") || [] : [];
    const registrado = Array.isArray(chats) && chats.includes(String(chatId));
    await enviarMensaje(
      env,
      chatId,
      registrado ? "\u2705 Tu chat est\xE1 registrado para avisos de nuevos t\xEDtulos y cambios de proveedor en los cat\xE1logos rastreados, y cambios de RTP cuando la fuente p\xFAblica permite compararlos. No hay datos fiables de volatilidad ni alertas de volatilidad." : "Env\xEDa /start para registrar este chat para alertas."
    );
    return;
  }
  if (comando === "/kvtest") {
    if (!env.RTP_DB) {
      await enviarMensaje(env, chatId, "KV no est\xE1 configurado.");
      return;
    }
    await env.RTP_DB.put("prueba_bot", "correcto");
    const valor = await env.RTP_DB.get("prueba_bot");
    await enviarMensaje(
      env,
      chatId,
      valor === "correcto" ? "\u2705 KV conectado correctamente." : "\u274C Error en KV."
    );
    return;
  }
  if (comando === "/importacion") {
    const estado = await obtenerEstado(env);
    if (!estado) {
      await enviarMensaje(
        env,
        chatId,
        "Todav\xEDa no hay informaci\xF3n de importaci\xF3n."
      );
      return;
    }
    await enviarMensaje(
      env,
      chatId,
      `\u{1F4E6} CAT\xC1LOGO INTERNACIONAL

Importados: ${estado.siguienteOffset || 0}
Total de la fuente: ${estado.totalFuente || "Desconocido"}
Completado: ${estado.completado ? "S\xED" : "No"}
\xDAltima tanda: ${estado.ultimaImportacion || "Sin datos"}
Fuente: ToolsGambling, CC BY 4.0`
    );
    return;
  }
  if (comando === "/rtp") {
    await enviarMensaje(
      env,
      chatId,
      "\u{1F4CA} RTP\n\nLa extracci\xF3n autom\xE1tica de las tablas RTP de Bet365 todav\xEDa no est\xE1 configurada.\nLos valores de proveedores no se presentan como RTP configurado por el casino."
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
        "Todav\xEDa no hay una exploraci\xF3n guardada de Casino777."
      );
      return;
    }
    const muestra = (resultado.juegosCatalogo || []).slice(0, 15).map((juego, i) => {
      const cruce = juego.coincidenciaCatalogoInternacional ? " | coincide con cat\xE1logo internacional" : "";
      const rtpFuente = juego.rtpFuenteInternacional != null ? ` | RTP fuente internacional: ${juego.rtpFuenteInternacional}` : "";
      return `${i + 1}. ${juego.nombre} \u2014 ${juego.proveedor}${cruce}${rtpFuente}`;
    }).join("\n");
    await enviarMensaje(
      env,
      chatId,
      `\u{1F3B0} CAT\xC1LOGO P\xDABLICO CASINO777

Juegos detectados: ${resultado.totalJuegosCatalogoPublico}
Nuevas altas: ${resultado.nuevasAltasCatalogo || 0}
Coincidencias con cat\xE1logo internacional: ${resultado.coincidenciasCatalogoInternacional || 0}
Cambios de proveedor: ${resultado.cambiosProveedor || 0}
Fecha: ${resultado.fechaRevision}

` + (muestra || "No hay t\xEDtulos guardados.") + "\n\nRTP y volatilidad no confirmados."
    );
    return;
  }
  if (comando === "/catalogo") {
    const numero = Number(texto.replace(/^\/catalogo/i, "").trim()) || Number(texto.split(/\s+/)[1]) || 1;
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
        "No hay m\xE1s juegos en esa p\xE1gina."
      );
      return;
    }
    const cache = /* @__PURE__ */ new Map();
    const lineas = [];
    for (let i = inicio; i < fin; i++) {
      const offset = Math.floor(i / TAMANO_TANDA) * TAMANO_TANDA;
      if (!cache.has(offset)) {
        const lote2 = await env.RTP_DB.get(
          `catalogo:tools:${offset}`,
          "json"
        );
        cache.set(offset, Array.isArray(lote2) ? lote2 : []);
      }
      const lote = cache.get(offset);
      const juego = lote[i - offset];
      if (juego) {
        const nombre = juego.canonical_name || "Nombre no disponible";
        const proveedor = juego.provider_display || "Proveedor desconocido";
        const rtp = juego.stated_rtp != null ? ` | RTP de fuente: ${juego.stated_rtp}` : "";
        lineas.push(
          `${i + 1}. ${nombre}
   ${proveedor}${rtp}`
        );
      }
    }
    await enviarMensaje(
      env,
      chatId,
      `\u{1F3B0} CAT\xC1LOGO INTERNACIONAL - P\xC1GINA ${numero}

` + (lineas.join("\n\n") || "No hay juegos en esta p\xE1gina.") + `

Siguiente p\xE1gina: /catalogo ${numero + 1}`
    );
    return;
  }
  await enviarMensaje(
    env,
    chatId,
    "No reconozco ese comando. Escribe /ayuda."
  );
}
__name(procesarMensaje, "procesarMensaje");
async function enviarRankingDiario(env) {
  if (!env.IGAMING_API_KEY || !env.RTP_DB) return;
  const partes = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const reloj = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  if (reloj.hour !== '09' || Number(reloj.minute) > 10) return;
  const fecha = reloj.year + '-' + reloj.month + '-' + reloj.day;
  const chats = await env.RTP_DB.get(CLAVE_CHATS_ALERTAS, 'json') || [];
  if (!Array.isArray(chats) || chats.length === 0) return;
  const pendientes = [];
  for (const chatId of chats) {
    const claveEnvio = 'ranking:demanda:enviado:' + fecha + ':' + String(chatId);
    if (!(await env.RTP_DB.get(claveEnvio))) pendientes.push({ chatId, claveEnvio });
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
  const mensaje = '🔥 SLOT HOT ESPAÑA — TOP 5 POR DEMANDA\n' + '🇪🇸 Mercado: España\n' + '📊 Periodo medido: ' + ventana + '\n' + '🕒 Última captura de la fuente: ' + captura + '\n\n' + lineas.join('\n\n') + '\n\n' + 'Fuente: iGaming Tools (i-gaming.tools).\n' + 'Ranking por volumen de búsquedas agregado; no representa partidas jugadas hoy, RTP ni probabilidades de ganar.';
  for (const destino of pendientes) {
    try {
      await enviarMensaje(env, destino.chatId, mensaje);
      await env.RTP_DB.put(destino.claveEnvio, '1', { expirationTtl: 1209600 });
    } catch (error) {
      console.error('No se pudo enviar el ranking diario a ' + String(destino.chatId) + ':', error);
    }
  }
}
__name(enviarRankingDiario, 'enviarRankingDiario');
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") {
      return new Response("SLOT HOT ESPA\xD1A activo");
    }
    if (request.method === "GET" && url.pathname === "/importacion-estado") {
      const estado = await obtenerEstado(env);
      return Response.json(
        estado || {
          mensaje: "Todav\xEDa no hay importaci\xF3n registrada."
        }
      );
    }
    if (request.method === "GET" && url.pathname === "/casino777-escanear") {
      try {
        const resultado = await escanearCasino777(env);
        return Response.json({
          operador: resultado.operador,
          estadoHTTP: resultado.estadoHTTP,
          totalJuegosCatalogoPublico: resultado.totalJuegosCatalogoPublico,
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
    if (request.method === "GET" && url.pathname === "/operadores-escanear") {
      if (!env.RTP_DB) return Response.json({ error: "KV RTP_DB no est\xE1 configurado" }, { status: 500 });
      const resultados = await escanearOperadoresAdicionales(env, true);
      return Response.json({
        resultados,
        nota: "Se exploran las p\xE1ginas p\xFAblicas de FuegoCasino, PlatinCasino y Betway. Betway solo aporta los t\xEDtulos que aparecen en su tabla p\xFAblica de RTP; no es su cat\xE1logo completo."
      });
    }
    if (request.method === "GET" && url.pathname === "/catalogo-unificado") {
      const juegos = await obtenerCatalogoUnificado(env);
      return Response.json({
        totalJuegosUnicosDetectados: juegos.length,
        fechaConsulta: (/* @__PURE__ */ new Date()).toISOString(),
        juegos,
        nota: "Cat\xE1logos p\xFAblicos parciales. La presencia p\xFAblica no garantiza disponibilidad para todas las cuentas. Los RTP son valores publicados por la fuente indicada, no necesariamente el RTP configurado en cada sesi\xF3n. Volatilidad no confirmada."
      });
    }
    if (request.method === "GET" && url.pathname === "/operadores-catalogos") {
      const resultados = [];
      for (const config of ESCANEOS_ADICIONALES) {
        resultados.push({ operador: config.operador, resultado: await env.RTP_DB?.get("casino:" + config.slug + ":catalogo", "json") });
      }
      return Response.json({ casino777: await env.RTP_DB?.get(CLAVE_CASINO777, "json"), operadoresAdicionales: resultados });
    }
    if (request.method === "GET" && url.pathname === "/operadores-estado") {
      return Response.json({
        fuente: URL_DGOJ_REGISTRO,
        operadoresVerificadosConLicenciaDeMaquinasDeAzar: OPERADORES_VERIFICADOS,
        totalEnEstePiloto: OPERADORES_VERIFICADOS.length,
        nota: "Piloto parcial. No representa el listado completo de operadores autorizados por DGOJ."
      });
    }
    if (request.method === "GET" && url.pathname === "/casino777-resultados") {
      const resultado = await env.RTP_DB?.get(
        CLAVE_CASINO777,
        "json"
      );
      return Response.json(
        resultado || {
          mensaje: "Todav\xEDa no hay resultados guardados."
        }
      );
    }
    if (request.method === "GET" && url.pathname === "/kv-test") {
      if (!env.RTP_DB) {
        return new Response("KV no configurado", { status: 500 });
      }
      await env.RTP_DB.put("test", "ok");
      return new Response(
        await env.RTP_DB.get("test") === "ok" ? "KV conectado correctamente" : "Error KV"
      );
    }
    if (request.method === "GET" && url.pathname === "/setup") {
      const resultado = await telegram(env, "setWebhook", {
        url: `${url.origin}/`,
        secret_token: env.TELEGRAM_WEBHOOK_SECRET,
        allowed_updates: ["message", "pre_checkout_query", "subscription"]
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
        if (actualizacion.pre_checkout_query) {
          await procesarPreCheckout(env, actualizacion.pre_checkout_query);
        } else if (actualizacion.subscription) {
          await procesarActualizacionSuscripcion(env, actualizacion);
        } else if (actualizacion.message) {
          await procesarMensaje(env, actualizacion.message);
        }
      } catch (error) {
        console.error("Error procesando actualizaci\xF3n:", error);
        const chatId = actualizacion.message?.chat?.id;
        if (chatId) await enviarMensaje(env, chatId, "Ha ocurrido un error. Int\xE9ntalo de nuevo.");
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
          console.log("Importaci\xF3n autom\xE1tica:", resultado);
          return;
        }
        const adicionales = await escanearOperadoresAdicionales(env);
        console.log("Exploraci\xF3n adicional:", adicionales);
        const anterior = await env.RTP_DB.get(
          CLAVE_CASINO777,
          "json"
        );
        const ultimaFecha = anterior?.fechaRevision ? new Date(anterior.fechaRevision).getTime() : 0;
        if (Date.now() - ultimaFecha >= INTERVALO_ESCANEO) {
          const resultado = await escanearCasino777(env);
          console.log("Exploraci\xF3n Casino777:", {
            juegos: resultado.totalJuegosCatalogoPublico,
            nuevasAltas: resultado.nuevasAltasCatalogo
          });
        }
        await enviarRankingDiario(env);
      } catch (error) {
        console.error("Error en tarea autom\xE1tica:", error);
      }
    })());
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
