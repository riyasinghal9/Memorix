import type { TableCardData } from "@flashcards/shared";

type OcrWord = {
  text: string;
  bbox: { x0: number; y0: number; x1: number; y1: number };
};

function cleanOcrCell(text: string) {
  return text
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/([,;!?])(?=\S)/g, "$1 ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitLineIntoCells(words: OcrWord[]) {
  const sortedWords = words
    .filter((word) => word.text.trim())
    .sort((left, right) => left.bbox.x0 - right.bbox.x0);
  if (sortedWords.length === 0) return [];

  const heights = sortedWords.map((word) => word.bbox.y1 - word.bbox.y0).sort((a, b) => a - b);
  const gapThreshold = Math.max(16, heights[Math.floor(heights.length / 2)] * 1.8);
  const cells: string[] = [];
  let cell = sortedWords[0].text;
  let previousWord = sortedWords[0];

  for (const word of sortedWords.slice(1)) {
    if (word.bbox.x0 - previousWord.bbox.x1 > gapThreshold) {
      cells.push(cleanOcrCell(cell));
      cell = word.text;
    } else {
      cell += ` ${word.text}`;
    }
    previousWord = word;
  }
  cells.push(cleanOcrCell(cell));
  return cells;
}

export async function recognizeTableImage(
  file: File,
  onProgress: (progress: number) => void,
): Promise<TableCardData> {
  const { default: tesseract } = await import("tesseract.js");
  const worker = await tesseract.createWorker("eng", 1, {
    logger: ({ progress }) => onProgress(Math.round(progress * 100)),
  });

  try {
    const result = await worker.recognize(file, {}, { blocks: true });
    const ocrLines = (result.data.blocks ?? [])
      .flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines))
      .map((line) => splitLineIntoCells(line.words))
      .filter((line) => line.length > 0);

    if (ocrLines.length === 0) {
      throw new Error("No table text was detected. Try a clearer image or enter the table manually.");
    }
    if (ocrLines.length > 101 || Math.max(...ocrLines.map((line) => line.length)) > 30) {
      throw new Error("The detected table is too large. Upload an image with at most 100 rows and 30 columns.");
    }

    const columnCount = Math.max(1, ...ocrLines.map((line) => line.length));
    const columns = Array.from({ length: columnCount }, (_, index) =>
      cleanOcrCell(ocrLines[0][index] ?? "") || `Column ${index + 1}`
    );
    const rows = ocrLines.slice(1).map((line) =>
      Array.from({ length: columnCount }, (_, index) => line[index] ?? "")
    );

    return {
      columns,
      rows: rows.length > 0 ? rows : [Array.from({ length: columnCount }, () => "")],
      source: "ocr",
    };
  } finally {
    await worker.terminate();
  }
}
