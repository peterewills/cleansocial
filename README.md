# CleanSocial

A sideloaded iPhone app that shows the Facebook, Instagram and YouTube mobile sites
without reels, Shorts or ads. Instagram also drops suggested and AI-labelled posts.

Facebook opens on the Friends feed, with a bottom bar for Friends, Events, Messages,
Notifications and Marketplace. Marketplace listings are hidden by title words: edit
`MARKETPLACE_BLOCKED` near the top of `CleanSocial/filter.js`.

## Install
1. Install Xcode and add your Apple ID under Settings > Accounts.
2. Open `CleanSocial.xcodeproj`. Under Signing & Capabilities, pick your Team and change
   the Bundle Identifier to something unique.
3. Plug in your iPhone, select it at the top and press Run. Turn on Developer Mode if asked.

With a free Apple ID the app expires after 7 days; run it again to renew.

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
