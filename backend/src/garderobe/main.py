"""The entry point for uvicorn, used with its `--factory` option."""

from fastapi import FastAPI

from garderobe.api.app import build_app
from garderobe.config import Settings


def create_app() -> FastAPI:
    return build_app(Settings.load())
