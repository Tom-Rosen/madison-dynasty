"use client";
import { AllTimeStandings } from "@/components/all-time-standings";
import { HeadToHead } from "@/components/head-to-head";
import { PageHeader } from "@/components/ui";

export default function Overview() {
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
