import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap narrow prose">
      <h1 className="display">Passou longe</h1>
      <p>Essa página não existe. Os jogos de hoje estão na página inicial.</p>
      <p>
        <Link href="/" className="btn">
          Ir para os jogos
        </Link>
      </p>
    </div>
  );
}
