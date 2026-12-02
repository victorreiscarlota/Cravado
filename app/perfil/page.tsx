import type { Metadata } from "next";
import { PageTransition } from "@/components/PageTransition";
import { Profile } from "@/components/Profile";

export const metadata: Metadata = {
  title: "Suas estatísticas",
  description: "Seus resultados no Cravado: desafios terminados, médias, recordes e sequências.",
  robots: { index: false },
};

export default function Page() {
  return (
    <PageTransition>
      <div className="wrap narrow">
        <Profile />
      </div>
    </PageTransition>
  );
}
