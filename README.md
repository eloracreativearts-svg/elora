# Elora

One repository with the three Elora apps. They share one REST API.

| App | Path | Stack | Runs on |
|---|---|---|---|
| API | `apps/api` | Express 5 · TypeScript · MongoDB (Mongoose) | Vercel (`elora-api-smoky.vercel.app`) |
| Web admin portal | `apps/web` | Next.js 16 · React 19 · Tailwind 4 | Vercel |
| Mobile app (Android + iOS) | `apps/mobile` | React Native 0.80 (bare, no Expo) | APK from GitHub Actions; iOS from Xcode |

The history of the old `elora-api`, `elora-web` and `elora-mobile` repositories is kept: `git log -- apps/web` shows every web commit.

## Quick start (macOS)

```bash
npm run install:all          # npm ci in all three apps

# API (http://localhost:5000 or the PORT in apps/api/.env)
cp apps/api/.env.example apps/api/.env   # fill in the values (database, JWT, storage)
npm run dev:api

# Web (http://localhost:3000). Uses NEXT_PUBLIC_API_URL, else the deployed API
npm run dev:web

# Mobile
npm run dev:mobile           # Metro
npm run android              # or: npm run ios   (first time on iOS: cd apps/mobile/ios && pod install)
```

The mobile app calls the API URL in `apps/mobile/src/services/api.ts`.

## Build workflows (GitHub Actions)

| Workflow | When | What |
|---|---|---|
| `ci` | every push and pull request | API: typecheck + tests · Web: production build · Mobile: unit tests |
| `mobile-android` | push to `main` touching `apps/mobile/**`, or by hand | Signed release APKs (arm64-v8a and armeabi-v7a) as run artifacts. Run it by hand with **Publish a GitHub release** ticked to get a release page with both APKs |

Before an APK you will install over an older one, bump `versionCode` and `versionName` in `apps/mobile/android/app/build.gradle`.

Local APK, same as before: `npm run build:apk` → `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

## Deploys (Vercel)

Vercel builds the API and the web straight from this repository. Each Vercel project points at its own folder:

| Vercel project | Root Directory | Config |
|---|---|---|
| API | `apps/api` | `apps/api/vercel.json` |
| Web | `apps/web` | `apps/web/vercel.json` |

In each project: Settings → Git → connect this repository; Settings → Build and Deployment → Root Directory as above, and turn on **Skip deployments when there are no changes to the root directory** so a mobile-only commit does not redeploy the API or the web. Environment variables stay as they are in each project.

## Useful scripts (run from the repo root)

`npm run build:api` · `npm run build:web` · `npm run build:apk` · `npm test` (API tests) · `npm run typecheck` (API + web)
