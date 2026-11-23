// The Rupantar style library (style-library/): named visual styles such as Madhubani, Bahi-Khata or Neon Chai Tapri.
// Each style's full spec is style-library/styles/<slug>/STYLE.md. In the app today a style applies its palette and
// font pairing (app_look in its style.json); the textures and signature moves in the spec come with the renderer work.
// Add or change styles in style-library/, then run `python3 style-library/tools/build_catalog.py`.

import catalog from "../../style-library/catalog/styles.json";

export type LibraryStyle = {
  slug: string;
  num: string;
  en: string;
  hi: string;
  category: string;
  line: string;
  uses: string[];
  app_look: { bg: string; surface: string; ink: string; soft: string; a1: string; a2: string; a3: string; dark: boolean; hud?: boolean; type: string };
};

export const STYLE_CATEGORIES = catalog.categories as Record<string, string>;
export const LIBRARY_STYLES = catalog.styles as LibraryStyle[];

export const findLibraryStyle = (slug?: string | null) => LIBRARY_STYLES.find((s) => s.slug === slug);
