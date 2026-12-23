"""The vision service, with a stand-in for the model so that torch is not needed."""

from __future__ import annotations

import io
import socket
import sys

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from pipeline import server

client = TestClient(server.app)


class StandInPipeline:
    def process(self, image_bytes: bytes, threshold: float = 0.5) -> list[dict[str, object]]:
        return [{"category": "coat", "bytes": len(image_bytes), "threshold": threshold}]


def png(size: tuple[int, int] = (8, 8)) -> bytes:
    buffer = io.BytesIO()
    Image.new("RGB", size, "navy").save(buffer, "PNG")
    return buffer.getvalue()


def upload(content: bytes, content_type: str = "image/png") -> dict[str, tuple[str, bytes, str]]:
    return {"file": ("photo.png", content, content_type)}


@pytest.fixture(autouse=True)
def stand_in_model(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(server, "get_pipeline", StandInPipeline)


def test_analyse_returns_what_the_model_finds() -> None:
    response = client.post("/analyse", files=upload(png()), params={"threshold": 0.7})
    assert response.status_code == 200
    body = response.json()
    assert (body["garment_count"], body["garments"][0]["category"]) == (1, "coat")
    assert body["garments"][0]["threshold"] == 0.7
    assert "torch" not in sys.modules


@pytest.mark.parametrize(
    ("content", "content_type", "status"),
    [(b"not an image", "image/png", 400), (png(), "application/pdf", 400)],
)
def test_analyse_refuses_files_it_cannot_read(content: bytes, content_type: str, status: int) -> None:
    assert client.post("/analyse", files=upload(content, content_type)).status_code == status


def test_analyse_refuses_an_oversized_picture(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(server, "MAX_IMAGE_PIXELS", 10)
    assert client.post("/analyse", files=upload(png())).status_code == 413


def test_receipt_ocr_reads_a_greyscale_copy(monkeypatch: pytest.MonkeyPatch) -> None:
    modes: list[str] = []

    def read(image: Image.Image) -> str:
        modes.append(image.mode)
        return " Linen shirt 49.95 \n"

    monkeypatch.setattr(server.pytesseract, "image_to_string", read)
    response = client.post("/receipt-ocr", files=upload(png()))
    assert (response.status_code, response.json()) == (200, {"text": "Linen shirt 49.95"})
    assert modes == ["L"]


def test_receipt_ocr_refuses_a_broken_file() -> None:
    assert client.post("/receipt-ocr", files=upload(b"broken")).status_code == 422


def resolve_to(monkeypatch: pytest.MonkeyPatch, *addresses: str) -> None:
    monkeypatch.setattr(
        server.socket,
        "getaddrinfo",
        lambda *_: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (host, 443)) for host in addresses],
    )


@pytest.mark.parametrize(
    "address",
    [
        "10.0.0.1",
        "127.0.0.1",
        "169.254.169.254",
        "172.16.0.1",
        "172.31.255.255",
        "192.168.1.1",
        "100.64.0.1",
        "0.0.0.0",
        "224.0.0.1",
        "255.255.255.255",
        "::",
        "::1",
        "fc00::1",
        "fe80::1%en0",
        "::ffff:10.0.0.1",
        "::ffff:172.16.0.1",
        "64:ff9b::a00:1",
        "2002:a00:1::",
    ],
)
def test_private_addresses_are_refused(monkeypatch: pytest.MonkeyPatch, address: str) -> None:
    resolve_to(monkeypatch, address)
    with pytest.raises(HTTPException) as caught:
        server.assert_safe_remote_url("https://shop.test/coat")
    assert caught.value.status_code == 400


def test_one_private_address_among_public_ones_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    resolve_to(monkeypatch, "93.184.216.34", "172.20.0.5")
    with pytest.raises(HTTPException):
        server.assert_safe_remote_url("https://shop.test/coat")


@pytest.mark.parametrize("address", ["93.184.216.34", "172.32.0.1", "2606:4700::1111"])
def test_public_addresses_are_allowed(monkeypatch: pytest.MonkeyPatch, address: str) -> None:
    resolve_to(monkeypatch, address)
    assert server.assert_safe_remote_url("https://shop.test/coat") == "https://shop.test/coat"


@pytest.mark.parametrize("url", ["ftp://shop.test", "file:///etc/passwd", "http://localhost/x"])
def test_other_schemes_and_localhost_are_refused(url: str) -> None:
    with pytest.raises(HTTPException):
        server.assert_safe_remote_url(url)
