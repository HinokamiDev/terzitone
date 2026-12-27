/** Why a color got its job, in one plain sentence. Ratios are rounded down, never up. */
export const ratio = (n, comma = false) => {
  const text = (Math.floor(n * 100 + 1e-6) / 100).toFixed(2);
  return comma ? text.replace('.', ',') : text;
};

const WORDS = {
  en: {
    themes: { light: 'light', dark: 'dark' },
    brandTone: (t) =>
      `${t.instead.hex.toUpperCase()} reaches only ${t.was} on the ${t.theme} page, text needs 4.5. This is the closest tone that does.`,
    neutral: (t) =>
      `The brand has no quieter text color for the ${t.theme} page. This is the quietest one that reads.`,
    text: (t) => `The brand has no color that reads as text on the ${t.theme} page.`,
    status: (t) =>
      `A message color for the ${t.theme} page, kept apart from the brand and from the other messages.`,
    fails: (j) =>
      `${j.hex} was chosen for ${j.job} on the ${j.theme} page and reaches ${j.was}. It needs ${j.least}.`,
    shape: (r) =>
      `The button is ${r} against the page. People recognize it by its label; ask for solidButtons if that is not enough.`,
  },
  tr: {
    themes: { light: 'açık', dark: 'koyu' },
    brandTone: (t) =>
      `${t.instead.hex.toUpperCase()} ${t.theme} zeminde ${t.was} veriyor, yazı için 4,5 gerek. Bu, ona en yakın geçen ton.`,
    neutral: (t) =>
      `Markada ${t.theme} zemin için daha sakin bir yazı rengi yok. Bu, okunanların en sakini.`,
    text: (t) => `Markada ${t.theme} zeminde yazı olarak okunan renk yok.`,
    status: (t) =>
      `${t.theme[0].toUpperCase() + t.theme.slice(1)} zemin için ileti rengi; markadan ve öbür iletilerden ayrı durur.`,
    fails: (j) =>
      `${j.theme} zeminde ${j.job} için ${j.hex} seçilmiş, ${j.was} veriyor. En az ${String(j.least).replace('.', ',')} gerek.`,
    shape: (r) =>
      `Düğme zeminden ${r} ayrılıyor. Onu yazısı belli eder; yetmiyorsa solidButtons iste.`,
  },
};

export function explain(answer, language = 'en') {
  const words = WORDS[language];
  const comma = language === 'tr';
  const tones = answer.added.map((tone) => {
    const facts = {
      ...tone,
      theme: words.themes[tone.theme] || tone.theme,
      was: tone.instead && ratio(tone.instead.contrast, comma),
    };
    const kind = tone.kind === 'brand' ? 'brandTone' : tone.job === 'text' ? 'text' : tone.kind;
    return { hex: tone.hex, theme: tone.theme, why: words[kind](facts) };
  });
  const notes = Object.entries(answer.themes)
    .filter(([, jobs]) => jobs.button.contrast < 3)
    .map(([theme, jobs]) => ({ theme, why: words.shape(ratio(jobs.button.contrast, comma)) }));
  // Only a color that the brand decided itself can miss its limit.
  const fails = Object.entries(answer.themes).flatMap(([theme, jobs]) =>
    Object.entries(jobs)
      .filter(([, { contrast, least }]) => contrast < least)
      .map(([job, { hex, contrast, least }]) => ({
        theme,
        job,
        why: words.fails({
          hex: hex.toUpperCase(),
          job,
          least,
          theme: words.themes[theme] || theme,
          was: ratio(contrast, comma),
        }),
      })),
  );
  return { tones, notes, fails };
}
