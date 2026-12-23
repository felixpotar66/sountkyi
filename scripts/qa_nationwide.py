"""Exercise a local production build in an isolated Chromium profile.

Optional browser check. Run with Python Playwright and Chromium installed.
The test uses a local field fixture and never sends messages to DeepSeek.
"""
import argparse

from playwright.sync_api import expect, sync_playwright


def run(port: int) -> None:
    base = f"http://127.0.0.1:{port}"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
        context = browser.new_context(viewport={"width": 1360, "height": 840})
        context.add_init_script("""
            localStorage.setItem("sountkyi-prefs", JSON.stringify({
              state:{locale:"en",localeExplicit:true,theme:"dark",uiScale:1},version:0
            }));
        """)
        page = context.new_page()
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        # Use the local forecast file for reproducible checks even if an
        # upstream weather service is offline or changes during the switch.
        forecasts = context.request.get(base + "/data/national/forecast.json").json()["locations"]
        page.route("**/api/outlook?place=*", lambda r: r.fulfill(
            json=forecasts[r.request.url.split("place=")[-1]]
        ))
        page.goto(base + "/farmer")
        expect(page.locator(".field-choices button")).to_have_count(15)
        page.wait_for_selector(".atlas-scene canvas, .atlas-fallback svg")
        page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=30000)
        page.locator(".field-choices button").filter(has_text="Shan").click()
        page.wait_for_url(base + "/farmer/draw?region=MM-17")
        page.wait_for_selector(".leaflet-container")
        page.select_option('select[aria-label="Zoom to district"]', "taunggyi-55")
        page.route("https://nominatim.openstreetmap.org/**", lambda r: r.fulfill(json=[
            {"lat": "20.785", "lon": "97.035", "display_name": "Taunggyi, Shan", "type": "town"}
        ]))
        page.route("**/api/nasa/**", lambda r: r.fulfill(status=503, body="{}"))
        page.fill("#place-search", "Taunggyi")
        page.press("#place-search", "Enter")
        page.locator(".search-results button").first.click()
        expect(page.locator(".map-add-center")).to_contain_text("Add point")
        page.wait_for_timeout(800)  # Let the Leaflet fly-to finish.
        box = page.locator(".leaflet-container").bounding_box()
        for x, y in [(-58, -53), (48, -54), (48, 55), (-60, 56)]:
            page.mouse.click(box["x"] + box["width"]/2 + x, box["y"] + box["height"]/2 + y)
        expect(page.locator(".field-presets strong")).to_contain_text("Taunggyi")
        page.locator(".draw-panel-actions .btn-primary").click()
        page.locator(".crop-card").first.click()
        page.locator(".setup-actions .btn-primary").click()
        page.locator(".water-grid label").first.click()
        page.locator(".priority-card").first.click()
        page.locator(".setup-actions .btn-primary").click()
        page.wait_for_selector("#district-outlook-title")
        expect(page.locator(".results-meta").first).to_contain_text("acres")
        saved = page.locator(".results-meta").first.inner_text()

        def evidence():
            brief = page.locator('[aria-labelledby="district-outlook-title"]')
            expect(brief).to_contain_text("Open-Meteo")
            expect(brief).to_contain_text("MMK")
            expect(brief).to_contain_text("Wildfire")
            # The field comparison can have different private inputs. Compare
            # the entire public portion once both refreshes have settled.
            page.wait_for_function("""() => ["shan","taunggyi-55"].every(
              key => localStorage.getItem("sountkyi:weather:v1:"+key))""")
            return brief.inner_text().split("Compare crops")[0].split()

        farmer = evidence()
        switch = page.locator('button[aria-label^="Switch workspace"]')
        switch.click()
        page.get_by_role("menuitem", name="Professional").click()
        page.wait_for_url(base + "/overview")
        district = page.locator('select[aria-label="District"]')
        expect(district).to_have_value("")
        expect(district.locator("optgroup option")).to_have_count(74)
        district.select_option("taunggyi-55")
        assert farmer == evidence(), "District figures differ"
        switch.click()
        page.get_by_role("menuitem", name="Farmer").click()
        page.wait_for_url(base + "/farmer")
        expect(page.locator(".field-choices button")).to_have_count(15)
        context.set_offline(True)
        page.close()
        page = context.new_page()
        page.goto(base + "/farmer/results")
        page.wait_for_selector("#district-outlook-title")
        assert page.locator(".results-meta").first.inner_text() == saved
        assert evidence() == farmer
        assert not errors, errors
        browser.close()
        print("Passed field drawing, planning, both mode switches, public figures and offline reopening.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=3100)
    run(parser.parse_args().port)
