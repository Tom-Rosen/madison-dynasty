"use client";
import { AllTimeStandings } from "@/components/all-time-standings";
import { HeadToHead } from "@/components/head-to-head";
import { ErrorCard, PageHeader } from "@/components/ui";
import { useHistory } from "@/lib/league";

export default function Overview() {
  const { error } = useHistory();
  if (error) return <ErrorCard error={error} />;
  return (
    <>
      <PageHeader title="Overview">Every season on Sleeper in one table, and every rivalry in one grid. This is where grudges get their numbers.</PageHeader>
      <div className="space-y-12">
        <AllTimeStandings />
        <HeadToHead />
      </div>
    </>
  );
}
