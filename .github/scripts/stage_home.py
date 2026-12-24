"""Stage the compiled site and a validated public edition in the Pages artifact."""

import json
import re
from http.client import HTTPException
from shutil import copyfile
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


API = "https://montane-api.sedanhmt.workers.dev"
PRIMARY = API + "/content.json"
STUDIO = "https://montane-studio.sedanhmt.workers.dev"
BACKUP = "https://montaneh.github.io/published.json"
CLIENT = "MontanePages/1.0 (+https://montaneh.github.io/)"
LIMIT = 24 * 1024 * 1024
ENTRIES = ("index.html", "create/index.html", "create/en/index.html", "Montane-portrait.png")
ITEM_FIELDS = set("""
    id type category title titleEn summary summaryEn body bodyEn stage stageEn status date
    source demo cover attachment projectKind alsoVenture interactiveBook art order parent related history links
    author authorEn readingStatus writingSeries aboutModules
""".split())
ABOUT_MODULES = {"venture", "development", "writing", "interests"}
ABOUT_MODULE_LIMITS = {"title": 200, "titleEn": 200, "body": 12000, "bodyEn": 12000}
TYPES = {"venture", "research", "book", "article", "reading", "world", "update", "chapter"}
CHAPTERS = set("about now create write research practice bookshelf betweenLines art music life changelog archive explore connect".split())
COVER_LIMITS = {
    "masthead": 18, "orbitText": 4000, "catLabel": 12, "workspaceLink": 60,
    "nowLink": 60, "openBook": 32, "buildFelt": 48, "feelBuilt": 48,
}


class StageError(Exception):
    """Only fixed, non-sensitive codes are passed to the build log."""


