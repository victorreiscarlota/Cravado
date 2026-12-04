import { AccountButton } from "@/components/Account";
import { NavLink } from "@/components/NavLink";
import { SiteNav } from "@/components/SiteNav";
import { SoundToggle } from "@/components/SoundToggle";
import { ThemePicker } from "@/components/ThemePicker";
import { SITE } from "@/lib/site";

export function Wordmark() {
  return (
    <span className="wordmark">
      cravado<span className="wordmark-dot">.</span>
    </span>
  );
}

export function Header() {
  return (
    // Named for view transitions: the header holds still while pages slide under it
    <header className="site-header" style={{ viewTransitionName: "site-header" }}>
      <div className="wrap header-row">
        <NavLink href="/" className="home-link" aria-label="Cravado, página inicial">
          <Wordmark />
        </NavLink>
        <SiteNav />
        <SoundToggle />
        <ThemePicker />
        <AccountButton />
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="wrap footer-row">
        <div>
          <Wordmark />
          <p className="muted small">Desafio novo à meia-noite</p>
        </div>
        <nav className="footer-links" aria-label="Rodapé">
          <NavLink href="/perfil">Estatísticas</NavLink>
          <NavLink href="/ranking">Ranking</NavLink>
          <NavLink href="/sobre">Sobre</NavLink>
          <NavLink href="/privacidade">Privacidade</NavLink>
          {SITE.feedbackUrl && (
            <a href={SITE.feedbackUrl} target="_blank" rel="noopener noreferrer">
              Feedback
            </a>
          )}
        </nav>
      </div>
    </footer>
  );
}
