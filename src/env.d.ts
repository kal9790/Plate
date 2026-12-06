interface ImportMetaEnv {
  readonly VITE_PLATE_COMMIT?: string
  readonly VITE_PLATE_BUILD_TIME?: string
  /** Optional FoodData Central key. Empty uses USDA's public DEMO_KEY. */
  readonly VITE_USDA_API_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
