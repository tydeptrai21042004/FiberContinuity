# Device test kit

Automated tests cannot replace a real phone. Record each session as video, and write "not run" where you did not test.

**Before you start:** `/api/health` on the site must answer `"ok":true`. Use the public test address only. Blur or crop any QR code and link before you publish a video.

## Results

Source: laptop. Companion: phone. Repeat the marked rows (⇄) with the phone as source.

| # | Step | Expected | Android Chrome | iPhone Safari |
| --- | --- | --- | --- | --- |
| 1 | Scan the QR on Wi-Fi ⇄ | Balance in 10 s | | |
| 2 | Phone on 4G, new link | Balance in 10 s | | |
| 3 | Switch Wi-Fi → 4G → Wi-Fi while connected | Synced again in 15 s each time | | |
| 4 | Airplane mode 30 s, then off | Balance hidden, then back | | |
| 5 | Lock the phone 2 min, unlock ⇄ | Synced again in 15 s, or "Source paused in background" while locked | | |
| 6 | Hide the source tab for 6 min | "Source in background" | | |
| 7 | Protect links, reload the source, restore ⇄ | Companion continues with the same link | | |
| 8 | Remember companion, reload, unlock | Synced again | | |
| 9 | Set the phone clock 2 min wrong, pair | Works | | |
| 10 | Revoke | Phone clears in 10 s | | |
| 11 | Wait 30 min | Link ends on both | | |

| | Android | iPhone |
| --- | --- | --- |
| Model, OS, browser version | | |
| Date, app version | | |
| Video link | | |

## Developer trial

Ask someone who has not seen the project. Give them only a link to [QUICKSTART](QUICKSTART.md). Do not help.

| | Result |
| --- | --- |
| Time to step 4 working | |
| Time to step 6 working | |
| Where they stopped or asked | |
