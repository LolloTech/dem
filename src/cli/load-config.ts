import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { DemProjectConfig } from "../config/types.js";

const CANDIDATE_CONFIG_FILES = ["dem.config.mjs", "dem.config.js", "dem.config.cjs"];

export async function loadProjectConfig(projectRoot: string): Promise<DemProjectConfig | null> {
  for (const file of CANDIDATE_CONFIG_FILES) {
    const fullPath = resolve(projectRoot, file);
    try {
      await access(fullPath, constants.R_OK);
    } catch {
      // Keep scanning candidates.
      continue;
    }

    const mod = await import(pathToFileURL(fullPath).href);
    const loaded = (mod.default ?? mod) as DemProjectConfig | (() => Promise<DemProjectConfig> | DemProjectConfig);
    if (typeof loaded === "function") {
      return await loaded();
    }
    return loaded;
  }

  return null;
}
