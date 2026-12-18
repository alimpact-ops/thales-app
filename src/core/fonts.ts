import { fabric } from 'fabric';

export const GOOGLE_FONTS: string[] = [
  'Inter',
  'Poppins',
  'Montserrat',
  'Plus Jakarta Sans',
  'Roboto',
  'Open Sans',
  'Lato',
  'Nunito',
  'Raleway',
  'DM Sans',
  'Work Sans',
  'Manrope',
  'Outfit',
  'Space Grotesk',
  'Barlow',
  'Oswald',
  'Bebas Neue',
  'Playfair Display',
  'Merriweather',
  'Lora',
  'Cormorant Garamond',
  'Cinzel',
  'Dancing Script',
  'Pacifico',
  'JetBrains Mono',
];

const SYSTEM_FONTS = new Set(['arial', 'helvetica', 'georgia', 'times new roman', 'verdana', 'courier new', 'sans-serif', 'serif', 'monospace']);
const loadedFamilies = new Set<string>(['inter', 'playfair display', 'jetbrains mono']);

export interface ParsedPsdFont {
  family: string;
  weight: string;
  italic: boolean;
}

const KNOWN_FAMILY_MAP: Record<string, string> = {
  opensans: 'Open Sans',
  plusjakartasans: 'Plus Jakarta Sans',
  dmsans: 'DM Sans',
  worksans: 'Work Sans',
  spacegrotesk: 'Space Grotesk',
  bebasneue: 'Bebas Neue',
  playfairdisplay: 'Playfair Display',
  cormorantgaramond: 'Cormorant Garamond',
  dancingscript: 'Dancing Script',
  jetbrainsmono: 'JetBrains Mono',
  notosans: 'Noto Sans',
  notoserif: 'Noto Serif',
  sourcesanspro: 'Source Sans 3',
  sourcesans3: 'Source Sans 3',
  ptsans: 'PT Sans',
  ptserif: 'PT Serif',
  librebaskerville: 'Libre Baskerville',
  josefinsans: 'Josefin Sans',
  fira: 'Fira Sans',
  firasans: 'Fira Sans',
  ibmplexsans: 'IBM Plex Sans',
  robotocondensed: 'Roboto Condensed',
  robotomono: 'Roboto Mono',
};

export function parsePsdFontName(rawName?: string): ParsedPsdFont {
  if (!rawName || !rawName.trim()) {
    return { family: 'Inter', weight: '400', italic: false };
  }

  const cleaned = rawName.replace(/['"]/g, '').trim();
  const lower = cleaned.toLowerCase();

  let weight = '400';
  if (/black|heavy|900/.test(lower)) weight = '900';
  else if (/extrabold|ultrabold|800/.test(lower)) weight = '800';
  else if (/semibold|demibold|600/.test(lower)) weight = '600';
  else if (/bold|700/.test(lower)) weight = '700';
  else if (/medium|500/.test(lower)) weight = '500';
  else if (/extralight|ultralight|200/.test(lower)) weight = '200';
  else if (/light|300/.test(lower)) weight = '300';
  else if (/thin|hairline|100/.test(lower)) weight = '100';

  const italic = /italic|oblique/.test(lower);

  // Strip style suffix after '-' or '_' (e.g. Montserrat-SemiBoldItalic -> Montserrat)
  let base = cleaned.split(/[-_]/)[0].trim();
  base = base.replace(/(Regular|Bold|Italic|SemiBold|ExtraBold|Light|Medium|Black|Thin|Heavy|Condensed)$/i, '').trim() || base;

  const compact = base.toLowerCase().replace(/\s+/g, '');
  let family = KNOWN_FAMILY_MAP[compact];

  if (!family) {
    // Convert PascalCase (e.g. "PlayfairDisplay") to spaced ("Playfair Display")
    family = base.replace(/([a-z])([A-Z])/g, '$1 $2').trim() || 'Inter';
  }

  return { family, weight, italic };
}

export async function loadGoogleFont(family: string): Promise<void> {
  const clean = family.trim();
  if (!clean) return;
  const key = clean.toLowerCase();
  if (SYSTEM_FONTS.has(key)) return;

  if (!loadedFamilies.has(key)) {
    const encoded = encodeURIComponent(clean).replace(/%20/g, '+');
    const href = `https://fonts.googleapis.com/css2?family=${encoded}:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700&display=swap`;
    const linkId = `gfont_${key.replace(/[^a-z0-9]/g, '_')}`;

    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = href;
      document.head.appendChild(link);
    }
    loadedFamilies.add(key);
  }

  if (document.fonts && typeof document.fonts.load === 'function') {
    await Promise.race([
      Promise.allSettled([
        document.fonts.load(`400 16px "${clean}"`),
        document.fonts.load(`700 16px "${clean}"`),
      ]),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  }

  const util = fabric.util as unknown as { clearFabricFontCache?: (f?: string) => void };
  util.clearFabricFontCache?.(clean);
}
