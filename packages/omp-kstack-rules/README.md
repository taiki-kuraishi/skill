# @taiki-kuraishi/omp-kstack-rules

## 責務

- 実装すること: kstack の編集前確認を omp の TTSR rule として配る。
- 実装しないこと: 文書の内容の自動判定、SKILL のインストール。

## セットアップと使い方

[GitHub Packages の認証を設定](https://github.com/taiki-kuraishi/skill/tree/main/packages/omp-skill-reread#セットアップ)し、使う omp profile でインストールする。omp を再起動すると確認ルールが有効になる。

```sh
omp install @taiki-kuraishi/omp-kstack-rules
omp ttsr list
```

## テスト

checkout のこのディレクトリで実行し、`docs-from-code` が `Triggered` になることを確かめる。

```sh
omp ttsr test --rule rules/docs-from-code.md --source tool --tool edit --path README.md '変更案'
```

## License

[Apache License 2.0](LICENSE)。著作権の表示は [NOTICE](NOTICE) にある。
