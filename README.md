# ふるさと図鑑

日本地図から47都道府県を選び、各地の**名所**・**方言**・**郷土料理**・**お土産**を旅するようにめぐれるインタラクティブWebアプリです。

- **公開ページ（GitHub Pages）**: https://pg-darksan.github.io/souvenior/

## 主な機能

- **八地方の絶景・名所ギャラリー**: 北海道から沖縄まで8地方を代表する名所を淡彩水彩画イラストで紹介し、クリックで該当都道府県と地図へ直接ジャンプ
- **47都道府県インタラクティブ地図**: 8地方色分け、地方絞り込み、ランダム旅先（「おまかせ」）、拡大・縮小・ドラッグ移動、南西諸島（沖縄県）挿入図、矢印キー操作、都道府県プルダウン連動
- **収録データ（全3,310件）**:
  - 名所・景勝地: 423件（各都道府県9件・分類タグ絞り込み＆Googleマップ連携付き）
  - 方言: 1,034件（各都道府県22件）
  - 郷土料理: 1,368件（農林水産省「うちの郷土料理」地域別一覧全1,365品を含む）
  - お土産: 485件（各地の銘菓・産品・伝統的工芸品）
- **テーマでめぐる全国の名所**: 「世界遺産」「日本三景・絶景」「名湯・温泉街」「名城・歴史街並み」「四季の彩り」の5テーマから全国の名所を横断探索
- **横断検索**: 都道府県名・読み、地方名、名所・方言・郷土料理・お土産の全収録項目（分類タグ・季節・異表記含む）を正規化検索（上位40件表示、選択項目を先頭表示）
- **地域の保存**: しおりボタンで保存・解除し、`localStorage`（`furusato-atlas-saved-v1`）に保持
- **オフライン・静的動作**: HTML / CSS / Vanilla JavaScript 構成のため、`index.html` をそのままブラウザーで開いても動作します

## ファイル構成

```text
.
├─ index.html
├─ styles.css
├─ app.js
├─ data.js
├─ spots.js
├─ dialects.js
├─ foods.js
├─ souvenirs.js
├─ map.js
├─ license.js
└─ assets/
   ├─ fuji-hero.png
   ├─ hisator-logo.webp
   └─ spot_*.webp (8地方の淡彩水彩画イラスト)
```

## 参考資料・出典

- 文化庁「文化遺産オンライン」: https://bunka.nii.ac.jp/
- 環境省「日本の国立公園」: https://www.env.go.jp/park/
- 日本政府観光局（JNTO）日本全国観光ガイド: https://www.japan.travel/ja/jp/
- 公益社団法人日本観光振興協会「全国観るなび」: https://www.nihon-kankou.or.jp/
- 国立国語研究所 共同研究「方言の形成過程解明のための全国方言分布調査（FPJD）」: https://www2.ninjal.ac.jp/hogen/dp/fpjd/fpjd_index.html
- 農林水産省「うちの郷土料理」地域別一覧: https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/search_menu/area/index.html
- 全国観光土産品連盟「ニッポンおみやげアワード」: https://nippon-omiyage.com/omiyage_syoukai
- 伝統工芸 青山スクエア: https://kougeihin.jp/craft/
- 国土交通省「国土数値情報（行政区域データ）」 / `simplify-japan-geojson` (CC BY 4.0)
