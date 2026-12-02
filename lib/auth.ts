// Accounts are optional: Clerk switches on when its publishable key is set (in .env.local
// locally, or in the Vercel project's environment variables). Without it the site runs
// exactly as before, with results saved in the browser and no sign-in button.

export const AUTH_ENABLED = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
