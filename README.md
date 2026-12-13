<h1 align="center">StalklyProfile</h1>

<p align="center"><strong>Stalkly stats right inside Discord profiles.</strong></p>

<p align="center">
  <a href="https://stalkly.app"><img alt="Stalkly dashboard" src="https://img.shields.io/badge/Stalkly-Dashboard-f472b6?style=for-the-badge"></a>
  <a href="https://vencord.dev"><img alt="Vencord userplugin" src="https://img.shields.io/badge/Vencord-Userplugin-a78bfa?style=for-the-badge"></a>
  <a href="#license"><img alt="GPL-3.0-or-later" src="https://img.shields.io/badge/License-GPL--3.0%2B-475569?style=for-the-badge"></a>
</p>

<p align="center"><a href="#install-on-windows">Install on Windows</a> · <a href="#explore-a-profile">Explore a profile</a> · <a href="#settings">Settings</a></p>

## Screenshots

| Profile overview | Activity patterns |
| --- | --- |
| [![Stalkly profile overview showing message totals, voice time, activity streak, and hourly activity](images/moment-profile-overview.png)](images/moment-profile-overview.png) | [![Stalkly activity view showing hourly message and voice charts](images/moment-activity-patterns.png)](images/moment-activity-patterns.png) |

Profile and activity screenshots for **@m0mt**.

## Explore a profile

Open the **Stalkly** tab in a full profile, choose **View Stalkly profile** from a user’s context menu, or click **Stalkly** in the profile popout or DM sidebar.

| Section | What you can see |
| --- | --- |
| **Overview** | Messages, voice time, XP, streak, server rank, and badges |
| **Servers** | Tracked servers and per-server activity |
| **Activity** | Hourly and weekly patterns, a date-filtered timeline, and device presence |
| **Interactions** | Top text and voice channels, frequent reply contacts, and shared voice time |
| **Moderation** | Moderation records available to Partner API keys |

The API enforces profile and section visibility. Free API keys can view their own Stalkly profile.

## Install on Windows

Install [Git](https://git-scm.com/downloads), [Node.js 22+](https://nodejs.org/en/download), and [pnpm](https://pnpm.io/installation). Open PowerShell and run:

```powershell
git clone https://github.com/Stalkly/vencord-plugin.git
cd vencord-plugin
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\install.ps1
```

Select **Stable**, **PTB**, **Canary**, or **Auto-detect**. The installer updates or clones Vencord in `%USERPROFILE%\Desktop\Vencord` by default, copies the plugin, and builds and installs Vencord for the selected Discord client.

1. Quit Discord from the system tray and reopen it.
2. Open **User Settings → Vencord → Plugins**, then enable **StalklyProfile**.
3. Paste a personal [Stalkly API key](https://stalkly.app/dashboard/api) into the plugin settings, then select **Check connection**. Approve the Vencord prompt to connect to `stalkly.app` if it appears.

<details>
<summary>Use an existing Vencord checkout or another operating system</summary>

On Windows, pass your source directory to the installer:

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File .\install.ps1 -VencordDir "C:\Projects\Vencord" -Branch stable
```

For manual installation, place this repository’s `src/userplugins/stalklyProfile` folder at the same path in your Vencord source checkout. When updating an older copy, remove the obsolete `settings.ts` from that plugin folder so Vencord resolves `settings.tsx`.

From the Vencord checkout, run:

```sh
pnpm install --frozen-lockfile
pnpm build --dev
pnpm inject
```

See the [Vencord custom plugin guide](https://docs.vencord.dev/installing/custom-plugins/) for setup details.

</details>

## Settings

| Setting | Default | What it controls |
| --- | --- | --- |
| `apiKey` | Empty | Personal key used to fetch profiles. **Check connection** shows your tier and available quota. |
| `scopeToGuild` | On | Use the selected server for the profile summary when server-scoped stats are available. |
| `showBadges` | On | Display Stalkly badges beside the profile handle. |

## Update

Run `git pull --ff-only` inside the plugin repository, re-run the installer, and restart Discord. For manual installations, copy the updated plugin folder and rebuild Vencord.

## License

GPL-3.0-or-later. Plugin developed by [xrenata](https://github.com/xrenata).
