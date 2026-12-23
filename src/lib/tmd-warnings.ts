import type { ExecutiveStatus } from "../types/dashboard";
import { cached } from "./cache";

/** XML, because the JSON form leaves out the Thai text. Version 1 of this service still answers, with one storm notice from October 2022. Do not use it. */
export const TMD_WARNING_URL =
  "https://data.tmd.go.th/api/WeatherWarningNews/v2/?uid=api&ukey=api12345";

export interface TmdWarning {
  title: string;
  issuedAt: string;
  url?: string;
  /** What the notice says about the sea and the land on the Andaman side. */
  sea: ExecutiveStatus;
  land: ExecutiveStatus;
}

const OURS = /andaman|phuket|phang ?nga|krabi|อันดามัน|ภูเก็ต|พังงา|กระบี่|ระนอง|ตรัง|สตูล|ranong|\btrang\b|satun|ภาคใต้ฝั่งตะวันตก|west coast of the south/i;
const SOUTH = /ภาคใต้|\bsouth(ern)?\b/i;
const ELSEWHERE =
  /gulf|south china sea|vietnam|ทะเลจีน|เวียดนาม|upper|north|east|central|bangkok|อ่าวไทย|ฝั่งตะวันออก|ตอนบน|ภาคเหนือ|ภาคตะวันออก|ภาคกลาง|กรุงเทพ/i;
const SEA_DANGER =
  /ashore|\brough\b|(not|never|avoid|refrain from) leav\w* (the )?(port|shore|pier)|stay in port|strong (wind|wave)|คลื่นลม.{0,60}แรง|(งด|ห้าม|ไม่ควร)(นำเรือ)?(ออกจากฝั่ง|ออกเรือ|(การ)?เดินเรือ)|storm surge|คลื่นพายุซัดฝั่ง/i;
const STORM = /cyclone|typhoon|tropical (storm|depression)|tsunami|สึนามิ|พายุ(ไซโคลน|โซนร้อน|ดีเปรสชัน|ไต้ฝุ่น)|ไต้ฝุ่น/i;
const SEA_CARE = /with caution|ด้วยความระมัดระวัง|คลื่นสูง(?!\d|ประมาณ|มากกว่า|กว่า)|high waves?|strong monsoon/i;
const VERY_HEAVY = /flash flood|very heavy rain|landslide|หนักมาก|น้ำท่วมฉับพลัน|น้ำป่า|ดินถล่ม|ดินโคลนถล่ม/i;
const HEAVY = /heavy rain|flood|ฝนตกหนัก|น้ำท่วม|ฝนฟ้าคะนองรุนแรง/i;
const RANK: Record<ExecutiveStatus, number> = { stable: 0, watch: 1, intervene: 2 };
const worse = (a: ExecutiveStatus, b: ExecutiveStatus) => (RANK[b] > RANK[a] ? b : a);

const GULF_TH = "อ่าวไทย(?:ตอนบน|ตอนล่าง)?";
const GULF_EN = "(?:the )?(?:upper |lower )?gulf(?: of thailand)?";

/** One clause, one place: joins what belongs together, then cuts where the place can change. */
const clauses = (text: string) =>
  text
    // Wind names hold compass words that are not places, and "not strong" is not a danger.
    .replace(/(north|south)-?(east|west)(ern|erly)?(?= (monsoon|wind))/gi, "")
    .replace(/มรสุมตะวัน(ออกเฉียงเหนือ|ตกเฉียงใต้)/g, "มรสุม")
    // The upper Andaman is still the Andaman, and "no tsunami" is not a tsunami.
    .replace(/อันดามัน(ตอน(บน|ล่าง|กลาง))/g, "อันดามัน")
    .replace(/(upper|lower|northern|southern|eastern|central) (?=(part of the )?andaman)/gi, "")
    .replace(/ไม่(มี|ทำให้|เกิด)[^;.\n]{0,40}(สึนามิ|พายุ\S*)|\b(no|not|without)\b[^;,.\n]{0,40}(tsunami|cyclone|typhoon|storm)( (threat|warning|risk))?/gi, "")
    .replace(/ไม่(ค่อย)?แรง|not (be )?(very )?(rough|strong)/gi, "")
    // "The Gulf and the Andaman Sea" shares one sentence, so it counts as ours.
    .replace(new RegExp(`${GULF_TH}\\s*และ\\s*(ทะเล)?อันดามัน|(ทะเล)?อันดามัน\\s*และ\\s*${GULF_TH}`, "g"), "อันดามัน")
    .replace(new RegExp(`${GULF_EN},? and (the )?andaman( sea)?|andaman( sea)? and ${GULF_EN}`, "gi"), "Andaman")
    .replace(/(\d)\s*[-–]\s*(?=\d)/g, "$1-")
    .replace(/([\u0E00-\u0E7F])\s+(?=\d)/g, "$1")
    .replace(/(\d)\s*(เมตร|ม\.)\s*(?=บริเวณทะเล)?/g, "$1เมตร ")
    .replace(/\s+(?=บริเวณ)/g, "")
    .split(
      new RegExp(
        `[;,\\n]|\\.(?!\\d)|(?=ส่วน|สำหรับ|ขณะที่)|และ(?=ทะเล|อ่าว|ภาค)|(?<=[\\u0E00-\\u0E7F])\\s+(?=[\\u0E00-\\u0E7F])|\\bwhile\\b|\\bbut\\b|\\band (?=${GULF_EN}|(?:the )?andaman)`,
        "i",
      ),
    );

