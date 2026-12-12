import { DepthDiveGate } from "@/components/home/DepthDiveHero";
import OsHome from "@/components/home/OsHome";

const HomeFeedPage = () => (
  <main className="relative min-h-[calc(100vh-3.5rem)] overflow-x-clip">
    <DepthDiveGate />
    <OsHome />
  </main>
);

export default HomeFeedPage;
