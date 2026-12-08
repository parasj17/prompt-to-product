# Week 2: Build projects (BSERC GenAI Internship)

All 17 projects. Everything works offline, with no login and no paid API.

| # | Project | Section | Folder | How to run |
|---|---|---|---|---|
| 1 | PDF Studio (29 tools) | A · Web tools | `01-pdf-studio/` | Open `index.html` |
| 2 | Form Photo Fixer | A · Web tools | `02-form-photo-fixer/` | Open `index.html` |
| 3 | Resume Builder | A · Web tools | `03-resume-builder/` | Open `index.html` → Export PDF → "Save as PDF" |
| 4 | CBT Mock Test Engine | A · Web tools | `04-cbt-mock-test/` | Open `index.html`, then load `questions-*.json` |
| 5 | Scribbly Notes | A · Web tools | `05-scribbly-notes/` | Open `index.html` |
| 6 | Reel Monster (Android) | B · Phone apps | `06-reel-monster/` | Build the APK (see below) |
| 7 | Bill Book | B · Phone apps | `07-bill-book/` | Installable web app (see below) |
| 8 | Auto Rally | B · Phone games | `08-auto-rally/` | Installable web app (see below) |
| 9 | YouTube Focus Board | C · Chrome extension | `09-youtube-focus-board/` | Load unpacked |
| 10 | Job Clipper | C · Chrome extension | `10-job-clipper/` | Load unpacked |
| 11 | Circle to Fix | C · Chrome extension | `11-circle-to-fix/` | Load unpacked, then press Ctrl+Shift+Y on any page |
| 12 | Chat Saver | C · Chrome extension | `12-chat-saver/` | Load unpacked (ChatGPT, Claude, Gemini, DeepSeek) |
| 13 | Style Spy | C · Chrome extension | `13-style-spy/` | Load unpacked |
| 14 | Tab Goblin | C · Chrome extension | `14-tab-goblin/` | Load unpacked |
| 15 | One-Minute Reel Cut | D · Video | `15-reel-cut/` | `setup.ps1`, then `node reelcut.js video.mp4` |
| 16 | /viva skill | D · Skills | `16-viva-skill/` | Copy into your skills folder |
| 17 | Same Page, New Design | D · Design | `17-same-page-new-design/` | Open `before.html` and `after.html` |

## Notes on the tougher ones
- **PDF Studio:** pdf-lib and pdf.js are stored in `lib/`, so it works with Wi-Fi off. Redacted pages are flattened into images when you save, so the hidden text is really gone and can't be selected or searched. Compress shows the size before and after. Not built: password lock and OCR (the "go further" extras).
- **CBT Mock Test:** answers, marks and the timer's end time are saved after every click, so a refresh resumes exactly where you were. A second question file (`questions-gk.json`, with different marking) works with no code change.
- **Scribbly Notes:** the 3 handwriting fonts (SIL Open Font License, from Google Fonts) are embedded in `fonts.js`, so they work offline even when you open the file directly.

## Build the Android app (Reel Monster)
```powershell
cd 06-reel-monster
powershell -ExecutionPolicy Bypass -File build.ps1            # downloads JDK + Android tools the first time (~1.5 GB)
powershell -ExecutionPolicy Bypass -File build.ps1 -Install   # also installs on a USB-connected phone (USB debugging on)
```
Or copy `ReelMonster.apk` to the phone and open it (allow "install unknown apps").
On the phone: open the app → **1. Display over other apps** → choose a level → **Start the monster**.
For Level 2 (automatic counting), also turn on **Settings → Accessibility → Reel Monster**.
Level 2 guesses reels from Instagram/YouTube's scrolling. Test it over 20 reels and compare with your own count, because those apps change their screens often.

## Install the phone web apps (Bill Book, Auto Rally)
1. Put the repo on GitHub and turn on **Settings → Pages** (branch `main`, folder `/root`).
2. On your phone, open `https://<you>.github.io/<repo>/Week2/07-bill-book/` in Chrome.
3. Open the menu (⋮) and tap **Add to Home screen / Install app**. Open it once while online, and it works offline after that.

## Install a Chrome extension (projects 9–14)
1. Open `chrome://extensions` and switch on **Developer mode** (top right).
2. Click **Load unpacked** and choose the project folder (for example `10-job-clipper`).
3. Pin it from the puzzle-piece icon.

## Reel Cut (project 15)
Use only a video you filmed yourself.
```powershell
cd 15-reel-cut
powershell -ExecutionPolicy Bypass -File setup.ps1                     # ffmpeg + whisper.cpp + model (~250 MB, one time)
node reelcut.js C:\path\my-video.mp4 --title "Agents do the work"      # --cropx 0.3 moves the 9:16 frame left
```
It transcribes offline and shows the edit plan (silences, filler words, retakes, and anything over 60 s). It waits for your OK before cutting. Then it renders `reel.mp4` (1080×1920) with highlighted captions, a title card and audio fades. `captions.srt` is written alongside for the 20-line hand check. The 9:16 crop is a fixed position: centre by default, or set it with `--cropx`. It does not track your face.

## /viva skill (project 16)
Copy `16-viva-skill/viva` to `~/.claude/skills/viva` (on Windows: `C:\Users\<you>\.claude\skills\viva`).
Start a new session and type `/viva 16-viva-skill/sample-notes/thermo-notes.md`.
