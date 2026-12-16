import { connection } from "next/server";
import { SC } from "@/lib/seamless";
import { ambAllowUnsigned, ambCallbackIps, ambCurrency, ambSignatureKey } from "@/server/amb";
import { signatureOk } from "@/server/amb-signature";
import { handleCallback, isCallback } from "@/server/games";
import { clientInfo } from "@/server/request";

/**
 * Seamless-wallet callbacks from the game aggregator (AMB SuperAPI): register `<site>/api/amb` as the
 * callback URL of the agent in the AMB Back Office (the back office's games page shows it); AMB calls
 * /checkBalance, /placeBets, /settleBets, ... under it.
 *
 * Every request must carry a valid signature (sapi-signature over the raw body and sapi-timestamp, keyed
 * with AMB_SIGNATURE_KEY). Without that key nothing is accepted. AMB_CALLBACK_IPS limits the callers
 * further; AMB_ALLOW_UNSIGNED=1 accepts unsigned calls only from those addresses. Refusals are logged
 * (never the body's money, never a key) so a wrong callback URL or key shows in the server log.
 */
export async function POST(request: Request, { params }: RouteContext<"/api/amb/[action]">) {
  await connection();
  const { action } = await params;
  const raw = await request.text();
  let body: unknown = null;
  try {
    body = raw.length <= 1_000_000 ? JSON.parse(raw) : null;
  } catch {
    body = null;
  }
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const { ip } = await clientInfo();
  const refuse = (statusCode: number, why: string) => {
    console.warn(`[amb] refused ${String(action).slice(0, 30)} (${why}) from ${ip ?? "unknown address"}`);
    return Response.json(
      {
        id: crypto.randomUUID(),
        statusCode,
        timestampMillis: Date.now(),
        productId: typeof b.productId === "string" ? b.productId.slice(0, 40) : "",
        currency: ambCurrency(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  };

  if (!isCallback(action)) return refuse(SC.forbidden, "unknown callback");
  const key = ambSignatureKey();
  if (!key) return refuse(SC.forbidden, "AMB_SIGNATURE_KEY is not set");
  const allowed = ambCallbackIps();
  if (allowed.length > 0 && (!ip || !allowed.includes(ip))) return refuse(SC.forbidden, "address not in AMB_CALLBACK_IPS");
  const signed = signatureOk(raw, request.headers.get("sapi-timestamp"), request.headers.get("sapi-signature"), key);
  if (!signed && !ambAllowUnsigned()) return refuse(SC.invalidSignature, "bad or missing signature");
  if (body === null) return refuse(SC.forbidden, "body is not JSON");

  return Response.json(await handleCallback(action, body), { headers: { "Cache-Control": "no-store" } });
}
