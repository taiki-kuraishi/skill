# devenv

dev-pod（ssh で入る Linux の container）の設定。

## LLM の API key

- provider の API key は AWS Secrets Manager の `llm/<provider>/api-key`（account `prod`、region `ap-northeast-1`、AWS の profile `prod-admin`）に置いてある
- dev-pod では `llmctl account add <provider>` を実行し、prompt に API key を貼って登録する
