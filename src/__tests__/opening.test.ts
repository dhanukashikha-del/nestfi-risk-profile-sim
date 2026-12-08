import { checkOpening, tradingDaysBetween } from '../riskProfile/opening';

const base = { riskProfileLevel: 8, learnLevel: 6, highestOpenLevel: 0, monthsSinceConfirmed: 0 };

describe('checkOpening, not invested at the highest open level', () => {
  test('first level opens at the lower of risk profile level and Learn, no wait', () => {
    expect(checkOpening(base).highestOpenLevel).toBe(6);
    expect(checkOpening({ ...base, riskProfileLevel: 5, learnLevel: 9 }).highestOpenLevel).toBe(5);
  });
  test('nothing opens when either number is below a configured start level', () => {
    expect(checkOpening({ ...base, learnLevel: 3, startLevel: 5 }).highestOpenLevel).toBe(0);
    expect(checkOpening({ ...base, riskProfileLevel: 3, startLevel: 5 }).waitsFor).toContain('risk profile level');
    expect(checkOpening({ ...base, learnLevel: 0 }).highestOpenLevel).toBe(0);
  });
  test('worked example: risk profile 5, Level 3 on 20 Oct, Level 4 on 25 Oct opens that day', () => {
    expect(checkOpening({ ...base, riskProfileLevel: 5, learnLevel: 3 }).highestOpenLevel).toBe(3);
    expect(checkOpening({ ...base, riskProfileLevel: 5, learnLevel: 4, highestOpenLevel: 3 }).highestOpenLevel).toBe(4);
  });
  test('answers confirmed two months ago hold nothing back', () => {
    expect(checkOpening({ ...base, highestOpenLevel: 6, learnLevel: 7, monthsSinceConfirmed: 2 }).highestOpenLevel).toBe(7);
  });
});

describe('checkOpening, Levels 1 to 10 have no waiting time', () => {
  test('invested at Level 3, Level 4 finished the same day: opens that day', () => {
    const r = checkOpening({ ...base, riskProfileLevel: 5, learnLevel: 4, highestOpenLevel: 3 });
    expect(r.highestOpenLevel).toBe(4);
    expect(r.waitsFor).toEqual([]);
  });
  test('an adult goes straight to the qualified level, up to Level 10', () => {
    const r = checkOpening({ ...base, riskProfileLevel: 10, learnLevel: 10 });
    expect(r.highestOpenLevel).toBe(10);
    expect(r.waitsFor).toEqual([]);
  });
});

describe('checkOpening, the wait before Level 11', () => {
  const eleven = { ...base, riskProfileLevel: 12, learnLevel: 12 };
  test('qualified for Level 12, not invested at Level 10: Level 10 opens, Level 11 waits', () => {
    const r = checkOpening(eleven);
    expect(r.highestOpenLevel).toBe(10);
    expect(r.waitsFor).toEqual(['level 11 wait']);
    expect(r.daysUntilOpens).toBeNull();
  });
  test('4 trading days after the first investment at Level 10: 6 left', () => {
    const r = checkOpening({ ...eleven, highestOpenLevel: 10, tradingDaysSinceFirstInvestAtLevel10: 4 });
    expect(r.highestOpenLevel).toBe(10);
    expect(r.opened).toBe(false);
    expect(r.waitsFor).toEqual(['level 11 wait']);
    expect(r.daysUntilOpens).toBe(6);
  });
  test('10 trading days after the first investment at Level 10: opens up to the qualified level', () => {
    const r = checkOpening({ ...eleven, highestOpenLevel: 10, tradingDaysSinceFirstInvestAtLevel10: 10 });
    expect(r.highestOpenLevel).toBe(12);
    expect(r.opened).toBe(true);
  });
  test('Level 11 not finished in Learn: the wait is not shown', () => {
    const r = checkOpening({ ...base, riskProfileLevel: 12, learnLevel: 10, highestOpenLevel: 10, tradingDaysSinceFirstInvestAtLevel10: 2 });
    expect(r.waitsFor).toEqual([]);
  });
  test('once Level 11 is open, Levels 12 to 15 have no wait', () => {
    const r = checkOpening({ ...base, riskProfileLevel: 15, learnLevel: 13, highestOpenLevel: 11, tradingDaysSinceFirstInvestAtLevel10: 10 });
    expect(r.highestOpenLevel).toBe(13);
  });
  test('trading days skip Saturday and Sunday', () => {
    // Mon 7 Dec 2026 to Mon 21 Dec 2026 is 10 trading days
    expect(tradingDaysBetween(new Date('2026-12-07T10:00:00Z'), new Date('2026-12-21T09:00:00Z'))).toBe(10);
    expect(tradingDaysBetween(new Date('2026-12-11T10:00:00Z'), new Date('2026-12-14T09:00:00Z'))).toBe(1);
  });
});

describe('checkOpening, other holds', () => {
  test('never opens above the risk profile level', () => {
    const r = checkOpening({ ...base, highestOpenLevel: 8, learnLevel: 9 });
    expect(r.opened).toBe(false);
    expect(r.waitsFor).toContain('risk profile level');
  });
  test('answers unconfirmed for 13 months hold back new levels; orders continue', () => {
    const r = checkOpening({ ...base, highestOpenLevel: 6, learnLevel: 7, monthsSinceConfirmed: 13 });
    expect(r.waitsFor).toContain('confirm answers');
    expect(r.ordersAllowed).toBe(true);
    const asked = checkOpening({ ...base, highestOpenLevel: 6, learnLevel: 7, monthsSinceConfirmed: 1, monthsSinceProfile: 12 });
    expect(asked.reviewAsked).toBe(true);
    expect(asked.highestOpenLevel).toBe(7);
  });
  test('market fall hold and the 90 day wait hold new levels', () => {
    const r = checkOpening({ ...base, highestOpenLevel: 6, learnLevel: 7, marketFallHold: true, coolingOffDaysLeft: 10 });
    expect(r.waitsFor).toEqual(['market fall hold', '90 day wait']);
    expect(r.daysUntilOpens).toBe(10);
  });
});

describe('checkOpening, risk profile level falls', () => {
  test('open levels stay open; levels above need the warning and consent; nothing new opens', () => {
    const r = checkOpening({ ...base, riskProfileLevel: 6, highestOpenLevel: 8, learnLevel: 9 });
    expect(r.highestOpenLevel).toBe(8);
    expect(r.consentAbove).toBe(6);
    expect(r.opened).toBe(false);
  });
});