/**
 * Reads what a notice says about the Andaman side. A clause that names no place continues the one
 * before it, so "waves in the Gulf, small boats stay ashore" is never read as ours. When the place
 * is unclear the answer is "watch", not silence. Wave limits match the measured ones: 1.5 and 2.5 m.
 */
export function andamanSide(text: string): Pick<TmdWarning, "sea" | "land"> {
  const level: Pick<TmdWarning, "sea" | "land"> = { sea: "stable", land: "stable" };
  let place: "ours" | "both" | "elsewhere" | "unknown" = "unknown";
  let unplacedDanger = false;
  for (const clause of clauses(text)) {
    const elsewhere = ELSEWHERE.test(clause.replace(OURS, ""));
    if (OURS.test(clause)) place = elsewhere ? "both" : "ours";
    else if (elsewhere) place = "elsewhere";
    else if (SOUTH.test(clause)) place = "ours";

    const heights = /wave|คลื่น/i.test(clause)
      ? [...clause.matchAll(/(\d+(?:\.\d+)?)\s*(?:เมตร|m\b|met(?:er|re)s?\b)/gi)].map((hit) => Number(hit[1]))
      : [];
    const highest = Math.max(0, ...heights);
    const storm = STORM.test(clause);
    let sea: ExecutiveStatus =
      storm || SEA_DANGER.test(clause) || highest >= 2.5 ? "intervene"
      : highest >= 1.5 || SEA_CARE.test(clause) ? "watch"
      : "stable";
    let land: ExecutiveStatus = storm || VERY_HEAVY.test(clause) ? "intervene" : HEAVY.test(clause) ? "watch" : "stable";

    if (place === "elsewhere") continue;
    if (place === "unknown") {
      unplacedDanger ||= sea === "intervene";
      continue;
    }
    if (place === "both") {
      sea = sea === "intervene" ? "watch" : sea;
      land = land === "intervene" ? "watch" : land;
    }
    level.sea = worse(level.sea, sea);
    level.land = worse(level.land, land);
  }
  if (unplacedDanger && OURS.test(text)) level.sea = worse(level.sea, "watch");
  return level;
}

const bangkokTime = (value: unknown) =>
  Date.parse(`${String(value ?? "").trim().replace(" ", "T")}+07:00`);

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (value: string) =>
  value
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => NAMED[name]);

/** Notices in force now, or null when the weather office did not answer. */
export async function loadTmdWarnings(): Promise<TmdWarning[] | null> {
  try {
    const xml = await cached("tmd-warnings", 600, async () => {
      const response = await fetch(TMD_WARNING_URL, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
      const body = await response.text();
      if (!response.ok || !body.includes("200 OK")) throw new Error(`TMD ${response.status}`);
      return body;
    });
    const items = [...xml.matchAll(/<Warning>([\s\S]*?)<\/Warning>/g)].map(([, block]) => {
      const field = (name: string) =>
        decode(block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`))?.[1] ?? "").replace(/\s+/g, " ").trim();
      return { field, issued: bangkokTime(field("AnnounceDate")), ends: bangkokTime(field("EffectEndDate")) };
    });
    const newest = Math.max(0, ...items.map((item) => item.issued || 0));
    // Issue 15 replaces issue 14 of the same event, so only the latest of each title counts.
    const event = (item: (typeof items)[number]) => item.field("TitleThai").split(/\(|ฉบับที่/)[0].trim();
    const latest = items.filter((item) => !items.some((other) => event(other) === event(item) && other.issued > item.issued));
    return latest.flatMap(({ field, issued, ends }) => {
      // The next notice can be late, so the newest one holds six hours past its end.
      const until = (ends || issued + 86_400_000) + (issued === newest ? 6 * 3_600_000 : 0);
      if (!Number.isFinite(issued) || Date.now() > until) return [];
      const read = ["TitleThai", "HeadlineThai", "DescriptionThai", "TitleEnglish", "HeadlineEnglish", "DescriptionEnglish"]
        .map((name) => andamanSide(field(name)));
      return [{
        title: field("TitleThai") || field("TitleEnglish") || "Weather office notice",
        issuedAt: new Date(issued).toISOString(),
        url: field("WebUrlThai") || undefined,
        sea: read.reduce<ExecutiveStatus>((level, part) => worse(level, part.sea), "stable"),
        land: read.reduce<ExecutiveStatus>((level, part) => worse(level, part.land), "stable"),
      }];
    });
  } catch {
    return null;
  }
}
