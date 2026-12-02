export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M13 14.6 5.6 7.4M13 14.6l8.6-7.8M13 14.6l8.4 7"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity=".85"
      />
      <circle cx="13" cy="14.6" r="3.1" fill="var(--gw-accent)" />
      <circle cx="5.6" cy="7.4" r="1.8" fill="currentColor" />
      <circle cx="21.6" cy="6.8" r="1.8" fill="currentColor" />
      <circle cx="21.4" cy="21.6" r="1.55" fill="currentColor" opacity=".72" />
    </svg>
  );
}
