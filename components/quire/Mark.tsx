export function Mark({ size = 36, className = "" }: { size?: number; className?: string }) {
  const arms = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg className={`mark ${className}`} width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      {arms.map((a) => (
        <rect key={a} x="16.85" y="0.5" width="6.3" height="16" rx="3.15" transform={`rotate(${a} 20 20)`} fill="currentColor" />
      ))}
    </svg>
  );
}
