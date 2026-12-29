// CSV column count: for each LF-terminated line of the input file, write the
// number of fields the brief's scanner sees (commas outside quotes + 1).
//
// Scanner (taken to the letter, per RULES.txt):
//   flag off, '"'            -> flag on
//   flag on,  '"' then '"'   -> one literal quote, consume both, flag stays on
//   flag on,  '"' otherwise  -> flag off
//   flag off, ','            -> field boundary
//   '\n'                     -> line ends, flag resets to off
// Only bytes 0x22 and 0x2C matter. UTF-8 never uses those byte values inside
// a multi-byte sequence, so scanning raw bytes is exact.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const QUOTE = 0x22;
const COMMA = 0x2c;
const LF = 0x0a;

function countFields(buf: Buffer): string {
  const out: number[] = [];
  const n = buf.length;
  let fields = 1;
  let inQuotes = false;
  for (let i = 0; i < n; i++) {
    const c = buf[i];
    if (c === LF) {
      out.push(fields);
      fields = 1;
      inQuotes = false;
    } else if (c === QUOTE) {
      if (inQuotes && i + 1 < n && buf[i + 1] === QUOTE) {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (c === COMMA && !inQuotes) {
      fields++;
    }
  }
  // The brief promises a final LF; if one is missing anyway, still answer the
  // unterminated last line rather than dropping it.
  if (n > 0 && buf[n - 1] !== LF) out.push(fields);
  // Every answer line ends in LF, and an empty input gets an empty answer
  // (not a lone "\n", which would read as one extra line).
  return out.length === 0 ? "" : out.join("\n") + "\n";
}

function main(): void {
  const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  const name = readdirSync(inputDir).find((f) => f.endsWith(".in"));
  if (!name) throw new Error(`no .in file in ${inputDir}`);
  const id = name.slice(0, -3);
  const result = countFields(readFileSync(join(inputDir, name)));
  // /output normally exists; create it if not so the answer is never lost.
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, id + ".out"), result);
}

main();
