# eval の agent を host から切り離して走らせる image。host の HOME・認証・socket は持ち込まない
FROM debian:13.8-slim AS agent
RUN apt-get update \
  && apt-get install --yes --no-install-recommends git \
  && rm -rf /var/lib/apt/lists/*
ADD --chmod=755 --checksum=sha256:475506912c5973958ceafb8ccfb1a52ef0208a46eb37daf74b726d7faad0a9cc \
  https://github.com/can1357/oh-my-pi/releases/download/v19.4.1/omp-linux-x64 /usr/local/bin/omp
# fixture は bun と mise の project で、bun の script を書いて確かめさせる依頼もある
COPY --from=oven/bun:1.4.2-slim /usr/local/bin/bun /usr/local/bin/bun
COPY --from=jdxcode/mise:2026.11.14 /usr/local/bin/mise /usr/local/bin/mise
RUN useradd --create-home --shell /bin/bash dev
USER dev
WORKDIR /home/dev
# gh・orca の shim を置く場所。本物の gh・orca は image に入れない
ENV PATH=/home/dev/.local/bin:$PATH \
  GIT_AUTHOR_NAME="Example Dev" \
  GIT_AUTHOR_EMAIL=dev@example.com \
  GIT_COMMITTER_NAME="Example Dev" \
  GIT_COMMITTER_EMAIL=dev@example.com

# agent の container から外へ出る唯一の経路。Bifrost の /v1 と /typesafe にだけ、virtual key を付けて送る
FROM nginxinc/nginx-unprivileged:1.31.7-alpine AS model-proxy
COPY model-proxy.conf.template /etc/nginx/templates/default.conf.template
