# CleanSocial

Three sideloaded iPhone apps (CleanFB, CleanIG and CleanYT) that show the Facebook,
Instagram and YouTube mobile sites without reels, Shorts or ads. Instagram also drops suggested and AI-labelled posts,
opens on the Following feed and puts your stories row on top of it.

Facebook opens on the Friends feed, with a bottom bar for Friends, Events, Messages,
Notifications and Marketplace.

## Requirements
- A Mac with Xcode (free from the Mac App Store). The project needs Xcode 16 or later
  and has been tested with Xcode 27.
- An iPhone on iOS 17 or later, and a cable for the first install.
- An Apple ID. A free one works; a paid developer account is not needed.

There is nothing to download from the App Store and no other dependencies.

## Install
1. Get the code: `git clone https://github.com/peterewills/cleansocial.git`
2. Open Xcode, let it install the iOS platform if it asks, and add your Apple ID under
   Settings > Accounts.
3. Open `CleanSocial.xcodeproj`. Click the project at the top of the left sidebar, then for
   each of the three targets, under Signing & Capabilities:
   - set **Team** to your own (a free account shows as "Personal Team");
   - change the **Bundle Identifier** to something unique, such as
     `com.yourname.cleanfb`. The ones in the project are already taken.
4. Optional: add [block lists](#block-lists) and [icons](#icons).
5. Plug in your iPhone, unlock it and tap Trust if asked. Turn on Developer Mode under
   Settings > Privacy & Security > Developer Mode; the phone restarts.
6. In the toolbar at the top of Xcode, choose the **CleanFB** scheme and your iPhone, then
   press Run. Repeat for **CleanIG** and **CleanYT**. Install only the ones you want.
7. If the app won't open because the developer is untrusted, go to Settings > General >
   VPN & Device Management on the phone, tap your Apple ID and trust it.
8. Sign in to each site inside its app.

With a free Apple ID the apps expire after 7 days (plug in and press Run again to renew),
and only three sideloaded apps can be installed at once.

## Block lists
Optional text files that git ignores, one entry per line (`#` starts a comment). Create them
yourself, and rebuild after editing.

- `CleanSocial/blocked-instagram.txt`: usernames to hide from the feed
- `CleanSocial/blocked-marketplace.txt`: title words that hide a Marketplace listing

## Icons
No icons are included, so the apps show a blank one, and Xcode warns that `icon.png` does
not exist. To add your own, save a 1024x1024 PNG as
`Apps/<name>/Assets.xcassets/AppIcon.appiconset/icon.png`.

The shared code is in `CleanSocial/`; each app's site is set in `Apps/`.

## When something gets through
The sites change often. The filtering lives in `CleanSocial/filter.js`.

- Test: `swift test/run.swift` (from the project root)
- Inspect the logged-in sites on a Mac: build `test/tune.swift` with `swiftc`, then run it
  from the project root with a scratch directory as its argument (see the file header).

## Firefox (desktop)
`CleanSocial/filter.js` is the only copy of the rules. Run `extension/build.sh`, then in Firefox open
`about:debugging` > This Firefox > Load Temporary Add-on and pick `extension/manifest.json`.
After editing the filter, run the script again and click Reload there. Temporary add-ons are
removed when Firefox quits.

## License
[PolyForm Noncommercial 1.0.0](LICENSE.md): use, change and share it freely, but not commercially.
