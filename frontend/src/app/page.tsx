import CoreHero from "@/components/ui/syntra-hero";
import GuestRoute from "@/components/auth/GuestRoute";
import { ShatteredGlassGate } from "@/components/ui/shattered-glass-transition";

export default function LandingPage() {
  return (
    <GuestRoute showLoader={false}>
      <ShatteredGlassGate>
        <CoreHero shatterManaged />
      </ShatteredGlassGate>
    </GuestRoute>
  );
}
