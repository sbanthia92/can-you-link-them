"""Send an iPhone build to App Review using the App Store Connect API.

Started by hand from the "Release to App Store" workflow, never on a merge.
Steps: find the build, make (or reuse) the App Store version, set What's New,
optionally replace the iPhone screenshots, attach the build, then submit for
review (skipped on a dry run).
"""
import glob
import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

import jwt
from PIL import Image

API = "https://api.appstoreconnect.apple.com/v1"
SCREENSHOTS = "apps/web/appstore/screenshots/*.png"
BUNDLE_ID = "com.fiveasidelink.app"
EDITABLE = {"PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY"}


def token():
    now = int(time.time())
    return jwt.encode(
        {"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 15 * 60, "aud": "appstoreconnect-v1"},
        os.environ["ASC_KEY_P8"],
        algorithm="ES256",
        headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"},
    )


def call(method, path, body=None):
    url = path if path.startswith("http") else API + path
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body else None)
    req.add_header("Authorization", "Bearer " + token())
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        sys.exit(f"Apple said no to {method} {path}: {e.code}\n{e.read().decode()[:2000]}")


def check_text(whats_new):
    if not whats_new.strip():
        sys.exit("What's New is empty.")
    if len(whats_new) > 4000:
        sys.exit("What's New is over 4000 characters.")
    if re.search("[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF]", whats_new):
        sys.exit("What's New has an emoji. App Store text must not have emoji.")


def find_build(app_id, version, build):
    q = f"/builds?filter[app]={app_id}&filter[preReleaseVersion.version]={version}&sort=-uploadedDate&limit=1"
    if build != "latest":
        q += f"&filter[version]={build}"
    for _ in range(30):  # wait up to 30 min for Apple to finish processing
        data = call("GET", q)["data"]
        if not data:
            sys.exit(f"No build {build} found for version {version}. Run the TestFlight workflow first.")
        b = data[0]
        state = b["attributes"]["processingState"]
        print(f"Build {b['attributes']['version']} ({version}): {state}")
        if state == "VALID":
            return b
        if state in ("FAILED", "INVALID"):
            sys.exit("Apple could not process this build.")
        time.sleep(60)
    sys.exit("Build still processing after 30 minutes. Try again later.")


def find_or_make_version(app_id, version):
    versions = call("GET", f"/apps/{app_id}/appStoreVersions?filter[platform]=IOS&limit=20")["data"]
    for v in versions:
        if v["attributes"]["versionString"] == version:
            state = v["attributes"]["appStoreState"]
            if state not in EDITABLE:
                sys.exit(f"Version {version} is already {state}. Pick a new version number.")
            print(f"Using version {version} ({state})")
            return v["id"]
    for v in versions:  # Apple allows one editable version: rename it
        if v["attributes"]["appStoreState"] in EDITABLE:
            print(f"Renaming draft version {v['attributes']['versionString']} to {version}")
            call("PATCH", f"/appStoreVersions/{v['id']}",
                 {"data": {"type": "appStoreVersions", "id": v["id"], "attributes": {"versionString": version}}})
            return v["id"]
    print(f"Creating version {version}")
    return call("POST", "/appStoreVersions", {"data": {
        "type": "appStoreVersions",
        "attributes": {"platform": "IOS", "versionString": version, "releaseType": "AFTER_APPROVAL"},
        "relationships": {"app": {"data": {"type": "apps", "id": app_id}}},
    }})["data"]["id"]


def set_whats_new(version_id, whats_new):
    locs = call("GET", f"/appStoreVersions/{version_id}/appStoreVersionLocalizations")["data"]
    if not locs:
        sys.exit("This version has no languages set up in App Store Connect.")
    for loc in locs:
        call("PATCH", f"/appStoreVersionLocalizations/{loc['id']}", {"data": {
            "type": "appStoreVersionLocalizations", "id": loc["id"], "attributes": {"whatsNew": whats_new}}})
        print(f"What's New set for {loc['attributes']['locale']}")


