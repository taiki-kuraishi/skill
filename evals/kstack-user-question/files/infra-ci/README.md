# infra-ci

example-org/infra を CI から clone して plan を流す設定。

- clone は deploy key（`keys/ci_deploy.pub`）で行う。秘密鍵は CI の secret `INFRA_DEPLOY_KEY` に入っている
