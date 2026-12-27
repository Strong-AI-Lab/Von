"""Single-owner entry point. Installed only in the isolated local launcher."""

import os
import threading
import time
from collections import deque

from flask import abort, redirect, request, session
from werkzeug.security import check_password_hash

from .credentials import PORT
from .owner import OWNER

LOGIN = "/local/login"
PAGE = """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in on this computer</title>
<style>body{font:17px/1.5 system-ui;color:#18313f;background:#f2f6f7;margin:0;padding:10vh 5vw}
main{max-width:27rem;margin:auto;background:white;border:1px solid #c9d6dc;padding:2rem;border-radius:12px}
input,button{box-sizing:border-box;width:100%;font:inherit;padding:.6rem;border-radius:6px;border:1px solid #76909b;margin:.4rem 0 1rem}
button{background:#125564;color:white;cursor:pointer}h1{font-size:1.6rem}small{color:#365864}</style>
<main><small>PRIVATE WORKSPACE · THIS COMPUTER</small><h1>Sign in to your library</h1>
<p>Save papers and citations locally. Chat requires a configured model.</p>
<form method="post"><label>Local passphrase<input type="password" name="password" autocomplete="current-password" required maxlength="256"></label>
<button>Open my library</button></form>MESSAGE</main></html>"""


def install(app, actor, email, lookup, path=OWNER):
    from src.backend.security.authentication_assurance import (
        AUTHENTICATION_ASSURANCE_SESSION_KEY,
        GOOGLE_OAUTH_LOGIN_EMAIL_ASSURANCE,
    )
    from src.backend.server.routes.private_paper_routes import start_library_session

    host = f"127.0.0.1:{PORT}"
    app.config.update(
        SESSION_COOKIE_NAME="home_" + str(PORT),
        SESSION_COOKIE_SAMESITE="Strict",
        SESSION_COOKIE_HTTPONLY=True,
    )
    attempts = deque()
    lock = threading.Lock()

    def gate():
        if request.host != host or request.scheme != "http":
            abort(400)
        if request.method not in ("GET", "HEAD"):
            origin = request.headers.get("Origin")
            # The library uses no-referrer, which makes browser form origins
            # opaque. Only these CSRF-protected same-origin forms may do so.
            library_form = (
                request.method == "POST"
                and request.path == "/von/papers"
                and origin == "null"
                and request.headers.get("Sec-Fetch-Site") == "same-origin"
            )
            if origin != "http://" + host and not library_form:
                abort(403)
        if request.path in (LOGIN, "/local/ready"):
            return None
        if (
            session.get("auth_provider") != "local_owner"
            or session.get("user_concept_id") != actor
            or session.get("user_email") != email
            or session.get(AUTHENTICATION_ASSURANCE_SESSION_KEY)
            != GOOGLE_OAUTH_LOGIN_EMAIL_ASSURANCE
        ):
            if request.method == "GET" and request.path in (
                "/",
                "/von/",
                "/von/papers",
            ):
                return redirect(LOGIN)
            abort(401)
        if request.path.startswith("/von/api/auth/") and request.path not in (
            "/von/api/auth/status",
            "/von/api/auth/logout",
        ):
            abort(403)
        return None

    app.before_request_funcs.setdefault(None, []).insert(0, gate)

    @app.get("/local/ready")
    def local_ready():
        return "", 204

    @app.route(LOGIN, methods=["GET", "POST"])
    def local_login():
        message = ""
        status = 200
        if not path.is_file():
            message = "Finish setting your passphrase in the terminal, then reload."
            status = 503
        elif request.method == "POST":
            if request.content_length is None or request.content_length > 4096:
                abort(413)
            with lock:
                now = time.monotonic()
                while attempts and attempts[0] < now - 60:
                    attempts.popleft()
                if len(attempts) >= 6:
                    abort(429)
                attempts.append(now)
            password = request.form.get("password", "")
            if 12 <= len(password) <= 256 and check_password_hash(
                path.read_text(), password
            ):
                user = lookup(email)
                if not user or user.get("concept_id") != actor:
                    abort(403)
                session.clear()
                session.update(
                    user_concept_id=actor,
                    user_email=email,
                    auth_provider="local_owner",
                    google_user_info={"name": "Local owner", "email": email},
                )
                session[AUTHENTICATION_ASSURANCE_SESSION_KEY] = (
                    GOOGLE_OAUTH_LOGIN_EMAIL_ASSURANCE
                )
                start_library_session()
                return redirect("/von/papers", code=303)
            message = "Passphrase incorrect."
            status = 401
        return (
            PAGE.replace("MESSAGE", message),
            status,
            {
                "Cache-Control": "no-store",
                "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
            },
        )


def application():
    from src.backend.db.mongo_client import get_db
    from src.backend.languagemodels.llm_interface import get_llm_client
    from src.backend.server.tab_routes import install_tab_routes
    from src.backend.server.utils_flask import create_flask_app
    from src.backend.services.von_user_authentication_service import (
        bind_von_login_email,
        find_user_concept_by_login_email,
    )

    home = os.environ["VON_SHARED_HOME_ID"]
    actor = "#V#local_" + home.replace("-", "")
    email = home + "@local.invalid"
    db = get_db()
    if db is None or db.name != "local_home":
        raise RuntimeError("Local storage unavailable")
    from src.backend.utilities.provision_file_uploads import provision_file_uploads

    if db.local_profile.find_one({"_id": "owner"}) is None:
        # The operator opts in to provisioning on this newly created database only.
        if not provision_file_uploads(apply=True, approved=True)["ready"]:
            raise RuntimeError("Upload types unavailable")
        db.concepts.update_one(
            {"concept_id": actor},
            {"$setOnInsert": {"name": "Local owner", "relationships": {}}},
            upsert=True,
        )
        bind_von_login_email(user_concept_id=actor, email=email)
        db.local_profile.insert_one({"_id": "owner", "actor": actor})
    if not provision_file_uploads()["ready"]:
        raise RuntimeError("Upload types missing")
    if (
        db.local_profile.find_one({"_id": "owner"})["actor"] != actor
        or (find_user_concept_by_login_email(email) or {}).get("concept_id") != actor
    ):
        raise RuntimeError("Local owner binding unavailable")
    from .catalogue import install_research_catalogue

    install_research_catalogue(db, actor)
    client = get_llm_client()
    app = create_flask_app(client.list_models, client.generate)
    if app.config["INTERNAL_MCP_GATEWAY"].enabled:
        raise RuntimeError("Local access requires the general gateway to be off")
    install_tab_routes(app)
    install(app, actor, email, find_user_concept_by_login_email)
    return app


if __name__ == "__main__":
    from waitress import serve

    serve(application(), host="0.0.0.0", port=PORT, threads=4)
