import { q1, run, tolerateMissingColumn } from "@/server/db";
import { isWebhookToken, jwtPayload, messageOf, noticeKey, openWebhookSecret, readTransfer, verifiedPayload } from "@/server/payments/truemoney";

/**
 * TrueMoney Wallet's webhook: the address the back office's bank accounts page shows staff for each TrueMoney account,
 * pasted into the TrueMoney app (server/payments/truemoney.ts). Each transfer into the wallet is kept as a bank notice
 * (source "truemoney"); the back office's scheduler credits it to the member whose phone it came from. Nothing here
 * touches a member's money.
 *
 * A message must carry the signature of the secret key staff saved for the account: one that does not is refused (401)
 * and the time noted for staff. While no key is saved, a transfer is still kept, marked unsigned, for staff to check in
 * the TrueMoney app (never credited by itself). Anything that is not money (TrueMoney trying the address) is answered
 * 200, as is a transfer already kept, so TrueMoney stops sending it; 503 makes it try again later.
 */

const MAX_BODY = 16 * 1024;

const reply = (status: number) =>
  Response.json({ success: status < 300, code: status, message: status < 300 ? "Success." : "Refused." }, { status, headers: { "cache-control": "no-store" } });

type Account = { id: number; webhook_secret: string | null };

/** The TrueMoney deposit account this address belongs to (null before the back office's migration 43). */
const accountOf = (token: string) =>
  tolerateMissingColumn(
    () =>
      q1<Account>(
        "SELECT id, webhook_secret FROM bank_accounts WHERE webhook_token = ? AND bank_code = 'truemoney' AND kind = 'deposit' AND archived_at IS NULL",
        token,
      ),
    undefined,
  );

/** For a person or a check opening the address: it exists. */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isWebhookToken(token)) return reply(404);
  try {
    return reply((await accountOf(token)) ? 200 : 404);
  } catch {
    return reply(503);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isWebhookToken(token)) return reply(404);
  let account: Account | undefined;
  try {
    account = await accountOf(token);
  } catch (error) {
    console.error("[truemoney] webhook lookup failed", error instanceof Error ? error.message : error);
    return reply(503);
  }
  if (!account) return reply(404);

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return reply(413);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return reply(413);
  const now = Date.now();
  // Staff see TrueMoney has reached the address (the bank accounts page), whatever it sent.
  await run("UPDATE bank_accounts SET webhook_seen_at = ? WHERE id = ?", now, account.id).catch(() => {});

  const message = messageOf(raw, request.headers.get("content-type"));
  // Not a message at all: TrueMoney trying the address.
  if (message === null || jwtPayload(message) === null) return reply(200);

  // A key that cannot be opened (another GAME_SECRET_KEY): nothing can be checked until that is fixed.
  const secret = openWebhookSecret(account.id, account.webhook_secret);
  if (account.webhook_secret && !secret) return reply(503);
  const payload = secret ? verifiedPayload(message, secret) : jwtPayload(message);
  if (!payload) {
    await run("UPDATE bank_accounts SET webhook_bad_at = ? WHERE id = ?", now, account.id).catch(() => {});
    console.warn(`[truemoney] account ${account.id}: a message whose signature does not fit its secret key`);
    return reply(401);
  }
  const transfer = readTransfer(payload);
  if (!transfer) return reply(200);

  try {
    // One notice per transfer (its key holds TrueMoney's transaction id): a repeated delivery changes nothing.
    await run(
      `INSERT INTO bank_notices (line_message_id, sender_mid, source, kind, bank_account_id, amount, bank_at, received_at,
         from_name, from_account, from_bank, text, status, reason, created_at)
       VALUES (?, '', 'truemoney', 'incoming', ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?) ON DUPLICATE KEY UPDATE id = id`,
      noticeKey(account.id, transfer.txnId),
      account.id,
      transfer.amount,
      transfer.at,
      now,
      transfer.senderName,
      transfer.sender,
      transfer.type,
      JSON.stringify(payload).slice(0, 4000),
      // Believed only with the key's signature: the back office leaves an unsigned one for staff.
      secret ? null : "unsigned",
      now,
    );
  } catch (error) {
    console.error("[truemoney] could not keep a transfer", error instanceof Error ? error.message : error);
    return reply(503);
  }
  return reply(200);
}
