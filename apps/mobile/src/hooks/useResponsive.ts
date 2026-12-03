import { useWindowDimensions, PixelRatio } from "react-native";

/**
 * Responsive hook that adapts the UI across all iPhones and iPad models.
 *
 * Device breakpoints (logical pts):
 *   Phone        width < 600
 *   Tablet       width >= 600
 *   Large tablet width >= 1024
 *
 * All helpers re-run on rotation / split-view resize because
 * `useWindowDimensions` subscribes to Dimensions change events.
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();

  // ── Device classification ──
  const isPhone = width < 600;
  const isTablet = width >= 600;
  const isLargeTablet = width >= 1024;
  const isLandscape = width > height;

  // ── Base reference width: iPhone 14 (390 pts) ──
  const BASE_WIDTH = 390;

  /**
   * Scale a value proportionally to screen width.
   * On an iPhone 14 (390pt) the value stays the same.
   * On tablets, dampened so things don't get absurdly large.
   */
  function scale(size: number): number {
    const factor = width / BASE_WIDTH;
    const dampened = isTablet ? 1 + (factor - 1) * 0.4 : factor;
    return Math.round(PixelRatio.roundToNearestPixel(size * dampened));
  }

  /**
   * Scale font sizes — less aggressive than layout scaling.
   */
  function fontScale(size: number): number {
    const factor = width / BASE_WIDTH;
    const dampened = isTablet ? 1 + (factor - 1) * 0.3 : factor;
    return Math.round(PixelRatio.roundToNearestPixel(size * dampened));
  }

  // ─────────────────────────────────────────────
  // Standardised type scale (base sizes for phone)
  // Every screen should use these instead of ad-hoc
  // numbers so the whole app feels uniform.
  // ─────────────────────────────────────────────
  const typography = {
    /** Splash screen logo */
    splashLogo: fontScale(48),
    /** Login branding "Memorix" */
    heroTitle: fontScale(34),
    /** Page titles — "My Decks", "Create", etc. */
    pageTitle: fontScale(24),
    /** "Memorix" in headers */
    logoText: fontScale(22),
    /** Study card front / prominent question */
    cardQuestion: fontScale(18),
    /** Section headings — "Weekly Activity", "Available Decks" */
    sectionTitle: fontScale(17),
    /** Deck titles in lists, card answers */
    heading: fontScale(16),
    /** Body / descriptions / button labels / inputs */
    body: fontScale(15),
    /** Form labels, dropdown text, secondary info */
    label: fontScale(14),
    /** Subtitles, hints, captions */
    caption: fontScale(13),
    /** Badges, small metadata */
    small: fontScale(12),
    /** Tiny — version numbers, timestamps */
    tiny: fontScale(11),
    /** Stat card big numbers */
    statValue: fontScale(26),
  } as const;

  /**
   * Number of columns for grid layouts.
   */
  function gridColumns(phoneColumns = 1, tabletColumns = 2, largeTabletColumns = 3): number {
    if (isLargeTablet) return largeTabletColumns;
    if (isTablet) return tabletColumns;
    return phoneColumns;
  }

  /**
   * Max content width — centres content on wide screens.
   * Returns undefined on phones so it stretches full width.
   */
  function contentMaxWidth(): number | undefined {
    if (isLargeTablet) return 900;
    if (isTablet) return 700;
    return undefined;
  }

  /**
   * Horizontal padding that grows with screen width.
   */
  function horizontalPadding(): number {
    if (isLargeTablet) return 48;
    if (isTablet) return 32;
    return 16;
  }

  /**
   * Responsive chart width that accounts for padding.
   */
  function chartWidth(extraPadding = 56): number {
    const maxW = contentMaxWidth();
    const baseW = maxW ? Math.min(width, maxW) : width;
    return baseW - extraPadding;
  }

  return {
    width,
    height,
    isPhone,
    isTablet,
    isLargeTablet,
    isLandscape,
    scale,
    fontScale,
    typography,
    gridColumns,
    contentMaxWidth,
    horizontalPadding,
    chartWidth,
  };
}
