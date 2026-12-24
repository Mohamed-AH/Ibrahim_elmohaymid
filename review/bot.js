/* The Sheikh's review bot (Telegram webhook -> POST /tg on the review Worker). It shows his tweets one at a time (a year's
   featured ones first, then the rest, newest first; review/data.js), with two big buttons: «✅ احتفظ» (it goes on his site at
   the next «نشر») and «✖️ استبعد» (it stays off the site; nothing is deleted, on X or anywhere).
   Light on a slow connection: one small message per post, pictures as Telegram's own compressed copy of X's small size, and a
   video only when he taps «▶️ شاهد المقطع». It remembers where he stopped and which year he chose.

   Settings: REVIEW_BOT_TOKEN (secret; a bot of its own, not the announcements bot), REVIEWERS (comma-separated Telegram user ids);
   the owner can also add and remove reviewers on the review page («المراجعون», stored in D1).
   Messages are sent as plain text (no parse_mode), so nothing in a post can format or link anything in the chat. */
import { store, nextPending } from "./db.js";
import { repo, smallPic, hijriSpan } from "./data.js";
import { parseRef, findTweets, hideNow } from "./find.js";
import { commitChoices } from "./github.js";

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
  + "سأعرض عليكم تغريداتكم في حساب إكس واحدةً بعد واحدة: المختارة منها أولًا، من الأحدث إلى الأقدم.\n\n"
  + "• اضغطوا «✅ احتفظ» إذا أردتم أن تظهر التغريدة في موقعكم الرسمي.\n"
  + "• واضغطوا «✖️ استبعد» إذا لم تريدوها في الموقع. لا يُحذف شيء من حسابكم في إكس.\n"
  + "• «⏭ لاحقًا» يؤجّلها، و«↩️ تراجع» يعيد آخر اختيار.\n\n"
  + "توقفوا متى شئتم، وأبدأ معكم من حيث توقفتم. للعودة اكتبوا: التالي\n\n"
  + "لإخفاء تغريدة بعينها من الموقع: أرسلوا رابطها (من إكس أو من الموقع)، أو اكتبوا: ابحث ثم كلمات منها.";
const HELP = "• «✅ احتفظ»: تظهر في الموقع بعد النشر.\n• «✖️ استبعد»: لا تظهر في الموقع (ولا تُحذف من إكس).\n"
  + "• «⏭ لاحقًا»: تعود إليها في آخر المراجعة.\n• «↩️ تراجع»: يلغي آخر اختيار ويعرض التغريدة مرة أخرى.\n"
  + "• «📅 السنوات»: مراجعة سنة واحدة.\n• «📊 التقدم»: كم بقي.\n"
  + "• لإخفاء تغريدة من الموقع: أرسلوا رابطها، أو اكتبوا «ابحث» ثم كلمات منها، ثم اضغطوا «🚫 أخفِها من الموقع الآن».\n\nللمتابعة اكتبوا: التالي";

