# 喵汪取名所

傳一張貓狗照片，取三個好笑的名字，做成梗圖、競選看板或長輩圖。免登入，也能做送養圖。

**試玩：https://clchrf.com/pets/**

## 現在能做什麼

- 在瀏覽器裡去背，照片不離開裝置
- 四種版型、22 種動作、96 組台詞，都可以改字和下載
- 「正在找家」模式：把收容所名稱或電話印在圖上
- 在瀏覽器裡用小模型看照片（`petnet.onnx`，5.8 MB）：分貓狗、猜長得像哪個品種、看是不是在笑、想睡、趴平、跑跳或窩著，再從 `names.json` 的 115 組名字裡挑三個
- 另有會當場想名字的雲端版（`../pets-api`，用 Gemini），寫好了，還沒啟用

## 小模型準不準

骨幹是 MobileNetV3-Large（timm 的 ImageNet 權重），凍結不動，只用 Oxford-IIIT Pet 訓練最後一層。四分之一的照片沒有拿來訓練，用其中 261 張測打包後的模型：貓狗 261 張全對，37 個品種答對 93%。動作只憑少量人工挑選的照片訓練，大多會對，但不保證。資料集多是品種貓狗，米克斯沒把握時不會說像哪個品種。它只用來取名，不能判斷健康或血統。

## 在自己電腦上跑

```bash
git clone https://github.com/clchrf/clchrf.github.io
```

```bash
cd clchrf.github.io && python3 -m http.server 8000
```

打開 http://localhost:8000/pets/ 。不用安裝套件，也不用編譯。

## 接上 AI 取名（可以不做）

1. 把 `pets-api` 部署到 Vercel（Root Directory 選 `pets-api`），設定環境變數 `GEMINI_API_KEY`
2. 在 `pets-api/api/name.js` 的 `ORIGINS` 加上你的網址
3. 把 `pets/index.html` 裡的 `API` 改成 `https://你的專案.vercel.app/api/name`

金鑰只放在 Vercel，不要寫進程式。接上後照片會傳給 Google，頁面會自動顯示說明。

測試後端（需要 Node 20 以上，不會真的連 Gemini）：

```bash
node pets-api/test.mjs
```

## 授權

| 內容 | 授權 |
| --- | --- |
| 我們寫的程式和台詞 | [MIT](LICENSE) |
| `cat.jpg`、`og.jpg`、`memes/` 的 `reach` `mutter` `pupil` `bin` | 作者自己拍的貓，保留著作權，只用在本專案 |
| `memes/` 其他照片 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hant)，來自 [Oxford-IIIT Pet Dataset](https://www.robots.ox.ac.uk/~vgg/data/pets/)，經過裁切 |
| `flower.webp` | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/deed.zh-hant)，作者 [vultilion](https://www.flickr.com/photos/vultilion/6056698931/)，已去背 |
| `petnet.onnx` | 骨幹 Apache 2.0（timm），最後一層用 Oxford-IIIT Pet（CC BY-SA 4.0）訓練 |
| 去背模型和執行程式 | Apache 2.0 和 MIT，全文在 [THIRD-PARTY.txt](THIRD-PARTY.txt) |

授權只涵蓋 `pets/` 和 `pets-api/`，不包含這個倉庫的其他頁面。

<details><summary>每張照片的原始檔名</summary>

| 檔案 | 資料集裡的檔名 |
| --- | --- |
| `memes/laugh.jpg` | `samoyed_29.jpg` |
| `memes/yell.jpg` | `Sphynx_42.jpg` |
| `memes/tongue.jpg` | `havanese_131.jpg` |
| `memes/side.jpg` | `basset_hound_141.jpg` |
| `memes/grumpy.jpg` | `staffordshire_bull_terrier_18.jpg` |
| `memes/stare.jpg` | `Persian_30.jpg` |
| `memes/flat.jpg` | `beagle_112.jpg` |
| `memes/sleep.jpg` | `beagle_75.jpg` |
| `memes/belly.jpg` | `Bengal_141.jpg` |
| `memes/up.jpg` | `shiba_inu_177.jpg` |
| `memes/run.jpg` | `pomeranian_91.jpg` |
| `memes/bite.jpg` | `samoyed_47.jpg` |
| `memes/tilt.jpg` | `pug_96.jpg` |
| `memes/hang.jpg` | `Sphynx_131.jpg` |
| `memes/dress.jpg` | `leonberger_6.jpg` |
| `memes/sad.jpg` | `pug_138.jpg` |
| `memes/paw.jpg` | `Bengal_84.jpg` |
| `memes/shy.jpg` | `chihuahua_10.jpg` |

</details>
