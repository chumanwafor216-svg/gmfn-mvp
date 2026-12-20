export const DIGITAL_APPRECIATION_SYMBOLS: Record<string, string> = {
  rose: "\u{1F339}",
  yam: "\u{1F360}",
  calabash: "\u{1FAD6}",
  heart: "\u{2764}\u{FE0F}",
  palm_wine: "\u{1F37E}",
  celebration_cake: "\u{1F382}",
  african_wrapper: "\u{1F451}",
  wine_bottle: "\u{1F377}",
  goat: "\u{1F410}",
  fruit_basket: "\u{1F9FA}",
  drinks_crate: "\u{1F9C3}",
  rose_gold: "\u{1F496}",
  cattle: "\u{1F404}",
  horse: "\u{1F40E}",
  crown: "\u{1F451}",
  golden_trophy: "\u{1F3C6}",
  house: "\u{1F3E1}",
  diamond: "\u{1F48E}",
  lion: "\u{1F981}",
  elephant: "\u{1F418}",
};

export function digitalAppreciationSymbol(code: string): string {
  return DIGITAL_APPRECIATION_SYMBOLS[code] || "\u{2728}";
}
