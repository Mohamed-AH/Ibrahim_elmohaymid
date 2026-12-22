/* The Sheikh's review bot (Telegram webhook -> POST /tg on the review Worker). It shows his posts one at a time, newest first,
   with two big buttons: «✅ احتفظ» (the post may go on his site) and «✖️ استبعد» (it stays hidden; nothing is deleted, on X or here).
   Light on a slow connection: one small message per post, pictures as Telegram's own compressed copy of X's small size, and a
   video only when he taps «▶️ شاهد المقطع». It remembers where he stopped and which year he chose.

   Settings: REVIEW_BOT_TOKEN (secret; a bot of its own, not the announcements bot), REVIEWERS (comma-separated Telegram user ids).
   Messages are sent as plain text (no parse_mode), so nothing in a post can format or link anything in the chat. */
import { store } from "./db.js";
import { smallPic } from "./posts.js";

const AR = n => new Intl.NumberFormat("ar-EG", { useGrouping: true }).format(n);
const ARY = n => new Intl.NumberFormat("ar-EG", { useGrouping: false }).format(n);
export function hijriDay(iso) {
  try { return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-arab", { timeZone: "Asia/Riyadh", day: "numeric", month: "long", year: "numeric" }).format(new Date(iso)); }
  catch { return iso.slice(0, 10); }
}
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`.replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);

export async function webhookSecret(token) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("almuhaymid-review:" + token)));
  return [...h].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

function telegram(env, fetcher) {
  const api = env.TELEGRAM_API || "https://api.telegram.org";
  return async (method, params) => {
    const r = await fetcher(`${api}/bot${env.REVIEW_BOT_TOKEN}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params) });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(`${method}: ${j.description || r.status}`);
    return j.result;
  };
}

const kb = rows => ({ inline_keyboard: rows });
export const WELCOME = "السلام عليكم ورحمة الله وبركاته فضيلة الشيخ.\n\n"
  + "سأعرض عليكم تغريداتكم في حساب إكس واحدةً بعد واحدة، من الأحدث إلى الأقدم.\n\n"
  + "• اضغطوا «✅ احتفظ» إذا أردتم أن تظهر التغريدة في موقعكم الرسمي.\n"
  + "• واضغطوا «✖️ استبعد» إذا لم تريدوها في الموقع. لا يُحذف شيء من حسابكم في إكس.\n"
  + "• «⏭ لاحقًا» يؤجّلها، و«↩️ تراجع» يعيد آخر اختيار.\n\n"
  + "توقفوا متى شئتم، وأبدأ معكم من حيث توقفتم. للعودة اكتبوا: التالي";
const HELP = "• «✅ احتفظ»: تظهر في الموقع بعد النشر.\n• «✖️ استبعد»: لا تظهر في الموقع (ولا تُحذف من إكس).\n"
  + "• «⏭ لاحقًا»: تعود إليها في آخر المراجعة.\n• «↩️ تراجع»: يلغي آخر اختيار ويعرض التغريدة مرة أخرى.\n"
  + "• «📅 السنوات»: مراجعة سنة واحدة (بالهجري).\n• «📊 التقدم»: كم بقي.\n\nللمتابعة اكتبوا: التالي";

export function cardText(p, left) {
  const v = p.media.find(m => m.type === "video"), pics = p.media.filter(m => m.type === "photo").length;
  const extra = [v ? `🎬 فيها مقطع مرئي${v.dur ? ` (${mmss(v.dur)})` : ""}` : "", pics > 1 ? `🖼 فيها ${ARY(pics)} صور` : "", p.quote ? "↪️ تقتبس تغريدة أخرى" : ""].filter(Boolean);
  return `${p.text || "(بدون نص)"}\n\n📅 ${hijriDay(p.created)}${extra.length ? "\n" + extra.join("\n") : ""}\n\nبقي للمراجعة: ${AR(left)}`.slice(0, 1024);
}
export function cardKeyboard(p) {
  const v = p.media.find(m => m.type === "video"), pics = p.media.filter(m => m.type === "photo").length;
  return kb([
    [{ text: "✅ احتفظ", callback_data: "k:" + p.id }, { text: "✖️ استبعد", callback_data: "h:" + p.id }],
    ...(v ? [[{ text: "▶️ شاهد المقطع", callback_data: "v:" + p.id }]] : []),
    ...(pics > 1 ? [[{ text: `🖼 كل الصور (${ARY(pics)})`, callback_data: "g:" + p.id }]] : []),
    [{ text: "⏭ لاحقًا", callback_data: "s:" + p.id }, { text: "↩️ تراجع", callback_data: "u" }],
    [{ text: "📅 السنوات", callback_data: "y" }, { text: "📊 التقدم", callback_data: "p" }],
  ]);
}
const doneKeyboard = (p, status) => kb([[{ text: status === "kept" ? "✅ احتفظتم بها (اضغط للتراجع)" : status === "hidden" ? "✖️ استبعدتموها (اضغط للتراجع)" : "⏭ أُجّلت (اضغط لعرضها)", callback_data: (status === "new" ? "o:" : "r:") + p.id }]]);

