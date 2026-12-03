import { NavLink } from "@/components/NavLink";

export default function NotFound() {
  return (
    <div className="wrap narrow prose">
      <h1 className="display">Passou longe</h1>
      <p>Essa página não existe. Os jogos de hoje estão na página inicial.</p>
      <p>
        <NavLink href="/" className="btn">
          Ir para os jogos
        </NavLink>
      </p>
    </div>
  );
}