class Unavailable(StageError):
    """A transport or temporary service failure allows a retry from Pages."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def check_access():
    # Check anonymous responses without following sign-in redirects or reading any body.
    for name, url in [("API", API + "/api/content"), ("STUDIO", STUDIO + "/editor.html")]:
        try:
            with build_opener(NoRedirect()).open(Request(url, headers={"User-Agent": CLIENT}), timeout=12):
                raise StageError(f"HOME_{name}_UNPROTECTED")
        except HTTPError as error:
            if name == "STUDIO" and error.code in (302, 303, 307):
                target = urlsplit(error.headers.get("Location", ""))
                if target.scheme == "https" and (target.hostname or "").endswith(".cloudflareaccess.com"):
                    print("HOME_STUDIO_LOGIN")
                    continue
            if error.code in (401, 403, 404):
                print(f"HOME_{name}_DENIED_{error.code}")
            else:
                print(f"::warning::HOME_{name}_CHECK_{error.code}")
        except (OSError, HTTPException):
            print(f"::warning::HOME_{name}_CHECK_UNAVAILABLE")


def download(url):
    request = Request(url, headers={"User-Agent": CLIENT, "Accept": "application/json", "Origin": "https://montaneh.github.io"}, method="GET")
    try:
        with build_opener(NoRedirect()).open(request, timeout=15) as response:
            if response.status != 200 or response.headers.get_content_type() != "application/json":
                raise StageError("HOME_RESPONSE")
            if url == PRIMARY:
                if response.headers.get("Access-Control-Allow-Origin") != "https://montaneh.github.io":
                    raise StageError("HOME_CORS")
                print("HOME_LIVE_API")
            raw = response.read(LIMIT + 1)
            if len(raw) > LIMIT:
                raise StageError("HOME_SIZE")
            return raw
    except HTTPError as error:
        if error.code == 403:
            body = error.read(8192)
            reason = re.search(rb"(?:error code: |error-code[^>]*>|Error )(\d{4})", body, re.I)
            detail = reason[1].decode() if reason else "DENIED"
            print(f"HOME_ORIGIN_{detail}", "HOME_CORS_OK" if error.headers.get("Access-Control-Allow-Origin") else "HOME_NO_CORS")
        if error.code in (403, 408, 429) or 500 <= error.code < 600:
            raise Unavailable(f"HOME_UNAVAILABLE_{error.code}") from None
        raise StageError(f"HOME_HTTP_{error.code}") from None
    except (OSError, HTTPException):
        raise Unavailable("HOME_NETWORK") from None


def require(condition):
    if not condition:
        raise StageError("HOME_SCHEMA")


def unique_object(pairs):
    data = dict(pairs)
    require(len(data) == len(pairs))
    return data


def validate(raw):
    try:
        data = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object)
    except (ValueError, RecursionError):
        raise StageError("HOME_JSON") from None
    require(isinstance(data, dict) and data.keys() == {"revision", "sectionVersion", "settings", "items"})
    for key in ("revision", "sectionVersion"):
        require(type(data[key]) is int and 0 <= data[key] <= 2**53 - 1)

    settings = data["settings"]
    require(isinstance(settings, dict) and settings.keys() <= {
        "email", "linkedin", "xhs", "instagram", "x", "sea", "chapters", "cover"
    })
    require(all(isinstance(v, str) for k, v in settings.items() if k not in ("chapters", "cover")))
    cover = settings.get("cover", {})
    require(isinstance(cover, dict) and cover.keys() <= COVER_LIMITS.keys())
    for name, pair in cover.items():
        require(isinstance(pair, list) and len(pair) == 2)
        require(all(isinstance(s, str) and len(s) <= COVER_LIMITS[name] for s in pair))
    chapters = settings.get("chapters", {})
    require(isinstance(chapters, dict) and chapters.keys() <= CHAPTERS)
    for text in chapters.values():
        require(isinstance(text, list) and len(text) == 4 and all(isinstance(s, str) for s in text))

    items = data["items"]
    require(isinstance(items, list))
    ids = {}
    for item in items:
        require(isinstance(item, dict) and item.keys() <= ITEM_FIELDS and item.get("status") == "published")
        for field, value in item.items():
            if field == "aboutModules":
                require(item.get("id") == "now" and isinstance(value, dict) and value.keys() == ABOUT_MODULES)
                for module in value.values():
                    require(isinstance(module, dict) and module.keys() == ABOUT_MODULE_LIMITS.keys())
                    require(all(isinstance(text, str) and len(text) <= ABOUT_MODULE_LIMITS[key]
                                for key, text in module.items()))
            elif field in ("interactiveBook", "alsoVenture"):
                require(type(value) is bool)
            elif field == "order":
                require(type(value) is int)
            elif field == "related":
                require(isinstance(value, list) and all(isinstance(v, str) for v in value))
            elif field == "history":
                require(isinstance(value, list))
                for row in value:
                    require(isinstance(row, dict) and row.keys() == {"date", "note", "noteEn"})
                    require(all(isinstance(v, str) for v in row.values()))
            elif field == "links":
                require(isinstance(value, list))
                for row in value:
                    require(isinstance(row, dict) and {"label", "url"} <= row.keys() <= {
                        "label", "url", "labelEn", "urlEn"
                    })
                    require(all(isinstance(v, str) or (k.endswith("En") and v is None) for k, v in row.items()))
            else:
                require(isinstance(value, str))
        require(re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", item.get("id", "")) and item["id"] not in ids)
        require(item.get("type") in TYPES and item.get("title", "").strip())
        ids[item["id"]] = item["type"]
    for item in items:
        if item["type"] == "chapter":
            require(ids.get(item.get("parent")) == "book")
        require(all(other in ids for other in item.get("related", [])))
    return data["revision"], len(items)


def copy_home(current, output):
    # Replace only these compiled assets after Jekyll. Keep redirects, guides,
    # verification files, sitemaps and the verified Daily tree intact.
    files = [current / name for name in ENTRIES]
    for pattern in ("montane-*.js", "montane-*.css", "assets/*", "cabin-stills/*"):
        files.extend(path for path in current.glob(pattern) if path.is_file() and not path.name.startswith("."))
    for source in files:
        target = output / source.relative_to(current)
        if not source.is_file() or source.resolve() != source or target.resolve() != target:
            raise StageError("HOME_ASSET")
        target.parent.mkdir(parents=True, exist_ok=True)
        copyfile(source, target)


def stage_home(current, output):
    try:
        current, output = current.resolve(), output.resolve()
        if output.is_relative_to(current) or any((p / ".git").exists() for p in (output, *output.parents)):
            raise StageError("HOME_DESTINATION")
        try:
            raw = download(PRIMARY)
        except Unavailable as error:
            print(f"{error} HOME_FALLBACK")
            raw = download(BACKUP)
        revision, count = validate(raw)
        check_access()
        copy_home(current, output)
        destination = output / "published.json"
        destination.unlink(missing_ok=True)
        destination.write_bytes(raw)
        print(f"HOME_OK revision={revision} items={count}")
    except StageError as error:
        raise SystemExit(str(error)) from None
    except OSError:
        raise SystemExit("HOME_IO") from None
