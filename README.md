# Hide Like Notifications for YouTube

A small Chrome extension that hides the **"You got N likes"** notifications on YouTube and leaves them out of the number on the notification bell.

Notifications that actually matter, such as **replies to your comments**, **new comments**, and uploads from channels you follow, stay exactly where they were.

> **Disclaimer:** Features are turned off by default - explore the extension's Popup and enable the ones you need. After installation, reload all YouTube pages!

> Not affiliated with, endorsed by, or connected to YouTube or Google in any way. "YouTube" is a trademark of Google LLC and is used here only to describe what this extension works with.

---

## What it does

- **Removes like notifications from the bell menu.** Any notification YouTube marks as a "like" notification is removed before the list is shown. This works in any YouTube language.
- **Corrects the bell number.** The red badge only counts notifications that are *not* likes. If you have 12 new notifications and 10 of them are likes, the badge shows 2.

Both are **off by default**. Click the extension's icon on a YouTube tab and turn on **Hide like notifications**, or choose **Hide all like notifications** from the ⋮ menu of any like notification in the bell. While hiding is off, the extension leaves YouTube's notifications and bell number as they are and makes no background requests. It only adds that one ⋮ menu option to like notifications; if YouTube changes how its menus are built, the option simply doesn't appear and YouTube's menu works as before.

That's all. There's no options page, no account, and no tracking. Besides that one switch, the small popup only shows how many extension errors happened, with a button to report them.

## What it does NOT do

- **It doesn't collect anything.** No analytics, no telemetry, no usage stats.
- **It doesn't send your data anywhere.** The extension has no server. Nothing is sent to the developer or to any third party. The popup's **Report an issue** button only opens a pre-filled bug report on GitHub in a new tab; nothing is sent unless you review it and submit it there yourself.
- **It doesn't touch videos, ads, playback, comments, or your account settings.**
- **It doesn't read your passwords, cookies, history, or other sites.** It only runs on `www.youtube.com`.
- **It doesn't ask for any special Chrome permissions.** Check `manifest.json`: there's no `permissions` entry. It doesn't use `tabs`, `storage`, `cookies`, `webRequest`, or anything similar.

## How it works (for the curious)

Everything happens inside your own browser, on youtube.com, using data YouTube already sends to your browser.

1. **Hiding the notifications.** When YouTube loads your notification list, each notification includes a field that identifies its type. Like notifications are marked `"iconType": "LIKE"`. The extension removes those entries from the list before YouTube displays it.

2. **The ⋮ menu option.** YouTube builds each notification's ⋮ menu from the same notification list. The extension copies the menu's own **Hide this notification** entry, gives it the new text and places it right below that entry, so YouTube shows it like its other entries. When you choose it, YouTube removes that notification from the list and sends a "record interactions" request; the extension recognises that request, answers it in your browser instead of sending it to YouTube, and turns on **Hide like notifications**. YouTube may still send its own usual click-tracking log to youtube.com, as it does for any menu click.

3. **Fixing the bell number.** YouTube asks its server for the bell count, and the server only returns a number, not which notifications it's counting. To work out how many of those are not likes, the extension:
   - remembers **the time you last opened the bell**, stored in your browser's `localStorage` for youtube.com.
   - when YouTube reports new notifications, it loads your notification list **from youtube.com**, the same request YouTube makes when you click the bell, and counts the non-like notifications sent since that time.
   - replaces the number before YouTube displays it.

The only network requests the extension makes go to `youtube.com` itself, using your existing YouTube session, exactly like the YouTube page does. No other domains are contacted.

### What gets stored

Four values in youtube.com's `localStorage`, on your computer only:

| Key | What it is |
| --- | --- |
| `yt-hln:lastOpenedAt` | The time you last opened the notification bell |
| `yt-hln:count` | The last bell number the extension calculated |
| `yt-hln:hideLikes` | Whether **Hide like notifications** is turned on, in the popup or with the ⋮ menu option (`on` or `off`; missing means off) |
| `yt-hln:errors` | The extension's last 20 errors (time and the `[YT-HLN]` error text), so you can report them. Emptied by **Clear errors** in the popup. |

You can delete them at any time by clearing site data for youtube.com.

## Installation

The extension isn't on the Chrome Web Store (yet), so you install it manually:

1. Download the latest `.zip` from the **Releases** page of this repository and unzip it.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right corner).
4. Click **Load unpacked** and select the unzipped `yt-hide-like-notifications` folder.
5. Reload any open YouTube tabs.
6. On a YouTube tab, click the extension's icon and turn on **Hide like notifications**. (Pin the extension from Chrome's puzzle-piece menu to keep the icon visible.)

**Updating:** download the new release, replace the old folder, then click the reload icon on the extension's card in `chrome://extensions`.

**Uninstalling:** click **Remove** on the extension's card in `chrome://extensions`.

## Known limitations

