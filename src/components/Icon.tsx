// A few hand-drawn 24px line icons, so the app needs no icon library.

const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  help: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5M12 18h.01',
  close: 'M6 6l12 12M18 6L6 18',
  search: 'M16 16l5 5',
} as const;

export function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'help' && <circle cx="12" cy="12" r="9" />}
      {name === 'search' && <circle cx="10.5" cy="10.5" r="6.5" />}
      <path d={PATHS[name]} />
    </svg>
  );
}
