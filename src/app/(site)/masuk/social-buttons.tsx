import { signInWithProvider } from "./actions";

/** Google + Facebook buttons (one form, the clicked button names the provider). */
export function SocialButtons({ next, refCode, verb = "Masuk" }: { next: string; refCode: string; verb?: string }) {
  return (
    <form action={signInWithProvider} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="ref" value={refCode} />
      <button
        name="provider"
        value="google"
        className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-silver-300 bg-white px-4 py-3 text-sm font-semibold text-ink-900 transition duration-500 ease-premium hover:-translate-y-0.5 hover:border-silver-400 hover:shadow-[0_18px_40px_-22px_rgba(22,22,23,0.45)] active:scale-[0.99]"
      >
        <GoogleLogo />
        {verb} dengan Google
      </button>
      <button
        name="provider"
        value="facebook"
        className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#1877F2] px-4 py-3 text-sm font-semibold text-white transition duration-500 ease-premium hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgba(24,119,242,0.8)] active:scale-[0.99]"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
          <path d="M13.5 21.9v-7.7h2.6l.4-3h-3V9.3c0-.9.3-1.5 1.5-1.5h1.6V5.1c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6v7.7C5.7 21.2 2 17.1 2 12.1 2 6.5 6.5 2 12 2s10 4.5 10 10.1c0 5-3.7 9.1-8.5 9.8Z" />
        </svg>
        {verb} dengan Facebook
      </button>
    </form>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8Z" />
      <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.7-2.8Z" />
      <path fill="#EA4335" d="M12 5.4c1.6 0 3 .6 4.2 1.6l3.1-3.1A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4Z" />
    </svg>
  );
}

/** "atau" divider between form and social buttons. */
export function OrDivider({ label = "atau" }: { label?: string }) {
  return (
    <div className="my-7 flex items-center gap-4 text-xs font-semibold uppercase tracking-[0.25em] text-silver-500">
      <span className="h-px flex-1 bg-silver-200" />
      {label}
      <span className="h-px flex-1 bg-silver-200" />
    </div>
  );
}
