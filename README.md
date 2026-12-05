# Bots Sidebar

A BB sidebar where each agent is a bot with its own name, avatar, instructions and memory, and its conversations are grouped under it.

Fork of [tobi/bb-bots-sidebar](https://github.com/tobi/bb-bots-sidebar) (the upstream has no license file, so this fork adds none).

![Sidebar with bots, sections and conversations](docs/screenshots/sidebar.png)

## What it does

- Bots are identities, not projects: private SOUL, memory and settings live in the plugin database and reach the agent through its context and the `bot_read_state` / `bot_update_state` tools.
- Conversations nest under their bot, can be reordered by dragging, and leave the list when completed (auto-complete after 72 h idle, optional auto-archive).
- The thread Info tab shows which bot a conversation belongs to, lets you change it (or pick "No bot"), and previews the prompt additions the bot injects.
- Memory is capped at 3000 characters. Facts are dated lines, and a memory read asks the bot to consolidate once it is 80% full.

| Edit bot | Memory limit |
| --- | --- |
| ![Edit bot](docs/screenshots/bot-editor.png) | ![Memory limit](docs/screenshots/bot-memory-limit.png) |

All screenshots use synthetic data.

## Install

```sh
git clone <this repo> && cd bb-plugin-bots-sidebar
npm ci && npm run typecheck && npm test
bb plugin build && bb plugin install . --yes
```

Needs BB 0.42+ and Node 24.

## Settings

| Setting | Default | Effect |
| --- | --- | --- |
| Show Chats panel | off | lists unassigned conversations below the bots |
| Auto-complete idle conversations | on | hides a conversation after N idle hours (default 72) |
| Auto-archive completed | off | archives a completed conversation after N days |

## More

Full behaviour, state tools, RPC and the sidebar contract: [docs/reference.md](docs/reference.md). Third-party notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