export function cardText(p, left, topicName = k => k) {
  const v = p.media.find(m => m.type === "video"), pics = p.media.filter(m => m.type === "photo").length;
  const extra = [p.feat ? "⭐ من المختارة" : "", p.replyTo ? `↩️ ردٌّ على @${p.replyTo}` : "", v ? `🎬 فيها مقطع مرئي${v.dur ? ` (${mmss(v.dur)})` : ""}` : "",
    pics > 1 ? `🖼 فيها ${ARY(pics)} صور` : "", p.quote ? "↪️ تقتبس تغريدة أخرى" : "", p.sug.length ? "الموضوع: " + p.sug.map(topicName).join("، ") : ""].filter(Boolean);
  return `${p.text || "(بدون نص)"}\n\n📅 ${hijriDay(p.date)}${extra.length ? "\n" + extra.join("\n") : ""}\n\nبقي في هذه السنة: ${AR(left)}`.slice(0, 1024);
}
const ref = p => `${p.year}:${p.id}`;
export function cardKeyboard(p) {
  const v = p.media.find(m => m.type === "video"), pics = p.media.filter(m => m.type === "photo").length;
  return kb([
    [{ text: "✅ احتفظ", callback_data: "k:" + ref(p) }, { text: "✖️ استبعد", callback_data: "h:" + ref(p) }],
    ...(v ? [[{ text: "▶️ شاهد المقطع", callback_data: "v:" + ref(p) }]] : []),
    ...(pics > 1 ? [[{ text: `🖼 كل الصور (${ARY(pics)})`, callback_data: "g:" + ref(p) }]] : []),
    [{ text: "⏭ لاحقًا", callback_data: "s:" + ref(p) }, { text: "↩️ تراجع", callback_data: "u" }],
    [{ text: "📅 السنوات", callback_data: "y" }, { text: "📊 التقدم", callback_data: "p" }],
  ]);
}
const STATUS = { approved: "✅ محفوظة", skipped: "✖️ مستبعدة", pending: "لم تُراجع بعد" };
const foundKeyboard = p => kb(p.status === "skipped" ? [[{ text: "✅ أعِدها إلى المحفوظة", callback_data: "k:" + ref(p) }]]
  : [[{ text: "🚫 أخفِها من الموقع الآن", callback_data: "x:" + ref(p) }], ...(p.status === "approved" ? [] : [[{ text: "✅ احتفظ", callback_data: "k:" + ref(p) }]])]);
const foundText = p => `${(p.text || "(بدون نص)").slice(0, 700)}\n\n📅 ${hijriDay(p.date)}\nالحالة: ${STATUS[p.status] || p.status}`;
const doneKeyboard = (p, status) => kb([[{ text: status === "approved" ? "✅ احتفظتم بها (اضغط للتراجع)" : status === "skipped" ? "✖️ استبعدتموها (اضغط للتراجع)" : "⏭ أُجّلت (اضغط لعرضها)", callback_data: (status === "pending" ? "o:" : "r:") + ref(p) }]]);

