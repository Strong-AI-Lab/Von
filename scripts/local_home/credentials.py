"""Local database and session configuration, independent of checkout settings."""

import secrets

PRODUCT = "von"
PORT = 5172


def provision(spawn, run, web, uri):
    path = web / "database"
    path.write_text(uri)
    return {"MONGO_URI_FILE": str(path), "FLASK_SECRET_KEY": secrets.token_urlsafe(48)}
