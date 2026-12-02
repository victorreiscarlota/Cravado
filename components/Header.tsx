import Link from "next/link";
import { ThemePicker } from "@/components/ThemePicker";
import { SiteNav } from "@/components/SiteNav";
import { AccountButton } from "@/components/Account";

export function Wordmark() {
  return (
    <span className="wordmark">
      cravado<span className="wordmark-dot">.</span>
    </span>
  );
}

export function Header() {
  return (
    <header className="site-header">
      <div className="wrap header-row">
        <Link href="/" className="home-link" aria-label="Cravado, página inicial">
          <Wordmark />
        </Link>
        <SiteNav />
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
          <p className="muted small">Desafio novo todo dia à meia-noite, horário de Brasília</p>
        </div>
        <nav className="footer-links" aria-label="Rodapé">
          <Link href="/perfil">Estatísticas</Link>
          <Link href="/sobre">Sobre</Link>
          <Link href="/privacidade">Privacidade</Link>
        </nav>
      </div>
    </footer>
  );
}
