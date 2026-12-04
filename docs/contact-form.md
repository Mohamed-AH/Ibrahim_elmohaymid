# Contact form («تواصل معنا»)

The page `/contact/` has a form (name, email, optional subject, message). It posts to the Worker (`POST /contact`,
`worker/contact.js`), which emails it to the team through **Cloudflare Email Routing**. The email's Reply-To is the visitor,
so you answer with a normal reply from your inbox. Visitors never see your address.

## One-time setup (Cloudflare dashboard)

1. **Email Routing on the domain:** yaljabri.com → Email → Email Routing → enable it (Cloudflare adds the MX/TXT records).
   Under *Destination addresses*, the inbox that should receive messages must show **Verified**.
2. *(optional)* Routing rules → add the custom address `contact@yaljabri.com` → send to that inbox, so people can also write by email.
3. **Secret CONTACT_TO:** Workers & Pages → yahyaaljabri → Settings → Variables and Secrets → Add → type *Secret*,
   name `CONTACT_TO`, value = the verified inbox address. (A secret, so the address is not in the repository.)
4. Deploy (merge to `main`). `wrangler.jsonc` already declares the `send_email` binding `CONTACT` and the rate limit `CONTACT_RL`.

Messages are sent **from** `form@yaljabri.com` (an address on the domain; it needs no mailbox). Until step 3 is done the form
answers «تعذّر إرسال الرسالة الآن» and the Worker logs `CONTACT binding or CONTACT_TO secret missing`.

## Spam and limits
- A hidden field and a minimum fill time (3 s) drop most bots silently; at most 3 messages a minute per visitor (`CONTACT_RL`).
- Name ≤ 80, email ≤ 200, subject ≤ 150, message 10–5000 characters; control and text-direction characters are removed.
- No third-party scripts (no captcha). If spam ever gets through, Cloudflare Turnstile can be added later.

Test (no network): `node tests/contact_check.mjs`.