export async function handleUpdate(u, env, { fetcher = fetch } = {}) {
  const tg = telegram(env, fetcher), db = store(env.DB);
  const allowed = new Set(String(env.REVIEWERS || "").split(/[,\s]+/).filter(Boolean));
  const say = (chat_id, text, extra = {}) => tg("sendMessage", { chat_id, text, link_preview_options: { is_disabled: true }, ...extra });

  async function showPost(chat, who, p, year) {
    await db.setMe(who, { cursor: p.created });
    const left = (await db.counts(year)).new, text = cardText(p, left), reply_markup = cardKeyboard(p);
    const pic = p.media[0] && smallPic(p.media[0].type === "video" ? p.media[0].poster : p.media[0].src);
    if (pic) try { return await tg("sendPhoto", { chat_id: chat, photo: pic, caption: text, reply_markup }); } catch { /* the picture is gone: text only */ }
    return say(chat, pic ? text.replace("\n\n📅", "\n\n(تعذّر عرض الصورة)\n📅") : text, { reply_markup });
  }
  async function showNext(chat, who) {
    const me = await db.me(who), [p] = await db.next(me.year, me.cursor, 1);
    if (p) return showPost(chat, who, p, me.year);
    const c = await db.counts(me.year), all = me.year ? await db.counts(0) : c;
    return say(chat, (me.year ? `انتهت تغريدات سنة ${ARY(me.year)} هـ، جزاكم الله خيرًا.\n` : "انتهت المراجعة كلها، جزاكم الله خيرًا.\n")
      + `احتفظتم بـ ${AR(c.kept)} واستبعدتم ${AR(c.hidden)}.` + (me.year && all.new ? `\nبقي ${AR(all.new)} في السنوات الأخرى.` : ""),
      { reply_markup: kb([[{ text: "📅 السنوات", callback_data: "y" }]]) });
  }
  async function progress(chat, who) {
    const me = await db.me(who), c = await db.counts(0), y = me.year ? await db.counts(me.year) : null;
    const line = x => `راجعتم ${AR(x.kept + x.hidden)} من ${AR(x.total)}: احتفظتم بـ ${AR(x.kept)} واستبعدتم ${AR(x.hidden)}، وبقي ${AR(x.new)}.`;
    return say(chat, "📊 " + line(c) + (y ? `\n\nسنة ${ARY(me.year)} هـ: ` + line(y) : ""), { reply_markup: kb([[{ text: "▶️ متابعة", callback_data: "n" }]]) });
  }
  async function years(chat) {
    const ys = await db.years(), btn = y => ({ text: `${ARY(y.year)} هـ${y.left ? " · بقي " + AR(y.left) : " ✓"}`, callback_data: "Y:" + y.year });
    const rows = [];
    for (let i = 0; i < ys.length; i += 2) rows.push(ys.slice(i, i + 2).map(btn));
    return say(chat, "اختاروا السنة التي تريدون مراجعتها:", { reply_markup: kb([[{ text: "كل السنوات", callback_data: "Y:0" }], ...rows]) });
  }

  /* ---------- button presses ---------- */
  if (u.callback_query) {
    const q = u.callback_query, chat = q.message && q.message.chat.id, who = "tg:" + q.from.id;
    const answer = (text, alert) => tg("answerCallbackQuery", { callback_query_id: q.id, ...(text ? { text, show_alert: !!alert } : {}) }).catch(() => {});
    if (!allowed.has(String(q.from.id)) || !chat) return answer("غير مصرّح لك.", true);
    const [op, id] = String(q.data || "").split(":");
    const mark = (p, status) => tg("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: doneKeyboard(p, status) }).catch(() => {});
    try {
      if (op === "n") { await answer(); return showNext(chat, who); }
      if (op === "p") { await answer(); return progress(chat, who); }
      if (op === "y") { await answer(); return years(chat); }
      if (op === "Y") { const y = parseInt(id, 10) || 0; await db.setMe(who, { year: y, cursor: "" }); await answer(y ? `سنة ${ARY(y)} هـ` : "كل السنوات"); return showNext(chat, who); }
      if (op === "u") {
        const p = await db.undo(who);
        if (!p) return answer("لا يوجد اختيار سابق للتراجع عنه.", true);
        await answer("تم التراجع.");
        return showPost(chat, who, p, (await db.me(who)).year);
      }
      const p = await db.post(id);
      if (!p) return answer("لم أجد هذه التغريدة.", true);
      if (op === "k" || op === "h") {
        const me = await db.me(who), r = await db.decide(p.id, op === "k" ? "kept" : "hidden", who);
        await answer(op === "k" ? "✅ احتفظتم بها" : "✖️ استبعدتموها");
        await mark(p, op === "k" ? "kept" : "hidden");
        if (r.changed && me.cursor === p.created) return showNext(chat, who);   // a second tap on the same card does not skip one
        return;
      }
      if (op === "s") { const me = await db.me(who); await answer("أُجّلت"); await mark(p, "new"); if (me.cursor === p.created) return showNext(chat, who); return; }
      if (op === "r") { await db.decide(p.id, "new", who); await answer("تم التراجع."); await tg("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: kb([]) }).catch(() => {}); return showPost(chat, who, p, (await db.me(who)).year); }
      if (op === "o") { await answer(); if (p.status !== "new") return say(chat, "اخترتم في هذه التغريدة من قبل."); return showPost(chat, who, p, (await db.me(who)).year); }
      if (op === "v") {
        const v = p.media.find(m => m.type === "video");
        if (!v) return answer();
        await answer("جارٍ إرسال المقطع…");
        try { return await tg("sendVideo", { chat_id: chat, video: v.low || v.src, supports_streaming: true, reply_markup: kb([[{ text: "✅ احتفظ", callback_data: "k:" + p.id }, { text: "✖️ استبعد", callback_data: "h:" + p.id }]]) }); }
        catch { return say(chat, "تعذّر إرسال المقطع. يمكن مشاهدته في التغريدة نفسها:\nhttps://x.com/i/status/" + p.id); }
      }
      if (op === "g") {
        await answer();
        const pics = p.media.filter(m => m.type === "photo").map(m => ({ type: "photo", media: smallPic(m.src) }));
        try { return await tg("sendMediaGroup", { chat_id: chat, media: pics }); } catch { return say(chat, "تعذّر عرض الصور."); }
      }
      return answer();
    } catch (e) { console.log("review bot: " + e.message); await answer(); return say(chat, "تعذّر ذلك الآن، حاولوا مرة أخرى بعد قليل."); }
  }

  /* ---------- messages ---------- */
  const m = u.message;
  if (!m || !m.from || !m.chat || m.chat.type !== "private") return;
  const chat = m.chat.id, who = "tg:" + m.from.id;
  if (!allowed.has(String(m.from.id))) return say(chat, `هذا البوت خاص بمراجعة تغريدات الشيخ. رقمك في تيليجرام: ${m.from.id} (أرسله لمسؤول الموقع إن كان ينبغي أن تراجع).`);
  const text = (m.text || "").trim();
  try {
    if (/^\/start/.test(text)) { await say(chat, WELCOME); return showNext(chat, who); }
    if (/^\/help/.test(text) || /^(مساعدة|طريقة)/.test(text)) return say(chat, HELP);
    if (/^\/years/.test(text) || /^السنوات/.test(text)) return years(chat);
    if (/^\/progress/.test(text) || /^التقدم/.test(text)) return progress(chat, who);
    return showNext(chat, who);   // anything else («التالي», a greeting …): the next post
  } catch (e) { console.log("review bot: " + e.message); return say(chat, "تعذّر ذلك الآن، حاولوا مرة أخرى بعد قليل."); }
}

export async function webhook(req, env, deps) {
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
  if (!env.REVIEW_BOT_TOKEN || !env.DB) return new Response("bot not configured", { status: 503 });
  if (req.headers.get("x-telegram-bot-api-secret-token") !== await webhookSecret(env.REVIEW_BOT_TOKEN)) return new Response("forbidden", { status: 403 });
  let u; try { u = await req.json(); } catch { return new Response("bad request", { status: 400 }); }
  try { await handleUpdate(u, env, deps); } catch (e) { console.log("review bot: " + e.message); }
  return new Response("ok");
}

/* registers the webhook and the command menu (the owner presses «ربط البوت» on the review page once, after deploying) */
export async function register(env, origin, fetcher = fetch) {
  const tg = telegram(env, fetcher);
  await tg("setWebhook", { url: origin + "/tg", secret_token: await webhookSecret(env.REVIEW_BOT_TOKEN), allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
  await tg("setMyCommands", { commands: [{ command: "start", description: "البدء" }, { command: "years", description: "اختيار السنة" }, { command: "progress", description: "كم بقي" }, { command: "help", description: "طريقة الاستخدام" }] });
  return true;
}
