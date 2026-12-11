import CoreHero from "@/components/ui/syntra-hero";
import GuestRoute from "@/components/auth/GuestRoute";

export default function LandingPage() {
  return (
    <GuestRoute>
      <CoreHero />
    </GuestRoute>
  );
}
