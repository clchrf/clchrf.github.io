# 喵汪取名所

拍一張貓狗照片，AI 幫牠取三個好笑的名字，再做成梗圖。正在找家的浪浪，圖的下面會多一排履歷和 QR code，每分享一張，就多一個人看到牠。

**👉 直接試玩：https://clchrf.com/pets/** （免安裝、免登入，手機就能用）

![同一隻貓做成競選看板、長輩圖和大字報，下面都有履歷和 QR code](readme.jpg)

*圖裡的聯絡方式是假的，只是示範。*

## 怎麼玩

1. **拍照**：按「拍照或選照片」，選一張看得清楚臉的貓狗照片。
2. **取名**：AI 看完會給三個名字，點喜歡的那個。不滿意就按「再想三個名字」。
3. **下載**：選版型、改字，按「下載圖片」。手機沒反應的話，長按圖片就能存。

**幫浪浪找家**：把「自己家的」切到「正在找家」，填聯絡方式、基本資料和專長。

## 功能和進度

| 功能 | 現況 |
| --- | --- |
| AI 看照片取名（115 組名字） | ✅ 已上線 |
| 自動去背 | ✅ 已上線 |
| 四種版型：動作梗圖、競選看板、長輩圖、大字報 | ✅ 已上線 |
| 動作梗圖牆：22 種動作、96 組台詞 | ✅ 已上線 |
| 送養履歷和 QR code | ✅ 已上線，QR code 都連到本站首頁 |
| 雲端版 AI，當場想新名字（[`pets-api`](../pets-api)） | 🟡 寫好了，還沒啟用 |
| 每隻浪浪自己的頁面 | ⬜ 還沒做 |

## AI 怎麼運作

照片**不會上傳**，全部在你的手機或電腦上處理。

1. **看懂照片**：`petnet.onnx`（5.8 MB）分辨貓或狗、像哪個品種、在做什麼動作，再從像素看毛色。
2. **取名**：照動作、品種和毛色，從 `names.json` 挑三個名字，附上理由和台詞。
3. **去背**：U²-Net 把貓狗切出來，放進版型。

**準確度**：用 261 張沒教過它的照片測試，貓狗全對，37 個品種答對 93%。

**限制**：訓練照片多是品種貓狗，米克斯沒把握時，不會說牠像哪個品種。動作只用少量照片訓練，有時會看錯。它只用來取名，**不能判斷健康、疾病或血統**。

<details><summary>模型怎麼訓練的</summary>

骨幹是 MobileNetV3-Large（timm 的 ImageNet 權重），凍結不動，只用 Oxford-IIIT Pet 訓練最後一層。四分之一的照片沒有拿來訓練，測試的 261 張就是從裡面挑的。

</details>

## 在自己電腦上跑

需要 Git 和 Python 3，不用安裝套件，也不用編譯。

```bash
git clone https://github.com/clchrf/clchrf.github.io
```

```bash
cd clchrf.github.io && python3 -m http.server 8000
```

用瀏覽器打開 http://localhost:8000/pets/ 。直接點兩下 `index.html` 不能用，要照上面的方式開。

## 檔案在哪裡

| 檔案 | 內容 |
| --- | --- |
| [`index.html`](index.html) | 整個網站：畫面、版型、梗圖台詞 |
| [`names.json`](names.json) | 115 組名字 |
| `memes/` | 動作梗圖牆的照片 |
| `petnet.onnx` | 看照片的小模型 |
| `u2netp.onnx` | 去背模型 |
| `ort*` | 在瀏覽器裡跑模型的工具（ONNX Runtime Web） |
| [`../pets-api`](../pets-api) | 雲端版 AI 的後端 |

## 一起改

歡迎加台詞、名字和新版型，不會寫程式也可以。

- **只想給點子**：開一個 [Issue](https://github.com/clchrf/clchrf.github.io/issues)。
- **想直接改**：在 GitHub 打開檔案，按鉛筆圖示，改完送出 Pull Request。我們看過、合併後才會上線。

`names.json` 裡，一組名字長這樣，依序是名字、理由、口號、第一句、第二句：

```json
["分貝哥", "嘴巴一張，全家都醒了", "小聲不是我的風格", "管委會來電", "說我太安靜"]
```

**請遵守**
- 只放自己寫的字，和自己拍的或可以合法使用的照片，並寫清楚來源。
- 不收歧視、政治，或拿傷病開玩笑的內容。
- 不要放別人的電話和住址。

## 啟用雲端版 AI（可以不做）

1. 把 `pets-api` 部署到 Vercel（Root Directory 選 `pets-api`），設定環境變數 `GEMINI_API_KEY`。
2. 在 `pets-api/api/name.js` 的 `ORIGINS` 加上你的網址。
3. 把 `pets/index.html` 裡的 `API` 改成 `https://你的專案.vercel.app/api/name`。

金鑰只放在 Vercel，**不要寫進程式**。啟用後照片會傳給 Google，頁面會自動顯示說明。

測試後端（需要 Node 20 以上，不會真的連 Gemini）：

```bash
node pets-api/test.mjs
```

## 授權

| 內容 | 授權 |
| --- | --- |
| 我們寫的程式和台詞 | [MIT](LICENSE) |
| `cat.jpg`、`og.jpg`、`readme.jpg`、`memes/` 的 `reach` `mutter` `pupil` `bin` | 作者自己拍的貓，保留著作權，只用在本專案 |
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
