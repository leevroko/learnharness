# Fork-local build environment (leevroko, 2026-10-27).
#
# Reproduces the CI linux leg (ubuntu-24.04 runner) without installing the
# toolchain on the host: Node 22 + dpkg/fakeroot for electron-builder's deb
# target. The repo is bind-mounted at /work (see docker/build.sh) — nothing
# is baked into the image, so editing sources needs no rebuild.
#
# node:22-bookworm already ships user `node` with uid/gid 1000:1000, which
# matches the host user — bind-mounted build outputs stay host-owned.

FROM node:26-bookworm

# electron-builder's deb packing drives dpkg-deb under fakeroot; the
# Electron runtime's shared libs (libnspr/libnss/…) are needed even in
# ELECTRON_RUN_AS_NODE mode — the smoke step boots the packaged server
# through Electron's bundled Node.
RUN apt-get update \
	&& apt-get install -y --no-install-recommends fakeroot \
		libnspr4 libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 \
		libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
		libgbm1 libasound2 libpango-1.0-0 libcairo2 libgtk-3-0 libx11-xcb1 \
		libxcursor1 libxi6 libxtst6 libxss1 libsecret-1-0 libgles2 libegl1 \
		libopengl0 libxrender1 \
	&& rm -rf /var/lib/apt/lists/*

WORKDIR /work

# Persist toolchain downloads (electron binary, app-builder tools, npm
# cache) under the mounted repo's .cache/ so repeat builds stay offline-ish.
ENV ELECTRON_CACHE=/work/.cache/electron \
	ELECTRON_BUILDER_CACHE=/work/.cache/electron-builder \
	npm_config_cache=/work/.cache/npm \
	CI=1
