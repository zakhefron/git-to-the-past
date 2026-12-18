import type { Metadata } from "next";
import { AnalyzeExperience } from "@/components/analyze/AnalyzeExperience";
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
    title: `Analyzing @${handle}'s ${year} — GitToThePast`,
    description: `See exactly which public GitHub signals feed @${handle}'s ${year} story — and which ones GitHub won't share without a token.`,
  };
}

export default async function AnalyzePage({ params, searchParams }: PageProps) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  return <AnalyzeExperience username={username} year={readYear(sp)} />;
}
