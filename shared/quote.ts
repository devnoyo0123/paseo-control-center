export function toQuote(text: string, prompt: string): string {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim().split("\n");
  const quote = lines.map((line) => (line.trim() ? `> ${line.trimEnd()}` : ">")).join("\n");
  return `${prompt && !prompt.endsWith("\n") ? "\n\n" : ""}${quote}\n\n`;
}
