# Habits

A small habit tracker you can install on your phone. It works offline, and your data stays in the phone's local storage: no account, no server.

- Tap the circle to check off a habit; tap a day at the top to fill in the past week
- Schedule each habit for every day, Mon–Fri, or any mix of weekdays; days off never break a streak
- **Results** shows how each week went: a week is a success when every scheduled day is done (weeks run Monday to Sunday)
- Tap a habit for streaks and an 18-week history, or to edit or delete it
- `⋯` saves or restores a backup file

## Install on a phone

Open the hosted (HTTPS) URL, then:

- **iPhone (Safari):** Share → Add to Home Screen
- **Android (Chrome):** ⋮ → Add to Home screen → Install

On iPhone, the installed app and the Safari tab keep separate data, so install first and add habits there.

## Develop

Plain HTML, CSS and JavaScript, with no build step or dependencies.

```sh
npm start      # http://localhost:8080
npm test       # date, streak and backup logic
npm run icons  # regenerate the icons
```

Any static host works. If you add a file the app needs, list it in `ASSETS` in `sw.js` and bump the cache version.
