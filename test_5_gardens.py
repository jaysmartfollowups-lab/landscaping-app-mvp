"""
Test the landscaping app with 5 different garden images.
Downloads sample garden photos, uploads each one, generates a transformation,
and saves before/after screenshots.
"""
import os
import time
import urllib.request
from playwright.sync_api import sync_playwright

APP_URL = "http://localhost:3001"
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "test_results")
os.makedirs(OUTPUT_DIR, exist_ok=True)

# 5 public domain garden images + style presets to test
TESTS = [
    {
        "name": "01_stone_patio",
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e5/Back_garden.jpg/800px-Back_garden.jpg",
        "preset_index": 0,  # Stone Patio
        "label": "Stone Patio",
    },
    {
        "name": "02_cottage_garden",
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/Allotment_garden_in_Wilanow.JPG/800px-Allotment_garden_in_Wilanow.JPG",
        "preset_index": 1,  # Cottage Garden
        "label": "Cottage Garden",
    },
    {
        "name": "03_modern_minimal",
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0a/House-backyard.jpg/800px-House-backyard.jpg",
        "preset_index": 3,  # Modern Minimal
        "label": "Modern Minimal",
    },
    {
        "name": "04_lawn_makeover",
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/24701-nature-natural-beauty.jpg/800px-24701-nature-natural-beauty.jpg",
        "preset_index": 4,  # Lawn Makeover
        "label": "Lawn Makeover",
    },
    {
        "name": "05_kitchen_garden",
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/37/Old_allotment_garden.jpg/800px-Old_allotment_garden.jpg",
        "preset_index": 5,  # Kitchen Garden
        "label": "Kitchen Garden",
    },
]

# Also use the existing test garden image as test 1
EXISTING_IMAGE = os.path.join(os.path.dirname(__file__), "..", "test_garden.jpg")

def download_image(url, path):
    """Download an image, return True on success."""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as response:
            with open(path, "wb") as f:
                f.write(response.read())
        size = os.path.getsize(path)
        print(f"  Downloaded {os.path.basename(path)} ({size} bytes)")
        return size > 5000
    except Exception as e:
        print(f"  Download failed: {e}")
        return False

def run_test(page, test, image_path):
    """Run a single garden transformation test."""
    name = test["name"]
    label = test["label"]
    print(f"\n{'='*50}")
    print(f"TEST: {name} — {label}")
    print(f"{'='*50}")

    # Navigate fresh
    page.goto(APP_URL)
    page.wait_for_load_state("networkidle")
    time.sleep(1)

    # Screenshot before state
    page.screenshot(path=os.path.join(OUTPUT_DIR, f"{name}_before_upload.png"))

    # Upload image via file input
    file_input = page.locator('input[type="file"]')
    file_input.set_input_files(image_path)
    print("  Image uploaded")
    time.sleep(1.5)

    # Screenshot after upload
    page.screenshot(path=os.path.join(OUTPUT_DIR, f"{name}_after_upload.png"))

    # Click the correct style preset (0-indexed grid buttons)
    preset_buttons = page.locator('button').filter(has_text=test["label"] if test["label"] != "Lawn Makeover" else "Lawn")
    try:
        preset_buttons.first.click()
        print(f"  Clicked preset: {label}")
    except Exception:
        # Fallback: click generate with whatever text is in prompt
        print(f"  Preset click failed, using direct grid index")
        grid_buttons = page.locator('.grid button')
        grid_buttons.nth(test["preset_index"]).click()
    time.sleep(0.5)

    # Click Generate
    generate_btn = page.locator('button', has_text="Generate My Vision")
    generate_btn.click()
    print("  Generation started — waiting up to 130s...")

    # Wait for result image to appear (slider section)
    try:
        page.wait_for_selector('text=Your Transformation', timeout=130000)
        print("  Generation complete!")
        time.sleep(1.5)
        # Screenshot the result
        result_path = os.path.join(OUTPUT_DIR, f"{name}_result.png")
        page.screenshot(path=result_path, full_page=False)
        print(f"  Screenshot saved: {result_path}")
        return True
    except Exception as e:
        print(f"  TIMEOUT or ERROR: {e}")
        page.screenshot(path=os.path.join(OUTPUT_DIR, f"{name}_error.png"))
        return False

def main():
    print(f"Output directory: {OUTPUT_DIR}")
    print(f"App URL: {APP_URL}")

    # Download images
    print("\n--- Downloading garden images ---")
    image_paths = []

    # Test 1: use existing test_garden.jpg if available
    if os.path.exists(EXISTING_IMAGE):
        dest = os.path.join(OUTPUT_DIR, "img_01.jpg")
        import shutil
        shutil.copy(EXISTING_IMAGE, dest)
        image_paths.append(dest)
        print(f"  Copied existing test_garden.jpg as img_01.jpg")
    else:
        path = os.path.join(OUTPUT_DIR, "img_01.jpg")
        if download_image(TESTS[0]["url"], path):
            image_paths.append(path)
        else:
            image_paths.append(None)

    for i, test in enumerate(TESTS[1:], start=2):
        path = os.path.join(OUTPUT_DIR, f"img_0{i}.jpg")
        if download_image(test["url"], path):
            image_paths.append(path)
        else:
            image_paths.append(None)

    # Run Playwright tests
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)  # headless=False so we can see it
        context = browser.new_context(viewport={"width": 390, "height": 844})  # iPhone size
        page = context.new_page()

        for i, (test, img_path) in enumerate(zip(TESTS, image_paths)):
            if img_path is None or not os.path.exists(img_path):
                print(f"\nSKIPPING {test['name']} — image not available")
                results.append({"name": test["name"], "success": False, "reason": "no image"})
                continue

            success = run_test(page, test, img_path)
            results.append({"name": test["name"], "label": test["label"], "success": success})

        browser.close()

    # Summary
    print("\n" + "="*50)
    print("TEST SUMMARY")
    print("="*50)
    for r in results:
        status = "PASS" if r.get("success") else "FAIL"
        print(f"  [{status}] {r.get('name','?')} — {r.get('label','?')}")
    print(f"\nScreenshots saved to: {OUTPUT_DIR}")

if __name__ == "__main__":
    main()
