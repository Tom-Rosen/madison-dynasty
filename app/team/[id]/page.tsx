import { TeamView } from "./team-view";

// Static export needs every route at build time; the league has 10 rosters (roster_id 1–10).
export function generateStaticParams() {
  return Array.from({ length: 10 }, (_, i) => ({ id: String(i + 1) }));
}

export default async function TeamPage({ params }: PageProps<"/team/[id]">) {
  const { id } = await params;
  return <TeamView rosterId={Number(id)} />;
}
