const COMMON_TYPOS: Record<string, string> = {
  teh: "the", recieve: "receive", recieved: "received", seperate: "separate",
  occured: "occurred", occurence: "occurrence", definately: "definitely",
  accomodate: "accommodate", adress: "address", grammer: "grammar",
  untill: "until", wich: "which", becuase: "because", begining: "beginning",
  commited: "committed", enviroment: "environment", goverment: "government",
  independant: "independent", neccessary: "necessary", possble: "possible",
  recomend: "recommend", succesful: "successful", transfered: "transferred",
  writting: "writing", alot: "a lot",
};

export function checkWritingQuality(text: string): string[] {
  const warnings: string[] = [];
  const clean = text.trim();
  if (!clean) return warnings;

  if (/\s{2,}/.test(clean)) warnings.push("Repeated spaces are not allowed.");
  if (/\s[,.!?;]/.test(clean)) warnings.push("Remove spaces before punctuation.");
  if (/^[a-z]/.test(clean)) warnings.push("Text must start with a capital letter.");

  if (/\b([a-z]+)\s+\1\b/i.test(clean)) {
    warnings.push("Repeated words may be present.");
  }

  for (const word of clean.toLowerCase().match(/[a-z]+/g) ?? []) {
    const replacement = COMMON_TYPOS[word];
    if (replacement) warnings.push(`Spelling mistake: ${word} should be ${replacement}.`);
  }

  return [...new Set(warnings)].slice(0, 8);
}
