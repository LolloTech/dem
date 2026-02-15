export interface GenerateSchemasArgs {
  out?: string;
  clean: boolean;
  format: "pretty" | "compact";
}

export interface ParsedCli {
  command: "generate-schemas";
  args: GenerateSchemasArgs;
}

export function parseCli(argv: string[]): ParsedCli {
  const [command, ...rest] = argv;
  if (command !== "generate-schemas") {
    throw new Error("Unknown command. Supported: generate-schemas");
  }

  let out: string | undefined;
  let clean = false;
  let format: "pretty" | "compact" = "pretty";

  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token === "--clean") {
      clean = true;
      continue;
    }
    if (token === "--out") {
      const value = rest[i + 1];
      if (!value) {
        throw new Error("--out requires a path value");
      }
      out = value;
      i += 1;
      continue;
    }
    if (token === "--format") {
      const value = rest[i + 1];
      if (value !== "pretty" && value !== "compact") {
        throw new Error("--format must be one of: pretty, compact");
      }
      format = value;
      i += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${token}`);
  }

  return {
    command,
    args: {
      out,
      clean,
      format,
    },
  };
}
