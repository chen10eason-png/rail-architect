# 台灣地理資料與路網整合

目前遊戲讀取 services.json 和六份 gzip JSON 圖層。demo.mjs 保留車型及測試樣本。新資料使用獨立存檔鍵，避免舊站號錯接。舊存檔可以手動匯入，沿用原有示範路網。

## 重建
使用 Python 3、osmium、shapely、Pillow、curl。從 https://download.geofabrik.de/asia/taiwan.html 取得台灣 OSM PBF，執行 python scripts/extract.py /tmp/tw.pbf。從 https://raw.githubusercontent.com/g0v/twgeojson/master/json/twTown1982.geo.json 下載到 /tmp/town。執行 python scripts/elevation.py 和 python scripts/pack.py。

從 https://github.com/melixyen/rocptx 的 src/datax 下載 tra、thsr、trtc、ntmc、tymc、krtc、klrt、tmrt、afr 的 .station.json 及 .line.json（高鐵僅需要 station），保存於 /tmp/rail 並移除 .json 副檔名。執行 python scripts/services.py 及 npm test。來源會更新，重建結果可能不同。資料授權見 sources.html。

## 限制
OSM 實際軌道圖層與遊戲彩線獨立，車輛動畫仍用站間示意線。台鐵里程來自站序里程差，其他系統尚未吸附軌道。轉乘採近距離同名及部分人工別名合併。資料包含非日常載客站與模擬車次，尚未全面查核營運狀態、糖鐵、貨運線、建築、人口格網或行政區異動。高程僅取本島及部分周邊島嶼。需求按遊戲權重計算。
