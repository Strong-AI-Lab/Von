FROM mongo:8.0@sha256:479e85ced54ffb8a40dade1dcde2da2a9ae858515b9415e9cc54bfb8f0575d01 AS database
FROM python:3.12-trixie@sha256:6a5147c10864953ec4f0bfb231392018cf6eef451f6226a1355f8009864d4a31 AS application
ENV PDM_CHECK_UPDATE=false PDM_VENV_IN_PROJECT=1 PYTHON_DOTENV_DISABLED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
RUN --mount=type=secret,id=build_ca \
    --mount=type=cache,target=/root/.cache \
    --mount=type=bind,target=/source \
    cp /source/pyproject.toml /source/pdm.lock . && \
    if [ -f /run/secrets/build_ca ]; then export SSL_CERT_FILE=/run/secrets/build_ca REQUESTS_CA_BUNDLE=/run/secrets/build_ca PIP_CERT=/run/secrets/build_ca; fi && \
    pip install --disable-pip-version-check pdm==2.29.8 && \
    pdm use -f /usr/local/bin/python3.12 && pdm sync -G geo --no-self && \
    cp -R /source/src /source/scripts . && chmod -R a+rX src scripts .venv

# Release builders export just the locked, pre-installed application tree.
FROM scratch AS library
COPY --from=application /app /app

FROM application AS home
COPY --from=database --chmod=755 /usr/bin/mongod /usr/local/bin/mongod
ENTRYPOINT ["/app/.venv/bin/python", "-u", "-m", "scripts.local_home.launch"]