export async function handleUpdate(u, env, { fetcher = fetch } = {}) {
  const tg = telegram(env, fetcher), db = store(env.DB), data = repo(env, fetcher);
  const fixed = new Set(String(env.REVIEWERS || "").split(/[,\s]+/).filter(Boolean));   // the secret, plus those added on the owner's page
  const isReviewer = async id => fixed.has(String(id)) || db.isPerson(id);
  const say = (chat_id, text, extra = {}) => tg("sendMessage", { chat_id, text, link_preview_options: { is_disabled: true }, ...extra });
  const topicName = async () => { const t = await data.topics(); const m = Object.fromEntries(t.topics.map(x => [x.key, x.t])); return k => m[k] || k; };
  const find = async (y, id) => (await data.year(+y)).find(t => t.id === id) || null;
  const left = async y => (await nextPending(data, db, y, "", 1)).left;

  async function showPost(chat, who, p) {
    await db.setMe(who, { cursor: ref(p) });
    const text = cardText(p, await left(p.year), await topicName()), reply_markup = cardKeyboard(p);
    const pic = p.media[0] && smallPic(p.media[0].url);
    if (pic) try { return await tg("sendPhoto", { chat_id: chat, photo: pic, caption: text, reply_markup }); } catch { /* the picture is gone: text only */ }
    return say(chat, pic ? text.replace("\n\n📅", "\n\n(تعذّر عرض الصورة)\n📅") : text, { reply_markup });
  }
  async function showNext(chat, who) {
    const me = await db.me(who), [cy, cid] = String(me.cursor).split(":");
    const r = await nextPending(data, db, me.year, +cy === me.year || !me.year ? cid || "" : "", 1);
    if (r.list[0]) return showPost(chat, who, r.list[0]);
    const c = (await db.counts())[me.year] || { approved: 0, skipped: 0 };
    return say(chat, me.year ? `انتهت تغريدات سنة ${ARY(me.year)} (${hijriSpan(me.year)})، جزاكم الله خيرًا.\nاحتفظتم بـ ${AR(c.approved)} واستبعدتم ${AR(c.skipped)}.`
      : "انتهت المراجعة كلها، جزاكم الله خيرًا.", { reply_markup: kb([[{ text: "📅 السنوات", callback_data: "y" }]]) });
  }
  async function progress(chat) {
    const ys = await data.years(), c = await db.counts();
    let total = 0, ap = 0, sk = 0;
    for (const y of ys) { total += y.count; ap += (c[y.year] || {}).approved || 0; sk += (c[y.year] || {}).skipped || 0; }
    return say(chat, `📊 راجعتم ${AR(ap + sk)} من ${AR(total)}: احتفظتم بـ ${AR(ap)} واستبعدتم ${AR(sk)}، وبقي ${AR(Math.max(0, total - ap - sk))}.`, { reply_markup: kb([[{ text: "▶️ متابعة", callback_data: "n" }]]) });
  }
  async function years(chat) {
    const ys = await data.years(), c = await db.counts();
    const btn = y => { const d = c[y.year] || {}, l = y.count - (d.approved || 0) - (d.skipped || 0); return { text: `${ARY(y.year)} (${hijriSpan(y.year)})${l > 0 ? " · بقي " + AR(l) : " ✓"}`, callback_data: "Y:" + y.year }; };
    return say(chat, "اختاروا السنة التي تريدون مراجعتها:", { reply_markup: kb([[{ text: "الأحدث أولًا (كل السنوات)", callback_data: "Y:0" }], ...ys.map(y => [btn(y)])]) });
  }

  /* ---------- button presses ---------- */
  if (u.callback_query) {
    const q = u.callback_query, chat = q.message && q.message.chat.id, who = "tg:" + q.from.id;
    const answer = (text, alert) => tg("answerCallbackQuery", { callback_query_id: q.id, ...(text ? { text, show_alert: !!alert } : {}) }).catch(() => {});
    if (!chat || !(await isReviewer(q.from.id))) return answer("غير مصرّح لك.", true);
    const [op, y, id] = String(q.data || "").split(":");
    const mark = (p, status) => tg("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: doneKeyboard(p, status) }).catch(() => {});
    try {
      if (op === "n") { await answer(); return showNext(chat, who); }
      if (op === "p") { await answer(); return progress(chat); }
      if (op === "y") { await answer(); return years(chat); }
      if (op === "Y") { const yr = parseInt(y, 10) || 0; await db.setMe(who, { year: yr, cursor: "" }); await answer(yr ? `سنة ${ARY(yr)}` : "الأحدث أولًا"); return showNext(chat, who); }
      if (op === "u") {
        const d = await db.undo(who), p = d && await find(d.year, d.id);
        if (!p) return answer("لا يوجد اختيار سابق للتراجع عنه.", true);
        await answer("تم التراجع.");
        return showPost(chat, who, p);
      }
      const p = /^\d{5,25}$/.test(id || "") ? await find(y, id) : null;
      if (!p) return answer("لم أجد هذه التغريدة.", true);
      if (op === "x") {   // off the site at once (review/find.js): only this change is committed
        await answer("جارٍ الإخفاء…");
        const r = await hideNow(env, db, p, who, commitChoices, fetcher);
        await tg("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: kb([[{ text: "✖️ أُخفيت (اضغط لإعادتها)", callback_data: "k:" + ref(p) }]]) }).catch(() => {});
        return say(chat, r.committed ? "🚫 أُخفيت التغريدة، وتختفي من الموقع خلال دقائق. لم يُحذف شيء من إكس." : "✖️ استُبعدت، وتختفي من الموقع عند تحديثه القادم.");
      }
      if (op === "k" || op === "h") {
        const me = await db.me(who), status = op === "k" ? "approved" : "skipped", r = await db.decide(p.id, p.year, status, who);
        await answer(op === "k" ? "✅ احتفظتم بها" : "✖️ استبعدتموها");
        await mark(p, status);
        if (r.changed && me.cursor === ref(p)) return showNext(chat, who);   // a second tap on the same card does not skip one
        return;
      }
      if (op === "s") { const me = await db.me(who); await answer("أُجّلت"); await mark(p, "pending"); if (me.cursor === ref(p)) return showNext(chat, who); return; }
      if (op === "r") { await db.decide(p.id, p.year, "pending", who); await answer("تم التراجع."); await tg("editMessageReplyMarkup", { chat_id: chat, message_id: q.message.message_id, reply_markup: kb([]) }).catch(() => {}); return showPost(chat, who, p); }
      if (op === "o") {
        await answer();
        const r = (await db.reviews(p.year))[p.id];
        if (r && r.status !== "pending") return say(chat, "اخترتم في هذه التغريدة من قبل.");
        return showPost(chat, who, p);
      }
      if (op === "v") {
        const v = p.media.find(m => m.type === "video");
        if (!v) return answer();
        await answer("جارٍ إرسال المقطع…");
        try { return await tg("sendVideo", { chat_id: chat, video: v.low || v.video, supports_streaming: true, reply_markup: kb([[{ text: "✅ احتفظ", callback_data: "k:" + ref(p) }, { text: "✖️ استبعد", callback_data: "h:" + ref(p) }]]) }); }
        catch { return say(chat, "تعذّر إرسال المقطع. يمكن مشاهدته في التغريدة نفسها:\nhttps://x.com/i/status/" + p.id); }
      }
      if (op === "g") {
        await answer();
        const pics = p.media.filter(m => m.type === "photo").map(m => ({ type: "photo", media: smallPic(m.url) }));
        try { return await tg("sendMediaGroup", { chat_id: chat, media: pics }); } catch { return say(chat, "تعذّر عرض الصور."); }
      }
      return answer();
    } catch (e) { console.log("review bot: " + e.message); await answer(); return say(chat, "تعذّر ذلك الآن، حاولوا مرة أخرى بعد قليل."); }
  }

  /* ---------- messages ---------- */
  const m = u.message;
  if (!m || !m.from || !m.chat || m.chat.type !== "private") return;
  const chat = m.chat.id, who = "tg:" + m.from.id;
  if (!(await isReviewer(m.from.id))) {   // listed on the owner's page «المراجعون» so they can be added with one press
    await db.knock(m.from.id, [m.from.first_name, m.from.last_name].filter(Boolean).join(" ").trim().slice(0, 60) || (m.from.username ? "@" + m.from.username : "؟")).catch(() => {});
    return say(chat, `هذا البوت خاص بمراجعة تغريدات الشيخ. رقمك في تيليجرام: ${m.from.id}. وصل طلبك إلى مسؤول الموقع، وإن أضافك فاضغط /start.`);
  }
  const text = (m.text || "").trim();
  try {
    if (/^\/start/.test(text)) { await say(chat, WELCOME); return showNext(chat, who); }
    if (/^\/help/.test(text) || /^(مساعدة|طريقة)/.test(text)) return say(chat, HELP);
    if (/^\/years/.test(text) || /^السنوات/.test(text)) return years(chat);
    if (/^\/progress/.test(text) || /^التقدم/.test(text)) return progress(chat);
    const words = text.match(/^(?:ابحث|بحث|\/find)\s+(.+)/s);
    if (parseRef(text) || words) {   // a link or id, or «ابحث …»: the tweet(s) with «🚫 أخفِها من الموقع الآن»
      const r = await findTweets(data, db, words ? words[1] : text, 5);
      if (!r.list.length) return say(chat, r.byLink ? "لم أجد هذه التغريدة بين التغريدات المعروضة للمراجعة (الردود القصيرة والإعلانات لا تُنشر في الموقع أصلًا)." : "لم أجد تغريدة فيها هذه الكلمات. جرّبوا كلمة أقصر.");
      if (!r.byLink) await say(chat, r.total > r.list.length ? `وجدت ${AR(r.total)}، وهذه أحدث ${AR(r.list.length)}:` : `وجدت ${AR(r.list.length)}:`);
      for (const p of r.list) await say(chat, foundText(p), { reply_markup: foundKeyboard(p) });
      return;
    }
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
  await tg("setMyCommands", { commands: [{ command: "start", description: "البدء" }, { command: "years", description: "اختيار السنة" }, { command: "progress", description: "كم بقي" }, { command: "find", description: "البحث عن تغريدة لإخفائها" }, { command: "help", description: "طريقة الاستخدام" }] });
  return true;
}
