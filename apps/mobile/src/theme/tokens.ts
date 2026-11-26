import { Platform, ViewStyle } from 'react-native';

/** MarocCraft Vision design tokens — Atlas green, brass gold, sand & ivory. */
export const colors = {
  green: '#0B4D3F',
  greenDark: '#073329',
  greenDeep: '#052A22',
  greenSoft: '#E4EFE9',
  greenMist: '#F1F6F3',
  gold: '#D3A04A',
  goldDeep: '#A97C2F',
  goldSoft: '#F2DDAE',
  sand: '#F2E6D5',
  sandLight: '#F8F1E7',
  ivory: '#FBF8F3',
  white: '#FFFFFF',
  terracotta: '#B5603F',
  terracottaSoft: '#F6E3DA',
  text: '#17231F',
  textSoft: '#3C4A45',
  muted: '#76817C',
  border: '#ECE3D6',
  borderStrong: '#DCCDB8',
  danger: '#C0392B',
  dangerSoft: '#FBE9E6',
  dangerBorder: '#EBC7C2',
  goldTint: '#FBF0D9',
  goldTintLight: '#FBF2E1',
  sage: '#6F8F86',
  whatsapp: '#1F9D55',
  overlay: 'rgba(7, 26, 21, 0.5)',
  scrim: 'rgba(5, 42, 34, 0.82)',
  scrimStrong: 'rgba(5, 42, 34, 0.9)',
  scrimSoft: 'rgba(5, 42, 34, 0.35)',
  scrimBadge: 'rgba(5, 42, 34, 0.75)',
  onDark: 'rgba(255, 255, 255, 0.85)',
  onDarkMuted: 'rgba(255, 255, 255, 0.78)',
  onDarkFaint: 'rgba(255, 255, 255, 0.55)',
  onDarkSurface: 'rgba(255, 255, 255, 0.12)',
  onDarkBorder: 'rgba(255, 255, 255, 0.18)',
  glass: 'rgba(255, 255, 255, 0.92)',
} as const;

export const radius = { xs: 8, sm: 12, md: 16, card: 20, lg: 24, xl: 28, sheet: 32, pill: 999 } as const;

export const space = (n: number) => n * 8;

/**
 * Brand fonts, bundled with expo-font so iOS, Android and web render identically.
 * Custom fonts ignore `fontWeight` on Android: always pick the family of the wanted weight.
 */
export const fonts = {
  serif: 'PlayfairDisplay_700Bold',
  serifItalic: 'PlayfairDisplay_700Bold_Italic',
  sans: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemibold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  sansExtrabold: 'Inter_800ExtraBold',
} as const;

/** Type scale (base sizes, multiplied by the responsive font scale). */
export const type = {
  display: 30, h1: 26, h2: 20, h3: 17, body: 15, small: 13, caption: 11.5,
} as const;

function elevation(y: number, blur: number, opacity: number, androidElevation: number): ViewStyle {
  return Platform.select<ViewStyle>({
    web: { boxShadow: `0 ${y}px ${blur}px rgba(23, 35, 31, ${opacity})` } as ViewStyle,
    default: { shadowColor: '#17231F', shadowOpacity: opacity, shadowRadius: blur / 2, shadowOffset: { width: 0, height: y },
      elevation: androidElevation },
  })!;
}

export const shadows = {
  sm: elevation(2, 8, 0.05, 1),
  md: elevation(6, 20, 0.07, 3),
  lg: elevation(12, 32, 0.12, 8),
  gold: Platform.select<ViewStyle>({
    web: { boxShadow: '0 8px 22px rgba(211, 160, 74, 0.45)' } as ViewStyle,
    default: { shadowColor: '#D3A04A', shadowOpacity: 0.45, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  })!,
};

/** @deprecated kept for backwards compatibility — use shadows.md */
export const shadow = shadows.md;

export const formatMAD = (value: string | number) => `${Math.round(Number(value)).toLocaleString('fr-FR')} MAD`;
export const formatScore = (value: number) => `${Math.round(value * 100)} %`;
