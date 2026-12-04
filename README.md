# My VR Glasses (iPhone)

The iPhone app: plays your own videos (2D and side-by-side 3D) for viewing on glasses plugged into the phone, and works as a remote for the PC app on the same Wi-Fi.

This folder is only the Expo / React Native app. The Windows app lives in `..\windows` and the two talk over the protocol in `..\protocol\remote-protocol.md`. No code is shared between them.

## Screens
- **Library**: videos in the app's Documents folder (add from Files, Photos, a link, or copy in with Finder/Files), covers, resume, 3D badges, long-press for 3D format or delete.
- **Player**: landscape, tap for controls, seek, 3D format, "2D view" (left eye only), audio and subtitle tracks.
- **PC remote**: scan the QR code on the PC's Phone remote page (or type address and PIN), then control playback, 3D, depth, size, subtitles, volume, scenes and the PC library.
- **Glasses**: set-up help and what's coming later.

## Build (same way as Yo Banana)
One-time, on your PC in this folder:
1. `npm install`
2. `npx eas-cli login` then `npx eas-cli init` (creates the Expo project and writes its id into app.json)
3. `npx eas-cli build -p ios --profile production` (cloud build with your Apple developer account)
4. `npx eas-cli submit -p ios --latest` to send it to TestFlight
5. On GitHub, add the repository secret `EXPO_TOKEN` (expo.dev > Account settings > Access tokens)

After that, every push to `main` sends JavaScript changes to the phone with EAS Update. New native modules or app.json permission changes need a new build (step 3 and 4).

Type check: `npm run typecheck`
