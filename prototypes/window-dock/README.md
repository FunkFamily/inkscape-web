# Window dock prototype

This is a small layout spike for the browser window system. It is not the Inkscape editor and it is not the drawing canvas.

It shows:

- a menu bar, tool-options bar, left toolbox, canvas placeholder, right dialog dock, and status bar
- docked dialogs with tabs
- dragging a dialog out of the dock so it floats
- dropping a floating dialog back on the dock

## How to try it

From the repository root:

```bash
python3 -m http.server 8088 --directory prototypes/window-dock
```

Then open http://127.0.0.1:8088/ in a browser.

1. Click the **Layers and Objects** tab.
2. Drag that tab left, off the dock. The dialog should float.
3. Drag the floating window back onto the right dock. It should attach again.
4. Open **Object → Align and Distribute** to add another docked dialog.
