import json

import httpx
import pytest

from app.ingest import photos
from app.ingest.photos import FOLDER, PHOTOS, is_free


@pytest.mark.parametrize("name", ["CC0", "CC BY 4.0", "CC BY-SA 3.0", "CC BY 2.0 kr", "Public domain"])
def test_free_licenses_are_accepted(name):
    assert is_free(name)


@pytest.mark.parametrize("name", ["CC BY-NC 4.0", "CC BY-ND 2.0", "CC BY-NC-SA 4.0", "GFDL", "Fair use", ""])
def test_other_licenses_are_refused(name):
    assert not is_free(name)


def commons(monkeypatch, pages, requests, status=200):
    def answer(request):
        requests.append(request)
        return httpx.Response(status, json={"query": {"pages": pages}})

    monkeypatch.setattr(photos, "client", lambda: httpx.Client(transport=httpx.MockTransport(answer)))


def test_details_for_all_photos_come_in_one_request(monkeypatch):
    """Правила Wikimedia: данные о файлах спрашивать пачкой, а не по одному."""
    def page(title, artist, license_name):
        meta = {"Artist": {"value": artist}, "LicenseShortName": {"value": license_name},
                "LicenseUrl": {"value": "http://creativecommons.org/licenses/by-sa/4.0"}}
        return {"title": title, "imageinfo": [{
            "thumburl": f"https://upload.test/{title}", "extmetadata": meta,
            "descriptionurl": f"https://commons.wikimedia.org/wiki/{title}"}]}

    sent = []
    commons(monkeypatch, {
        "2": page("File:B.jpg", "Someone", "CC0"),
        "1": page("File:A.jpg", '<a href="//commons.wikimedia.org/wiki/User:Ann">Ann</a>\n', "CC BY-SA 4.0"),
    }, sent)
    found = photos.details({"a": "File:A.jpg", "b": "File:B.jpg"})

    assert len(sent) == 1
    assert found["a"]["author"] == "Ann"
    assert found["a"]["license_url"] == "https://creativecommons.org/licenses/by-sa/4.0"
    assert found["b"]["license"] == "CC0"


def test_missing_file_and_wrong_license_are_explained(monkeypatch):
    commons(monkeypatch, {"-1": {"title": "File:No.jpg", "missing": ""}}, [])
    with pytest.raises(SystemExit, match="No.jpg"):
        photos.details({"a": "File:No.jpg"})


def test_refusal_is_not_retried(monkeypatch):
    """Отказ сайта — не временный сбой: повторять запрос нельзя, нужно указать контакт."""
    sent = []
    commons(monkeypatch, {}, sent, status=403)
    with pytest.raises(SystemExit, match="PHOTO_CONTACT"):
        photos.details({"a": "File:A.jpg"})
    assert len(sent) == 1


def test_evening_photo_becomes_lighter(monkeypatch, tmp_path):
    """Снимок сохраняется в трёх размерах, а из LIGHTER ещё и осветляется, чтобы не темнеть среди дневных."""
    Image = pytest.importorskip("PIL.Image")
    monkeypatch.setattr(photos, "FOLDER", tmp_path)
    monkeypatch.setattr(photos, "LIGHTER", {"evening": 1.6})
    dusk = Image.new("RGB", (1400, 900), (60, 60, 60))
    for slug in ("evening", "day"):
        photos.save(slug, dusk)
    tone = {path.stem: Image.open(path).convert("L").getpixel((5, 5)) for path in tmp_path.iterdir()}
    assert len(tone) == 6
    assert abs(tone["day"] - 60) <= 3
    assert 95 <= tone["evening"] <= 110


@pytest.mark.parametrize("slug", sorted(PHOTOS))
def test_every_photo_has_files_and_credit(slug):
    photo = PHOTOS[slug]
    for suffix in ("", "-s", "-xs"):  # страница вуза, карточка, метка на карте
        assert (FOLDER / f"{slug}{suffix}.webp").exists()
    assert (FOLDER / f"{slug}-xs.webp").stat().st_size < 20_000
    assert photo["author"] and is_free(photo["license"])
    assert photo["source_url"].startswith("https://commons.wikimedia.org/")


def test_every_demo_university_has_a_photo():
    demo = json.loads((photos.CREDITS.parent / "sample_data.json").read_text(encoding="utf-8"))
    assert {u["slug"] for u in demo["universities"]} <= set(PHOTOS)


def test_file_name_is_restored_from_the_saved_link():
    link = "https://commons.wikimedia.org/wiki/File:Bo%C4%9Fazi%C3%A7i_Kuzey.JPG"
    assert photos.file_title({"source_url": link}) == "File:Boğaziçi Kuzey.JPG"
