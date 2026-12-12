// The Android app is published as GitHub releases by
// .github/workflows/mobile-android.yml. This finds the newest one.
const REPO = "eloracreativearts-svg/elora";

// URL name on our site -> file name in the release.
export const BUILDS = {
  android: "elora-android.apk",
  "android-32bit": "elora-android-32bit.apk",
} as const;

export type Build = keyof typeof BUILDS;

type Asset = { name: string; size: number; url: string; browser_download_url: string };
type Release = { tag_name: string; published_at: string; assets: Asset[] };

// Only needed while the repository is private.
export const githubHeaders = (accept: string): Record<string, string> => ({
  Accept: accept,
  "User-Agent": "elora-web",
  ...(process.env.GITHUB_RELEASES_TOKEN
    ? { Authorization: `Bearer ${process.env.GITHUB_RELEASES_TOKEN}` }
    : {}),
});

export async function getLatestRelease() {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: githubHeaders("application/vnd.github+json"),
      next: { revalidate: 300 },
    });
    if (!res.ok) return null;
    const release = (await res.json()) as Release;
    const asset = (build: Build) => release.assets.find((a) => a.name === BUILDS[build]);
    if (!asset("android")) return null;
    return {
      version: release.tag_name.match(/^mobile-v(.+)-\d+$/)?.[1] ?? release.tag_name,
      publishedAt: release.published_at,
      asset,
    };
  } catch {
    return null;
  }
}
