import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { GummyProjectConfig } from "../config/types.js";

const CANDIDATE_CONFIG_FILES = ["gummy.config.mjs", "gummy.config.js", "gummy.config.cjs"];

export async function loadProjectConfig(projectRoot: string): Promise<GummyProjectConfig | null> {
  for (const file of CANDIDATE_CONFIG_FILES) {
    const fullPath = resolve(projectRoot, file);
    try {
      await access(fullPath, constants.R_OK);
    } catch {
      // Keep scanning candidates.
      continue;
    }

    const mod = await import(pathToFileURL(fullPath).href);
    const loaded = (mod.default ?? mod) as GummyProjectConfig | (() => Promise<GummyProjectConfig> | GummyProjectConfig);
    if (typeof loaded === "function") {
      return await loaded();
    }
    return loaded;
  }

  return null;
}
