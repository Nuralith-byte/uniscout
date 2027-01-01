"""Фото вузов с Wikimedia Commons: скачать, уменьшить, записать автора и лицензию.

Название файла берётся со страницы фото на commons.wikimedia.org, можно добавить сразу несколько:
    python -m app.ingest.photos mit="File:Great Dome.jpg" kaist="File:KAIST, August 2019 1.jpg"
Без аргументов скачивает заново все фото из photos.json, например если они сохранены в меньшем размере.

Нужен Pillow (requirements-dev.txt). Картинки ложатся в frontend/public/photos, подписи — в photos.json.
Подпись обязательна: лицензии CC разрешают показывать фото только с автором и ссылкой.

Какое фото выбирать: главный корпус или главный вход, снятый спереди. По нему абитуриент узнаёт вуз.
Карточка показывает середину снимка, поэтому лишнее по краям отрезаем (CROP).

Правила Wikimedia для программ (https://wikitech.wikimedia.org/wiki/Robot_policy): понятно представиться
и указать контакт, спрашивать данные о файлах одним запросом, качать картинки по одной и только
стандартных размеров. Контакт — почта или сайт — задаётся переменной окружения PHOTO_CONTACT.
"""
import json
import os
import re
import sys
import time
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote

import httpx

CREDITS = Path(__file__).parent / "photos.json"
FOLDER = Path(__file__).parents[3] / "frontend" / "public" / "photos"
PHOTOS: dict[str, dict] = json.loads(CREDITS.read_text(encoding="utf-8")) if CREDITS.exists() else {}

# NC (без коммерции) и ND (без изменений) не подходят: сайт — будущий стартап, а фото мы уменьшаем
FREE_LICENSE = re.compile(r"^(CC0|CC BY(-SA)? \d\.\d( \w{2})?|Public domain)$", re.IGNORECASE)
# mit.webp для страницы вуза, mit-s.webp для карточки, mit-xs.webp для списков и меток на карте
WIDTHS = {"": 1280, "-s": 640, "-xs": 240}
# Какую часть снимка оставить: слева, сверху, справа, снизу в долях ширины и высоты.
# Меняешь вузу фото — поправь и его строку
CROP = {
    "asu": (0.003, 0.005, 0.995, 0.995),
    "bogazici": (0, 0.026, 0.914, 0.996),
    "hku": (0, 0.023, 0.922, 0.938),
    "kaist": (0, 0.156, 0.719, 0.922),
    "mit": (0, 0, 1, 0.888),
    "nu-kz": (0.109, 0, 1, 0.8125),
    "snu": (0.0156, 0.07, 1, 0.996),
    "tum": (0, 0, 1, 0.892),
    "ucl": (0.047, 0, 0.964, 0.924),
    "university-of-toronto": (0.039, 0, 0.942, 0.903),
}
# Вечерний снимок темнеет среди дневных. Насколько осветлить: 1 — не менять, 2 — намного светлее
LIGHTER = {"kaist": 1.6}


def is_free(license_name: str) -> bool:
    return bool(FREE_LICENSE.match(license_name.strip()))


def file_title(photo: dict) -> str:
    """https://commons.wikimedia.org/wiki/File:A_b.jpg → File:A b.jpg"""
    return unquote(photo["source_url"].split("/wiki/")[1]).replace("_", " ")


def client() -> httpx.Client:
    about = os.environ.get("PHOTO_CONTACT") or "educational university catalogue; a few campus photos with credits"
    agent = f"campus-photo-bot/1.0 ({about}) python-httpx/{httpx.__version__}"
    return httpx.Client(headers={"User-Agent": agent}, timeout=60, follow_redirects=True)


def get(http: httpx.Client, url: str, **params) -> httpx.Response:
    for _ in range(3):
        resp = http.get(url, params=params or None)
        if resp.status_code == 403:
            raise SystemExit("Wikimedia отказала. Укажи контакт (почту или сайт) в PHOTO_CONTACT и попробуй позже.")
        if resp.status_code != 429:
            return resp.raise_for_status()
        wait = resp.headers.get("Retry-After", "")
        time.sleep(min(int(wait) if wait.isdigit() else 10, 60))
    raise SystemExit("Wikimedia просит подождать. Запусти команду ещё раз через несколько минут.")


def details(titles: dict[str, str]) -> dict[str, dict]:
    """{slug: "File:..."} → {slug: подпись и ссылка на уменьшенную картинку}."""
    with client() as http:
        data = get(
            http, "https://commons.wikimedia.org/w/api.php",
            action="query", format="json", titles="|".join(titles.values()), prop="imageinfo",
            iiprop="url|extmetadata", iiurlwidth=max(WIDTHS.values()),
        ).json()["query"]
    # Wikimedia может вернуть название в другом написании и в другом порядке
    renamed = {n["from"]: n["to"] for n in data.get("normalized", [])}
    pages = {p["title"]: p for p in data["pages"].values()}

    found = {}
    for slug, title in titles.items():
        info = pages.get(renamed.get(title, title), {}).get("imageinfo")
        if not info:
            raise SystemExit(f"На Wikimedia Commons нет файла {title!r}")
        meta = {k: " ".join(re.sub(r"<[^>]+>", " ", str(v["value"])).split()) for k, v in info[0]["extmetadata"].items()}
        license_name = meta.get("LicenseShortName", "")
        if not is_free(license_name):
            raise SystemExit(f"{title!r}: лицензия {license_name!r} не подходит, выбери другое фото")
        found[slug] = {
            "url": f"/photos/{slug}.webp",
            "author": meta.get("Artist") or "Wikimedia Commons",
            "license": license_name,
            "license_url": meta.get("LicenseUrl", "").replace("http://", "https://") or None,
            "source_url": info[0]["descriptionurl"],
            "download": info[0]["thumburl"],
        }
    return found


def save(slug: str, image) -> tuple[int, int]:
    """Обрезает снимок по CROP, осветляет по LIGHTER и сохраняет в трёх размерах."""
    left, top, right, bottom = CROP.get(slug, (0, 0, 1, 1))
    w, h = image.size
    image = image.crop((round(left * w), round(top * h), round(right * w), round(bottom * h)))
    if light := LIGHTER.get(slug):
        image = image.point([round(255 * (tone / 255) ** (1 / light)) for tone in range(256)] * 3)
    for suffix, width in WIDTHS.items():
        copy = image.copy()
        copy.thumbnail((width, width))
        copy.save(FOLDER / f"{slug}{suffix}.webp", quality=80, method=6)
    return image.size


def add_photos(titles: dict[str, str]) -> None:
    from PIL import Image, ImageOps

    FOLDER.mkdir(parents=True, exist_ok=True)
    found = details(titles)
    with client() as http:
        for slug, photo in found.items():
            image = Image.open(BytesIO(get(http, photo.pop("download")).content))
            width, height = save(slug, ImageOps.exif_transpose(image).convert("RGB"))
            PHOTOS[slug] = photo
            CREDITS.write_text(
                json.dumps(dict(sorted(PHOTOS.items())), ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
            )
            print(f"{slug}: {width}×{height}, {photo['author']}, {photo['license']}", flush=True)
            time.sleep(1)


if __name__ == "__main__":
    pairs = [arg.split("=", 1) for arg in sys.argv[1:]]
    if any(len(p) != 2 or not p[1].startswith("File:") for p in pairs):
        raise SystemExit(__doc__)
    add_photos(dict(pairs) or {slug: file_title(photo) for slug, photo in PHOTOS.items()})
