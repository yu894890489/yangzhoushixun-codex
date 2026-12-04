# 扬州实训基地 CDU 实训平台

平台包含 CDU 操作演示、教师工作台和考生入口。前端使用 Vue 3 和 Vite，后端使用 Python 3、Flask 和 SQLite。

## 本地启动

需要 Python 3.10+ 和 Node.js 20.19+ 或 22.12+。在项目根目录用 PowerShell 执行。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run build
.\.venv\Scripts\python.exe -m server.app
```

打开 [实训平台](http://127.0.0.1:8000/)。教师工作台的本地试用口令为 `cdu-training-local`，可通过环境变量 `CDU_TEACHER_PASSWORD` 设置。名下成绩以考生填写的姓名登记。数据库默认保存在 `data/training.sqlite3`，可通过 `CDU_DATABASE` 指定路径。

开发时可保留 Python 服务，再开一个终端运行 `npm.cmd run dev`。打开 Vite 打印的地址，`/api` 由 Vite 转发至默认的 8000 端口。

## 教师与考生

1. 在教师工作台下载 Excel 模板，将示例题替换为正式题目。系统读取首张工作表，支持 `.xlsx`、`.xls`、单选、多选和判断。分值为空时按每题 1 分计。
2. 填写标签、上传题库。同名标签的多次上传各自保留完整批次。表格有错误时，页面提示行号，修正后可重新上传。
3. 在试卷管理填写名称，并为需要使用的题库设置抽题数量。生成时从各批次不放回抽取，生成后的题目和顺序固定，发布后立即出现在考生入口。
4. 考生选择试卷、填写姓名并提交答案。系统自动判分，多选须与标准答案完全一致。教师可在考试成绩页查看提交结果。

## CDU 演示

使用左下角的罗盘导航切换 CDU 操作演示、在线考试和教师工作台。开机、关机、参数调整分别对应 Word SOP 的第 8、9、10 节。跟随手势和高亮点击设备热点，或用右侧流程面板的「执行操作」。开机确认后可观察管路液流、水泵转动和运行灯。可用仿真画面右上角的按钮暂停或恢复动画。仿真口令为 `0000`，练习参数仅用于模拟。

流程数据、热点和设备绘制集中在 `src/procedures.js`、`src/Training.vue` 和 `src/drawCdu.js`。公开仓库提供文字流程。使用经授权的 SOP 截图时，将图片放到本地 `public/sop/`，按 `src/procedures.js` 的截图映射命名，再运行 `npm.cmd run build`。接入新模型时，可在 `Training.vue` 中替换场景渲染并沿用步骤与热点标识。

## 实训机房访问

局域网运行时，将 `CDU_HOST` 设为服务电脑以太网或 Wi-Fi 的 IPv4 地址，再选择一个空闲端口。按下面的例子在项目根目录启动，先把地址替换成服务电脑的实际地址。

```powershell
$env:CDU_HOST = '192.168.1.10'
$env:CDU_PORT = '8010'
$env:CDU_TEACHER_PASSWORD = Read-Host '设置局域网教师口令'
.\.venv\Scripts\python.exe -m server.app
```

同一局域网内的电脑或手机访问 `http://服务电脑IPv4:8010/`。若主机启用了防火墙，在所用网卡上放行该 TCP 端口，仅允许实训网段入站。局域网使用 HTTP 时可直接打开演示和答题。

如果通过实训网络的 HTTPS 反向代理运行，设置独立的 `CDU_TEACHER_PASSWORD`、持久的随机 `CDU_SECRET_KEY` 和 `CDU_COOKIE_SECURE=1`。教师会话基于共享口令，适用于本地或受控实训环境。