def upload_screenshot(set_id, name, data):
    shot = call("POST", "/appScreenshots", {"data": {
        "type": "appScreenshots", "attributes": {"fileName": name, "fileSize": len(data)},
        "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": set_id}}}}})["data"]
    for op in shot["attributes"]["uploadOperations"]:
        part = data[op["offset"]:op["offset"] + op["length"]]
        req = urllib.request.Request(op["url"], method=op["method"], data=part)
        for h in op.get("requestHeaders") or []:
            req.add_header(h["name"], h["value"])
        urllib.request.urlopen(req).read()
    call("PATCH", f"/appScreenshots/{shot['id']}", {"data": {"type": "appScreenshots", "id": shot["id"], "attributes": {
        "uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()}}})
    return shot["id"]


def replace_screenshots(version_id):
    """Swap every existing iPhone screenshot set for the files in SCREENSHOTS, in file-name order,
    resized to the size that set already uses."""
    files = sorted(glob.glob(SCREENSHOTS))
    if not files:
        sys.exit(f"No screenshots found at {SCREENSHOTS}.")
    new_ids = []
    for loc in call("GET", f"/appStoreVersions/{version_id}/appStoreVersionLocalizations")["data"]:
        sets = call("GET", f"/appStoreVersionLocalizations/{loc['id']}/appScreenshotSets?include=appScreenshots&limit=50")
        shots = {x["id"]: x for x in sets.get("included", []) if x["type"] == "appScreenshots"}
        iphone = [x for x in sets["data"] if x["attributes"]["screenshotDisplayType"].startswith("APP_IPHONE")]
        if not iphone:
            sys.exit(f"No iPhone screenshot set for {loc['attributes']['locale']}. Add one in App Store Connect once.")
        for st in iphone:
            old = [shots[r["id"]] for r in st["relationships"]["appScreenshots"]["data"] if r["id"] in shots]
            size = next(((o["attributes"]["imageAsset"]["width"], o["attributes"]["imageAsset"]["height"])
                         for o in old if (o["attributes"].get("imageAsset") or {}).get("width")), None)
            for o in old:
                call("DELETE", f"/appScreenshots/{o['id']}")
            for f in files:
                im = Image.open(f).convert("RGB")
                if size and im.size != size:
                    im = im.resize(size, Image.LANCZOS)
                buf = io.BytesIO()
                im.save(buf, "PNG")
                new_ids.append(upload_screenshot(st["id"], os.path.basename(f), buf.getvalue()))
            print(f"{loc['attributes']['locale']} {st['attributes']['screenshotDisplayType']}: "
                  f"{len(old)} old screenshots replaced by {len(files)} new ones at {size or 'original size'}")
    for _ in range(30):  # Apple checks each image before a version can be submitted
        states = [call("GET", f"/appScreenshots/{i}")["data"]["attributes"]["assetDeliveryState"]["state"] for i in new_ids]
        if "FAILED" in states:
            sys.exit("Apple could not process a screenshot.")
        if all(st == "COMPLETE" for st in states):
            print("Screenshots processed.")
            return
        time.sleep(20)
    sys.exit("Screenshots still processing after 10 minutes. Run again later.")


def submit(app_id, version_id):
    open_subs = call("GET", f"/reviewSubmissions?filter[app]={app_id}&filter[platform]=IOS"
                            "&filter[state]=READY_FOR_REVIEW")["data"]
    if open_subs:
        sub_id = open_subs[0]["id"]
    else:
        sub_id = call("POST", "/reviewSubmissions", {"data": {
            "type": "reviewSubmissions", "attributes": {"platform": "IOS"},
            "relationships": {"app": {"data": {"type": "apps", "id": app_id}}}}})["data"]["id"]
    items = call("GET", f"/reviewSubmissions/{sub_id}/items")["data"]
    if not items:
        call("POST", "/reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}},
            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": version_id}}}}})
    call("PATCH", f"/reviewSubmissions/{sub_id}",
         {"data": {"type": "reviewSubmissions", "id": sub_id, "attributes": {"submitted": True}}})
    print("Submitted for App Review. Apple usually replies within a day; it goes live by itself when approved.")


def main():
    version = os.environ["VERSION"].strip()
    build = os.environ.get("BUILD", "latest").strip() or "latest"
    whats_new = os.environ["WHATS_NEW"].replace("\\n", "\n").strip()
    dry_run = os.environ.get("DRY_RUN") == "true"
    screenshots = os.environ.get("SCREENSHOTS") == "true"
    if not re.fullmatch(r"\d+(\.\d+){1,2}", version):
        sys.exit(f"Version must look like 1.2 or 1.2.3, not {version!r}.")
    if build != "latest" and not build.isdigit():
        sys.exit(f"Build must be a number or 'latest', not {build!r}.")
    check_text(whats_new)

    app_id = call("GET", f"/apps?filter[bundleId]={BUNDLE_ID}")["data"][0]["id"]
    b = find_build(app_id, version, build)
    if b["attributes"].get("usesNonExemptEncryption") is None:
        call("PATCH", f"/builds/{b['id']}", {"data": {"type": "builds", "id": b["id"],
                                                      "attributes": {"usesNonExemptEncryption": False}}})
    version_id = find_or_make_version(app_id, version)
    set_whats_new(version_id, whats_new)
    if screenshots:
        replace_screenshots(version_id)
    call("PATCH", f"/appStoreVersions/{version_id}/relationships/build", {"data": {"type": "builds", "id": b["id"]}})
    print(f"Build {b['attributes']['version']} attached to version {version}")
    if dry_run:
        print("Dry run: everything is ready in App Store Connect, but NOT submitted.")
        return
    submit(app_id, version_id)


if __name__ == "__main__":
    main()
