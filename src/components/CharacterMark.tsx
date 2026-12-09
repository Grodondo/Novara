/** The app's mark for a character: a small sword. Drawn inline so it follows the theme and each character's colour. */
export function CharacterMark({ size = 16, color }: { size?: number; color?: string }) {
  return (
    <svg className="character-mark" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke={color ?? "currentColor"} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M13.6 2.4 L6.2 9.8" strokeWidth="2" />
      <path d="M4.3 8.3 L7.7 11.7" strokeWidth="1.6" />
      <path d="M5.9 10.1 L2.4 13.6" strokeWidth="1.8" />
      <circle cx="1.9" cy="14.1" r="0.9" fill={color ?? "currentColor"} strokeWidth="0.6" />
    </svg>
  );
}
