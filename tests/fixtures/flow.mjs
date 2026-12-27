export function* generatedFlowCases() {
  let seed = 2781;
  const pick = (values) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return values[Math.floor((seed / 4294967296) * values.length)];
  };
  const alphabet = Array.from("가나다abCD01한, .! -℃漢。() \n\t");

  for (let i = 0; i < 1000; i++) {
    const chars = Array.from({ length: 16 }, () => pick(alphabet));
    const text = chars.join("");
    const englishBreakUnit = pick([0, 1, 2]),
      koreanBreakUnit = pick([0, 1]),
      width = pick([12, 25, 40, 65, 95]),
      condensePercent = pick([0, 30]);
    yield [text, englishBreakUnit, koreanBreakUnit, width, condensePercent];
  }
}