- **The ⋮ menu option is always in English** ("Hide all like notifications"), even when YouTube's menu is in another language. It may be translated later if users ask for it.
- **It may affect your notification "seen" status on other devices** (only while **Hide like notifications** is on). To calculate the bell number, the extension loads your notification list in the background. YouTube may treat that as you having opened the bell, so the badge on your phone or other devices could clear without you opening it there.
- **Opening the bell on another device isn't detected.** If you check your notifications on your phone, the desktop badge may keep showing the old number until you open the bell on desktop once. It never shows more than YouTube's own number, though.
- **The bell number may not update while a page stays open** if YouTube changes the badge without asking its server for a new count. Reloading the page fixes it. The same applies right after turning **Hide like notifications** on or off: it takes effect the next time the bell updates or you open it.
- **YouTube changes its site often.** If YouTube changes how notifications work, the extension may stop working until it's updated. If anything goes wrong, YouTube's original notifications and bell number come through unchanged, and the extension logs an error (see Troubleshooting). The extension never blocks or breaks the page: if loading your notification list takes longer than 5 seconds, it gives up and YouTube's own bell number is shown.
- **Desktop Chrome only** (`www.youtube.com`). Not the YouTube mobile site or apps.

## Files

All files are in `src/`.

| File | Purpose |
| --- | --- |
| `manifest.json` | Extension definition (Manifest V3). Runs only on `https://www.youtube.com/*`. |
| `interceptors/fetch-interceptor.js` | Catches YouTube's notification list and bell count before the page shows them. |
| `services/notifications-parser.js` | Finds like notifications in YouTube's data and removes them. |
| `services/notification-menu.js` | Adds **Hide all like notifications** to the ⋮ menu of like notifications, and recognises when it's chosen. |
| `services/bell-counter.js` | Works out the corrected bell number. |
| `services/youtube-api.js` | Loads your notification list from youtube.com, the same request the bell makes. |
| `services/storage.js` | Saves the bell values and the **Hide like notifications** setting listed under "What gets stored". |
| `services/logger.js` | Writes the `[YT-HLN]` lines to the DevTools console, and passes errors on to the popup. |
| `bridge/settings-relay.js` | Saves the popup's **Hide like notifications** switch in youtube.com's `localStorage`, where the page scripts read it. |
| `bridge/error-relay.js` | Saves the extension's errors for the popup (the page scripts can't talk to the extension directly). |
| `background/error-badge.js` | Shows a red **!** on the extension's icon while extension errors are saved. |
| `popup/` | The popup: the **Hide like notifications** switch, the number of extension errors, **Report an issue** and **Clear errors**. |

The whole extension is a few hundred lines of plain JavaScript with no dependencies and no build step. You're encouraged to read it before installing.

## Troubleshooting

Open DevTools on YouTube (`F12` → **Console**) and filter by `[YT-HLN]`. The extension logs each step, for example:

```
[YT-HLN] bell: YouTube says 12, showing 2
[YT-HLN] removed 8 like notification(s) from the list
```

Errors show in red and are always logged. Each one means the extension stepped aside and YouTube's original data was used. A slow or dropped connection only shows a yellow `[YT-HLN]` warning: the next bell update fixes it, so it isn't saved or reported. A red **!** on the extension's icon means extension errors were saved: click the icon to report or clear them. YouTube keeps working normally either way.

If YouTube misbehaves, turn the extension off in `chrome://extensions` and **reload the YouTube tab**. Tabs that were already open keep the extension running until they're reloaded.

**Red errors that mention `fetch-interceptor.js`** but don't start with `[YT-HLN]` (for example `googlevideo.com/videoplayback … 403` or a blocked `google.com/pagead` request) are YouTube's own requests failing, not the extension's. The extension sits in front of every request the page makes, so Chrome names its file as the last script before the request. It passes those requests through untouched; the only request it answers itself, in your browser, is the click on its own **Hide all like notifications** menu option. Turn the extension off and reload: the same errors stay, now pointing to YouTube's own scripts.

**Reporting a problem:** click the extension's icon, then **Report an issue**. It opens a bug report on GitHub with the extension version, Chrome version and saved extension errors already filled in, for you to review. You can also [open a bug report](https://github.com/FacundoSoler/hide-like-notifications-for-youtube/issues/new?template=bug_report.yml) directly and paste the `[YT-HLN]` lines. Please remove anything personal before submitting.

## Development

The extension itself has no dependencies. The tests use [Vitest](https://vitest.dev/), a development-only tool that is never part of the extension:

```
npm install
npm test
```

The tests load the files in `src/` in the order `manifest.json` lists them, against a fake youtube.com (`test/helpers/`). GitHub Actions runs them on every pull request.

## Disclaimer

This is an independent hobby project, provided **as is**, without warranty of any kind. It modifies how YouTube's notifications are displayed in your own browser. Use it at your own discretion.
