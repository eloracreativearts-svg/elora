# Elora

One repository with the three Elora apps. They share one REST API.

| App | Path | Stack | Runs on |
|---|---|---|---|
| API | `apps/api` | Express 5 · TypeScript · MongoDB (Mongoose) | Vercel, same project as the web (`/api/v1`) |
| Web admin portal | `apps/web` | Next.js 16 · React 19 · Tailwind 4 | Vercel |
| Mobile app (Android + iOS) | `apps/mobile` | React Native 0.80 (bare, no Expo) | APK from GitHub Actions; iOS from Xcode |

The history of the old `elora-api`, `elora-web` and `elora-mobile` repositories is kept: `git log -- apps/web` shows every web commit.

## Quick start (macOS)

```bash
npm run install:all          # npm ci in all three apps

# API (http://localhost:5000 or the PORT in apps/api/.env)
cp apps/api/.env.example apps/api/.env   # fill in the values (database, JWT, storage)
npm run dev:api

# Web (http://localhost:3000). The API runs inside it at /api/v1, unless NEXT_PUBLIC_API_URL is set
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
| `mobile-android` | push to `main` touching `apps/mobile/**`, or by hand | Builds signed release APKs and publishes them as a GitHub release. The website offers the newest one at `/download` |

The download page reads the newest GitHub release. If the repository is private, add `GITHUB_RELEASES_TOKEN` (a fine-grained GitHub token with read access to this repository's contents) to the Vercel project, otherwise the page cannot find the app.

Before an APK you will install over an older one, bump `versionCode` and `versionName` in `apps/mobile/android/app/build.gradle`.

Local APK, same as before: `npm run build:apk` → `apps/mobile/android/app/build/outputs/apk/release/app-release.apk`.

## Deploys (Vercel)

One Vercel project hosts the web portal and the API on the same domain. Import this repository with **Root Directory `./`** and the **Next.js** preset; leave the build, output and install settings at their defaults (`vercel.json` sets them).

- The web portal is served at `/`, the API at `/api/v1` (check `/api/v1/health`).
- `apps/web/src/pages/api/v1/[...path].ts` passes API requests to the Express app in `apps/api`.
- The root `package.json` lists the dependencies of both apps. When you add one to `apps/web` or `apps/api`, add it there too and run `npm install` in the root.

Environment variables: `MONGO_URI`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `STORAGE_TYPE`, `FTP_HOST`, `FTP_USER`, `FTP_PASSWORD`, `FTP_SECURE`. Leave `NEXT_PUBLIC_API_URL` unset: the web portal then calls the API on its own domain.

## Useful scripts (run from the repo root)

`npm run build:api` · `npm run build:web` · `npm run build:apk` · `npm test` (API tests) · `npm run typecheck` (API + web)
