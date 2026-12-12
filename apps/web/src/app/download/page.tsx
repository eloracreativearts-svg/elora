import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { Download } from "lucide-react";
import QRCode from "qrcode";
import { getLatestRelease } from "../../lib/appRelease";

export const metadata: Metadata = {
  title: "Download the Elora app",
  description: "Get the newest Elora app for Android phones.",
};

const STEPS = [
  ["Download the app", "Tap the Download button on your phone. If Chrome warns about the file type, tap Download anyway."],
  ["Open the file", "Pull down your notifications and tap the finished download. It is also in the Files app, under Downloads."],
  ["Allow the install", "The first time, Android asks for permission. Tap Settings, switch on Allow from this source, then go back."],
  ["Install and log in", "Tap Install, open the app and use your usual Elora login."],
];

const HELP = [
  ["Already have the app?", "Install the new one over it. Don't uninstall the old app first, because that deletes work you haven't sent yet."],
  ["“App not installed”", "Free up some storage and try again. If your phone is an older model, use the older phones download."],
  ["Using an iPhone?", "This download only works on Android phones."],
];

const megabytes = (bytes: number) => `${Math.round(bytes / 1048576)} MB`;

export default async function DownloadPage() {
  const release = await getLatestRelease();
  const main = release?.asset("android");
  const older = release?.asset("android-32bit");

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "www.eloracreativeart.in";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const qr = await QRCode.toString(`${proto}://${host}/download`, {
    type: "svg",
    margin: 0,
    color: { dark: "#141210", light: "#ffffff" },
  });

  const focus = "focus-visible:outline-3 focus-visible:outline-offset-4";

  return (
    <div className="min-h-screen bg-white text-[16px] leading-[1.55] text-[#141210]">
      <header className="bg-[#ffd21f]">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between px-5 py-4 font-semibold sm:px-8">
          <Link href="/" className={`py-2 ${focus}`}>Elora Creative Art</Link>
          <Link href="/login" className={`py-2 underline underline-offset-4 ${focus}`}>Log in</Link>
        </div>
      </header>

      <main>
        <section className="overflow-hidden bg-[#ffd21f]">
          <div className="mx-auto grid max-w-[1120px] items-center gap-12 px-5 pb-14 pt-6 sm:px-8 md:grid-cols-[minmax(0,1fr)_340px] md:pb-24 md:pt-14">
            <div>
              <Image src="/app-icon.png" alt="" width={80} height={80} priority className="mb-6 rounded-[22px] md:hidden" />
              <h1 className="text-balance text-[38px] font-extrabold leading-[1.05] tracking-[-0.02em] sm:text-[52px]">
                Get the Elora app on your Android phone
              </h1>
              <p className="mt-5 max-w-[46ch] text-[18px]">
                For the Elora field team: see your assigned stores, record recces and send installation photos from the site.
              </p>

              {main && release ? (
                <>
                  <a
                    href="/download/android"
                    className={`mt-8 flex min-h-[60px] w-full items-center justify-center gap-3 rounded-xl bg-[#141210] px-8 text-[18px] font-bold text-white transition-colors hover:bg-[#3a342c] sm:inline-flex sm:w-auto ${focus} focus-visible:outline-[#141210]`}
                  >
                    <Download className="h-6 w-6" aria-hidden /> Download for Android
                  </a>
                  <p className="mt-4">
                    Version {release.version}, {megabytes(main.size)}, updated{" "}
                    {new Date(release.publishedAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                      timeZone: "Asia/Kolkata",
                    })}
                  </p>
                  {older && (
                    <a href="/download/android-32bit" className={`inline-block py-3 font-semibold underline underline-offset-4 ${focus}`}>
                      Download for older phones ({megabytes(older.size)})
                    </a>
                  )}
                </>
              ) : (
                <p role="status" className="mt-8 rounded-xl bg-[#141210] px-6 py-5 text-[18px] font-semibold text-white">
                  The download isn&apos;t available right now. Please try again in a few minutes.
                </p>
              )}
            </div>

            {/* A hanging shop sign: the thing the team installs. */}
            <div className="relative hidden pt-16 md:block">
              <div className="absolute -top-40 bottom-auto left-[22%] h-[226px] w-[5px] bg-[#141210]" />
              <div className="absolute -top-40 right-[22%] h-[226px] w-[5px] bg-[#141210]" />
              <div className="relative rounded-[20px] bg-[#141210] p-7 text-center text-white shadow-[14px_16px_0_#e0ab00]">
                <Image src="/app-icon.png" alt="Elora app icon" width={116} height={116} priority className="mx-auto rounded-[28px]" />
                <div
                  role="img"
                  aria-label="QR code that opens this page"
                  className="mx-auto mt-5 w-[212px] rounded-lg bg-white p-4 [&>svg]:block [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: qr }}
                />
                <p className="mt-5 font-semibold">Scan with your phone to open this page there</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1120px] px-5 py-14 sm:px-8 md:py-20">
          <h2 className="text-[28px] font-extrabold tracking-[-0.01em]">How to install it</h2>
          <ol className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([title, text], i) => (
              <li key={title}>
                <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ffd21f] text-[18px] font-extrabold">{i + 1}</span>
                <h3 className="mt-4 text-[18px] font-bold">{title}</h3>
                <p className="mt-1 text-[#4a443b]">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="bg-[#141210] text-white">
          <dl className="mx-auto grid max-w-[1120px] gap-x-10 gap-y-8 px-5 py-14 sm:px-8 md:grid-cols-3">
            {HELP.map(([q, a]) => (
              <div key={q}>
                <dt className="text-[18px] font-bold text-[#ffd21f]">{q}</dt>
                <dd className="mt-1 text-[#e4ded3]">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
  );
}
