import os
import logging
import requests
from flask import Flask, request, jsonify

logging.basicConfig(level=logging.INFO)
app = Flask(__name__)

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
WEBHOOK_SECRET = os.getenv("TELEGRAM_WEBHOOK_SECRET", "").strip()

def telegram(method, payload):
    if not BOT_TOKEN:
        logging.error("Falta TELEGRAM_BOT_TOKEN")
        return None
    url = f"https://api.telegram.org/bot{BOT_TOKEN}/{method}"
    try:
        response = requests.post(url, json=payload, timeout=15)
        response.raise_for_status()
        return response.json()
    except requests.RequestException:
        logging.exception("Error al llamar a Telegram")
        return None

def send_message(chat_id, text):
    return telegram("sendMessage", {"chat_id": chat_id, "text": text})

def handle_message(message):
    chat = message.get("chat", {})
    chat_id = chat.get("id")
    text = (message.get("text") or "").strip().lower()

    if not chat_id:
        return

    if text in ("/start", "/ayuda", "/help"):
        send_message(
            chat_id,
            "🎰 SLOT HUNTER ESPAÑA está conectado.\n\n"
            "Comandos disponibles:\n"
            "/estado — estado del bot\n"
            "/criterios — cómo se interpretan las señales\n"
            "/ayuda — mostrar esta ayuda\n\n"
            "Aviso: todavía no hay conexión de datos con Bet365. "
            "Este bot no predice cuándo pagará una slot ni garantiza ganancias."
        )
    elif text == "/estado":
        send_message(
            chat_id,
            "🟢 Bot operativo.\n"
            "Conexión de Telegram: recibida.\n"
            "Datos de Bet365: no conectados todavía.\n"
            "Alertas estadísticas: desactivadas hasta disponer de datos verificables."
        )
    elif text == "/criterios":
        send_message(
            chat_id,
            "Las slots usan generadores de números aleatorios. "
            "El RTP es un promedio teórico a largo plazo y no predice el siguiente giro. "
            "Las rachas o resultados pasados no permiten saber cuándo va a pagar.\n\n"
            "Cuando haya datos públicos verificables, las alertas describirán cambios "
            "o calidad de datos, no supuestas oportunidades de ganar."
        )
    else:
        send_message(chat_id, "No reconozco ese comando. Escribe /ayuda.")

@app.get("/")
def home():
    return jsonify({"service": "SLOT HUNTER ESPAÑA", "status": "ok"})

@app.get("/health")
def health():
    return jsonify({"status": "ok"})

@app.post("/telegram-webhook")
def webhook():
    if WEBHOOK_SECRET:
        supplied = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
        if supplied != WEBHOOK_SECRET:
            return jsonify({"ok": False}), 403

    update = request.get_json(silent=True) or {}
    message = update.get("message") or update.get("edited_message")
    if message:
        handle_message(message)
    return jsonify({"ok": True})

@app.get("/setup-webhook")
def setup_webhook():
    if not BOT_TOKEN:
        return jsonify({"ok": False, "error": "Falta TELEGRAM_BOT_TOKEN"}), 400
    public_url = os.getenv("RENDER_EXTERNAL_URL", "").rstrip("/")
    if not public_url:
        return jsonify({"ok": False, "error": "Render aún no ha proporcionado la URL pública"}), 400

    payload = {"url": public_url + "/telegram-webhook"}
    if WEBHOOK_SECRET:
        payload["secret_token"] = WEBHOOK_SECRET
    result = telegram("setWebhook", payload)
    return jsonify(result or {"ok": False}), 200

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "10000")))
