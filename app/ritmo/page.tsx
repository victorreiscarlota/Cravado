import { GamePage, gameMetadata } from "@/components/GamePage";
import { RitmoGame } from "@/games/ritmo";

export const metadata = gameMetadata("ritmo");

export default function Page() {
  return (
    <GamePage slug="ritmo">
      <RitmoGame />
    </GamePage>
  );
}
