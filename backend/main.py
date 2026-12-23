"""The entry point for Vercel, which loads a ready-made `app` from the service's root."""

from garderobe.main import create_app

app = create_app()
