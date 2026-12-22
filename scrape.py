"""Collect films and bookable dates for two Vue cinemas into site/films.json."""
import json
import re
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

CINEMAS = {
    "ocean": (10010, "edinburgh-ocean-terminal"),
    "omni": (10038, "edinburgh-omni-centre"),
}
EVENT_TITLE = re.compile(r"^(NT Live|National Theatre Live|Met Opera|RBO|BTS )|LIVE VIEWING", re.I)


def is_event(film):
    labels = [a.get("name", "") for a in film.get("filmAttributes") or []]
    for group in film.get("showingGroups") or []:
        for session in group.get("sessions") or []:
            labels += [a.get("name", "") for a in session.get("attributes") or []]
    return any("Big Screen Event" in x for x in labels) or bool(EVENT_TITLE.search(film["filmTitle"]))


def merge(listings):
    """Ocean Terminal goes first, so its dates win for films shown at both."""
    films = {}
    for cinema in ("ocean", "omni"):
        for film in listings[cinema]:
            dates = sorted({g["date"][:10] for g in film.get("showingGroups") or [] if g.get("sessions")})
            if not dates or film["filmId"] in films:
                continue
            films[film["filmId"]] = {
                "title": film["filmTitle"],
                "url": film["filmUrl"],
                "dates": dates,
                "omniOnly": cinema == "omni",
                "event": is_event(film),
            }
    return sorted(films.values(), key=lambda f: (f["dates"][0], f["title"].lower()))


def fetch():
    from playwright.sync_api import sync_playwright

    listings = {}
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        for name, (cinema_id, slug) in CINEMAS.items():
            opened = page.goto(f"https://www.myvue.com/cinema/{slug}/whats-on", timeout=60000)
            print(f"{name}: listings page returned {opened.status}")
            reply = page.goto(f"https://www.myvue.com/api/microservice/showings/cinemas/{cinema_id}/films", timeout=60000)
            print(f"{name}: data returned {reply.status}")
            if not reply.ok:
                raise SystemExit(f"Vue refused the request for {name} ({reply.status}). Keeping the old page.")
            listings[name] = reply.json()["result"]
            if not listings[name]:
                raise SystemExit(f"No films returned for {name}. Keeping the old page.")
        browser.close()
    return listings


if __name__ == "__main__":
    films = merge(fetch())
    updated = datetime.now(ZoneInfo("Europe/London")).strftime("%-d %b, %H:%M")
    Path("site/films.json").write_text(json.dumps({"updated": updated, "films": films}, indent=1))
    print(f"Saved {len(films)} films")
