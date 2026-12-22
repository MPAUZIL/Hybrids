import SharedScreen from "@/components/phase-b/SharedScreen";

export const metadata = { title: "Mediating Hybrids · Shared screen" };

/** Phase B shared screen. Stays open (full screen) on the shared computer; shows the active project chosen on the admin page. */
export default function Page() {
  return <SharedScreen />;
}
