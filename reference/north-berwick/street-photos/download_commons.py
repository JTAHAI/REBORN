"""Download the Wikimedia Commons files listed in catalog.csv into their place folders.
Run from a machine that can reach commons.wikimedia.org and upload.wikimedia.org:
    python3 download_commons.py
Flickr rows are skipped: download those by hand from each photo page (Download > Original)."""
import csv, os, time, urllib.parse, urllib.request
here = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "REBORN-reference-downloader/1.0 (game reference research)"}
with open(os.path.join(here, "catalog.csv"), newline="") as f:
    for r in csv.DictReader(f):
        if "commons.wikimedia.org" not in r["source_page"]:
            continue
        title = r["file_title"]
        dest_dir = os.path.join(here, r["place_folder"])
        os.makedirs(dest_dir, exist_ok=True)
        dest = os.path.join(dest_dir, title.replace("/", "_"))
        if os.path.exists(dest):
            continue
        url = "https://commons.wikimedia.org/wiki/Special:FilePath/" + urllib.parse.quote(title.replace(" ", "_"))
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=120) as resp, open(dest, "wb") as out:
            out.write(resp.read())
        print("saved", dest)
        time.sleep(1.5)  # polite pacing
