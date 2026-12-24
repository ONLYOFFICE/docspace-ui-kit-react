# Playwright 1.58's installer hangs unpacking the Chromium archive under
# Node.js 26 (the download completes, the extraction never does), so the
# browser is fetched here, on Node.js 24 and the same Debian release, and
# copied into the image below. The binaries do not depend on the Node.js that
# downloaded them. The version is read from package.json so the two cannot
# drift apart.
FROM node:24-bookworm-slim AS browsers
COPY package.json /tmp/package.json
RUN cd /tmp \
    && npx -y "playwright-core@$(node -p "require('./package.json').devDependencies.playwright")" install chromium

FROM node:26-bookworm-slim

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

# System dependencies
RUN apt-get -y update && apt-get install -y --no-install-recommends \
    fonts-noto-cjk \
    fonts-noto-core \
    fonts-noto-ui-core \
    fonts-noto-color-emoji \
    fonts-noto-mono \
    fonts-noto-extra \
    fonts-roboto \
    fonts-open-sans \
    fonts-liberation \
    fontconfig \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install PNPM
RUN npm install -g pnpm@12.29.0

WORKDIR /app

RUN pnpm config set store-dir /root/.local/share/pnpm/store

# Manifests first, for layer caching. `*.tgz` brings the vendored
# @onlyoffice/ai-chat tarball the lockfile resolves as a `file:` dependency;
# .dockerignore keeps local ui-kit packs out.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml *.tgz ./

ENV NODE_OPTIONS="--max-old-space-size=8192"

# CI=true is scoped to this one command on purpose. It skips the
# `lefthook install` in the prepare script, which cannot work because the
# image has no .git. A persistent `ENV CI=true` would be wrong here: it flips
# Playwright's runtime defaults (retries, workers, forbidOnly), which the
# container is meant to take from the invocation, not from the image.
RUN CI=true pnpm install --frozen-lockfile

# Playwright: the browser comes from the `browsers` stage; only the system
# libraries it needs are installed here, which runs no extraction.
RUN npm uninstall -g playwright playwright-core @playwright/test
COPY --from=browsers /root/.cache/ms-playwright /root/.cache/ms-playwright
RUN CI=true pnpm exec playwright install-deps chromium

# Copy source code. Everything Storybook needs is committed -- locales/en,
# assets/icons, css/fonts.css and fonts/ -- so the image builds with no
# DocSpace checkout anywhere near it. `pnpm sync-locales` is a manual refresh
# against a client checkout and is deliberately not run here.
COPY . .

# Storybook is started by playwright.config.ts' webServer on port 6007, so the
# image deliberately ships no storybook-static build.
