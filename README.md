# Inkscape Web + Vector MCP

This project is meant to become desktop Inkscape running in a web browser, plus an MCP server for agents that cannot open a browser.

It is based on [Inkscape](https://inkscape.org/), the free desktop vector editor. Inkscape is a trademark of its owners. This project is not the official Inkscape application.

## What is in this repository right now

This pull request is the plan only:

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — how the browser app and MCP server should be built
- [`docs/PARITY.md`](docs/PARITY.md) — the checklist of Inkscape tools, dialogs, menus, shortcuts, actions, and export formats
- [`docs/WINDOW-SYSTEM.md`](docs/WINDOW-SYSTEM.md) — how desktop windows work, and which browser window system this project should use
- The GPL license Inkscape-derived work must use
- Credit to Inkscape

The full Inkscape-in-the-browser app is **not built yet**. A separate open pull request has a simplified drawing page. That page is not the finished product.

## How to read the plan

1. Open [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the approach and the order of later work.
2. Open [`docs/PARITY.md`](docs/PARITY.md) to see each Inkscape feature and whether it is done.
3. Open [`docs/WINDOW-SYSTEM.md`](docs/WINDOW-SYSTEM.md) for the window-system finding. Start with the plain-English section at the top.

There is nothing to install from this pull request.

## License

Inkscape’s own `COPYING` file says that most of its source is GNU GPL version 2 or later, and that a complete Inkscape program is covered by GNU GPL version 3 or later.

This repository is licensed under the **GNU General Public License, version 3 or later**. The full license text is in [`LICENSE`](LICENSE).

If later work copies or adapts Inkscape source, those files must keep Inkscape’s copyright notices and stay under the GPL.

## Credit

Inkscape is developed by the Inkscape project: [https://inkscape.org/](https://inkscape.org/)  
Source: [https://gitlab.com/inkscape/inkscape](https://gitlab.com/inkscape/inkscape)
