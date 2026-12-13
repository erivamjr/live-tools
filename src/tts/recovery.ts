export function speechRecovery(status: number, quotaDelay: number, windows: boolean, browser: boolean) {
  const delay = status === 429 ? quotaDelay : 30;
  return {
    delay,
    nextQuotaDelay: status === 429 ? Math.min(delay * 2, 900) : quotaDelay,
    fallback: windows ? "windows" : browser ? "browser" : "retry",
  } as const;
}
