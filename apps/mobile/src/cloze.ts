export type ParsedCloze = {
  clozeText: string;
  answer: string;
};

export function parseClozeInput(input: string): ParsedCloze | string {
  const matches = [...input.matchAll(/\[([^\[\]]+)\]/g)];
  if (input.includes("{{blank}}") || matches.length !== 1 ||
      (input.match(/\[/g) ?? []).length !== 1 || (input.match(/\]/g) ?? []).length !== 1) {
    return "Wrap exactly one answer in square brackets, for example: Red blood cells carry [oxygen].";
  }

  const answer = matches[0][1].trim();
  if (!answer) return "The answer inside square brackets cannot be empty.";

  return {
    clozeText: input.replace(matches[0][0], "{{blank}}"),
    answer,
  };
}

export function previewCloze(input: string): string {
  return input.replace(/\[([^\[\]]+)\]/g, "[...]").replace(/\{\{blank\}\}/g, "[...]");
}
