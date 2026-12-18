import { redirect } from "next/navigation";

/**
 * The editor was retired in favour of a single look and a download-only
 * screening room. Old links land on the GitToThePast story player instead.
 */
export default async function EditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [{ username }, sp] = await Promise.all([params, searchParams]);
  const rawYear = Array.isArray(sp.year) ? sp.year[0] : sp.year;
  const yearQ = rawYear ? `?year=${encodeURIComponent(rawYear)}` : "";
  const handle = (() => {
    try {
      return decodeURIComponent(username);
    } catch {
      return username;
    }
  })();
  redirect(`/wrapped/${encodeURIComponent(handle)}${yearQ}#download`);
}
