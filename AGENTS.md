# 个人主页文章

「同步一下主页文章」指按需跑一次。不要新增定时任务。只处理主页文章索引，保留社交平台原文、个人简介和简历。外部修改、推送与上线另需明确授权。

1. 先按知乎技能确认本人 CLI 可用。运行 `python3 writing/sync.py --sync`，核对 Substack（haozhewu）RSS、知乎本人文章、社交矩阵发布记录。公众号和 X 靠已发布记录补链接，不是全量抓取。来源缺失时保留已有版本，说明覆盖范围。
2. 处理输出的 Review 项，并对照最近的发布记录补漏。核实原文再更新 `writing/articles.json`，新文放在前面，每篇一个主类型（教育、个人思考、金融、AI）和一句简短中文介绍。先比较原文、译文互链与标题别名。同稿只补 links 和 aliases，避免把系列上下篇、项目与案例误合并。排除草稿、短宣传帖、引用转发、已删除版本和登录链接。
3. 补完再跑一次 `python3 writing/sync.py --sync`，用 `python3 writing/sync.py --check` 检查静态页面，离线重建用 `python3 writing/sync.py`。只生成 index.html 的 writing 标记之间，不手改该段。页面用 `cd analytics && npm start` 预览，入口为 http://127.0.0.1:7618/?notrack=1#selected-writing 。
4. 汇报新增文章、补齐的平台、未核实的链接。统计后台按文章标题合并点击，按位置区分类型和平台。点击不代表读完，来源依赖浏览器提供的引荐地址或带参数的回链。
