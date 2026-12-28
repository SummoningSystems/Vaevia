# Install on Windows

[Français](windows.md)

This page is for the machine that runs the server. A developer's machine that only connects to a server does not need it: the agent installs the CLI from `<server URL>/vaevia`.

Double-click `installer.cmd`, at the root of the repository. Its messages are in French for now; each line starts with `✓` (done), `–` (not applicable) or `✗` (failed). It:

1. checks Node 24 and Git, and offers `winget` if one is missing;
2. starts the server in the background on `http://127.0.0.1:8080`, or on the first free port up to 8099;
3. offers to start the server with Windows, to add the `vaevia` CLI to your `PATH` and, if `%USERPROFILE%\.claude` exists, to install the Claude Code shortcut;
4. opens the browser on the link that creates the admin account.

Its summary gives the sentence to tell your agent to connect a repository. Run it again at any time: it does not redo what is done.

## Options

From a command prompt:

| Command | Effect |
|---|---|
| `installer.cmd -Yes` | default answers, no questions |
| `installer.cmd -Port <n>` | another port |
| `installer.cmd -Data <folder>` | another data folder, for example the one of a server you already have (stop that server first) |
| `installer.cmd -Network` | listens on the network, for a team trial on a trusted network: plain HTTP, no firewall rule created. It stays in force at each start. To go back: `-Stop`, then `installer.cmd` without `-Network` |
| `installer.cmd -Stop`, `-Start` | stops or starts the server of this installation, never another one |
| `installer.cmd -Reconnect` | a new sign-in link for the admin (session expired, cookies deleted), opened in the browser |
| `installer.cmd -Restore <backup folder>` | stops the server, restores the backup, starts again; the previous data is kept next to it |
| `installer.cmd -Uninstall` | stops the server, removes the startup shortcut, the `PATH` entry and the Claude Code shortcut it had added; **the data is kept**, and it says where |

An unknown option or an invalid `-Port` gives exit code 2.

## Good to know

- **Two servers never share a data folder.** If another server already uses the folder, the installer refuses it.
- **Claude Code shortcut.** It is a copy of [methode/integrations/claude/SKILL.md](../methode/integrations/claude/SKILL.md) in `%USERPROFILE%\.claude\skills\site-retours-outil\SKILL.md`, so that Claude Code recognises the connection sentence in a new repository. A different file already there is replaced only if you answer yes. Run `installer.cmd` again after each update of the tool to refresh it.
- **Data outside your profile** (for example `-Data D:\vaevia`): the installer warns you if other accounts of the machine can read the folder, and gives the `icacls` command that restricts it to your account. The file `lien-admin.txt` in it gives admin rights.
- **Where things are.** `%LOCALAPPDATA%\Vaevia\` holds the installation state, the log (`serveur.log`) and, by default, the data (`donnees`).
- **Update.** `git pull`, then `installer.cmd`: it backs up the data and offers to restart the server on the new code.
