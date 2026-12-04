import { GamePage, gameMetadata } from "@/components/GamePage";
import { RaroGame } from "@/games/raro";

export const metadata = gameMetadata("raro");

export default function Page() {
  return (
    <GamePage slug="raro">
      <RaroGame />
    </GamePage>
  );
}
