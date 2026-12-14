# Not the HSL base image (hsldevcom/infodevops-docker-base-images:*-24-node): that image is
# Debian bookworm (glibc 2.36, libstdc++ from GCC 12). The prebuilt @project-osrm/osrm 26.6.5
# binaries (node_osrm.node, osrm-extract, osrm-contract) need GLIBC_2.38 and GLIBCXX_3.4.32,
# so they fail to load on bookworm. Debian trixie (glibc 2.41) works. The build fails early
# below if a dependency update brings binaries that need a newer glibc (26.10.0 needs 2.43).
FROM node:24-trixie-slim AS production

ENV WORK=/opt/map-matcher
ENV NODE_ENV=production

# curl downloads the OSM extract in prepare_data.sh.
# DL3008: apt packages are intentionally unpinned (Debian security updates replace old versions).
# hadolint ignore=DL3008
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get install -yq --no-install-recommends \
    curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# The app writes data/ and copies profiles into node_modules at runtime, so node owns WORK.
RUN mkdir -p ${WORK}/data && chown -R node:node ${WORK}
WORKDIR ${WORK}
USER node

# Install app dependencies
COPY --chown=node:node package.json package-lock.json ${WORK}/
RUN npm ci --omit=dev && npm cache clean --force \
    && node -e "require('@project-osrm/osrm')" \
    && ./node_modules/@project-osrm/osrm/lib/binding_napi_v8/osrm-extract --version \
    && ./node_modules/@project-osrm/osrm/lib/binding_napi_v8/osrm-contract --version

COPY --chown=node:node . ${WORK}

ENV PORT=3000
EXPOSE ${PORT}

CMD ["node", "src/server.js"]
