require("dotenv").config();

const TelegramBot = require("node-telegram-bot-api");
const { GoogleGenAI } = require("@google/genai");

const bot = new TelegramBot(process.env.TELEGRAM_TOKEN, {
  polling: true,
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// MULTI-TENANT STORAGE
const sessions = {};
const configs = {};

// DEFAULT PROMPT
const DEFAULT_PROMPT = `
Kamu adalah customer service profesional.

Aturan:
- Ramah, sopan, dan jelas.
- Jangan mengarang harga atau stok.
- Jika tidak tahu, arahkan ke admin.
`;

// GET / CREATE CONFIG PER CHAT
function getConfig(chatId) {
  if (!configs[chatId]) {
    configs[chatId] = {
      namaToko: "Default Store",
      prompt: DEFAULT_PROMPT,
      faq: {},
      admin: "@admin"
    };
  }
  return configs[chatId];
}

// START
bot.onText(/\/start/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "Halo 👋 Selamat datang!\nKetik /menu untuk mulai."
  );
});

// MENU
bot.onText(/\/menu/, (msg) => {
  bot.sendMessage(msg.chat.id, "Menu:", {
    reply_markup: {
      keyboard: [
        ["Produk", "Jam Buka"],
        ["Hubungi Admin"]
      ],
      resize_keyboard: true,
    },
  });
});

// RESET CHAT
bot.onText(/\/reset/, (msg) => {
  sessions[msg.chat.id] = [];
  bot.sendMessage(msg.chat.id, "✅ Chat direset.");
});

// SET NAMA TOKO
bot.onText(/\/setnama (.+)/, (msg, match) => {
  const config = getConfig(msg.chat.id);
  config.namaToko = match[1];

  bot.sendMessage(msg.chat.id, `Nama toko: ${match[1]}`);
});

// SET PROMPT
bot.onText(/\/setprompt (.+)/, (msg, match) => {
  const config = getConfig(msg.chat.id);
  config.prompt = match[1];

  bot.sendMessage(msg.chat.id, "Prompt berhasil diubah.");
});

// TAMBAH FAQ
bot.onText(/\/addfaq (.+) \| (.+)/, (msg, match) => {
  const config = getConfig(msg.chat.id);

  const key = match[1];
  const value = match[2];

  config.faq[key] = value;

  bot.sendMessage(msg.chat.id, `FAQ ditambah:\n${key} => ${value}`);
});

// MAIN MESSAGE HANDLER
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const userMessage = msg.text;

  if (!userMessage) return;
  if (userMessage.startsWith("/")) return;

  const config = getConfig(chatId);

  // MENU BUTTONS
  if (userMessage === "Produk") {
    return bot.sendMessage(chatId, "📦 Produk:\n- Maggot\n- Telur BSF\n- Kasgot");
  }

  if (userMessage === "Jam Buka") {
    return bot.sendMessage(chatId, "🕒 08.00 - 17.00 WIB");
  }

  if (userMessage === "Hubungi Admin") {
    return bot.sendMessage(chatId, `👨‍💼 Admin: ${config.admin}`);
  }

  // FAQ CHECK
  const lower = userMessage.toLowerCase();

  for (const key in config.faq) {
    if (lower.includes(key.toLowerCase())) {
      return bot.sendMessage(chatId, config.faq[key]);
    }
  }

  // SESSION INIT
  if (!sessions[chatId]) {
    sessions[chatId] = [];
  }

  sessions[chatId].push({
    role: "user",
    text: userMessage,
  });

  const history = sessions[chatId]
    .slice(-10)
    .map((m) => `${m.role}: ${m.text}`)
    .join("\n");

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `
${config.prompt}

Nama toko: ${config.namaToko}

Riwayat chat:
${history}

Jawab sebagai customer service.
`
    });

    const answer = response.text;

    sessions[chatId].push({
      role: "assistant",
      text: answer,
    });

    await bot.sendMessage(chatId, answer);

  } catch (err) {
    console.error(err);
    await bot.sendMessage(chatId, "❌ Sistem error, coba lagi nanti.");
  }
});

console.log("🤖 SAAS Bot Customer Service Aktif");