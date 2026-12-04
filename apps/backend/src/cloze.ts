export type ParsedCloze = {
  clozeText: string;
  answer: string;
};

export function parseClozeInput(
  input: string,
  legacyAnswer = "",
): ParsedCloze | string {
  if (input.includes("{{blank}}")) {
    if (/\[|\]/.test(input)) {
      return "Use one square-bracketed answer, not both cloze formats.";
    }
    if (!legacyAnswer.trim()) return "Cloze answer is required.";
    return { clozeText: input, answer: legacyAnswer.trim() };
  }

  const matches = [...input.matchAll(/\[([^\[\]]+)\]/g)];
  if (matches.length !== 1 || (input.match(/\[/g) ?? []).length !== 1 || (input.match(/\]/g) ?? []).length !== 1) {
    return "Wrap exactly one answer in square brackets, for example: Red blood cells carry [oxygen].";
  }

  const answer = matches[0][1].trim();
  if (!answer) return "The answer inside square brackets cannot be empty.";

  return {
    clozeText: input.replace(matches[0][0], "{{blank}}"),
    answer,
  };
}

export function clozeFront(clozeText: string): string {
  return clozeText.replace(/\{\{blank\}\}/g, "[...]");
}
