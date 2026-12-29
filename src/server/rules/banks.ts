/* A copy of the back office's bank list (../genz-console/src/domain/banks.ts): change both together. */
/** Bank codes as the back office stores them; names below. */
export interface Bank {
  code: string;
  /** OKLCH hue for the small bank badge. */
  hue: number;
}

export const BANKS: Bank[] = [
  { code: "kbank", hue: 150 },
  { code: "scb", hue: 300 },
  { code: "bbl", hue: 255 },
  { code: "ktb", hue: 230 },
  { code: "bay", hue: 85 },
  { code: "ttb", hue: 245 },
  { code: "gsb", hue: 340 },
  { code: "baac", hue: 135 },
  { code: "kkp", hue: 270 },
  { code: "cimb", hue: 20 },
  { code: "uob", hue: 260 },
  { code: "lhb", hue: 200 },
  { code: "ghb", hue: 40 },
  { code: "icbc", hue: 25 },
  { code: "tisco", hue: 250 },
  { code: "ibank", hue: 150 },
  { code: "tcrb", hue: 30 },
  { code: "citi", hue: 245 },
  { code: "hsbc", hue: 25 },
  // A wallet, not a bank: its account number is the wallet's phone number (isWalletBank).
  { code: "truemoney", hue: 50 },
];

export const bankByCode = (code: string | null | undefined) => BANKS.find((b) => b.code === code);

/**
 * TrueMoney Wallet: its "account number" is the wallet's mobile number (0XXXXXXXXX), and money comes into it wallet to
 * wallet, told by TrueMoney's webhook and matched to the member by the phone it came from (services/wallet-notices.ts),
 * never by a bank transfer's exact amount.
 */
export const isWalletBank = (code: string | null | undefined) => code === "truemoney";

/** A wallet's number as TrueMoney shows it: ten digits, 0 first. */
export const isWalletNumber = (v: string) => /^0\d{9}$/.test(v);

/**
 * Which banks members may pick when they link their account, and in what order (the back office's
 * bank list page; stored in settings as "banks"). Members already linked keep their bank either way.
 */
export type BankListSetting = { on: string[]; order: string[] };

/** The banks members could pick before the list could be changed; banks added since start switched off. */
export const DEFAULT_BANK_LIST: BankListSetting = {
  on: ["kbank", "scb", "bbl", "ktb", "bay", "ttb", "gsb", "baac", "kkp", "cimb", "uob", "lhb", "ghb"],
  order: [],
};

/** Every bank in the chosen order (banks the order does not mention follow in list order), each with whether members may pick it. */
export function bankList(setting: BankListSetting): (Bank & { on: boolean })[] {
  const rank = new Map<string, number>();
  for (const code of setting.order) if (!rank.has(code)) rank.set(code, rank.size);
  const on = new Set(setting.on);
  return BANKS.map((b, i) => ({ bank: { ...b, on: on.has(b.code) }, key: rank.get(b.code) ?? BANKS.length + i }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.bank);
}

/** The codes members may pick, in order. */
export const memberBanks = (setting: BankListSetting) => bankList(setting).flatMap((b) => (b.on ? [b.code] : []));

/** "xxx-x-x4567-x" style masking: keep the last 4 digits. */
export function maskAccount(account: string | null | undefined): string {
  if (!account) return "-";
  const digits = account.replace(/\D/g, "");
  return digits.length <= 4 ? digits : `${"•".repeat(Math.min(6, digits.length - 4))}${digits.slice(-4)}`;
}

export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "-";
  return phone.length >= 10 ? `${phone.slice(0, 3)}-xxx-${phone.slice(-4)}` : phone;
}

/** Thai bank names, the member site's source language (other languages translate them in messages). */
export const BANK_NAMES: Record<string, string> = {
  kbank: "ธนาคารกสิกรไทย",
  scb: "ธนาคารไทยพาณิชย์",
  bbl: "ธนาคารกรุงเทพ",
  ktb: "ธนาคารกรุงไทย",
  bay: "ธนาคารกรุงศรีอยุธยา",
  ttb: "ธนาคารทหารไทยธนชาต",
  gsb: "ธนาคารออมสิน",
  baac: "ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร",
  kkp: "ธนาคารเกียรตินาคินภัทร",
  cimb: "ธนาคารซีไอเอ็มบี ไทย",
  uob: "ธนาคารยูโอบี",
  lhb: "ธนาคารแลนด์ แอนด์ เฮ้าส์",
  ghb: "ธนาคารอาคารสงเคราะห์",
  icbc: "ธนาคารไอซีบีซี (ไทย)",
  tisco: "ธนาคารทิสโก้",
  ibank: "ธนาคารอิสลามแห่งประเทศไทย",
  tcrb: "ธนาคารไทยเครดิต",
  citi: "ธนาคารซิตี้แบงก์",
  hsbc: "ธนาคารเอชเอสบีซี",
  truemoney: "ทรูมันนี่ วอลเล็ท",
};

/** Short Thai names for the bank picker's tiles (translated in messages like the full names). */
export const BANK_SHORT: Record<string, string> = {
  kbank: "กสิกรไทย",
  scb: "ไทยพาณิชย์",
  bbl: "กรุงเทพ",
  ktb: "กรุงไทย",
  bay: "กรุงศรี",
  ttb: "ทีทีบี",
  gsb: "ออมสิน",
  baac: "ธ.ก.ส.",
  kkp: "เกียรตินาคินภัทร",
  cimb: "ซีไอเอ็มบี",
  uob: "ยูโอบี",
  lhb: "แลนด์ แอนด์ เฮ้าส์",
  ghb: "ธอส.",
  icbc: "ไอซีบีซี",
  tisco: "ทิสโก้",
  ibank: "ไอแบงก์",
  tcrb: "ไทยเครดิต",
  citi: "ซิตี้แบงก์",
  hsbc: "เอชเอสบีซี",
  truemoney: "ทรูมันนี่",
};
