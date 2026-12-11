// Which levels are open to invest, as set out in the spec
// "NESTfi Risk Profile in Learn and Invest Specs" (27 Oct 2026, updated 8 Dec 2026): the Risk
// Profiler Manual, sections 8 to 11, with the rulings recorded in the spec's table of differences.
//
// Three numbers:
//   riskProfileLevel  what suits the person today (shown to the person)
//   learnLevel        highest level with that level and every level below it finished
//   highestOpenLevel  the highest level the person may invest in. It never goes down.
//
// Rules (8 Dec 2026):
//   Levels 1 to 10 have no waiting time. A finished level up to the risk profile level opens the
//   day it is finished, whether or not the person has invested.
//   Level 11 opens 10 trading days after the person's first investment at Level 10. Until then
//   Levels 11 to 15 stay closed, and Level 10 is the highest level that can open.
//   There is no monthly check. Answers unconfirmed for 13 months (no review and no risk profile
//   confirm) hold back new levels until confirmed. Orders on open levels always continue.
//   If the risk profile level falls below an open level, that level stays open; investing there
//   needs the warning and consent. No new level opens while that is so.

export const START_LEVEL_ADULT = 1;          // configuration, adults and children: Level 1 unless changed
export const LEVEL_11_WAIT_TRADING_DAYS = 10; // configuration: trading days after the first investment at Level 10
export const LEVEL_11_WAIT_FROM_LEVEL = 10;  // the wait is counted from the first investment at this level
export const REVIEW_ASKED_MONTHS = 12;       // configuration: yearly review is asked
export const STALE_ANSWERS_MONTHS = 13;      // configuration: unconfirmed answers hold back new levels

export type WaitsFor =
  | 'risk profile level'
  | 'learn'
  | 'level 11 wait'
  | 'confirm answers'
  | 'market fall hold'
  | '90 day wait';

export interface OpeningInput {
  riskProfileLevel: number;
  learnLevel: number;
  highestOpenLevel: number;            // 0 = nothing open yet
  tradingDaysSinceFirstInvestAtLevel10?: number | null; // null or missing = not invested at Level 10 yet
  monthsSinceConfirmed: number;        // since the last review or risk profile confirm
  monthsSinceProfile?: number;         // since the last full risk profile, for the review prompt
  marketFallHold?: boolean;            // only once daily recording exists
  coolingOffDaysLeft?: number;         // 90 day wait after a sale or pause in a shallow fall
  startLevel?: number;
}

export interface OpeningResult {
  highestOpenLevel: number;
  opened: boolean;                     // levels opened in this check
  nextLevel: number | null;            // the first level above the highest open level
  consentAbove: number | null;         // open levels above this need the warning and consent
  waitsFor: WaitsFor[];                // empty when nothing finished is waiting
  daysUntilOpens: number | null;       // trading days left before Level 11, or days left of a 90 day wait
  reviewAsked: boolean;
  ordersAllowed: boolean;              // orders on open levels always continue
}

export function checkOpening(i: OpeningInput): OpeningResult {
  const start = i.startLevel ?? START_LEVEL_ADULT;
  const current = i.highestOpenLevel;
  const reviewAsked = (i.monthsSinceProfile ?? 0) >= REVIEW_ASKED_MONTHS;
  const consentAbove = current > i.riskProfileLevel ? i.riskProfileLevel : null;
  const base = { consentAbove, reviewAsked, ordersAllowed: true };

  const qualified = Math.min(i.riskProfileLevel, i.learnLevel, 15);
  const finishedAbove = i.learnLevel > current;

  // Level 11 and above wait for 10 trading days after the first investment at Level 10.
  const tradingDays = i.tradingDaysSinceFirstInvestAtLevel10;
  const level11Served = tradingDays != null && tradingDays >= LEVEL_11_WAIT_TRADING_DAYS;
  const level11Waits = qualified > LEVEL_11_WAIT_FROM_LEVEL && current < 11 && !level11Served;
  const target = level11Waits ? LEVEL_11_WAIT_FROM_LEVEL : qualified;

  const waits: WaitsFor[] = [];
  if (i.riskProfileLevel < Math.max(start, current + 1)) waits.push('risk profile level');
  if (i.learnLevel < Math.max(start, current + 1)) waits.push('learn');
  if (i.monthsSinceConfirmed >= STALE_ANSWERS_MONTHS) waits.push('confirm answers');
  if (i.marketFallHold) waits.push('market fall hold');
  if ((i.coolingOffDaysLeft ?? 0) > 0) waits.push('90 day wait');

  // Trading days left before Level 11. Null until the person has invested at Level 10.
  const level11DaysLeft = level11Waits && tradingDays != null ? LEVEL_11_WAIT_TRADING_DAYS - tradingDays : null;

  const blockers = waits.filter(w => w !== 'risk profile level' && w !== 'learn');
  if (target >= start && target > current && blockers.length === 0) {
    const stillWaiting: WaitsFor[] = level11Waits ? ['level 11 wait']
      : i.learnLevel > target ? ['risk profile level'] : [];
    return { ...base, highestOpenLevel: target, opened: true, nextLevel: target < 15 ? target + 1 : null,
      waitsFor: stillWaiting, daysUntilOpens: level11DaysLeft };
  }

  if (level11Waits && current >= LEVEL_11_WAIT_FROM_LEVEL) waits.push('level 11 wait');
  let daysUntil: number | null = null;
  if (waits.includes('level 11 wait')) daysUntil = level11DaysLeft;
  else if ((i.coolingOffDaysLeft ?? 0) > 0) daysUntil = i.coolingOffDaysLeft!;
  return { ...base, highestOpenLevel: current, opened: false, nextLevel: current < 15 ? Math.max(current + 1, start) : null,
    waitsFor: current === 0 || finishedAbove ? waits : [], daysUntilOpens: daysUntil };
}

// Trading days between two dates: Monday to Friday, the first day not counted.
// Exchange holidays are not taken out here; the app's backend should use the exchange calendar.
export function tradingDaysBetween(from: Date, to: Date): number {
  let n = 0;
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  while (d.getTime() < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) n++;
  }
  return n;
}
