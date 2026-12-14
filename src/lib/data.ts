/*
 * The lobby's showcase of pussy888 titles (covers in /public/games). Members play them in the
 * pussy888 app with the game account the wallet page shows; this list only helps them choose.
 */

export type GameTag = "hot" | "new" | "jackpot";

export type Game = {
  id: string;
  name: string;
  /**
   * Cover art in /public/games, e.g. "/games/buffalo-blitz.webp". Portrait 3:4 (600x800):
   * the tile matches that shape so titles at the top or bottom of the art are never cropped.
   */
  image: string;
  /** OKLCH hue for the tile and game sheet background */
  hue: number;
  tags: GameTag[];
  blurb: string;
};

export const GAMES: Game[] = [
  /*
   * Popular games with cover art (the ยอดนิยม tab shows them in a fresh random order every visit).
   */
  { id: "buffalo-blitz", name: "Buffalo Blitz", image: "/games/buffalo-blitz.webp", hue: 45, tags: ["hot"], blurb: "ฝูงควายป่าวิ่งทะลุทุ่งหญ้ากลางพายุสายฟ้า" },
  { id: "jin-qian-wa", name: "Jin Qian Wa", image: "/games/jin-qian-wa.webp", hue: 145, tags: ["hot"], blurb: "คางคกทองคาบเหรียญเรียกทรัพย์ ท่ามกลางกองทองและน้ำตก" },
  { id: "archer", name: "Archer", image: "/games/archer.webp", hue: 60, tags: ["hot"], blurb: "นักธนูแห่งป่าใหญ่ เล็งเป้ายามตะวันลับฟ้า" },
  { id: "white-king", name: "White King", image: "/games/white-king.webp", hue: 25, tags: ["hot"], blurb: "ราชสีห์ขาวสวมมงกุฎ ผู้ครองอาณาจักรทองคำ" },
  { id: "roaring-wilds", name: "Roaring Wilds", image: "/games/roaring-wilds.webp", hue: 270, tags: ["hot"], blurb: "หมีกริซลี่คำรามใต้แสงจันทร์ กลางป่าสนบนภูเขา" },
  { id: "fortune-lions", name: "Fortune Lions", image: "/games/fortune-lions.webp", hue: 30, tags: ["hot"], blurb: "สิงโตหินเฝ้าวังทอง กับหีบสมบัติล้นเหรียญ" },
  { id: "gaelic-luck", name: "Gaelic Luck", image: "/games/gaelic-luck.webp", hue: 300, tags: ["hot"], blurb: "หม้อทองปลายสายรุ้ง กับใบโคลเวอร์นำโชค" },
  { id: "halloween-party", name: "Halloween Party", image: "/games/halloween-party.webp", hue: 295, tags: ["hot"], blurb: "ปาร์ตี้ฟักทองยักษ์ ผีน้อย และปราสาทใต้จันทร์เต็มดวง" },
  { id: "neptune-treasure", name: "Neptune Treasure", image: "/games/neptune-treasure.webp", hue: 235, tags: ["hot"], blurb: "เทพแห่งท้องทะเลกับหีบสมบัติใต้มหาสมุทร" },

  /*
   * New games with cover art (the มาใหม่ tab keeps this order: put the newest first).
   */
  { id: "seaworld", name: "Seaworld", image: "/games/seaworld.webp", hue: 230, tags: ["new"], blurb: "หีบสมบัติในหอยยักษ์ใต้ท้องทะเล ท่ามกลางปะการังและเต่าทะเล" },
  { id: "desert-treasure", name: "Desert Treasure", image: "/games/desert-treasure.webp", hue: 70, tags: ["new"], blurb: "สมบัติกลางทะเลทราย กับอูฐ ตะเกียงวิเศษ และโอเอซิส" },
  { id: "green-light", name: "Green Light", image: "/games/green-light.webp", hue: 145, tags: ["new"], blurb: "ไฟเขียวเมื่อไหร่ ซิ่งเต็มสปีดกลางเมืองยามค่ำคืน" },
  { id: "yun-cong-long", name: "Yun Cong Long", image: "/games/yun-cong-long.webp", hue: 25, tags: ["new"], blurb: "มังกรทองทะยานเหนือเมฆ ท่ามกลางโคมแดงและวังจีน" },
  { id: "phoenix-rebirth", name: "Phoenix Rebirth", image: "/games/phoenix-rebirth.webp", hue: 255, tags: ["new"], blurb: "หงส์ฟ้าคืนชีพใต้แสงจันทร์ ริมสระบัวและซากุระ" },
  { id: "cat-queen", name: "Cat Queen", image: "/games/cat-queen.webp", hue: 75, tags: ["new"], blurb: "ราชินีอียิปต์กับแมวศักดิ์สิทธิ์ เฝ้ากองทองหน้าพีระมิด" },

  /*
   * Jackpot games with cover art (the แจ็คพอต tab keeps this order).
   */
  { id: "dragon-gold", name: "Dragon Gold", image: "/games/dragon-gold.webp", hue: 30, tags: ["jackpot"], blurb: "มังกรทอง ไวลด์ขยายเต็มรีล" },
  { id: "arctic-treasure", name: "Arctic Treasure", image: "/games/arctic-treasure.webp", hue: 240, tags: ["jackpot"], blurb: "ราชินีน้ำแข็งแห่งวังคริสตัล ใต้แสงเหนือขั้วโลก" },
  { id: "cherry-love", name: "Cherry Love", image: "/games/cherry-love.webp", hue: 355, tags: ["jackpot"], blurb: "เชอร์รี่หวานกับหัวใจนีออน ในคืนสีชมพู" },
  { id: "golden-lotus", name: "Golden Lotus", image: "/games/golden-lotus.webp", hue: 340, tags: ["jackpot"], blurb: "สาวงามถือพัดใต้จันทร์เต็มดวง ริมสระบัวทอง" },
  { id: "cookie-pop", name: "Cookie Pop", image: "/games/cookie-pop.webp", hue: 300, tags: ["jackpot"], blurb: "ขนม ลูกอม และน้ำอัดลม ป๊อปออกมาเป็นเหรียญทอง" },
  { id: "god-of-wealth", name: "God of Wealth", image: "/games/god-of-wealth.webp", hue: 35, tags: ["jackpot"], blurb: "เทพเจ้าแห่งโชคลาภ ลุ้นแจ็คพอตสะสม" },
  { id: "fortune", name: "Fortune", image: "/games/fortune.webp", hue: 30, tags: ["jackpot"], blurb: "ประตูห้าพรเปิดรับทรัพย์ อ่างทองล้นเหรียญ" },
];
