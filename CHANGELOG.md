# Changelog

## 1.1.0 · 2026-12-08 (release candidate)

### Added
- Android app (Capacitor 9): location sharing with the app closed or the screen locked, regroup and ping alerts as system notifications, invite links that open the app, native share.
- Privacy policy, terms of use, in-app and web account deletion.
- End-to-end tests (Playwright): 19 UI and accessibility tests, plus 11 real-time tests with 3 phones against the Firebase emulators.
- Firestore security-rules tests, GitHub Actions CI (lint, unit, rules, E2E, Android APK) and optional auto-deploy.

### Changed
- Firestore access restricted to group members, with validation of every write.
- "RDV Central" uses the geometric median (minimises total walking distance).
- Positions, messages, meeting points and alerts expire after 24 h; leaving deletes your position.
- Positions are written on movement (10 m) or every 15 s instead of every 4 s.
- Self-hosted fonts, code splitting, WCAG 2.1 AA contrast and keyboard focus.
- Firebase 13, Vite 7, Vitest 4.

### Fixed
- Build failed from a clean clone (missing dependency, stray Tailwind import).
- XSS through member and place names in map labels.
- Silent fallback into a shared public group on sign-in errors.
- Chat stopped showing new messages after 100.
- Old regroup alerts ringing for late joiners; members shown online forever.
- Walking routes requested for every member on every GPS update; car routes shown as walking.
- System notifications failing on Chrome for Android.

## 1.0.0 · 2026-07-27
- First version built at Summer School 26, Rabat.
