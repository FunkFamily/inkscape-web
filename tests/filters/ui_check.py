#!/usr/bin/env python3
"""Drive the Filter Editor in the browser and save screenshots."""
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path("/tmp/filter-ui")
OUT.mkdir(parents=True, exist_ok=True)
MEDIA = Path("/cursor/stores/bc-db2eef8b-fede-53e9-962e-b234e7b7ecec/media")
MEDIA.mkdir(parents=True, exist_ok=True)


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1400, "height": 900})
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.goto("http://127.0.0.1:8080/", wait_until="networkidle")
        page.wait_for_function("() => window.InkEditor && window.InkFilters")
        page.evaluate("() => localStorage.clear()")
        page.reload(wait_until="networkidle")
        page.wait_for_function("() => window.InkEditor && window.InkEngine")
        page.wait_for_timeout(400)

        # Draw a rectangle.
        page.click('[data-tool="rect"]')
        canvas = page.locator("#gpu-canvas")
        box = canvas.bounding_box()
        page.mouse.move(box["x"] + 180, box["y"] + 160)
        page.mouse.down()
        page.mouse.move(box["x"] + 340, box["y"] + 280)
        page.mouse.up()
        page.wait_for_timeout(300)

        # Open Filter Editor from the Filters menu.
        page.click('[data-menu="filters"]')
        page.locator("#menu-panel button").filter(has_text="Filter Editor").first.click()
        page.wait_for_selector("#fe-new")
        page.click("#fe-new")
        page.wait_for_timeout(200)
        page.select_option("#fe-add-type", "feGaussianBlur")
        page.click("#fe-add-prim")
        page.wait_for_timeout(300)
        page.locator("#fe-params input").nth(2).fill("6")
        page.locator("#fe-params input").nth(2).dispatch_event("change")
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "filter-editor-blur.png"), full_page=True)
        page.screenshot(path=str(MEDIA / "filter-editor-blur.png"), full_page=True)

        svg = page.evaluate("() => InkEngine.saveSvg()")
        (OUT / "editor-blur.svg").write_text(svg)
        assert "feGaussianBlur" in svg, svg
        assert "filter" in svg

        # Filter Gallery: apply Inset.
        page.click('[data-menu="filters"]')
        page.locator("#menu-panel button").filter(has_text="Filter Gallery").first.click()
        page.wait_for_selector("#fg-search")
        page.fill("#fg-search", "Inset")
        page.wait_for_timeout(200)
        page.locator("#fg-list li", has_text="Inset").first.click()
        page.click("#fg-apply")
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / "filter-gallery-inset.png"), full_page=True)
        page.screenshot(path=str(MEDIA / "filter-gallery-inset.png"), full_page=True)
        svg = page.evaluate("() => InkEngine.saveSvg()")
        (OUT / "editor-inset.svg").write_text(svg)
        assert "Inset" in svg and "feMorphology" in svg, svg

        # Remove filters.
        page.click('[data-menu="filters"]')
        page.locator("#menu-panel button").filter(has_text="Remove Filters").first.click()
        page.wait_for_timeout(300)
        svg = page.evaluate("() => InkEngine.saveSvg()")
        (OUT / "editor-nofilter.svg").write_text(svg)
        body = svg.split("</defs>", 1)[-1]
        assert "filter:url(" not in body and 'filter="' not in body and 'filter=""' not in svg
        page.screenshot(path=str(OUT / "filter-removed.png"), full_page=True)
        page.screenshot(path=str(MEDIA / "filter-removed.png"), full_page=True)

        # Dialog close-up of Filter Editor.
        page.click('[data-menu="filters"]')
        page.locator("#menu-panel button").filter(has_text="Filter Editor").first.click()
        page.wait_for_timeout(200)
        page.locator("#dock").screenshot(path=str(MEDIA / "filter-editor-dialog.png"))
        page.locator("#dock").screenshot(path=str(OUT / "filter-editor-dialog.png"))

        browser.close()
        if errors:
            raise SystemExit("page errors: " + " | ".join(errors))
        print("ui ok")


if __name__ == "__main__":
    main()
