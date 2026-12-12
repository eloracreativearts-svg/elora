import { NextRequest, NextResponse } from "next/server";
import { BUILDS, Build, getLatestRelease, githubHeaders } from "../../../lib/appRelease";

// /download/android and /download/android-32bit: permanent links that always
// send the phone to the newest APK.
export async function GET(req: NextRequest, { params }: { params: Promise<{ build: string }> }) {
  const { build } = await params;
  if (!Object.hasOwn(BUILDS, build)) return new NextResponse("Not found", { status: 404 });

  const asset = (await getLatestRelease())?.asset(build as Build);
  if (!asset) return NextResponse.redirect(new URL("/download", req.url), 302);

  let target = asset.browser_download_url;
  if (process.env.GITHUB_RELEASES_TOKEN) {
    // Private repository: GitHub answers with a short-lived signed link.
    const res = await fetch(asset.url, {
      headers: githubHeaders("application/octet-stream"),
      redirect: "manual",
      cache: "no-store",
    });
    target = res.headers.get("location") ?? target;
  }
  return NextResponse.redirect(target, { status: 302, headers: { "Cache-Control": "no-store" } });
}
