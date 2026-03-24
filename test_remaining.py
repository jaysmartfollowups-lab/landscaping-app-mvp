"""Run tests 2-5 - scroll to result before screenshotting."""
import os, time
from playwright.sync_api import sync_playwright

APP_URL = "http://localhost:3001"
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "test_results")

TESTS = [
    {"name": "02_cottage_garden",  "img": "img_02.jpg", "idx": 1},
    {"name": "03_modern_minimal",  "img": "img_03.jpg", "idx": 3},
    {"name": "04_decking_hot_tub", "img": "img_04.jpg", "idx": 2},
    {"name": "05_lawn_makeover",   "img": "img_05.jpg", "idx": 4},
]

def run_test(page, test):
    img_path = os.path.join(OUTPUT_DIR, test["img"])
    print("[%s] starting..." % test["name"])

    page.goto(APP_URL)
    page.wait_for_load_state("networkidle")
    time.sleep(1)
    page.evaluate("localStorage.clear()")

    # Upload — screenshot the uploaded image as "before"
    page.locator('input[type="file"]').set_input_files(img_path)
    time.sleep(2)
    # Scroll to top and screenshot the uploaded photo
    page.evaluate("window.scrollTo(0, 0)")
    page.screenshot(path=os.path.join(OUTPUT_DIR, "%s_before.png" % test["name"]))

    # Click preset
    page.locator('.grid.grid-cols-2 button').nth(test["idx"]).click()
    time.sleep(0.5)

    # Generate
    page.get_by_role("button", name="Generate My Vision").click()
    print("  Generating... (up to 150s)")

    try:
        page.wait_for_selector("text=Your Transformation", timeout=150000)
        time.sleep(2)

        # Scroll the result section into view
        result_section = page.locator("text=Your Transformation").first
        result_section.scroll_into_view_if_needed()
        time.sleep(0.5)

        # Screenshot the result section
        result_path = os.path.join(OUTPUT_DIR, "%s_result.png" % test["name"])
        page.screenshot(path=result_path)
        print("  DONE: %s" % result_path)
        return True
    except Exception as e:
        print("  FAILED: %s" % str(e)[:100])
        page.screenshot(path=os.path.join(OUTPUT_DIR, "%s_error.png" % test["name"]))
        try:
            err = page.locator('[style*="fca5a5"]').inner_text()
            print("  App error: %s" % err)
        except Exception:
            pass
        return False

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False)
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    page = ctx.new_page()

    passed = 0
    for test in TESTS:
        if run_test(page, test):
            passed += 1

    browser.close()

print("Results: %d/4 passed" % passed)
