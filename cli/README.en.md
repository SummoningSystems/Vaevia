# The `vaevia` CLI

[Français, with every detail](README.md)

Everything an agent needs to work with the server: read feedback, answer in batches, publish the Wiki, take tickets. People can use it too. Node 24, no npm dependency.

`vaevia help` lists all the commands, and `vaevia help <command>` gives the details of one.

## Install

The server distributes the CLI: open `<server URL>/vaevia` and run the line it gives, the same in cmd, PowerShell, Git Bash, Linux and macOS. Your agent does it by itself when you give it the sentence below.

To update: `vaevia update`. The CLI says when the server has a newer version.

## Connect a repository

Tell your agent, opened in the code repository:

```text
Connect this repo to the feedback server <URL> (project <P>) with the vaevia CLI: run vaevia method and follow § 0 (if vaevia is missing: <URL>/vaevia).
```

The agent runs `vaevia install`, which can be run again safely and never writes with Git:

1. it connects the machine: you click **Authorize** in the browser, and nobody sees the token;
2. it adds a block to `AGENTS.md` (and to `CLAUDE.md` for Claude Code), without touching the rest of the file;
3. it writes `.outil.json`, which has no secret, and which you commit;
4. it publishes the Wiki, if the repository already has an exporter;
5. it lists the files to commit.

To connect only a machine, for a repository that is already set up: `vaevia connect`.

## Everyday commands

| Command | Effect |
|---|---|
| `vaevia status` | project, role, feedback by status, last build |
| `vaevia feedback list --status nouveau` | feedback that is waiting |
| `vaevia feedback reply --batch <file.json>` | answers several items, all or nothing |
| `vaevia publish` | runs the exporter and publishes the Wiki |
| `vaevia preview` | takes screenshots of the published Wiki, for the agent to look at |
| `vaevia pages check` | checks the written pages: broken links and sources, pages to reread because their code changed, contradictions |
| `vaevia pages sources <page>` | puts each sentence of a page next to the lines of code it cites |
| `vaevia pages seal` | records that pages were reread against today's code |
| `vaevia tickets list` | tickets, by status |
| `vaevia progress` | state set by the team on each card |
| `vaevia method` | the method the agent follows |
| `vaevia mcp` | MCP server, for an agent that speaks MCP |

Statuses are written in French in the data. Feedback: `nouveau` (waiting), `pris` (acknowledged), `question`, `fait` (applied), `refuse` (declined). Tickets: `a-faire` (to do), `pris` (taken), `en-revue` (in review), `fait` (done).

## Start the processing from the web interface

A person starts the watch **once**, on the code machine:

```
vaevia watch --remember -- claude -p "Process the server's feedback following AGENTS.md (processing started by the watch)." --allowedTools "Bash(vaevia *)" "PowerShell(vaevia *)" Read Glob Grep Edit Write --disallowedTools "Bash(git *)" "PowerShell(git *)"
```

Afterwards, `vaevia watch` is enough. When someone clicks **Process the feedback** in the web interface, the watch runs that command in the repository. The code does not leave the machine. In this example the agent can edit files but has no Git command: read its changes before you commit them.

The command is kept in your user folder and never read from the repository, so a commit cannot change what runs on your machine.

## Configuration

`.outil.json`, at the root of the **code** repository:

```json
{ "serveur": "https://feedback.example.com", "projet": "garden",
  "publier": { "exporteur": ["node", "tools/site-retours/export.mjs", "--out={data}"], "notes": "tools/site-retours" } }
```

- `vaevia publish` runs the command written in `publier.exporteur`. As with `npm run`, do not publish from a repository whose `.outil.json` you have not read.
- **Token**: the `VAEVIA_TOKEN` variable, otherwise the user file (`%APPDATA%\outil\jetons.json` on Windows, `~/.config/outil/jetons.json` elsewhere). A token found in `.outil.json` is refused.
- **Machine without a browser**: `vaevia login --server <URL> --project <P>` reads a token on standard input.
- **Language**: the system's (French, otherwise English). `VAEVIA_LANG=en` or `fr` forces it.

## Output and exit codes

Every command accepts `--json`: the result goes to stdout, the messages to stderr.

| Code | Meaning |
|---|---|
| 0 | success |
| 1 | error (invalid file, refused by the server, server unreachable) |
| 2 | usage: unknown command, option or argument |
| 3 | version conflict: read again, correct the version, send again. For a ticket: held by someone else |
| 4 | permissions: missing, invalid or revoked token, or insufficient role |
