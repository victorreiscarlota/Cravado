import { GamePage, gameMetadata } from "@/components/GamePage";
import { CentroGame } from "@/games/centro";

export const metadata = gameMetadata("centro");

export default function Page() {
  return (
    <GamePage slug="centro">
      <CentroGame />
    </GamePage>
  );
}
