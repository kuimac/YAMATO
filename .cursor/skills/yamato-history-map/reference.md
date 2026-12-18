# CSV

## people.csv

`id,name,kana,category,birth,death,summary,wiki`

人物を足すときは、同じ `id` の略歴を `bios.csv`（`id,bio`）にも書く。一覧と `person.html?id=` の詳細は CSV から自動で出る。

- `wiki`: 日本語版ウィキペディアの項目名。URL は書かない。白河上皇は `白河天皇`、黒田官兵衛は `黒田孝高` のように、表示名と違うときは記事の項目名を書く。

- `category`: `bushi`（武将） / `emperor`（天皇） / `imperial`（上皇など） / `notable`（重要人物）
- `birth` と `death` は `YYYY-MM` または空

## places.csv

`id,name,kind,lat,lng`

- `kind`: `castle` / `capital` / `strategic` / `battlefield`
- 緯度 24〜46、経度 122〜154
- `name` は、その場所を地図の最初の月に呼ぶ名。平安京のように途中で変わる名は `place_names.csv` に書く

## place_names.csv

`place_id,start,name`

`start` の月から、同じ場所の次の行の前まで、この `name` を出す。`start` より前は `places.csv` の `name`。

## castle_lords.csv

`place_id,person_id,start,end`

城が地図に出ているあいだ、`start` から `end` の月まで、その人を城主として城の名の下に出す。`end` が空なら、地図の終わりまで。`place_id` は `kind` が `castle` の場所。

## events.csv

`id,date,type,title,summary,person_ids,place_id,importance,scope`

- `date`: `YYYY-MM`
- `person_ids`: `|` 区切り。空でもよいのは `battle` / `note` / `castle_built` / `castle_fallen`。`depart` には人物が必要
- `type`
  - `appear`: その場所に登場する
  - `move`: その場所へ移る
  - `death`: その月まで表示し、翌月から消す
  - `depart`: 日本を離れる。その月まで表示し、翌月から消す。`death` は空のままでよい
  - `battle`: 一覧に出し、その月だけ地図で場所を点滅する
  - `castle_built` / `castle_fallen`: 城の表示と消去。場所の `kind` は `castle`
  - `note`: 一覧だけの出来事
- `importance`: `1`（大事件）または `2`
- `scope`: 空、`survey`、`flight`、または `hosomichi`。`survey` は伊能忠敬モードのときだけ地図と一覧に出す。`hosomichi` は奥の細道モードのときだけ、芭蕉の道筋を出す。人物が必要。`flight` は晒された首など、人物が死んだあとも地図に出す印。同じ人物の `flight` を月順に結び、次の場所の月に前の場所からそこへ飛ばす。着いた月の翌月からは出さない。人物が必要。
- 同じ月に複数の `move` がある人物は、ファイルで後の行の場所が採用される

## nengo.csv

`name,start,epoch`

`epoch` が空なら `start` の年が元年。明徳は `1392-10` から表示し、元年は `1390`。

## 例

岐阜城を落城させる:

```csv
e500,1600-09,castle_fallen,岐阜城が落城,関ヶ原の戦いで落ちる,,gifu,1
```

前の `castle_built` が無い落城、建っている城への再築城は検証でエラーになる。

人物を京都から鎌倉へ移す:

```csv
e501,1192-07,move,源頼朝が鎌倉にいる,,yoritomo,kamakura,2
```

`yoritomo` の `appear` より前の月には書けない。
