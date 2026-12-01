import { GamePage, gameMetadata } from "@/components/GamePage";
import { TempoGame } from "@/games/tempo";

export const metadata = gameMetadata("tempo");

export default function Page() {
  return (
    <GamePage slug="tempo">
      <TempoGame />
    </GamePage>
  );
}
