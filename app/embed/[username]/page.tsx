import type { Metadata } from "next";
import { EmbedExperience } from "@/components/wrapped/EmbedExperience";
import { currentYear, normalizeYear } from "@/types/wrapped";

type PageProps = {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const year = normalizeYear(first(sp.year), currentYear());
  let handle = username;
  try {
    handle = decodeURIComponent(username);
  } catch {
    // keep raw segment
  }
  return {
    title: `@${handle}'s ${year} GitToThePast story`,
    description: `Embeddable ${year} year-in-code story for @${handle}.`,
    robots: { index: false, follow: true },
  };
}

export default async function EmbedPage({ params, searchParams }: PageProps) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const year = normalizeYear(first(sp.year), currentYear());
  const autoplay = first(sp.autoplay) !== "0";
  return <EmbedExperience username={username} year={year} autoplay={autoplay} />;
}
