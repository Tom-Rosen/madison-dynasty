import { TeamView } from "./team-view";

// Static export needs every route at build time. 16 covers the 12-team league plus room to grow; ids with no roster show TeamView's not-found state.
export function generateStaticParams() {
  return Array.from({ length: 16 }, (_, i) => ({ id: String(i + 1) }));
}

export default async function TeamPage({ params }: PageProps<"/team/[id]">) {
  const { id } = await params;
  return <TeamView rosterId={Number(id)} />;
}
