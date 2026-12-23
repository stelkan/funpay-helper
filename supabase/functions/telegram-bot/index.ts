// FunPay Helper v3.3 — Telegram Subscription Verification Webhook (Supabase Edge Function)
// Deploy with "Verify JWT with legacy secret" = OFF (Telegram webhooks do not send Supabase JWTs;
// authenticity is verified via X-Telegram-Bot-Api-Secret-Token header!).

const TG_BOT_TOKEN = Deno.env.get("TG_BOT_TOKEN") ?? "";
const TG_CHANNEL = Deno.env.get("TG_CHANNEL_USERNAME") ?? "@funpayhelper_ext";
const TG_CHANNEL_URL = `https://t.me/${TG_CHANNEL.replace(/^@/, "")}`;
const TG_WEBHOOK_SECRET = Deno.env.get("TG_WEBHOOK_SECRET") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const SUBSCRIBED_STATUSES = new Set(["member", "administrator", "creator"]);

async function tgCall(method: string, payload: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${TG_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => ({ ok: false }));
}

async function isSubscribedToChannel(tgUserId: number): Promise<boolean> {
  const res = await tgCall("getChatMember", {
    chat_id: TG_CHANNEL,
    user_id: tgUserId,
  });
  if (!res?.ok) return false;
  const status = String(res.result?.status ?? "");
  return SUBSCRIBED_STATUSES.has(status);
}

async function markFunPayUserVerified(funpayId: number, tgUserId: number): Promise<boolean> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/club_set_tg_verified`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify({
      p_funpay_id: funpayId,
      p_tg_user_id: tgUserId,
      p_verified: true,
    }),
  });
  if (!res.ok) return false;
  const data = await res.json().catch(() => null);
  return Boolean(data?.ok);
}

function buildSuccessText(funpayId: number): string {
  return (
    `🎉 <b>Подписка на ${TG_CHANNEL} подтверждена!</b>\n\n` +
    `Бонусы для FunPay ID <code>#${funpayId}</code> активированы:\n` +
    `• Эффекты ника: 🌈 <b>Радуга</b>, 🔥 <b>Пламя</b>, ⚡ <b>Кибер-глитч</b>\n` +
    `• Выбор значка у ника: 🔥 💎 🚀 👾 ★\n\n` +
    `Вернитесь в расширение на <b>funpay.com/helper#club</b> и нажмите <b>«🔄 Обновить»</b> — всё уже открыто!`
  );
}

function buildSubscribePrompt(funpayId: number): string {
  return (
    `🎁 <b>Бонусы FunPay Helper за подписку на канал</b>\n\n` +
    `Чтобы открыть эксклюзивные эффекты ника (🌈 Радуга, 🔥 Пламя, ⚡ Кибер-глитч) и значки (🔥 💎 🚀 👾 ★) для FunPay ID <code>#${funpayId}</code>:\n\n` +
    `1️⃣ Подпишитесь на наш канал ${TG_CHANNEL}\n` +
    `2️⃣ Нажмите кнопку <b>«✅ Я подписался — проверить»</b> ниже!`
  );
}

function buildSubscribeKeyboard(funpayId: number) {
  return {
    inline_keyboard: [
      [{ text: `✈ Подписаться на ${TG_CHANNEL}`, url: TG_CHANNEL_URL }],
      [{ text: "✅ Я подписался — проверить!", callback_data: `check:${funpayId}` }],
    ],
  };
}

function buildOpenHelperKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "⚡ Открыть FunPay Helper", url: "https://funpay.com/helper#club" }],
      [{ text: `📢 Канал ${TG_CHANNEL}`, url: TG_CHANNEL_URL }],
    ],
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "GET") {
    return new Response(JSON.stringify({ ok: true, service: "funpay-helper-tg-bot" }), {
      headers: { "Content-Type": "application/json" },
    });
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  // Verify Telegram webhook secret header
  if (TG_WEBHOOK_SECRET) {
    const headerSecret = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
    if (headerSecret !== TG_WEBHOOK_SECRET) {
      return new Response("Unauthorized", { status: 401 });
    }
  }

  try {
    const update = await req.json();

    // 1. Handle /start or /link message
    if (update.message?.text) {
      const chatId = Number(update.message.chat.id);
      const tgUserId = Number(update.message.from?.id);
      const text = String(update.message.text).trim();

      const fpMatch = text.match(/(?:\/start\s+fp_|\/link\s+#?)(\d{2,12})/i);
      if (fpMatch) {
        const funpayId = Number(fpMatch[1]);
        const subscribed = await isSubscribedToChannel(tgUserId);

        if (subscribed) {
          const saved = await markFunPayUserVerified(funpayId, tgUserId);
          await tgCall("sendMessage", {
            chat_id: chatId,
            parse_mode: "HTML",
            text: saved
              ? buildSuccessText(funpayId)
              : "⚠️ Подписка найдена, но не удалось обновить профиль. Попробуйте ещё раз через 5 секунд.",
            reply_markup: buildOpenHelperKeyboard(),
          });
        } else {
          await tgCall("sendMessage", {
            chat_id: chatId,
            parse_mode: "HTML",
            text: buildSubscribePrompt(funpayId),
            reply_markup: buildSubscribeKeyboard(funpayId),
          });
        }
        return new Response("OK");
      }

      // Generic /start without FunPay ID
      await tgCall("sendMessage", {
        chat_id: chatId,
        parse_mode: "HTML",
        text:
          `⚡ <b>Привет! Это бот расширения FunPay Helper.</b>\n\n` +
          `Чтобы открыть эксклюзивные эффекты ника (🌈 Радуга, 🔥 Пламя, ⚡ Кибер-глитч) и значки за подписку на ${TG_CHANNEL}:\n\n` +
          `1️⃣ Откройте <b>funpay.com/helper#club</b> в браузере\n` +
          `2️⃣ Нажмите кнопку <b>«🎁 Получить бонусы в Telegram»</b> — бот автоматически привяжет ваш аккаунт!\n\n` +
          `<i>Или отправьте команду вручную:</i> <code>/link ваш_FunPay_ID</code>`,
        reply_markup: buildOpenHelperKeyboard(),
      });
      return new Response("OK");
    }

    // 2. Handle inline button callback: check:<funpayId>
    if (update.callback_query) {
      const cb = update.callback_query;
      const cbId = String(cb.id);
      const tgUserId = Number(cb.from?.id);
      const chatId = Number(cb.message?.chat?.id);
      const messageId = Number(cb.message?.message_id);
      const data = String(cb.data ?? "");

      const m = data.match(/^check:(\d{2,12})$/);
      if (m) {
        const funpayId = Number(m[1]);
        const subscribed = await isSubscribedToChannel(tgUserId);

        if (subscribed) {
          const saved = await markFunPayUserVerified(funpayId, tgUserId);
          await tgCall("answerCallbackQuery", {
            callback_query_id: cbId,
            text: saved ? "🎉 Подписка подтверждена! Бонусы активированы!" : "⚠️ Ошибка сохранения, попробуйте ещё раз.",
            show_alert: !saved,
          });
          if (saved && chatId && messageId) {
            await tgCall("editMessageText", {
              chat_id: chatId,
              message_id: messageId,
              parse_mode: "HTML",
              text: buildSuccessText(funpayId),
              reply_markup: buildOpenHelperKeyboard(),
            });
          }
        } else {
          await tgCall("answerCallbackQuery", {
            callback_query_id: cbId,
            text: `❌ Подписка на ${TG_CHANNEL} пока не найдена. Подпишитесь и нажмите снова!`,
            show_alert: true,
          });
        }
        return new Response("OK");
      }

      await tgCall("answerCallbackQuery", { callback_query_id: cbId });
    }
  } catch (err) {
    console.error("telegram-bot webhook error:", err);
  }

  return new Response("OK");
});
