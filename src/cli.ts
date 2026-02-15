#!/usr/bin/env node
import { parseCli } from "./cli/args.js";
import { generateSchemas } from "./cli/commands/generate-schemas.js";

async function main(): Promise<void> {
  try {
    const parsed = parseCli(process.argv.slice(2));
    if (parsed.command === "generate-schemas") {
      const result = await generateSchemas(process.cwd(), parsed.args);
      console.log(`Generated ${result.filesWritten} schema file(s) in ${result.outDir}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exitCode = 1;
  }
}

void main();
