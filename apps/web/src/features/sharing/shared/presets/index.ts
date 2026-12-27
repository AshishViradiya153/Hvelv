/** Lean presets catalog (IDB); fat detail stays on the network. */

export type { LinkPreset } from "@/features/sharing/shared/presets/presetsCatalog.ts";
export { presetsCatalogStore } from "@/features/sharing/shared/presets/presetsCatalog.ts";
export {
  applyLeanPresetCreated,
  applyLeanPresetUpdated,
  deletePresetOptimistic,
  deletePresetsOptimistic,
  setDefaultPresetOptimistic,
  unsetDefaultPreset,
} from "@/features/sharing/shared/presets/presetCatalogMutations.ts";
