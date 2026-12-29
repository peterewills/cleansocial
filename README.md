# CleanSocial

Three sideloaded iPhone apps (CleanFB, CleanIG and CleanYT) that show the Facebook,
Instagram and YouTube mobile sites without reels, Shorts or ads. Instagram also drops suggested and AI-labelled posts.

Facebook opens on the Friends feed, with a bottom bar for Friends, Events, Messages,
Notifications and Marketplace.

## Block lists
Optional, git-ignored text files, one entry per line (`#` starts a comment). Rebuild after editing.

- `CleanSocial/blocked-instagram.txt`: usernames to hide from the feed
- `CleanSocial/blocked-marketplace.txt`: title words that hide a Marketplace listing

## Install
1. Install Xcode and add your Apple ID under Settings > Accounts.
2. Open `CleanSocial.xcodeproj`. For each of the three targets, under Signing &
   Capabilities, pick your Team and change the Bundle Identifier to something unique.
3. Plug in your iPhone, select it at the top, then pick each scheme in turn and press Run.
   Turn on Developer Mode if asked.

With a free Apple ID the apps expire after 7 days (run them again to renew), and only three
sideloaded apps can be installed at once.

The shared code is in `CleanSocial/`; each app's site and icon are in `Apps/`.

No icons are included. To add one, save a 1024x1024 PNG as
`Apps/<name>/Assets.xcassets/AppIcon.appiconset/icon.png` (git ignores it).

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
