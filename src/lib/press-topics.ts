/**
 * Which headlines belong to which topic. English words must start where the match does, or
 * "trainer" is rain. Thai has no spaces, so the longer words that hide a short one are ruled out:
 * ทะเลาะ (quarrel), เรือนจำ (prison), บ้านเรือน (houses), โจมตี (attack), จมูก (nose), ฝึกฝน (practise).
 * No lookbehind here: iPhones before iOS 16.4 cannot load a page that has one.
 */
export const PRESS_TOPICS = {
  marine: /\b(marine|ferry|ferries|(speed|long|sail|house)?boat|drown|wave|jellyfish|sea\b)|ทะเล(?!าะ)|(^|[^น]|[^า]น|[^้]าน)เรือ(?!นจำ|นหอ|นไทย|นแพ|นพัก|นกระจก|ง|อง)|(^|[^โ])จม(?!ูก)/i,
  weather: /\b(storm|rain|flood|thunder|monsoon)|พายุ|(^|[^ก]|[^ึ]ก)ฝน|น้ำท่วม/i,
  tourism: /\b(tourist|hotel|overstay|scam|visitor|airport)|นักท่องเที่ยว|โรงแรม|หลอก/i,
};
