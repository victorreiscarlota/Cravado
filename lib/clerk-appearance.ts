// Clerk's sign-in box and account menu drawn with the site's own theme tokens,
// so they follow Claro, Escuro, Oceano and Menta.

export const clerkAppearance = {
  variables: {
    colorPrimary: "var(--ink)",
    colorPrimaryForeground: "var(--paper)",
    colorBackground: "var(--card)",
    colorForeground: "var(--ink)",
    colorMuted: "var(--raised)",
    colorMutedForeground: "var(--muted)",
    colorNeutral: "var(--ink)",
    colorInput: "var(--card)",
    colorInputForeground: "var(--ink)",
    colorBorder: "var(--line-2)",
    colorRing: "var(--ink)",
    colorDanger: "var(--bad-text)",
    colorSuccess: "var(--great-text)",
    fontFamily: "var(--font-sans), system-ui, sans-serif",
    borderRadius: "10px",
  },
  options: {
    // Hides the orange "Development mode" strip on the sign-in box. Purely visual: the Clerk
    // instance is still a development one (100-user cap) until it moves to a domain of our own.
    unsafe_disableDevelopmentModeWarnings: true,
  },
  elements: {
    // The "Secured by Clerk" line under the sign-in box and under the account menu.
    // The account window draws it without a public name, so globals.css hides that one.
    footerItem: { display: "none" },
    userButtonPopoverFooter: { display: "none" },
  },
};
