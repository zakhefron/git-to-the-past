import type { Metadata } from "next";
import { WrappedExperience } from "@/components/wrapped/WrappedExperience";
import { currentYear, normalizeYear } from "@/types/wrapped";

type PageProps = {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

function readYear(searchParams: Awaited<PageProps["searchParams"]>): number {
  const raw = Array.isArray(searchParams.year) ? searchParams.year[0] : searchParams.year;
  return normalizeYear(raw, currentYear());
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const year = readYear(sp);
  let handle = username;
  try {
    handle = decodeURIComponent(username);
  } catch {
    // keep raw segment
  }
  return {
    title: `@${handle}'s ${year} story — GitToThePast`,
    description: `@${handle}'s public year in code, told in six short chapters. Watch it, download the MP4 or WebM, or embed the player.`,
  };
}

export default async function WrappedPage({ params, searchParams }: PageProps) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  return <WrappedExperience username={username} year={readYear(sp)} />;
}
