"""A bot plays the whole game in headless Chrome to check that every level can be finished.

Start a server in the game folder (python3 -m http.server 8766), then run python3 test/playthrough.py.
Rendering is switched off for speed (window.__debug.noRender): this checks the game logic, not the picture.
"""
import json
import sys
import time

from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8766/"


def state(page):
    return page.evaluate("""() => { const s = window.__game(); return { state: s.state, level: s.level,
      score: s.score, sweets: s.sweets, mice: s.mice, king: s.king && s.king.crowns, wave: s.wave }; }""")


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 960, "height": 540})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_timeout(1500)
    page.evaluate("window.__debug.noRender = true")
    page.evaluate("window.__debug.noStory = true")
    page.click("#btn-play")
    start = time.time()
    levels = []
    while time.time() - start < 600:
        s = state(page)
        if s["state"] == "levelEnd":
            levels.append({"level": s["level"] + 1, "seconds": round(time.time() - start), "score": s["score"], "sweets": s["sweets"]})
            page.click("#btn-next")
            continue
        if s["state"] == "over":
            break
        boss = s["level"] == 2
        if boss and s["king"] == 7:
            page.keyboard.press("KeyS")
        page.keyboard.down("ArrowLeft"); page.wait_for_timeout(1200 if boss else 500); page.keyboard.up("ArrowLeft")
        page.keyboard.down("Space"); page.keyboard.down("ArrowRight")
        if boss:  # keep rolling until the ball is big enough for a crown
            for _ in range(16):
                page.wait_for_timeout(250)
                if page.evaluate("(window.__game().balls.find(b => b.held) || {}).r || 0") >= 28:
                    break
        else:
            page.wait_for_timeout(1000)
        page.keyboard.up("ArrowRight"); page.keyboard.up("Space")
        for _ in range(3):
            page.keyboard.press("KeyE")
            page.wait_for_timeout(250)
        page.keyboard.press("KeyQ")
    final = state(page)
    print(json.dumps({"final": final, "levels": levels, "total_seconds": round(time.time() - start), "errors": errors}, ensure_ascii=False))
    browser.close()
