# 主页统计

GitHub Pages 提供主页和 /stats/。统计服务 https://wu-home-visitors-618.wu030618.workers.dev/ 使用 Cloudflare Worker、静态后台和独立 D1 数据库。Worker 只接收本站及服务自身 Origin 的浏览器上报。Origin 不能防伪，统计值可能受脚本、网络及拦截器影响。公开汇总缓存 60 秒，私有报表需 Bearer 密钥。后台密钥只在当前页面内存中使用。不要把密钥放进 URL 或 Git。

## 使用

在本机运行 ~/.config/wu-home-visitors/登录主页后台.command，粘贴密钥登录。选择最近 5 分钟地图时，可见页面每 30 秒刷新活跃访客及地图。报表按新加坡日历日和首次打开该页时的来源统计。点击指链接激活，无法证明下载完成。滚动与阅读时间为估计值。未定位访问仍计入总数。公开位置按约 2° 经纬度取整，底图来自 [Natural Earth 1:110m](https://www.naturalearthdata.com/about/)，采用等距圆柱投影，裁去了南极。

推广时复制后台生成的入口链接，按活动替换 utm_campaign，按具体内容替换 utm_content。勿在推广参数中填入个人信息。以下链接用于放在对应渠道。

- [X](https://warren618.github.io/?utm_source=x&utm_medium=social&utm_campaign=homepage&utm_content=profile)
- [知乎](https://warren618.github.io/?utm_source=zhihu&utm_medium=social&utm_campaign=homepage&utm_content=profile)
- [GitHub README](https://warren618.github.io/?utm_source=github&utm_medium=referral&utm_campaign=homepage&utm_content=readme)
- [微信公众号](https://warren618.github.io/?utm_source=wechat&utm_medium=social&utm_campaign=homepage&utm_content=article)

## 维护

在 analytics 目录用 Node 24 执行 npm ci、npm test、npm start。127.0.0.1:7618/admin/ 读取内存 SQLite 测试数据。npm run demo 在端口 7619 提供独立演示。两者重启即清空。正常访问主页会产生记录，验收页面可加 ?notrack=1 跳过。

生产数据库初始化使用 npx wrangler d1 execute wu-home-visitors --remote --file schema.sql。触发器在写入时累加，修改或删除明细后需相应重算。npm run deploy 会打包后台和地图，并从本机 ~/.config/wu-home-visitors/worker.json 加载 ADMIN_KEY 与 HASH_KEY。HASH_KEY 用于 HMAC 估算累计去重访客，改变它会中断去重。数据库保存访问及点击明细，直到手动清理。监控 Cloudflare 的 D1 读写及存储额度，尤其是全时段报表。公开前端变更随 GitHub Pages main 发布。
