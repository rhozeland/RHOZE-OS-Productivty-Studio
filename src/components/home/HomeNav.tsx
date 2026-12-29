/**
 * Signed-out bar for public pitch pages. Same tokens as the homepage.
 */
import { RzNav } from "@/components/rz/RzNav";
import "@/styles/rz-app.css";

export function HomeNav({ signedIn }: { signedIn: boolean }) {
  if (signedIn) return null;
  return (
    <div className="rz-app">
      <RzNav signedIn={false} />
    </div>
  );
}
