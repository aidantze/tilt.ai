/** TILT-ee's mark: a slender wading bird (a stilt) in one line drawing. Decorative unless titled. */
export default function TiltBird({ size = 24, title, className = '' }: { size?: number; title?: string; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
    >
      {title && <title>{title}</title>}
      {/* long bill, head, neck */}
      <path d="M3 7.5 L9.5 8.2" />
      <path d="M9.5 8.2 C 11 6.4, 13.6 6.6, 13.9 8.6 C 14.2 10.6, 12.2 11.6, 12.6 13.4" />
      {/* body */}
      <path d="M12.6 13.4 C 13.4 16.6, 18 18, 24.5 15.6 L 28.5 13.8 C 25.5 13.4, 22.5 12.6, 20 12.9 C 16.8 13.2, 14.6 13.6, 12.6 13.4" />
      {/* long thin legs */}
      <path d="M17.6 17.4 L 16.4 23.6 L 17.2 29.5" />
      <path d="M19.6 17.4 L 21.2 23.6 L 20.6 29.5" />
      <path d="M15.6 29.5 H 18.4 M19.2 29.5 H 22" />
      {/* eye */}
      <circle cx="12.2" cy="8.4" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  );
}
