# kstack-cloudflare-vite-plugin

使う場面: Vite でビルドして Cloudflare Workers に出すアプリ（@cloudflare/vite-plugin、vite.config.ts、wrangler.jsonc の assets）を書く・直す。

[Cloudflare Vite plugin](https://developers.cloudflare.com/workers/vite-plugin/) を使うときの規約。理由を理解した上で適用すること。クライアントコードでの環境変数の読み方は kstack-vite を参照。

## Cloudflare Workers へは @cloudflare/vite-plugin でビルドする

Workers にデプロイするアプリは、Worker script が無い assets-only の SPA であっても `@cloudflare/vite-plugin` を使う。wrangler の設定を vite.config.ts で読んだり、出力先を wrangler.jsonc と二重に書いたりしない。

```ts
// Bad: wrangler の設定を自前で読み、define で埋め込み、outDir を assets.directory と合わせている
const { vars } = unstable_readConfig({ config: "wrangler.jsonc" });
export default defineConfig({
  plugins: [react()],
  define: { "import.meta.env.API_URL": JSON.stringify(vars.API_URL) },
  build: { outDir: "dist" },
});

// Good: plugin に任せる。クライアントに渡す値は .env の VITE_* に置く
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({ plugins: [react(), cloudflare()] });
```

```jsonc
// wrangler.jsonc: assets.directory は書かない。SPA は not_found_handling だけ指定する
{ "assets": { "not_found_handling": "single-page-application" } }
```

なぜ: plugin は `vite build` のときに client の出力先を `assets.directory` に埋めた wrangler.json を生成するので、出力先の二重管理が無くなる。`vite dev` / `vite preview` も workerd 上で動き、SPA fallback などの assets の挙動を本番と同じ形で確かめられる。`unstable_` の wrangler API に依存するコードも要らない。ステージごとの値は `.env.[mode]` か `CLOUDFLARE_ENV` で切り替える。
