import { GamePage, gameMetadata } from "@/components/GamePage";
import { QuantosGame } from "@/games/quantos";

export const metadata = gameMetadata("quantos");

export default function Page() {
  return (
    <GamePage slug="quantos">
      <QuantosGame />
    </GamePage>
  );
}
